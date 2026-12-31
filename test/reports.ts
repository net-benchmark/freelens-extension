import type { CheckReport, HttpSummary, TlsReport } from "../src/common/benchmark";

export const httpSummary = (url: string, values: Partial<HttpSummary> = {}): HttpSummary => ({
  url,
  totalRequests: 3,
  answeredRequests: 3,
  typicalLatencyMs: 2,
  slowestLatencyMs: 20,
  typicalTtfbMs: 1,
  dnsMs: null,
  tcpMs: null,
  tlsMs: null,
  statusCodes: [{ code: 200, count: 3 }],
  errors: [],
  missingSecurityHeaders: [],
  ...values,
});

export const noAnswer = (url: string, message: string) =>
  httpSummary(url, {
    answeredRequests: 0,
    typicalLatencyMs: null,
    slowestLatencyMs: null,
    typicalTtfbMs: null,
    statusCodes: [],
    errors: [{ message, count: 3 }],
    missingSecurityHeaders: null,
  });

export const tlsReport = (target: string, daysRemaining: number, values: Partial<TlsReport> = {}): TlsReport => ({
  target,
  error: null,
  version: "TLSv1.3",
  cipher: "TLS_AES_256_GCM_SHA384",
  hostnameMatches: true,
  certificate: {
    subject: "a.test",
    issuer: "Test CA",
    names: ["a.test"],
    selfSigned: false,
    notAfter: "2027-03-31T00:00:00+00:00",
    daysRemaining,
    fingerprint: "ab",
  },
  versions: null,
  ...values,
});

export const checkReport = (values: Partial<CheckReport>): CheckReport => ({
  id: "1",
  commands: ["net-benchmark http benchmark"],
  http: [],
  tls: [],
  tlsError: null,
  ...values,
});
