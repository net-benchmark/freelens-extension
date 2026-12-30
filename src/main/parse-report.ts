import type { BenchmarkSummary } from "../common/benchmark";

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as JsonObject) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Reads the JSON export of `net-benchmark http benchmark` for one target.
 *
 * The CLI writes 0 for a phase it has no measurement of, such as the TTFB of a
 * target that never answered or the DNS time when nothing was resolved. Shown
 * as "0 ms" that reads as very fast, so it becomes `null` here.
 */
export function parseReport(json: string, url: string): BenchmarkSummary {
  const report = asObject(JSON.parse(json));
  const target = asObject(asArray(report.target_stats)[0]);
  const totalRequests = asNumber(target.total_requests);
  const respondedRequests = asNumber(target.responded_requests);

  if (totalRequests === null || respondedRequests === null) {
    throw new Error("The report of net-benchmark has no result for the target. Version 0.6.1 or newer is needed.");
  }

  const responded = respondedRequests > 0;
  const connected = (asNumber(target.connections_measured) ?? 0) > 0;
  const resolved = (asNumber(target.dns_lookups_measured) ?? 0) > 0;

  return {
    url,
    totalRequests,
    respondedRequests,
    avgLatencyMs: responded ? asNumber(target.avg_latency) : null,
    p95LatencyMs: responded ? asNumber(target.p95_latency) : null,
    avgTtfbMs: responded ? asNumber(target.avg_ttfb_ms) : null,
    avgDnsMs: resolved ? asNumber(target.avg_dns_ms) : null,
    avgTcpMs: connected ? asNumber(target.avg_tcp_ms) : null,
    avgTlsMs: connected && url.startsWith("https:") ? asNumber(target.avg_tls_ms) : null,
    http2Rate: responded ? asNumber(target.http2_rate) : null,
    certExpiryDays: asNumber(target.cert_expiry_days_min),
    statusCodes: asArray(report.status_code_distribution).flatMap((entry) => {
      const { status_code, count } = asObject(entry);
      const code = asNumber(status_code);
      return code === null ? [] : [{ code, count: asNumber(count) ?? 0 }];
    }),
    errors: Object.entries(asObject(report.error_stats)).map(([message, count]) => ({
      message,
      count: asNumber(count) ?? 0,
    })),
  };
}
