import type { HttpSummary } from "../common/benchmark";

export type Severity = "ok" | "warning" | "error";

export function milliseconds(value: number | null): string {
  return value === null ? "-" : `${value.toFixed(value < 10 ? 1 : 0)} ms`;
}

/** A 4xx can be right, such as a 401 of an API that wants a login, so it is no error. */
export function statusSeverity(code: number): Severity {
  return code >= 500 ? "error" : code >= 400 ? "warning" : "ok";
}

export function httpSeverity({ statusCodes, answeredRequests, totalRequests }: HttpSummary): Severity {
  const severities = statusCodes.map(({ code }) => statusSeverity(code));

  if (answeredRequests < totalRequests || severities.includes("error")) {
    return "error";
  }

  return severities.includes("warning") ? "warning" : "ok";
}

const EXPIRY_WARNING_DAYS = 30;
const EXPIRY_ERROR_DAYS = 7;

export function expirySeverity(daysRemaining: number): Severity {
  return daysRemaining < EXPIRY_ERROR_DAYS ? "error" : daysRemaining < EXPIRY_WARNING_DAYS ? "warning" : "ok";
}

export function expiryText(daysRemaining: number): string {
  return daysRemaining < 0 ? "Expired" : `${daysRemaining} ${daysRemaining === 1 ? "day" : "days"}`;
}

const DEPRECATED_TLS = new Set(["SSLv2", "SSLv3", "TLSv1", "TLSv1.0", "TLSv1.1"]);

export function isDeprecatedTls(version: string): boolean {
  return DEPRECATED_TLS.has(version);
}

/** The server is there, and this computer refused its certificate: not the same as no answer. */
export function isUntrusted({ errors }: HttpSummary): boolean {
  return errors.some(({ message }) => message.includes("CERTIFICATE_VERIFY_FAILED"));
}

export const SEVERITY_RANK: Record<Severity, number> = { ok: 0, warning: 1, error: 2 };

export function worst(severities: Severity[]): Severity {
  return severities.reduce((a, b) => (SEVERITY_RANK[b] > SEVERITY_RANK[a] ? b : a), "ok");
}
