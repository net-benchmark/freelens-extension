import { asArray, asNumber, asObject, asString, type JsonObject, parseExport } from "./json";

import type { TlsCertificate, TlsReport, TlsVersions } from "../common/benchmark";

function parseCertificate(value: unknown): TlsCertificate | null {
  const certificate = asObject(value);
  const lifetime = asObject(certificate.lifetime);
  const notAfter = asString(lifetime.not_after);
  const daysRemaining = asNumber(lifetime.days_remaining);
  const fingerprint = asString(asObject(certificate.fingerprints).cert_sha256);

  if (notAfter === null || daysRemaining === null || fingerprint === null) {
    return null;
  }

  return {
    subject: asString(certificate.subject_cn) ?? asString(certificate.subject_dn) ?? "-",
    issuer: asString(certificate.issuer_cn) ?? asString(certificate.issuer_dn) ?? "-",
    names: [...asArray(certificate.san_dns), ...asArray(certificate.san_ip)].map(String),
    selfSigned: certificate.self_signed === true,
    notAfter,
    daysRemaining,
    fingerprint: fingerprint.toLowerCase(),
  };
}

/**
 * A version counts as untested when the CLI says so (`supported: null`), and
 * also when its error is NO_PROTOCOLS_AVAILABLE: OpenSSL of this computer
 * refused to offer the version, and nothing was sent to the server. CLI
 * versions up to 0.6.2 write `supported: false` for that, which would read as
 * "the server refuses TLS 1.0" for a server that accepts it.
 */
function parseVersions(value: unknown): TlsVersions | null {
  const versions = asArray(asObject(value).versions).map(asObject);

  if (versions.length === 0) {
    return null;
  }

  const names = (matching: (entry: JsonObject) => boolean) => versions.filter(matching).map((v) => String(v.version));
  const isUntested = (entry: JsonObject) =>
    typeof entry.supported !== "boolean" ||
    (!entry.supported && (asString(entry.error) ?? "").includes("NO_PROTOCOLS_AVAILABLE"));

  return {
    accepted: names((entry) => entry.supported === true),
    refused: names((entry) => entry.supported === false && !isUntested(entry)),
    untested: names(isUntested),
  };
}

/** Reads the JSON export of `net-benchmark ssl check`, one report per target in the order of `targets`. */
export function parseTlsReport(json: string, targets: string[]): TlsReport[] {
  const results = asArray(parseExport(json).results).map(asObject);

  return targets.map((target) => {
    const result = results.find((entry) => entry.target === target);

    if (!result) {
      throw new Error(`The report of net-benchmark has no result for ${target}.`);
    }

    const measured = result.status === "ok";

    return {
      target,
      error: measured ? null : (asString(result.error_message) ?? asString(result.status) ?? "The TLS check failed"),
      version: measured ? asString(result.tls_version) : null,
      cipher: measured ? asString(result.cipher_name) : null,
      hostnameMatches: result.hostname_match === "match" ? true : result.hostname_match === "mismatch" ? false : null,
      certificate: parseCertificate(result.certificate),
      versions: parseVersions(result.enumeration),
    };
  });
}
