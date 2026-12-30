// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runBenchmark } from "../benchmark-ipc";
import { IngressBenchmark } from "./ingress-benchmark";

import type { Renderer } from "@freelensapp/extensions";

import type { BenchmarkResult } from "../../common/benchmark";

vi.mock("../benchmark-ipc", () => ({ runBenchmark: vi.fn() }));

const ingress = (id: string, ...urls: string[]) =>
  ({
    getId: () => id,
    routes: urls.map((url) => ({ url, pathname: new URL(url).pathname, displayAsLink: true })),
  }) as unknown as Renderer.K8sApi.Ingress;

const summary = {
  url: "http://a.test/",
  totalRequests: 10,
  respondedRequests: 0,
  avgLatencyMs: null,
  p95LatencyMs: null,
  avgTtfbMs: null,
  avgDnsMs: null,
  avgTcpMs: null,
  avgTlsMs: null,
  http2Rate: null,
  certExpiryDays: null,
  statusCodes: [],
  errors: [{ message: "All connection attempts failed", count: 10 }],
};

beforeEach(() => {
  vi.mocked(runBenchmark).mockReset();
});

describe("IngressBenchmark", () => {
  it("shows a target that never answered as a failure and not as 0 ms", async () => {
    vi.mocked(runBenchmark).mockResolvedValue({ ok: true, summary });
    render(<IngressBenchmark object={ingress("1", "http://a.test/")} />);
    fireEvent.click(screen.getByText("Run benchmark"));

    expect(await screen.findByText(/All connection attempts failed/)).toBeDefined();
    expect(screen.queryByText(/0\.0 ms/)).toBeNull();
    expect(runBenchmark).toHaveBeenCalledWith({ url: "http://a.test/", skipTlsVerify: false });
  });

  it("does not show the result of one Ingress on the next", async () => {
    let finish: (result: BenchmarkResult) => void = () => {};
    vi.mocked(runBenchmark).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { rerender } = render(<IngressBenchmark object={ingress("1", "http://a.test/")} />);
    fireEvent.click(screen.getByText("Run benchmark"));
    rerender(<IngressBenchmark object={ingress("2", "http://b.test/")} />);
    finish({ ok: false, error: "late result" });
    await Promise.resolve();

    expect(screen.getByText("Run benchmark")).toBeDefined();
    expect(screen.queryByText("late result")).toBeNull();
  });

  it("says so when there is no route to benchmark", () => {
    render(<IngressBenchmark object={ingress("1")} />);

    expect(screen.getByText(/no route with a fixed host/)).toBeDefined();
  });
});
