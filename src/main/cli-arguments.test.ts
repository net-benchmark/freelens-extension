import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { httpArguments, inlineTargets, tlsArguments, userCommand } from "./cli-arguments";

/** What a shell passes to the program for a command line. */
const parsedByShell = (command: string) =>
  execFileSync("/bin/sh", ["-c", command.replace("net-benchmark", "printf '%s\\n'")], { encoding: "utf8" })
    .trimEnd()
    .split("\n");

describe("httpArguments", () => {
  it("sends one request at a time, and skips TLS verification only when asked", () => {
    const args = httpArguments("t", "o", { profile: "full", skipTlsVerify: false });

    expect(args.slice(args.indexOf("--max-concurrent")).slice(0, 2)).toEqual(["--max-concurrent", "1"]);
    expect(args).not.toContain("--no-verify-ssl");
    expect(httpArguments("t", "o", { profile: "full", skipTlsVerify: true })).toContain("--no-verify-ssl");
  });
});

describe("tlsArguments", () => {
  it("looks for old TLS versions only in a full check", () => {
    expect(tlsArguments("t", "o", { profile: "full" })).toContain("--enumerate-protocol");
    expect(tlsArguments("t", "o", { profile: "quick" })).not.toContain("--enumerate-protocol");
  });
});

describe("userCommand", () => {
  it("is safe to paste: a shell sees the same arguments, whatever the path of a route holds", () => {
    const urls = ["http://a.test/x;id", "http://a.test/$(id)&y", "http://a.test/it's", "http://a.test/a,b"];
    const command = userCommand((output) =>
      httpArguments(inlineTargets(urls), output, { profile: "quick", skipTlsVerify: false }),
    );
    const args = parsedByShell(command);

    expect(args[args.indexOf("--targets") + 1].split(",")).toEqual([
      "http://a.test/x;id",
      "http://a.test/$(id)&y",
      "http://a.test/it%27s",
      "http://a.test/a%2Cb",
    ]);
    expect(args.slice(0, 2)).toEqual(["http", "benchmark"]);
  });
});
