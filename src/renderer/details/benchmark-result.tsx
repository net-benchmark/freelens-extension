import { Renderer } from "@freelensapp/extensions";
import styles from "./ingress-benchmark.module.scss";

import type { BenchmarkResult } from "../../common/benchmark";

const {
  Component: { DrawerItem },
} = Renderer;

function milliseconds(value: number | null): string {
  return value === null ? "-" : `${value.toFixed(1)} ms`;
}

export const BenchmarkResultView = ({ result }: { result: BenchmarkResult }) => {
  if (!result.ok) {
    return (
      <p className={styles.error} role="alert">
        {result.error}
      </p>
    );
  }

  const { summary } = result;

  return (
    <div data-testid="net-benchmark-result">
      <DrawerItem name="URL">{summary.url}</DrawerItem>
      <DrawerItem name="Responses">
        {summary.respondedRequests} of {summary.totalRequests}
      </DrawerItem>
      {summary.statusCodes.length > 0 && (
        <DrawerItem name="Status codes">
          {summary.statusCodes.map(({ code, count }) => `${code} (${count})`).join(", ")}
        </DrawerItem>
      )}
      <DrawerItem name="Latency, average">{milliseconds(summary.avgLatencyMs)}</DrawerItem>
      <DrawerItem name="Latency, p95">{milliseconds(summary.p95LatencyMs)}</DrawerItem>
      <DrawerItem name="Time to first byte">{milliseconds(summary.avgTtfbMs)}</DrawerItem>
      <DrawerItem name="DNS / TCP / TLS">
        {[summary.avgDnsMs, summary.avgTcpMs, summary.avgTlsMs].map(milliseconds).join(" / ")}
      </DrawerItem>
      <DrawerItem name="HTTP/2">{summary.http2Rate === null ? "-" : `${summary.http2Rate.toFixed(0)} %`}</DrawerItem>
      {summary.certExpiryDays !== null && (
        <DrawerItem name="Certificate expires in">{Math.floor(summary.certExpiryDays)} days</DrawerItem>
      )}
      {summary.errors.map(({ message, count }) => (
        <p key={message} className={styles.error} role="alert">
          {message} ({count})
        </p>
      ))}
    </div>
  );
};
