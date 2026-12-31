import { asArray, asNumber, asObject, asString, type JsonObject, parseExport } from "./json";

import type { HttpSummary } from "../common/benchmark";

const SECURITY_HEADERS: Record<string, string> = {
  "strict-transport-security": "Strict-Transport-Security",
  "content-security-policy": "Content-Security-Policy",
  "x-frame-options": "X-Frame-Options",
  "x-content-type-options": "X-Content-Type-Options",
  "referrer-policy": "Referrer-Policy",
  "permissions-policy": "Permissions-Policy",
};

function countBy<K>(values: K[]): Map<K, number> {
  const counts = new Map<K, number>();

  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return counts;
}

function missingSecurityHeaders(url: string, answered: JsonObject[]): string[] | null {
  if (answered.length === 0) {
    return null;
  }

  return (
    Object.entries(SECURITY_HEADERS)
      .filter(([name]) => answered.every((result) => !asString(asObject(result.security_headers)[name])))
      // Browsers ignore this header on plain http, so it is not missing there.
      .filter(([name]) => name !== "strict-transport-security" || url.startsWith("https:"))
      .map(([, label]) => label)
  );
}

/**
 * Reads the JSON export of `net-benchmark http benchmark`, one summary per URL
 * in the order of `urls`.
 *
 * The CLI writes 0 for a phase it has no measurement of, such as the TTFB of a
 * target that never answered or the DNS time when nothing was resolved. Shown
 * as "0 ms" that reads as very fast, so it becomes `null` here.
 */
export function parseHttpReport(json: string, urls: string[]): HttpSummary[] {
  const report = parseExport(json);
  const stats = new Map(asArray(report.target_stats).map((entry) => [asObject(entry).target, asObject(entry)]));
  const ttfb = new Map(asArray(report.ttfb_statistics).map((entry) => [asObject(entry).target, asObject(entry)]));
  const results = asArray(report.raw_results).map(asObject);

  return urls.map((url) => {
    const target = stats.get(url) ?? {};
    const totalRequests = asNumber(target.total_requests);
    const answeredRequests = asNumber(target.responded_requests);

    if (totalRequests === null || answeredRequests === null) {
      throw new Error(`The report of net-benchmark has no result for ${url}. Version 0.6.3 or newer is needed.`);
    }

    const own = results.filter((result) => result.target === url);
    const answered = own.filter((result) => asNumber(result.http_status_code) !== null);
    const hasAnswer = answeredRequests > 0;
    const connected = (asNumber(target.connections_measured) ?? 0) > 0;
    const resolved = (asNumber(target.dns_lookups_measured) ?? 0) > 0;

    return {
      url,
      totalRequests,
      answeredRequests,
      typicalLatencyMs: hasAnswer ? asNumber(target.median_latency) : null,
      slowestLatencyMs: hasAnswer ? asNumber(target.max_latency) : null,
      typicalTtfbMs: hasAnswer ? asNumber(ttfb.get(url)?.median_ttfb_ms) : null,
      dnsMs: resolved ? asNumber(target.avg_dns_ms) : null,
      tcpMs: connected ? asNumber(target.avg_tcp_ms) : null,
      tlsMs: connected && url.startsWith("https:") ? asNumber(target.avg_tls_ms) : null,
      statusCodes: [...countBy(answered.map((result) => Number(result.http_status_code)))]
        .map(([code, count]) => ({ code, count }))
        .sort((a, b) => a.code - b.code),
      errors: [
        ...countBy(
          own
            .filter((result) => asNumber(result.http_status_code) === null)
            .map((result) => asString(result.error_message) ?? asString(result.status) ?? "No answer"),
        ),
      ].map(([message, count]) => ({ message, count })),
      missingSecurityHeaders: missingSecurityHeaders(url, answered),
    };
  });
}
