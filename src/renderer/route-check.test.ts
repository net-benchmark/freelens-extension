import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkReport, httpSummary, noAnswer, tlsReport } from "../../test/reports";
import { cancelCheck, runCheck } from "./check-ipc";
import { RouteCheck, summarize } from "./route-check";

import type { CheckReport, Result } from "../common/benchmark";

vi.mock("./check-ipc", () => ({ runCheck: vi.fn(), cancelCheck: vi.fn() }));

const A = "https://a.test/";
const B = "http://b.test/";

beforeEach(() => {
  vi.mocked(runCheck).mockReset();
  vi.mocked(cancelCheck).mockReset();
});

describe("summarize", () => {
  it("shows the worst route of an Ingress, and nothing of the others", () => {
    const report = checkReport({
      http: [
        httpSummary(A, { typicalLatencyMs: 9 }),
        httpSummary(B, { statusCodes: [{ code: 503, count: 3 }] }),
        noAnswer("http://c.test/", "refused"),
      ],
      tls: [tlsReport("a.test:443", 5)],
    });

    expect(summarize(report, [A, B])).toEqual({
      severity: "error",
      status: "200, 503",
      statusSeverity: "error",
      latencyMs: 9,
      tls: "TLSv1.3",
      tlsSeverity: "ok",
      daysRemaining: 5,
      expiry: "5 days",
      expirySeverity: "error",
    });
    expect(summarize(report, ["http://not-checked.test/"])).toBeUndefined();
  });

  it("tells a certificate that is not trusted from a server that does not answer", () => {
    const untrusted = noAnswer(
      A,
      "[SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed: self-signed certificate",
    );
    const report = checkReport({ http: [untrusted, noAnswer(B, "refused")], tls: [tlsReport("a.test:443", 90)] });

    expect(summarize(report, [A])?.status).toBe("Not trusted");
    expect(summarize(report, [B])?.status).toBe("No answer");
  });

  it("does not show TLS as absent or fine when its check failed", () => {
    const report = checkReport({ http: [httpSummary(A)], tlsError: "crashed" });

    expect(summarize(report, [A])).toMatchObject({ tls: "Failed", tlsSeverity: "error", severity: "error" });
  });

  it("marks a certificate for another host, and an old TLS version", () => {
    const http = [httpSummary(A)];
    const wrong = checkReport({ http, tls: [tlsReport("a.test:443", 90, { hostnameMatches: false })] });
    const old = checkReport({ http, tls: [tlsReport("a.test:443", 90, { version: "TLSv1.1" })] });

    expect(summarize(wrong, [A])).toMatchObject({ tls: "Wrong host", tlsSeverity: "error" });
    expect(summarize(old, [A])).toMatchObject({ tls: "TLSv1.1", tlsSeverity: "warning" });
  });
});

describe("RouteCheck", () => {
  it("runs one check at a time and stops the one that runs", async () => {
    let finish: (result: Result<CheckReport>) => void = () => {};
    vi.mocked(runCheck).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const check = new RouteCheck();
    const running = check.run([A]);

    await check.run([B]);
    expect(runCheck).toHaveBeenCalledTimes(1);
    expect(check.running).toBe(true);
    await check.stop();
    expect(cancelCheck).toHaveBeenCalledWith({ urls: [A], profile: "quick", skipTlsVerify: false });
    finish({ ok: false, error: "The check was stopped." });
    await running;
    expect(check.running).toBe(false);
    expect(check.error).toBe("The check was stopped.");
  });
});
