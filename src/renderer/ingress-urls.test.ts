import { describe, expect, it } from "vitest";
import { ingressUrls } from "./ingress-urls";

const route = (url: string, pathname: string, displayAsLink = true) => ({ url, pathname, displayAsLink });

describe("ingressUrls", () => {
  it("lists each URL once and counts the routes that name no single URL", () => {
    expect(
      ingressUrls([
        route("https://a.test/", "/"),
        route("https://a.test/", "/"),
        route("https://a.test/api", "/api"),
        route("https://a.test/v1(/|$)(.*)", "/v1(/|$)(.*)"),
        route("http://*/", "/", false),
      ]),
    ).toEqual({ urls: ["https://a.test/", "https://a.test/api"], skipped: 2 });
  });
});
