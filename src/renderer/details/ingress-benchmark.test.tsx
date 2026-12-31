// @vitest-environment jsdom

import { Renderer } from "@freelensapp/extensions";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkReport, httpSummary, noAnswer, tlsReport } from "../../../test/reports";
import { compareCertificate, runCheck } from "../check-ipc";
import { IngressBenchmark } from "./ingress-benchmark";

import type { CheckReport, Result } from "../../common/benchmark";

vi.mock("../check-ipc", () => ({
  runCheck: vi.fn(),
  cancelCheck: vi.fn(),
  compareCertificate: vi.fn(),
  saveReport: vi.fn(),
}));

const ingress = (id: string, urls: string[], tls?: unknown[]) =>
  ({
    getId: () => id,
    getNs: () => "shop",
    spec: { tls },
    routes: urls.map((url) => ({ url, pathname: new URL(url).pathname, displayAsLink: true })),
  }) as unknown as Renderer.K8sApi.Ingress;

const check = async (report: CheckReport) => {
  vi.mocked(runCheck).mockResolvedValue({ ok: true, value: report });
  render(<IngressBenchmark object={ingress("1", [report.http[0].url])} />);
  fireEvent.click(screen.getByText("Check this route"));
  await screen.findByTestId("net-benchmark-result");
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("IngressBenchmark", () => {
  it("shows a target that never answered as a failure and not as 0 ms", async () => {
    await check(checkReport({ http: [noAnswer("http://a.test/", "All connection attempts failed")] }));

    expect(screen.getByText(/All connection attempts failed/)).toBeDefined();
    expect(screen.queryByText(/0\.0 ms/)).toBeNull();
    expect(runCheck).toHaveBeenCalledWith({ urls: ["http://a.test/"], profile: "full", skipTlsVerify: false });
  });

  it("says that an old TLS version was not tested, instead of calling it refused", async () => {
    const versions = { accepted: ["TLSv1.2"], refused: [], untested: ["TLSv1"] };

    await check(
      checkReport({ http: [httpSummary("https://a.test/")], tls: [tlsReport("a.test:443", 90, { versions })] }),
    );

    expect(screen.getByText(/Not tested.*: TLSv1/)).toBeDefined();
    expect(screen.queryByText(/Refused/)).toBeNull();
  });

  it("does not show the result of one Ingress on the next", async () => {
    let finish: (result: Result<CheckReport>) => void = () => {};
    vi.mocked(runCheck).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { rerender } = render(<IngressBenchmark object={ingress("1", ["http://a.test/"])} />);
    fireEvent.click(screen.getByText("Check this route"));
    rerender(<IngressBenchmark object={ingress("2", ["http://b.test/"])} />);
    finish({ ok: false, error: "late result" });
    await Promise.resolve();

    expect(screen.getByText("Check this route")).toBeDefined();
    expect(screen.queryByText("late result")).toBeNull();
  });

  it("reads the Secret only on a click, and sends its certificate without the private key", async () => {
    const get = vi.spyOn(Renderer.K8sApi.secretsApi, "get").mockResolvedValue({
      data: { "tls.crt": btoa("CERTIFICATE"), "tls.key": btoa("PRIVATE") },
    } as unknown as Renderer.K8sApi.Secret);
    vi.mocked(compareCertificate).mockResolvedValue({ ok: false, error: "stop here" });
    render(<IngressBenchmark object={ingress("1", ["https://a.test/"], [{ hosts: ["a.test"], secretName: "tls" }])} />);

    expect(get).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Compare certificate with its Secret"));
    expect(await screen.findByText("stop here")).toBeDefined();
    expect(get).toHaveBeenCalledWith({ name: "tls", namespace: "shop" });
    expect(vi.mocked(compareCertificate).mock.calls).toEqual([
      [{ url: "https://a.test/", certificatePem: "CERTIFICATE" }],
    ]);
  });

  it("says so when there is no route to check", () => {
    render(<IngressBenchmark object={ingress("1", [])} />);

    expect(screen.getByText(/no route with a fixed host/)).toBeDefined();
  });
});
