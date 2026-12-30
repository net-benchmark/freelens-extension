import type { Renderer } from "@freelensapp/extensions";

type Route = Pick<Renderer.K8sApi.ComputedIngressRoute, "displayAsLink" | "url" | "pathname">;

export interface IngressUrls {
  urls: string[];
  /** Routes that name no single URL: a wildcard host, or a path that is a pattern. */
  skipped: number;
}

/** Characters of the regular expressions that ingress-nginx and others take as a path. */
const PATTERN = /[()[\]{}|*+?^$\\]/;

export function ingressUrls(routes: Route[]): IngressUrls {
  const usable = routes.filter(({ displayAsLink, url, pathname }) => {
    return displayAsLink && !PATTERN.test(pathname) && URL.canParse(url);
  });

  return { urls: [...new Set(usable.map(({ url }) => url))], skipped: routes.length - usable.length };
}
