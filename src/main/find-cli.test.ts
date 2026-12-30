import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findCli } from "./find-cli";

let home: string;

async function install(directory: string, mode = 0o755): Promise<string> {
  const file = path.join(home, directory, "net-benchmark");

  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, "#!/bin/sh\n");
  await chmod(file, mode);

  return file;
}

beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), "find-cli-"));
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

describe("findCli", () => {
  it("prefers the configured path, with ~ for the home directory", async () => {
    const venv = await install("venv/bin");
    await install(".local/bin");

    expect(await findCli({ configuredPath: " ~/venv/bin/net-benchmark ", searchPath: "", home })).toBe(venv);
  });

  it("does not fall back when the configured path is wrong", async () => {
    await install(".local/bin");

    await expect(findCli({ configuredPath: "/nowhere/net-benchmark", searchPath: "", home })).rejects.toThrow(
      "not an executable file: /nowhere/net-benchmark",
    );
  });

  it("finds a pipx installation that is not on PATH, as when started from Finder", async () => {
    const pipx = await install(".local/bin");

    expect(await findCli({ configuredPath: "", searchPath: "/usr/bin:/bin", home })).toBe(pipx);
  });

  it("takes PATH first and skips a file that is not executable", async () => {
    await install("a", 0o644);
    const second = await install("b");
    await install(".local/bin");
    const searchPath = [path.join(home, "a"), "relative", path.join(home, "b")].join(path.delimiter);

    expect(await findCli({ configuredPath: "", searchPath, home })).toBe(second);
  });
});
