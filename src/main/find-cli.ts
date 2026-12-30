import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

/**
 * Where pipx, pip --user and Homebrew put executables. An application started
 * from Finder or a desktop launcher does not get the PATH of the user's shell,
 * so PATH alone misses an installation that works in a terminal.
 */
function wellKnownDirectories(home: string): string[] {
  return process.platform === "win32"
    ? [path.join(home, ".local", "bin")]
    : [path.join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", "/home/linuxbrew/.linuxbrew/bin"];
}

async function isExecutableFile(file: string): Promise<boolean> {
  try {
    await access(file, constants.X_OK);
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

export interface FindCliOptions {
  configuredPath: string;
  searchPath?: string;
  home?: string;
}

/** Throws with a message for the user when there is no executable to run. */
export async function findCli({
  configuredPath,
  searchPath = process.env.PATH ?? "",
  home = homedir(),
}: FindCliOptions): Promise<string> {
  const configured = configuredPath.trim().replace(/^~(?=$|[\\/])/, home);

  if (configured) {
    if (path.isAbsolute(configured) && (await isExecutableFile(configured))) {
      return configured;
    }
    throw new Error(`The net-benchmark path in the preferences is not an executable file: ${configured}`);
  }

  const name = process.platform === "win32" ? "net-benchmark.exe" : "net-benchmark";
  // A relative entry of PATH would resolve against an unspecified directory.
  const directories = [...searchPath.split(path.delimiter), ...wellKnownDirectories(home)].filter(path.isAbsolute);

  for (const directory of directories) {
    const candidate = path.join(directory, name);

    if (await isExecutableFile(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    "net-benchmark was not found. Install it with `pipx install net-benchmark`, or set its full path in Preferences.",
  );
}
