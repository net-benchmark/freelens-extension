import { Renderer } from "@freelensapp/extensions";
import { useState } from "react";
import { cancelCheck, runCheck } from "../check-ipc";
import { ingressUrls, tlsSecretName } from "../ingress-urls";
import { CertificateComparison } from "./certificate-comparison";
import { CheckReportView } from "./check-report";
import styles from "./ingress-benchmark.module.scss";
import severities from "./severity.module.scss";

import type { CheckReport, CheckRequest, Result } from "../../common/benchmark";

const {
  Component: { Button, Checkbox, DrawerTitle, Select },
} = Renderer;

export type IngressBenchmarkProps = Renderer.Component.KubeObjectDetailsProps<Renderer.K8sApi.Ingress>;

// The key gives each Ingress a state of its own: the host keeps the panel
// mounted when the user goes from one Ingress to the next, and the result of
// the first would otherwise stay on the second.
export const IngressBenchmark = ({ object }: IngressBenchmarkProps) => (
  <IngressBenchmarkPanel key={object.getId()} object={object} />
);

const IngressBenchmarkPanel = ({ object }: IngressBenchmarkProps) => {
  const { urls, skipped } = ingressUrls(object);
  const [selected, setSelected] = useState<string>();
  const [skipTlsVerify, setSkipTlsVerify] = useState(false);
  const [running, setRunning] = useState<CheckRequest>();
  const [result, setResult] = useState<Result<CheckReport>>();

  // The Ingress can lose the selected route while the panel is open.
  const url = selected !== undefined && urls.includes(selected) ? selected : urls[0];

  if (url === undefined) {
    return (
      <div className={styles.panel} data-testid="net-benchmark-panel">
        <DrawerTitle>net-benchmark</DrawerTitle>
        <p>This Ingress has no route with a fixed host and path to check.</p>
      </div>
    );
  }

  const secretName = url.startsWith("https:") ? tlsSecretName(object.spec.tls, url) : undefined;

  const run = async () => {
    const request: CheckRequest = { urls: [url], profile: "full", skipTlsVerify };

    setRunning(request);
    setResult(undefined);
    setResult(await runCheck(request));
    setRunning(undefined);
  };

  return (
    <div className={styles.panel} data-testid="net-benchmark-panel">
      <DrawerTitle>net-benchmark</DrawerTitle>
      <Select
        id="net-benchmark-url"
        themeName="lens"
        options={urls.map((value) => ({ value, label: value }))}
        value={url}
        isDisabled={running !== undefined}
        onChange={(option) => {
          setSelected(option?.value);
          setResult(undefined);
        }}
      />
      {url.startsWith("https:") && (
        <Checkbox
          label="Accept certificates this computer does not trust"
          value={skipTlsVerify}
          disabled={running !== undefined}
          onChange={setSkipTlsVerify}
        />
      )}
      <div className={styles.buttons}>
        <Button
          primary
          label={running ? "Checking…" : "Check this route"}
          disabled={running !== undefined}
          onClick={run}
        />
        {running && <Button plain label="Stop" onClick={() => cancelCheck(running)} />}
      </div>
      <p className={styles.note}>
        Sends 10 GET requests, one after the other, from this computer and not from inside the cluster.
        {skipped > 0 && ` Routes left out because of a wildcard host or a pattern as path: ${skipped}.`}
      </p>
      {result && !result.ok && (
        <p className={severities.error} role="alert">
          {result.error}
        </p>
      )}
      {result?.ok && <CheckReportView report={result.value} />}
      {secretName && (
        <CertificateComparison
          key={`${url} ${secretName}`}
          url={url}
          namespace={object.getNs()}
          secretName={secretName}
        />
      )}
    </div>
  );
};
