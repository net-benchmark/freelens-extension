import { X509Certificate } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { tlsTarget } from "../common/benchmark";
import { HTTP_PROFILES, httpArguments, inlineTargets, tlsArguments, userCommand } from "./cli-arguments";
import { parseHttpReport } from "./parse-http-report";
import { parseTlsReport } from "./parse-tls-report";
import { CANCELLED, runCli } from "./run-cli";

import type {
  CertificateComparison,
  CheckReport,
  CheckRequest,
  CompareCertificateRequest,
  Result,
  TlsReport,
} from "../common/benchmark";
import type { ReportFiles } from "./report-files";

const MAX_WAITING = 5;
const MAX_URLS = 500;
/** The start of Python, which is slow on the first run, and writing the report. */
const STARTUP_MS = 40_000;
/** The CLI checks 20 targets at a time, each with a handful of handshakes of at most 10 seconds. */
const TLS_BATCH_MS = 60_000;
const TLS_BATCH_SIZE = 20;

/** Returns the URL as it is to be requested, or throws with a message for the user. */
export function checkUrl(url: unknown): string {
  let parsed: URL;

  try {
    parsed = new URL(String(url));
  } catch {
    throw new Error(`Not a URL: ${String(url)}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Only http and https can be checked, not ${parsed.protocol}`);
  }

  // The parser drops line breaks, so a URL is always one line of the targets file.
  return parsed.href;
}

interface Job {
  result: Promise<Result<unknown>>;
  abort: AbortController;
}

export interface CheckRunnerDependencies {
  findCli: () => Promise<string>;
  files: ReportFiles;
}

/**
 * Runs the net-benchmark CLI, one process at a time: two runs at once would
 * measure each other. The queue is bounded, and a request that equals one that
 * waits or runs gets the result of that one, so repeated clicks add no process.
 */
export class CheckRunner {
  private tail: Promise<unknown> = Promise.resolve();
  private readonly jobs = new Map<string, Job>();

  constructor(private readonly dependencies: CheckRunnerDependencies) {}

  run(request: CheckRequest): Promise<Result<CheckReport>> {
    return this.enqueue(CheckRunner.keyOf(request), (signal) => this.check(request, signal));
  }

  compareCertificate(request: CompareCertificateRequest): Promise<Result<CertificateComparison>> {
    return this.enqueue(JSON.stringify(["compare", request]), (signal) => this.compare(request, signal));
  }

  /** Stops the check that `run` was called with, whether it runs or waits. */
  cancel(request: CheckRequest): void {
    this.jobs.get(CheckRunner.keyOf(request))?.abort.abort();
  }

  dispose(): void {
    for (const { abort } of this.jobs.values()) {
      abort.abort();
    }
  }

  private static keyOf({ urls, profile, skipTlsVerify }: CheckRequest): string {
    return JSON.stringify(["check", urls, profile, skipTlsVerify]);
  }

  private enqueue<T>(key: string, execute: (signal: AbortSignal) => Promise<T>): Promise<Result<T>> {
    const existing = this.jobs.get(key);

    // A cancelled job stays in the map until its process has ended. A new
    // request must not get the "stopped" of the old one.
    if (existing && !existing.abort.signal.aborted) {
      return existing.result as Promise<Result<T>>;
    }
    if (this.jobs.size > MAX_WAITING) {
      return Promise.resolve({ ok: false, error: "Too many checks are waiting. Try again when one has finished." });
    }

    const abort = new AbortController();
    const result = this.tail.then(async (): Promise<Result<T>> => {
      try {
        abort.signal.throwIfAborted();
        return { ok: true, value: await execute(abort.signal) };
      } catch (error) {
        return { ok: false, error: abort.signal.aborted ? CANCELLED : (error as Error).message };
      } finally {
        if (this.jobs.get(key)?.abort === abort) {
          this.jobs.delete(key);
        }
      }
    });

    this.jobs.set(key, { result, abort });
    this.tail = result;

    return result;
  }

