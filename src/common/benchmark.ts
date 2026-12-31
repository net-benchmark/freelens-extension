/**
 * What main and renderer exchange over IPC. Everything here is plain data,
 * because IPC sends it as a structured clone.
 */

export const RUN_CHECK_CHANNEL = "run-check";
export const CANCEL_CHECK_CHANNEL = "cancel-check";
export const COMPARE_CERTIFICATE_CHANNEL = "compare-certificate";
export const SAVE_REPORT_CHANNEL = "save-report";

export interface CheckRequest {
  urls: string[];
  /**
   * `quick` is for many routes at once: few requests, no search for old TLS
   * versions. `full` is for the one route the user looks at.
   */
  profile: "quick" | "full";
  /** Pass `--no-verify-ssl`, for a cluster whose certificates are self-signed. */
  skipTlsVerify: boolean;
}

/** The part of the CLI's HTTP export that is shown. `null` means not measured. */
export interface HttpSummary {
  url: string;
  totalRequests: number;
  answeredRequests: number;
  /** The median. The first request opens the connection, so an average describes neither it nor the others. */
  typicalLatencyMs: number | null;
  slowestLatencyMs: number | null;
  typicalTtfbMs: number | null;
  dnsMs: number | null;
  tcpMs: number | null;
  tlsMs: number | null;
  statusCodes: { code: number; count: number }[];
  errors: { message: string; count: number }[];
  /** Names of the recommended security headers no response had. `null` when nothing answered. */
  missingSecurityHeaders: string[] | null;
}

export interface TlsCertificate {
  subject: string;
  issuer: string;
  names: string[];
  selfSigned: boolean;
  /** ISO 8601. */
  notAfter: string;
  daysRemaining: number;
  /** SHA-256, lower case hex without separators. */
  fingerprint: string;
}

export interface TlsVersions {
  accepted: string[];
  refused: string[];
  /** Versions this computer cannot offer. Nothing is known about the server. */
  untested: string[];
}

export interface TlsReport {
  /** `host:port` */
  target: string;
  /** Why there is no measurement, or `null` when the handshake succeeded. */
  error: string | null;
  version: string | null;
  cipher: string | null;
  /** Whether the certificate covers the host. `null` when the CLI could not tell. */
  hostnameMatches: boolean | null;
  certificate: TlsCertificate | null;
  /** `null` for a `quick` check. */
  versions: TlsVersions | null;
}

export interface CheckReport {
  /** Names the report for `SAVE_REPORT_CHANNEL`. */
  id: string;
  /** What a user types to run the same check in a terminal. */
  commands: string[];
  http: HttpSummary[];
  tls: TlsReport[];
  /** The HTTP result is still valid when the TLS check could not run. */
  tlsError: string | null;
}

export interface CompareCertificateRequest {
  url: string;
  /** The public part only, `tls.crt`. The private key never leaves the renderer. */
  certificatePem: string;
}

export interface CertificateComparison {
  matches: boolean;
  served: TlsCertificate;
  expected: { subject: string; notAfter: string; fingerprint: string };
  command: string;
}

/**
 * A failure is a value and not a rejection: Electron rewrites the message of an
 * error a handler throws to "Error invoking remote method ...".
 */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** `host:port` as `net-benchmark ssl check` takes and reports it, or `null` for plain http. */
export function tlsTarget(url: string): string | null {
  const { protocol, hostname, port } = new URL(url);

  return protocol === "https:" ? `${hostname}:${port || "443"}` : null;
}
