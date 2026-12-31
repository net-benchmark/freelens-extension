import { describe, expect, it } from "vitest";
import { tlsSecretName, usableUrls } from "./ingress-urls";

const route = (url: string, pathname: string, displayAsLink = true) => ({ url, pathname, displayAsLink });

describe("usableUrls", () => {
  it("lists each URL once and counts the routes that name no single URL", () => {
    expect(
      usableUrls([
        route("https://a.test/", "/"),
        route("https://a.test/", "/"),
        route("https://a.test/api", "/api"),
        route("https://a.test/v1(/|$)(.*)", "/v1(/|$)(.*)"),
        route("http://*/", "/", false),
      ]),
    ).toEqual({ urls: ["https://a.test/", "https://a.test/api"], skipped: 2 });
  });
});

describe("tlsSecretName", () => {
  const tls = [
    { hosts: ["*.a.test"], secretName: "wildcard" },
    { hosts: ["b.a.test"], secretName: "exact" },
    { secretName: "rest" },
  ];

  it("prefers the exact host, then a wildcard for one label, then an entry for all hosts", () => {
    expect(tlsSecretName(tls, "https://b.a.test/")).toBe("exact");
    expect(tlsSecretName(tls, "https://c.a.test:8443/x")).toBe("wildcard");
    expect(tlsSecretName(tls, "https://d.c.a.test/")).toBe("rest");
  });

  it("names none for a host the Ingress has no Secret for", () => {
    expect(tlsSecretName(tls.slice(0, 2), "https://other.test/")).toBeUndefined();
    expect(tlsSecretName([{ hosts: ["a.test"] }], "https://a.test/")).toBeUndefined();
    expect(tlsSecretName(undefined, "https://a.test/")).toBeUndefined();
  });
});
