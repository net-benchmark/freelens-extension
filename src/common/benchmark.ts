/**
 * What main and renderer exchange over IPC. Everything here is plain data,
 * because IPC sends it as a structured clone.
 */

export const RUN_BENCHMARK_CHANNEL = "run-http-benchmark";

export interface BenchmarkRequest {
  url: string;
  /** Pass `--no-verify-ssl`, for a cluster whose certificates are self-signed. */
  skipTlsVerify: boolean;
}

/** The part of the CLI's JSON export the panel shows. `null` means not measured. */
export interface BenchmarkSummary {
  url: string;
  totalRequests: number;
  respondedRequests: number;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  avgTtfbMs: number | null;
  avgDnsMs: number | null;
  avgTcpMs: number | null;
  avgTlsMs: number | null;
  http2Rate: number | null;
  certExpiryDays: number | null;
  statusCodes: { code: number; count: number }[];
  errors: { message: string; count: number }[];
}

/**
 * A failure is a value and not a rejection: Electron rewrites the message of an
 * error a handler throws to "Error invoking remote method ...".
 */
export type BenchmarkResult = { ok: true; summary: BenchmarkSummary } | { ok: false; error: string };
