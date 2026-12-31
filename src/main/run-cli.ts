import { execFile } from "node:child_process";

export const CANCELLED = "The check was stopped.";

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
    NO_BANNER: "1",
  };

  for (const name of PASSED_VARIABLES) {
    if (process.env[name] !== undefined) {
      env[name] = process.env[name];
    }
  }

  return env;
}

export interface RunCliOptions {
  cwd: string;
  timeoutMs: number;
  signal: AbortSignal;
}

/** Runs one command of the CLI. Rejects with a message for the user. */
export function runCli(cli: string, args: string[], { cwd, timeoutMs, signal }: RunCliOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      cli,
      args,
      { cwd, env: childEnvironment(), timeout: timeoutMs, killSignal: "SIGKILL", signal, windowsHide: true },
      (error, stdout, stderr) => {
        if (!error) {
          resolve();
        } else if (signal.aborted) {
          reject(new Error(CANCELLED));
        } else if (error.killed) {
          reject(new Error(`net-benchmark did not finish within ${timeoutMs / 1000} seconds and was stopped.`));
        } else {
          // A usage error goes to stderr, a failed run to stdout.
          const lastLine = [stderr, stdout]
            .map((output) => output.trim().split("\n").at(-1)?.trim())
            .find((line) => line !== undefined && line !== "");

          reject(new Error(`net-benchmark failed (${String(error.code)}): ${lastLine ?? error.message}`));
        }
      },
    );
  });
}
