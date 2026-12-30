import { chmod, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BenchmarkRunner, buildArguments, checkUrl } from "./benchmark-runner";

// These tests start real processes. The stand-in for the CLI logs when it
// starts and ends, so an overlap of two runs shows in the log.
const FAKE_CLI = `#!${process.execPath}
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const url = readFileSync(args[args.indexOf("--targets") + 1], "utf8").trim();
const out = args[args.indexOf("--output") + 1];
appendFileSync(join(root, "log"), "start " + url + "\\n");
writeFileSync(join(root, "env.json"), JSON.stringify(process.env));
if (url.includes("usage")) { console.error("Usage: x\\n\\nError: bad option"); process.exit(2); }
await new Promise((done) => setTimeout(done, url.includes("hang") ? 60000 : 100));
mkdirSync(out);
writeFileSync(join(out, "r.json"), JSON.stringify({ target_stats: [{ total_requests: 10, responded_requests: 10 }] }));
appendFileSync(join(root, "log"), "end " + url + "\\n");
`;

let root: string;
let runner: BenchmarkRunner;

const log = async () => (await readFile(path.join(root, "log"), "utf8")).trim().split("\n");
const run = (url: string, skipTlsVerify = false) => runner.run({ url, skipTlsVerify });

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "runner-test-"));
  const cli = path.join(root, "net-benchmark.mjs");

  await writeFile(cli, FAKE_CLI);
  await chmod(cli, 0o755);
  vi.stubEnv("TMPDIR", root);
  vi.stubEnv("SECRET_TOKEN", "do not pass me on");
  runner = new BenchmarkRunner({ findCli: async () => cli });
});

afterEach(async () => {
  runner.dispose();
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

describe("BenchmarkRunner", () => {
  it("runs one process at a time and removes its files", async () => {
    const results = await Promise.all([run("http://a.test/"), run("http://b.test/x,y")]);

    expect(results.map(({ ok }) => ok)).toEqual([true, true]);
    expect(await log()).toEqual([
      "start http://a.test/",
      "end http://a.test/",
      "start http://b.test/x,y",
      "end http://b.test/x,y",
    ]);
    expect((await readdir(root)).filter((name) => name.startsWith("net-benchmark-freelens-"))).toEqual([]);
  });

  it("gives repeated clicks the result of the run in progress", async () => {
    await Promise.all([run("http://a.test/"), run("http://a.test/"), run("http://a.test")]);

    expect(await log()).toHaveLength(2);
  });

  it("refuses more than five waiting runs", async () => {
    const results = await Promise.all([1, 2, 3, 4, 5, 6, 7].map((n) => run(`http://a.test/${n}`)));

    expect(results.filter(({ ok }) => !ok)).toEqual([
      { ok: false, error: "Too many benchmarks are waiting. Try again when one has finished." },
    ]);
  });

  it("reports the error of the CLI, and runs the next one", async () => {
    const [failed, next] = await Promise.all([run("http://usage.test/"), run("http://a.test/")]);

    expect(failed).toEqual({ ok: false, error: "net-benchmark failed (2): Error: bad option" });
    expect(next.ok).toBe(true);
  });

  it("stops the running process and the waiting ones when the extension is disabled", async () => {
    const running = run("http://hang.test/");
    const waiting = run("http://a.test/");

    await vi.waitFor(async () => expect(await log()).toEqual(["start http://hang.test/"]), { timeout: 5000 });
    runner.dispose();

    expect(await running).toEqual({ ok: false, error: "The benchmark was cancelled." });
    expect(await waiting).toEqual({ ok: false, error: "The benchmark was cancelled." });
    expect(await log()).toHaveLength(1);
  });

  it("does not pass the whole environment of the application on", async () => {
    await run("http://a.test/");
    const env = JSON.parse(await readFile(path.join(root, "env.json"), "utf8"));

    expect(env.PYTHONUTF8).toBe("1");
    expect(env.SECRET_TOKEN).toBeUndefined();
  });

  it("reports a missing CLI", async () => {
    runner = new BenchmarkRunner({ findCli: () => Promise.reject(new Error("net-benchmark was not found.")) });

    expect(await run("http://a.test/")).toEqual({ ok: false, error: "net-benchmark was not found." });
  });
});

describe("checkUrl", () => {
  it("keeps a URL on one line and takes only http and https", () => {
    expect(checkUrl("http://a.test/x\nhttp://b.test")).not.toContain("\n");
    expect(() => checkUrl("file:///etc/passwd")).toThrow("Only http and https");
    expect(() => checkUrl(undefined)).toThrow("Not a URL");
  });
});

describe("buildArguments", () => {
  it("sends one request at a time, and skips TLS verification only when asked", () => {
    const args = buildArguments("t", "o", false);

    expect(args.slice(args.indexOf("--max-concurrent")).slice(0, 2)).toEqual(["--max-concurrent", "1"]);
    expect(args).not.toContain("--no-verify-ssl");
    expect(buildArguments("t", "o", true)).toContain("--no-verify-ssl");
  });
});
