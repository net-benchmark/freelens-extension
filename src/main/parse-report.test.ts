import { describe, expect, it } from "vitest";
import { parseReport } from "./parse-report";

// Shortened exports of net-benchmark 0.6.2, with the values it wrote.
const answered = {
  target_stats: [
    {
      total_requests: 10,
      responded_requests: 10,
      avg_latency: 3.75,
      p95_latency: 13.59,
      avg_ttfb_ms: 3.46,
      connections_measured: 10,
      avg_dns_ms: 1.05,
      dns_lookups_measured: 1,
      avg_tcp_ms: 0.41,
      avg_tls_ms: 0.0,
      http2_rate: 0.0,
      cert_expiry_days_min: null,
    },
  ],
  status_code_distribution: [{ status_code: 200, count: 10, pct: 100.0 }],
  error_stats: {},
};

const refused = {
  target_stats: [
    {
      total_requests: 2,
      responded_requests: 0,
      avg_latency: null,
      p95_latency: null,
      avg_ttfb_ms: 0.0,
      connections_measured: 0,
      avg_dns_ms: 0.0,
      dns_lookups_measured: 0,
      avg_tcp_ms: 0.0,
      avg_tls_ms: 0.0,
      http2_rate: 0.0,
      cert_expiry_days_min: null,
    },
  ],
  status_code_distribution: [],
  error_stats: { "All connection attempts failed": 2 },
};

describe("parseReport", () => {
  it("reads a target that answered, without a TLS time for plain http", () => {
    expect(parseReport(JSON.stringify(answered), "http://a.test/")).toEqual({
      url: "http://a.test/",
      totalRequests: 10,
      respondedRequests: 10,
      avgLatencyMs: 3.75,
      p95LatencyMs: 13.59,
      avgTtfbMs: 3.46,
      avgDnsMs: 1.05,
      avgTcpMs: 0.41,
      avgTlsMs: null,
      http2Rate: 0,
      certExpiryDays: null,
      statusCodes: [{ code: 200, count: 10 }],
      errors: [],
    });
  });

  it("turns the zeros of a target that never answered into null", () => {
    const summary = parseReport(JSON.stringify(refused), "http://a.test/");

    expect(summary).toMatchObject({ avgLatencyMs: null, avgTtfbMs: null, avgDnsMs: null, avgTcpMs: null });
    expect(summary.errors).toEqual([{ message: "All connection attempts failed", count: 2 }]);
  });

  it("rejects a report without the target", () => {
    expect(() => parseReport("{}", "http://a.test/")).toThrow("no result for the target");
  });
});
