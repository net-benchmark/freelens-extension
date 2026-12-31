import { Renderer } from "@freelensapp/extensions";
import { expirySeverity, expiryText, isDeprecatedTls, isUntrusted, milliseconds, statusSeverity } from "../format";
import { ReportActions } from "./report-actions";
import styles from "./severity.module.scss";

import type { CheckReport, HttpSummary, TlsReport } from "../../common/benchmark";

const {
  Component: { DrawerItem },
} = Renderer;

const HttpItems = ({ summary }: { summary: HttpSummary }) => (
  <>
    <DrawerItem name="Answered">
      <span className={summary.answeredRequests < summary.totalRequests ? styles.error : styles.ok}>
        {summary.answeredRequests} of {summary.totalRequests} requests
      </span>
    </DrawerItem>
    {summary.errors.map(({ message, count }) => (
      <p key={message} className={styles.error} role="alert">
        {message} ({count})
      </p>
    ))}
    {isUntrusted(summary) && (
      <p>
        This computer does not trust the certificate, as with a self-signed one. To check the route anyway, accept such
        certificates above and run the check again.
      </p>
    )}
    {summary.statusCodes.length > 0 && (
      <DrawerItem name="Status codes">
        {summary.statusCodes.map(({ code, count }, index) => (
          <span key={code} className={styles[statusSeverity(code)]}>
            {index > 0 && ", "}
            {code} ({count})
          </span>
        ))}
      </DrawerItem>
    )}
    <DrawerItem name="Latency, typical">{milliseconds(summary.typicalLatencyMs)}</DrawerItem>
    <DrawerItem name="Latency, slowest">{milliseconds(summary.slowestLatencyMs)}</DrawerItem>
    <DrawerItem name="Time to first byte">{milliseconds(summary.typicalTtfbMs)}</DrawerItem>
    <DrawerItem name="To connect">
      DNS {milliseconds(summary.dnsMs)}, TCP {milliseconds(summary.tcpMs)}, TLS {milliseconds(summary.tlsMs)}
    </DrawerItem>
    {summary.missingSecurityHeaders && (
      <DrawerItem name="Missing security headers">
        {summary.missingSecurityHeaders.length ? summary.missingSecurityHeaders.join(", ") : "None"}
      </DrawerItem>
    )}
  </>
);

const OldVersions = ({ label, versions, className }: { label: string; versions: string[]; className?: string }) => {
  const old = versions.filter(isDeprecatedTls);

  return old.length > 0 ? (
    <div className={className}>
      {label}: {old.join(", ")}
    </div>
  ) : null;
};

const TlsItems = ({ report }: { report: TlsReport }) => {
  if (report.error !== null) {
    return (
      <p className={styles.error} role="alert">
        TLS: {report.error}
      </p>
    );
  }

  const { certificate, versions } = report;

  return (
    <>
      <DrawerItem name="TLS">
        {report.version ?? "-"}, {report.cipher ?? "-"}
      </DrawerItem>
      {versions && (
        <DrawerItem name="Old TLS versions">
          <OldVersions label="Accepted" versions={versions.accepted} className={styles.error} />
          <OldVersions label="Refused" versions={versions.refused} />
          <OldVersions label="Not tested, this computer cannot offer them" versions={versions.untested} />
        </DrawerItem>
      )}
      {certificate && (
        <>
          <DrawerItem name="Certificate">
            <span className={report.hostnameMatches === false ? styles.error : styles.ok}>
              {report.hostnameMatches === false && "Not valid for this host. It is for "}
              {certificate.names.join(", ") || certificate.subject}
            </span>
          </DrawerItem>
          <DrawerItem name="Issued by">
            {certificate.selfSigned ? `${certificate.issuer} (self-signed)` : certificate.issuer}
          </DrawerItem>
          <DrawerItem name="Expires in">
            <span className={styles[expirySeverity(certificate.daysRemaining)]}>
              {expiryText(certificate.daysRemaining)} ({certificate.notAfter.slice(0, 10)})
            </span>
          </DrawerItem>
        </>
      )}
    </>
  );
};

export const CheckReportView = ({ report }: { report: CheckReport }) => (
  <div data-testid="net-benchmark-result">
    {report.http.map((summary) => (
      <HttpItems key={summary.url} summary={summary} />
    ))}
    {report.tls.map((tls) => (
      <TlsItems key={tls.target} report={tls} />
    ))}
    {report.tlsError && (
      <p className={styles.error} role="alert">
        The TLS check failed: {report.tlsError}
      </p>
    )}
    <ReportActions report={report} />
  </div>
);
