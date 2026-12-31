import { computed, observable, observableRef, runInAction } from "mobx";
import { type CheckReport, type CheckRequest, tlsTarget } from "../common/benchmark";
import { cancelCheck, runCheck } from "./check-ipc";
import { expirySeverity, expiryText, httpSeverity, isDeprecatedTls, isUntrusted, type Severity, worst } from "./format";

/** One Ingress of the page: the worst of its routes. */
export interface IngressSummary {
  /** Of everything below, for the order of the table. */
  severity: Severity;
  status: string;
  statusSeverity: Severity;
  latencyMs: number | null;
  tls: string;
  tlsSeverity: Severity;
  daysRemaining: number | null;
  expiry: string;
  expirySeverity: Severity;
}

export function summarize(report: CheckReport, urls: string[]): IngressSummary | undefined {
  const http = report.http.filter(({ url }) => urls.includes(url));

  if (http.length === 0) {
    return undefined;
  }

  const targets = new Set(urls.map(tlsTarget));
  const tls = report.tls.filter(({ target }) => targets.has(target));
  const certificates = tls.flatMap(({ certificate }) => certificate ?? []);
  const wrongHost = tls.some(({ hostnameMatches }) => hostnameMatches === false);
  const failed = tls.some(({ error }) => error !== null) || (tls.length === 0 && urls.some(tlsTarget));
  const versions = [...new Set(tls.flatMap(({ version }) => version ?? []))].sort();
  const latencies = http.flatMap(({ typicalLatencyMs }) => typicalLatencyMs ?? []);
  const codes = [...new Set(http.flatMap(({ statusCodes }) => statusCodes.map(({ code }) => code)))].sort();
  const unanswered = http.filter(({ answeredRequests, totalRequests }) => answeredRequests < totalRequests);
  const daysRemaining = certificates.length ? Math.min(...certificates.map((c) => c.daysRemaining)) : null;
  const statusSeverity = worst(http.map(httpSeverity));
  const tlsSeverity: Severity = wrongHost || failed ? "error" : versions.some(isDeprecatedTls) ? "warning" : "ok";
  const certificateSeverity = daysRemaining === null ? "ok" : expirySeverity(daysRemaining);

  return {
    severity: worst([statusSeverity, tlsSeverity, certificateSeverity]),
    status: [
      ...codes.map(String),
      ...(unanswered.some(isUntrusted) ? ["Not trusted"] : []),
      ...(unanswered.some((summary) => !isUntrusted(summary)) ? ["No answer"] : []),
    ].join(", "),
    statusSeverity,
    latencyMs: latencies.length ? Math.max(...latencies) : null,
    tls: failed ? "Failed" : wrongHost ? "Wrong host" : versions.join(", ") || "None",
    tlsSeverity,
    daysRemaining,
    expiry: daysRemaining === null ? "-" : expiryText(daysRemaining),
    expirySeverity: certificateSeverity,
  };
}

/**
 * The check of the page. It outlives the page, so the result is still there
 * after a look at one Ingress. The host loads the extension once per cluster
 * frame, so each cluster has a check of its own.
 */
export class RouteCheck {
  @observable accessor skipTlsVerify = false;
  @observable accessor error: string | null = null;
  @observableRef accessor report: CheckReport | null = null;
  @observableRef private accessor request: CheckRequest | null = null;

  @computed get running(): boolean {
    return this.request !== null;
  }

  @computed get runningRoutes(): number {
    return this.request?.urls.length ?? 0;
  }

  async run(urls: string[]): Promise<void> {
    if (this.request) {
      return;
    }

    const request: CheckRequest = { urls, profile: "quick", skipTlsVerify: this.skipTlsVerify };

    runInAction(() => {
      this.request = request;
      this.error = null;
      this.report = null;
    });

    const result = await runCheck(request);

    runInAction(() => {
      this.request = null;
      if (result.ok) {
        this.report = result.value;
        this.error = result.value.tlsError && `The TLS check failed: ${result.value.tlsError}`;
      } else {
        this.error = result.error;
      }
    });
  }

  async stop(): Promise<void> {
    if (this.request) {
      await cancelCheck(this.request);
    }
  }
}

export const routeCheck = new RouteCheck();
