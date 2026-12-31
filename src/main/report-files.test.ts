import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportFiles } from "./report-files";

let root: string;
let files: ReportFiles;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "report-files-"));
  vi.stubEnv("TMPDIR", root);
  files = new ReportFiles();
});

afterEach(async () => {
  files.dispose();
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

describe("ReportFiles", () => {
  it("saves what the CLI wrote in a folder of its own, and overwrites nothing", async () => {
    const { id, directory } = await files.create();
    const destination = path.join(root, "destination");
    const now = new Date(2027, 0, 2, 3, 4, 5);

    await mkdir(destination);
    await mkdir(path.join(directory, "http"));
    await writeFile(path.join(directory, "http", "report.csv"), "a,b");
    await writeFile(path.join(directory, "http-targets.txt"), "internal");

    const saved = await files.save(id, destination, now);

    expect(path.basename(saved)).toBe("net-benchmark-20270102-030405");
    expect(await readdir(saved)).toEqual(["http"]);
    expect(await readFile(path.join(saved, "http", "report.csv"), "utf8")).toBe("a,b");
    await expect(files.save(id, destination, now)).rejects.toThrow("EEXIST");
  });

  it("keeps the last five reports, and none after dispose()", async () => {
    const reports = [];

    for (let i = 0; i < 7; i++) {
      reports.push(await files.create());
    }

    expect(reports.map(({ directory }) => existsSync(directory))).toEqual([false, false, true, true, true, true, true]);
    await expect(files.save(reports[0].id, root)).rejects.toThrow("no longer available");
    files.dispose();
    expect(reports.some(({ directory }) => existsSync(directory))).toBe(false);
  });
});