  private async check(request: CheckRequest, signal: AbortSignal): Promise<CheckReport> {
    const profile = request.profile === "quick" ? "quick" : "full";
    const options = { profile, skipTlsVerify: request.skipTlsVerify === true } as const;
    const urls = [...new Set(request.urls.map(checkUrl))];

    if (urls.length === 0 || urls.length > MAX_URLS) {
      throw new Error(`Between 1 and ${MAX_URLS} routes can be checked at once, not ${urls.length}.`);
    }

    const cli = await this.dependencies.findCli();
    const { id, directory } = await this.dependencies.files.create();

    try {
      const { iterations, timeoutS } = HTTP_PROFILES[profile];
      const http = parseHttpReport(
        await this.runForReport(cli, directory, "http", urls, {
          createArguments: (targets, output) => httpArguments(targets, output, options),
          timeoutMs: STARTUP_MS + urls.length * iterations * timeoutS * 1000,
          signal,
        }),
        urls,
      );
      const commands = [userCommand((output) => httpArguments(inlineTargets(urls), output, options))];
      const tlsTargets = [...new Set(urls.map(tlsTarget).filter((target) => target !== null))];
      let tls: TlsReport[] = [];
      let tlsError: string | null = null;

      if (tlsTargets.length > 0) {
        commands.push(userCommand((output) => tlsArguments(inlineTargets(tlsTargets), output, options)));
        try {
          tls = await this.checkTls(cli, directory, tlsTargets, { profile, signal });
        } catch (error) {
          signal.throwIfAborted();
          tlsError = (error as Error).message;
        }
      }

      return { id, commands, http, tls, tlsError };
    } catch (error) {
      await this.dependencies.files.remove(id);
      throw error;
    }
  }

  private async compare(
    { url, certificatePem }: CompareCertificateRequest,
    signal: AbortSignal,
  ): Promise<CertificateComparison> {
    const target = tlsTarget(checkUrl(url));

    if (!target) {
      throw new Error("The route is plain http and has no certificate.");
    }

    let expected: X509Certificate;

    try {
      // The first certificate of the chain is the one of the server.
      expected = new X509Certificate(certificatePem);
    } catch {
      throw new Error("The Secret holds no valid certificate in tls.crt.");
    }

    const expectedFingerprint = expected.fingerprint256.replaceAll(":", "").toLowerCase();
    const cli = await this.dependencies.findCli();
    const { id, directory } = await this.dependencies.files.create();

    try {
      const options = { profile: "quick", expectedFingerprint } as const;
      const [report] = await this.checkTls(cli, directory, [target], { ...options, signal });

      if (!report?.certificate) {
        throw new Error(report?.error ?? "The server sent no certificate.");
      }

      return {
        matches: report.certificate.fingerprint === expectedFingerprint,
        served: report.certificate,
        expected: {
          subject: /^CN=(.+)$/m.exec(expected.subject)?.[1] ?? (expected.subject.replaceAll("\n", ", ") || "-"),
          notAfter: new Date(expected.validTo).toISOString(),
          fingerprint: expectedFingerprint,
        },
        command: userCommand((output) => tlsArguments(target, output, options)),
      };
    } finally {
      await this.dependencies.files.remove(id);
    }
  }

  private async checkTls(
    cli: string,
    directory: string,
    targets: string[],
    options: { profile: CheckRequest["profile"]; expectedFingerprint?: string; signal: AbortSignal },
  ): Promise<TlsReport[]> {
    const json = await this.runForReport(cli, directory, "tls", targets, {
      createArguments: (file, output) => tlsArguments(file, output, options),
      timeoutMs: STARTUP_MS + Math.ceil(targets.length / TLS_BATCH_SIZE) * TLS_BATCH_MS,
      signal: options.signal,
    });

    return parseTlsReport(json, targets);
  }

  /** Runs one command and returns its JSON export. */
  private async runForReport(
    cli: string,
    directory: string,
    name: "http" | "tls",
    targets: string[],
    options: {
      createArguments: (targets: string, outputDirectory: string) => string[];
      timeoutMs: number;
      signal: AbortSignal;
    },
  ): Promise<string> {
    // A file and not an argument: the CLI splits an argument at each comma.
    const targetsFile = path.join(directory, `${name}-targets.txt`);
    const outputDirectory = path.join(directory, name);

    await writeFile(targetsFile, `${targets.join("\n")}\n`, "utf8");
    await mkdir(outputDirectory);
    await runCli(cli, options.createArguments(targetsFile, outputDirectory), {
      cwd: directory,
      timeoutMs: options.timeoutMs,
      signal: options.signal,
    });

    const report = (await readdir(outputDirectory)).find((file) => file.endsWith(".json"));

    if (!report) {
      throw new Error("net-benchmark finished without a report.");
    }

    return readFile(path.join(outputDirectory, report), "utf8");
  }
}
