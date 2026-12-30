import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseReport } from "./parse-report";

import type { BenchmarkRequest, BenchmarkResult } from "../common/benchmark";

const ITERATIONS = 10;
const REQUEST_TIMEOUT_S = 5;
/**
 * The worst case of a run is ITERATIONS * REQUEST_TIMEOUT_S, one request after
 * the other; the rest is for the start of Python.
 */
const RUN_TIMEOUT_MS = (ITERATIONS * REQUEST_TIMEOUT_S + 40) * 1000;
const MAX_WAITING = 5;

/**
 * The variables the CLI needs, instead of the whole environment of the
 * application, which differs between a desktop launcher, a Snap and a terminal.
 */
const PASSED_VARIABLES = [
  "PATH",
  "HOME",
  "USERPROFILE",
  "SYSTEMROOT",
  "TEMP",
  "TMP",
  "TMPDIR",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
  "all_proxy",
  "no_proxy",
  "SSL_CERT_FILE",
  "SSL_CERT_DIR",
];

function childEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    // The CLI prints emoji, which fails on a console that is not UTF-8.
    PYTHONUTF8: "1",
    NO_COLOR: "1",
  };

  for (const name of PASSED_VARIABLES) {
    if (process.env[name] !== undefined) {
      env[name] = process.env[name];
    }
  }

  return env;
}

export function buildArguments(targetsFile: string, outputDirectory: string, skipTlsVerify: boolean): string[] {
  return [
    "http",
    "benchmark",
    "--targets",
    targetsFile,
    "--iterations",
    String(ITERATIONS),
    // One request at a time. By default the CLI sends all iterations at once,
    // and the latency then includes the time they wait for each other.
    "--max-concurrent",
    "1",
    // A retry would hide the failure the user is looking for.
    "--retries",
    "0",
    "--timeout",
    String(REQUEST_TIMEOUT_S),
    // The default formats include pdf, which needs an optional dependency.
    "--formats",
    "csv",
    "--json",
    "--output",
    outputDirectory,
    "--quiet",
    ...(skipTlsVerify ? ["--no-verify-ssl"] : []),
  ];
}

/** Returns the URL as it is to be requested, or throws with a message for the user. */
export function checkUrl(url: unknown): string {
  let parsed: URL;

  try {
    parsed = new URL(String(url));
  } catch {
    throw new Error(`Not a URL: ${String(url)}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Only http and https can be benchmarked, not ${parsed.protocol}`);
  }

  // The parser drops line breaks, so the targets file cannot get a second line.
  return parsed.href;
}

function failureMessage(error: Error & { killed?: boolean; code?: unknown }, stdout: string, stderr: string): string {
  if (error.killed) {
    return `net-benchmark did not finish within ${RUN_TIMEOUT_MS / 1000} seconds and was stopped.`;
  }

  // A usage error goes to stderr, a failed run to stdout after the banner.
  const lastLine = [stderr, stdout]
    .map((output) => output.trim().split("\n").at(-1)?.trim())
    .find((line) => line !== undefined && line !== "");

  return `net-benchmark failed (${String(error.code)}): ${lastLine ?? error.message}`;
}

export interface BenchmarkRunnerDependencies {
  findCli: () => Promise<string>;
}

/**
 * Runs the net-benchmark CLI, one process at a time: two runs at once would
 * measure each other. The queue is bounded, and a request that equals one that
 * waits or runs gets the result of that one, so repeated clicks add no process.
 */
export class BenchmarkRunner {
  private tail: Promise<unknown> = Promise.resolve();
  private readonly pending = new Map<string, Promise<BenchmarkResult>>();
  private readonly abort = new AbortController();

  constructor(private readonly dependencies: BenchmarkRunnerDependencies) {}

  async run(request: BenchmarkRequest): Promise<BenchmarkResult> {
    let url: string;

    try {
      url = checkUrl(request.url);
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }

    const skipTlsVerify = request.skipTlsVerify === true;
    const key = `${skipTlsVerify} ${url}`;
    const existing = this.pending.get(key);

    if (existing) {
      return existing;
    }
    if (this.pending.size > MAX_WAITING) {
      return { ok: false, error: "Too many benchmarks are waiting. Try again when one has finished." };
    }

    const result = this.tail
      .then(() => this.execute(url, skipTlsVerify))
      .catch((error: unknown): BenchmarkResult => ({ ok: false, error: (error as Error).message }))
      .finally(() => this.pending.delete(key));

    this.pending.set(key, result);
    this.tail = result;

    return result;
  }

  /** Stops the running process and everything that waits. */
  dispose(): void {
    this.abort.abort();
  }

  private async execute(url: string, skipTlsVerify: boolean): Promise<BenchmarkResult> {
    if (this.abort.signal.aborted) {
      return { ok: false, error: "The benchmark was cancelled." };
    }

    const cli = await this.dependencies.findCli();
    const directory = await mkdtemp(path.join(tmpdir(), "net-benchmark-freelens-"));

    try {
      const targetsFile = path.join(directory, "targets.txt");
      const outputDirectory = path.join(directory, "results");

      // A file and not an argument: the CLI splits an argument at each comma.
      await writeFile(targetsFile, `${url}\n`, "utf8");
      await this.spawn(cli, buildArguments(targetsFile, outputDirectory, skipTlsVerify), directory);

      const report = (await readdir(outputDirectory)).find((file) => file.endsWith(".json"));

      if (!report) {
        throw new Error("net-benchmark finished without a report.");
      }

      return { ok: true, summary: parseReport(await readFile(path.join(outputDirectory, report), "utf8"), url) };
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  private spawn(cli: string, args: string[], cwd: string): Promise<void> {
    return new Promise((resolve, reject) => {
      execFile(
        cli,
        args,
        {
          cwd,
          env: childEnvironment(),
          timeout: RUN_TIMEOUT_MS,
          killSignal: "SIGKILL",
          signal: this.abort.signal,
          windowsHide: true,
        },
        (error, stdout, stderr) => {
          if (!error) {
            resolve();
          } else if (error.name === "AbortError") {
            reject(new Error("The benchmark was cancelled."));
          } else {
            reject(new Error(failureMessage(error, stdout, stderr)));
          }
        },
      );
    });
  }
}
