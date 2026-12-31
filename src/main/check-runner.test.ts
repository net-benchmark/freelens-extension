import { execFileSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { chmod, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckRunner, checkUrl } from "./check-runner";
import { ReportFiles } from "./report-files";

import type { CheckRequest } from "../common/benchmark";

// These tests start real processes. The stand-in for the CLI logs when it
// starts and ends, so an overlap of two runs shows in the log.
const FAKE_CLI = `#!${process.execPath}
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const targets = readFileSync(args[args.indexOf("--targets") + 1], "utf8").trim().split("\\n");
const log = (event) => appendFileSync(join(root, "log"), [event, args[0], ...targets].join(" ") + "\\n");
log("start");
writeFileSync(join(root, "env.json"), JSON.stringify(process.env));
if (targets[0].includes("usage") && (args[0] === "ssl" || targets[0].startsWith("http:"))) {
  console.error("Usage: x\\n\\nError: bad option");
  process.exit(2);
}
await new Promise((done) => setTimeout(done, targets[0].includes("hang") ? 60000 : 50));
const stats = targets.map((target) => ({ target, total_requests: 3, responded_requests: 3 }));
const fingerprint = readFileSync(join(root, "served"), "utf8");
const certificate = {
  subject_cn: "served", fingerprints: { cert_sha256: fingerprint },
  lifetime: { not_after: "2027-01-01T00:00:00+00:00", days_remaining: 1 },
};
const results = targets.map((target) => ({ target, status: "ok", certificate }));
writeFileSync(join(args[args.indexOf("--output") + 1], "r.json"), JSON.stringify({ target_stats: stats, results }));
log("end");
`;

let root: string;
let files: ReportFiles;
let runner: CheckRunner;

const log = async () => (await readFile(path.join(root, "log"), "utf8")).trim().split("\n");
const request = (...urls: string[]): CheckRequest => ({ urls, profile: "quick", skipTlsVerify: false });
const reportDirectories = async () =>
  (await readdir(root)).filter((name) => name.startsWith("net-benchmark-freelens-"));

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "runner-test-"));
  const cli = path.join(root, "net-benchmark.mjs");

  await writeFile(cli, FAKE_CLI);
  await chmod(cli, 0o755);
  await writeFile(path.join(root, "served"), "00");
  vi.stubEnv("TMPDIR", root);
  vi.stubEnv("SECRET_TOKEN", "do not pass me on");
  files = new ReportFiles();
  runner = new CheckRunner({ files, findCli: async () => cli });
});

afterEach(async () => {
  runner.dispose();
  files.dispose();
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

describe("CheckRunner.run", () => {
  it("checks TLS once per host and only for https, one process at a time", async () => {
    const [first, second] = await Promise.all([
      runner.run(request("https://a.test/", "https://a.test/x,y", "http://b.test/")),
      runner.run(request("http://c.test/")),
    ]);

    expect(first.ok && first.value.tls.map(({ target }) => target)).toEqual(["a.test:443"]);
    expect(first.ok && first.value.commands).toHaveLength(2);
    expect(second.ok && second.value.commands).toHaveLength(1);
    expect(await log()).toEqual([
      "start http https://a.test/ https://a.test/x,y http://b.test/",
      "end http https://a.test/ https://a.test/x,y http://b.test/",
      "start ssl a.test:443",
      "end ssl a.test:443",
      "start http http://c.test/",
      "end http http://c.test/",
    ]);
  });

  it("gives repeated clicks the result of the run in progress", async () => {
    await Promise.all([runner.run(request("http://a.test/")), runner.run(request("http://a.test/"))]);

    expect(await log()).toHaveLength(2);
  });

  it("keeps the HTTP result when the TLS check fails", async () => {
    const result = await runner.run(request("https://usage.test/"));

    expect(result).toMatchObject({
      ok: true,
      value: { tls: [], tlsError: "net-benchmark failed (2): Error: bad option" },
    });
  });

  it("reports the error of the CLI without leaving files, and runs the next one", async () => {
    const [failed, next] = await Promise.all([
      runner.run(request("http://usage.test/")),
      runner.run(request("http://a.test/")),
    ]);

    expect(failed).toEqual({ ok: false, error: "net-benchmark failed (2): Error: bad option" });
    expect(next.ok).toBe(true);
    expect(await reportDirectories()).toHaveLength(1);
  });

  it("stops the running process, and a new check does not get the result of the stopped one", async () => {
    const running = runner.run(request("http://hang.test/"));

    await vi.waitFor(async () => expect(await log()).toHaveLength(1), { timeout: 5000 });
    runner.cancel(request("http://hang.test/"));

    const again = runner.run(request("http://hang.test/"));

    expect(await running).toEqual({ ok: false, error: "The check was stopped." });
    await vi.waitFor(async () => expect(await log()).toHaveLength(2), { timeout: 5000 });
    runner.dispose();
    expect(await again).toEqual({ ok: false, error: "The check was stopped." });
    expect(await reportDirectories()).toEqual([]);
  });

  it("refuses more than five waiting checks", async () => {
    const results = await Promise.all([1, 2, 3, 4, 5, 6, 7].map((n) => runner.run(request(`http://a.test/${n}`))));

    expect(results.filter(({ ok }) => !ok)).toHaveLength(1);
  });

  it("does not pass the whole environment of the application on", async () => {
    await runner.run(request("http://a.test/"));
    const env = JSON.parse(await readFile(path.join(root, "env.json"), "utf8"));

    expect(env.PYTHONUTF8).toBe("1");
    expect(env.SECRET_TOKEN).toBeUndefined();
  });
});

describe("CheckRunner.compareCertificate", () => {
  const createCertificate = () => {
    const key = path.join(root, "key.pem");

    return execFileSync(
      "openssl",
      ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-days", "9", "-subj", "/CN=in-secret"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
  };

  it("tells the certificate of the Secret from another one", async () => {
    const certificatePem = createCertificate();
    const fingerprint = new X509Certificate(certificatePem).fingerprint256.replaceAll(":", "").toLowerCase();
    const compare = () => runner.compareCertificate({ url: "https://a.test/", certificatePem });

    expect(await compare()).toMatchObject({
      ok: true,
      value: { matches: false, served: { subject: "served" }, expected: { subject: "in-secret", fingerprint } },
    });
    await writeFile(path.join(root, "served"), fingerprint);
    expect(await compare()).toMatchObject({ ok: true, value: { matches: true } });
    expect(await reportDirectories()).toEqual([]);
  });

  it("says so when the Secret holds no certificate", async () => {
    expect(await runner.compareCertificate({ url: "https://a.test/", certificatePem: "x" })).toEqual({
      ok: false,
      error: "The Secret holds no valid certificate in tls.crt.",
    });
  });
});

describe("checkUrl", () => {
  it("keeps a URL on one line and takes only http and https", () => {
    expect(checkUrl("http://a.test/x\nhttp://b.test")).not.toContain("\n");
    expect(() => checkUrl("file:///etc/passwd")).toThrow("Only http and https");
    expect(() => checkUrl(undefined)).toThrow("Not a URL");
  });
});
