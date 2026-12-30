import { Renderer } from "@freelensapp/extensions";
import { useState } from "react";
import { runBenchmark } from "../benchmark-ipc";
import { ingressUrls } from "../ingress-urls";
import { BenchmarkResultView } from "./benchmark-result";
import styles from "./ingress-benchmark.module.scss";

import type { BenchmarkResult } from "../../common/benchmark";

const {
  Component: { Button, Checkbox, DrawerTitle, Select },
  K8sApi: { computeRouteDeclarations },
} = Renderer;

export type IngressBenchmarkProps = Renderer.Component.KubeObjectDetailsProps<Renderer.K8sApi.Ingress>;

// The key gives each Ingress a state of its own: the host keeps the panel
// mounted when the user goes from one Ingress to the next, and the result of
// the first would otherwise stay on the second.
export const IngressBenchmark = ({ object }: IngressBenchmarkProps) => (
  <IngressBenchmarkPanel key={object.getId()} object={object} />
);

const IngressBenchmarkPanel = ({ object }: IngressBenchmarkProps) => {
  const { urls, skipped } = ingressUrls(computeRouteDeclarations(object));
  const [selected, setSelected] = useState<string>();
  const [skipTlsVerify, setSkipTlsVerify] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<BenchmarkResult>();

  // The Ingress can lose the selected route while the panel is open.
  const url = selected !== undefined && urls.includes(selected) ? selected : urls[0];

  const run = async () => {
    setRunning(true);
    setResult(undefined);
    try {
      setResult(await runBenchmark({ url, skipTlsVerify }));
    } catch (error) {
      setResult({ ok: false, error: String(error) });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className={styles.panel} data-testid="net-benchmark-panel">
      <DrawerTitle>net-benchmark</DrawerTitle>
      {url === undefined ? (
        <p>This Ingress has no route with a fixed host and path to benchmark.</p>
      ) : (
        <>
          <Select
            id="net-benchmark-url"
            themeName="lens"
            options={urls.map((value) => ({ value, label: value }))}
            value={url}
            isDisabled={running}
            onChange={(option) => setSelected(option?.value)}
          />
          {url.startsWith("https:") && (
            <Checkbox
              label="Skip TLS certificate verification"
              value={skipTlsVerify}
              disabled={running}
              onChange={setSkipTlsVerify}
            />
          )}
          <Button
            primary
            label={running ? "Running…" : "Run benchmark"}
            waiting={running}
            disabled={running}
            onClick={run}
          />
          <p className={styles.note}>
            Sends 10 GET requests, one after the other, from this computer and not from inside the cluster.
            {skipped > 0 && ` Routes left out because of a wildcard host or a pattern as path: ${skipped}.`}
          </p>
          {result && <BenchmarkResultView result={result} />}
        </>
      )}
    </div>
  );
};
