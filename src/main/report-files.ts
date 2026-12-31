import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const KEPT_REPORTS = 5;

/** The files the CLI wrote, kept until the user can no longer ask to save them. */
export class ReportFiles {
  private readonly directories = new Map<string, string>();

  async create(): Promise<{ id: string; directory: string }> {
    const id = randomUUID();
    const directory = await mkdtemp(path.join(tmpdir(), "net-benchmark-freelens-"));

    this.directories.set(id, directory);

    for (const old of [...this.directories.keys()].slice(0, -KEPT_REPORTS)) {
      await this.remove(old);
    }

    return { id, directory };
  }

  async remove(id: string): Promise<void> {
    const directory = this.directories.get(id);

    this.directories.delete(id);
    if (directory) {
      await rm(directory, { recursive: true, force: true });
    }
  }

  /** Copies the report into a new folder inside `destination` and returns that folder. */
  async save(id: string, destination: string, now = new Date()): Promise<string> {
    const directory = this.directories.get(id);

    if (!directory) {
      throw new Error("This report is no longer available. Run the check again.");
    }

    const pad = (value: number) => String(value).padStart(2, "0");
    const day = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const target = path.join(destination, `net-benchmark-${day}-${time}`);

    // Fails when the folder exists, so nothing of the user's is overwritten.
    await mkdir(target);

    // Only what the CLI wrote, which is in one directory per command.
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        await cp(path.join(directory, entry.name), path.join(target, entry.name), { recursive: true });
      }
    }

    return target;
  }

  /** Synchronous, because the application may be quitting. */
  dispose(): void {
    for (const directory of this.directories.values()) {
      rmSync(directory, { recursive: true, force: true });
    }
    this.directories.clear();
  }
}
