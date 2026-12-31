import { Renderer } from "@freelensapp/extensions";
import { observer } from "mobx-react";
import { ReportActions } from "../details/report-actions";
import severities from "../details/severity.module.scss";
import { milliseconds, SEVERITY_RANK } from "../format";
import { ingressUrls } from "../ingress-urls";
import { type IngressSummary, routeCheck, summarize } from "../route-check";
import styles from "./routes-page.module.scss";

type Ingress = Renderer.K8sApi.Ingress;
type IngressApi = Renderer.K8sApi.IngressApi;

const {
  Component: { Button, Checkbox, KubeObjectListLayout, LinkToNamespace, WithTooltip },
  K8sApi: { ingressStore },
} = Renderer;

function summaryOf(ingress: Ingress): IngressSummary | undefined {
  return routeCheck.report ? summarize(routeCheck.report, ingressUrls(ingress).urls) : undefined;
}

/** What was not measured goes last. */
const LAST = Number.POSITIVE_INFINITY;

const sortingCallbacks = {
  name: (ingress: Ingress) => ingress.getName(),
  namespace: (ingress: Ingress) => ingress.getNs(),
  routes: (ingress: Ingress) => ingressUrls(ingress).urls.length,
  // The worst first when sorted ascending, as for the expiry.
  status: (ingress: Ingress) => {
    const summary = summaryOf(ingress);
    return summary ? -SEVERITY_RANK[summary.severity] : LAST;
  },
  latency: (ingress: Ingress) => summaryOf(ingress)?.latencyMs ?? LAST,
  tls: (ingress: Ingress) => summaryOf(ingress)?.tls ?? "",
  expiry: (ingress: Ingress) => summaryOf(ingress)?.daysRemaining ?? LAST,
};

const renderTableHeader: { title: string; sortBy: keyof typeof sortingCallbacks; id: string; className?: string }[] = [
  { title: "Name", sortBy: "name", id: "name" },
  { title: "Namespace", sortBy: "namespace", id: "namespace" },
  { title: "Routes", sortBy: "routes", id: "routes", className: styles.small },
  { title: "Status", sortBy: "status", id: "status" },
  { title: "Typical latency", sortBy: "latency", id: "latency" },
  { title: "TLS", sortBy: "tls", id: "tls" },
  { title: "Expires in", sortBy: "expiry", id: "expiry" },
];

const Toolbar = observer(() => {
  const urls = [...new Set(ingressStore.contextItems.flatMap((ingress) => ingressUrls(ingress).urls))];
  const { running, error, report } = routeCheck;

  return (
    <div className={styles.toolbar} data-testid="net-benchmark-toolbar">
      <div className={styles.buttons}>
        <Button
          primary
          label={running ? `Checking ${routeCheck.runningRoutes} routes…` : `Check all routes (${urls.length})`}
          disabled={running || urls.length === 0}
          onClick={() => routeCheck.run(urls)}
        />
        {running && <Button plain label="Stop" onClick={() => routeCheck.stop()} />}
        <Checkbox
          label="Accept certificates this computer does not trust"
          value={routeCheck.skipTlsVerify}
          disabled={running}
          onChange={(value) => {
            routeCheck.skipTlsVerify = value;
          }}
        />
      </div>
      <p className={styles.note}>
        Sends 3 GET requests to each route of the selected namespaces, one after the other, from this computer. Click an
        Ingress for its details.
      </p>
      {error && (
        <p className={severities.error} role="alert">
          {error}
        </p>
      )}
      {report && <ReportActions key={report.id} report={report} />}
    </div>
  );
});

const Cell = ({ severity, children }: { severity: IngressSummary["severity"]; children: string }) => (
  <span className={severities[severity]}>{children}</span>
);

export const RoutesPage = observer(() => {
  // Read here, so that the table renders again when a check ends.
  const { report } = routeCheck;

  return (
    <div className={styles.page}>
      <Toolbar />
      <KubeObjectListLayout<Ingress, IngressApi>
        // The table keeps the order of its items while only their values change.
        key={report?.id ?? "none"}
        tableId="netBenchmarkRoutes"
        className={styles.list}
        store={ingressStore}
        isSelectable={false}
        sortingCallbacks={sortingCallbacks}
        tableProps={{ sortByDefault: { sortBy: "expiry", orderBy: "asc" } }}
        searchFilters={[
          (ingress: Ingress) => ingress.getSearchFields(),
          (ingress: Ingress) => ingressUrls(ingress).urls,
        ]}
        renderHeaderTitle="Ingresses"
        renderTableHeader={renderTableHeader}
        renderTableContents={(ingress: Ingress) => {
          const summary = summaryOf(ingress);

          return [
            <WithTooltip>{ingress.getName()}</WithTooltip>,
            <LinkToNamespace namespace={ingress.getNs()} />,
            ingressUrls(ingress).urls.length,
            summary ? <Cell severity={summary.statusSeverity}>{summary.status}</Cell> : "-",
            milliseconds(summary?.latencyMs ?? null),
            summary ? <Cell severity={summary.tlsSeverity}>{summary.tls}</Cell> : "-",
            summary ? <Cell severity={summary.expirySeverity}>{summary.expiry}</Cell> : "-",
          ];
        }}
      />
    </div>
  );
});
