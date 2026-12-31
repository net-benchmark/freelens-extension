import { Renderer } from "@freelensapp/extensions";
import { useState } from "react";
import { compareCertificate } from "../check-ipc";
import styles from "./ingress-benchmark.module.scss";
import { Command } from "./report-actions";
import severities from "./severity.module.scss";

import type { CertificateComparison as Comparison, Result } from "../../common/benchmark";

const {
  Component: { Button, DrawerItem },
  K8sApi: { secretsApi },
} = Renderer;

export interface CertificateComparisonProps {
  url: string;
  namespace: string;
  secretName: string;
}

async function compare({ url, namespace, secretName }: CertificateComparisonProps): Promise<Result<Comparison>> {
  let certificate: string | undefined;

  try {
    // Only the certificate is kept. The private key is in the same Secret and
    // goes nowhere.
    certificate = (await secretsApi.get({ name: secretName, namespace }))?.data["tls.crt"];
  } catch (error) {
    const reason = error instanceof Error ? error.message : JSON.stringify(error);

    return { ok: false, error: `The Secret ${secretName} cannot be read: ${reason}` };
  }

  if (!certificate) {
    return { ok: false, error: `The Secret ${secretName} has no tls.crt.` };
  }

  return compareCertificate({ url, certificatePem: atob(certificate) });
}

/**
 * Whether the server sends the certificate of the Secret. A controller that has
 * not reloaded a renewed certificate, or that serves its default one, does not.
 * It runs only on a click, because it reads a Secret.
 */
export const CertificateComparison = (props: CertificateComparisonProps) => {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result<Comparison>>();

  const run = async () => {
    setRunning(true);
    setResult(undefined);
    setResult(await compare(props));
    setRunning(false);
  };

  return (
    <div data-testid="net-benchmark-certificate">
      <Button
        plain
        label={running ? "Comparing…" : "Compare certificate with its Secret"}
        waiting={running}
        disabled={running}
        onClick={run}
      />
      <p className={styles.note}>Reads the public certificate of the Secret {props.secretName}.</p>
      {result && !result.ok && (
        <p className={severities.error} role="alert">
          {result.error}
        </p>
      )}
      {result?.ok && result.value.matches && (
        <DrawerItem name="Served certificate">The same as in the Secret</DrawerItem>
      )}
      {result?.ok && !result.value.matches && (
        <>
          <DrawerItem name="Served certificate">
            <span className={severities.error} role="alert">
              Not the one in the Secret
            </span>
          </DrawerItem>
          <DrawerItem name="The server sends">
            {result.value.served.subject}, expires {result.value.served.notAfter.slice(0, 10)}
          </DrawerItem>
          <DrawerItem name="The Secret holds">
            {result.value.expected.subject}, expires {result.value.expected.notAfter.slice(0, 10)}
          </DrawerItem>
        </>
      )}
      {result?.ok && <Command command={result.value.command} />}
    </div>
  );
};
