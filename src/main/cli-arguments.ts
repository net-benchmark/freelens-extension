import type { CheckRequest } from "../common/benchmark";

export const HTTP_PROFILES = {
  // Three requests are enough for a median that ignores the slow first one.
  quick: { iterations: 3, timeoutS: 3 },
  full: { iterations: 10, timeoutS: 5 },
} as const;

/** What the commands for the user name as output directory. */
const USER_OUTPUT_DIRECTORY = "net-benchmark-results";

function outputArguments(directory: string): string[] {
  // The default formats include pdf, which needs an optional dependency.
  return ["--formats", "csv,excel", "--json", "--output", directory];
}

export function httpArguments(
  targets: string,
  outputDirectory: string,
  { profile, skipTlsVerify }: Pick<CheckRequest, "profile" | "skipTlsVerify">,
): string[] {
  const { iterations, timeoutS } = HTTP_PROFILES[profile];

  return [
    "http",
    "benchmark",
    "--targets",
    targets,
    "--iterations",
    String(iterations),
    // One request at a time. By default the CLI sends all iterations at once,
    // and the latency then includes the time they wait for each other.
    "--max-concurrent",
    "1",
    // A retry would hide the failure the user is looking for.
    "--retries",
    "0",
    "--timeout",
    String(timeoutS),
    ...(skipTlsVerify ? ["--no-verify-ssl"] : []),
    ...outputArguments(outputDirectory),
  ];
}

export function tlsArguments(
  targets: string,
  outputDirectory: string,
  { profile, expectedFingerprint }: { profile: CheckRequest["profile"]; expectedFingerprint?: string },
): string[] {
  return [
    "ssl",
    "check",
    "--targets",
    targets,
    "--connect-timeout",
    "5",
    "--handshake-timeout",
    "5",
    "--retries",
    "0",
    // Without the ciphers, which are another 50 to 70 handshakes per target.
    ...(profile === "full" ? ["--enumerate-protocol", "--no-enumerate-ciphers"] : []),
    ...(expectedFingerprint ? ["--expected-fingerprint", expectedFingerprint] : []),
    ...outputArguments(outputDirectory),
  ];
}

/**
 * The targets as one argument. The CLI splits it at each comma, so a comma in
 * a URL is escaped.
 */
export function inlineTargets(targets: string[]): string {
  return targets.map((target) => target.replaceAll(",", "%2C")).join(",");
}

/**
 * Quotes for sh, zsh and PowerShell, which all take single quotes literally.
 * The arguments hold URLs, numbers and flags; a single quote can only come from
 * a URL, where it can be escaped.
 */
function quote(argument: string): string {
  return /^[\w./:=%-]+$/.test(argument) ? argument : `'${argument.replaceAll("'", "%27")}'`;
}

export function userCommand(createArguments: (outputDirectory: string) => string[]): string {
  return ["net-benchmark", ...createArguments(USER_OUTPUT_DIRECTORY)].map(quote).join(" ");
}
