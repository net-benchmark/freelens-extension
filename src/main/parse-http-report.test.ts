import { describe, expect, it } from "vitest";
import { parseHttpReport } from "./parse-http-report";

// Shortened exports of net-benchmark 0.6.2, with the values it wrote.
const stats = {
  target: "https://a.test/",
  total_requests: 3,
  responded_requests: 3,
  median_latency: 2.05,
  max_latency: 23.31,
  avg_latency: 4.13,
  connections_measured: 1,
  avg_dns_ms: 1.05,
  dns_lookups_measured: 1,
  avg_tcp_ms: 0.41,
  avg_tls_ms: 2.07,
};
const raw = (target: string, code: number | null, extra = {}) => ({
  target,
  http_status_code: code,
  error_message: null,
  security_headers: { "strict-transport-security": null, "x-frame-options": "DENY" },
  ...extra,
});
const silent = {
  target: "http://b.test/",
  total_requests: 2,
  responded_requests: 0,
  median_latency: null,
  max_latency: null,
  connections_measured: 0,
  avg_dns_ms: 0,
  dns_lookups_measured: 0,
  avg_tcp_ms: 0,
  avg_tls_ms: 0,
};
const report = JSON.stringify({
  target_stats: [silent, stats],
  ttfb_statistics: [
    { target: "http://b.test/", median_ttfb_ms: 0 },
    { target: "https://a.test/", median_ttfb_ms: 1.7 },
  ],
  raw_results: [
    raw("https://a.test/", 503),
    raw("https://a.test/", 200),
    raw("https://a.test/", 200),
    raw("http://b.test/", null, { error_message: "All connection attempts failed" }),
    raw("http://b.test/", null, { error_message: "All connection attempts failed" }),
  ],
});

describe("parseHttpReport", () => {
  it("reads each URL in the order asked for, with its own status codes", () => {
    const [a, b] = parseHttpReport(report, ["https://a.test/", "http://b.test/"]);

    expect(a).toMatchObject({
      url: "https://a.test/",
      typicalLatencyMs: 2.05,
      slowestLatencyMs: 23.31,
      typicalTtfbMs: 1.7,
      tlsMs: 2.07,
      statusCodes: [
        { code: 200, count: 2 },
        { code: 503, count: 1 },
      ],
      errors: [],
    });
    expect(a.missingSecurityHeaders).toContain("Strict-Transport-Security");
    expect(a.missingSecurityHeaders).not.toContain("X-Frame-Options");
    expect(b.url).toBe("http://b.test/");
  });

  it("turns the zeros of a target that never answered into null", () => {
    const [b] = parseHttpReport(report, ["http://b.test/"]);

    expect(b).toMatchObject({ typicalLatencyMs: null, typicalTtfbMs: null, dnsMs: null, tcpMs: null, tlsMs: null });
    expect(b.missingSecurityHeaders).toBeNull();
    expect(b.errors).toEqual([{ message: "All connection attempts failed", count: 2 }]);
  });

  it("does not ask for Strict-Transport-Security on plain http, where browsers ignore it", () => {
    const http = report.replaceAll("https://a.test/", "http://a.test/");

    expect(parseHttpReport(http, ["http://a.test/"])[0].missingSecurityHeaders).not.toContain(
      "Strict-Transport-Security",
    );
  });

  it("asks for a newer CLI when the report holds a NaN, as 0.6.2 writes it", () => {
    expect(() => parseHttpReport('{"overall": {"overall_avg_latency": NaN}}', ["http://a.test/"])).toThrow(
      "Version 0.6.3 or newer is needed",
    );
  });

  it("rejects a report without the URL", () => {
    expect(() => parseHttpReport("{}", ["http://a.test/"])).toThrow("no result for http://a.test/");
  });
});
