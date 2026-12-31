import { describe, expect, it } from "vitest";
import { parseTlsReport } from "./parse-tls-report";

// Shortened exports of net-benchmark 0.6.2, with the values it wrote.
const LOCAL = "[SSL:NO_PROTOCOLS_AVAILABLE] [SSL: NO_PROTOCOLS_AVAILABLE] no protocols available (_ssl.c:1011)";
const REFUSED = "[SSL:TLSV1_ALERT_PROTOCOL_VERSION] tlsv1 alert protocol version (_ssl.c:1011)";
const ok = {
  target: "a.test:443",
  status: "ok",
  tls_version: "TLSv1.2",
  cipher_name: "ECDHE-RSA-AES128-GCM-SHA256",
  hostname_match: "mismatch",
  certificate: {
    subject_cn: "other.test",
    issuer_cn: "Test CA",
    san_dns: ["other.test"],
    self_signed: false,
    fingerprints: { cert_sha256: "AB12" },
    lifetime: { not_after: "2027-01-20T12:18:21+00:00", days_remaining: 19 },
  },
};
const parse = (versions: unknown[]) =>
  parseTlsReport(JSON.stringify({ results: [{ ...ok, enumeration: { versions } }] }), ["a.test:443"])[0].versions;

describe("parseTlsReport", () => {
  it("reads the certificate and that it is for another host", () => {
    expect(parseTlsReport(JSON.stringify({ results: [ok] }), ["a.test:443"])).toEqual([
      {
        target: "a.test:443",
        error: null,
        version: "TLSv1.2",
        cipher: "ECDHE-RSA-AES128-GCM-SHA256",
        hostnameMatches: false,
        certificate: {
          subject: "other.test",
          issuer: "Test CA",
          names: ["other.test"],
          selfSigned: false,
          notAfter: "2027-01-20T12:18:21+00:00",
          daysRemaining: 19,
          fingerprint: "ab12",
        },
        versions: null,
      },
    ]);
  });

  it("never reports a version this computer cannot offer as refused by the server", () => {
    expect(
      parse([
        { version: "SSLv3", supported: false, error: LOCAL },
        { version: "TLSv1", supported: null, error: LOCAL },
        { version: "TLSv1.1", supported: false, error: REFUSED },
        { version: "TLSv1.2", supported: true, error: null },
      ]),
    ).toEqual({ accepted: ["TLSv1.2"], refused: ["TLSv1.1"], untested: ["SSLv3", "TLSv1"] });
  });

  it("gives the reason when there was no handshake", () => {
    const results = [{ target: "a.test:443", status: "tcp_refused", error_message: "Connect call failed" }];

    expect(parseTlsReport(JSON.stringify({ results }), ["a.test:443"])[0]).toMatchObject({
      error: "Connect call failed",
      version: null,
      hostnameMatches: null,
      certificate: null,
    });
  });
});
