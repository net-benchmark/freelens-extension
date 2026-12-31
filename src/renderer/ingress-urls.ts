import { Renderer } from "@freelensapp/extensions";

type Ingress = Renderer.K8sApi.Ingress;
type Route = Pick<Renderer.K8sApi.ComputedIngressRoute, "displayAsLink" | "url" | "pathname">;

export interface IngressUrls {
  urls: string[];
  /** Routes that name no single URL: a wildcard host, or a path that is a pattern. */
  skipped: number;
}

/** Characters of the regular expressions that ingress-nginx and others take as a path. */
const PATTERN = /[()[\]{}|*+?^$\\]/;

/** The URLs are normalised, as main and the CLI report them. */
export function usableUrls(routes: Route[]): IngressUrls {
  const usable = routes.filter(({ displayAsLink, url, pathname }) => {
    return displayAsLink && !PATTERN.test(pathname) && URL.canParse(url);
  });

  return { urls: [...new Set(usable.map(({ url }) => new URL(url).href))], skipped: routes.length - usable.length };
}

export function ingressUrls(ingress: Ingress): IngressUrls {
  return usableUrls(Renderer.K8sApi.computeRouteDeclarations(ingress));
}

/** The declaration of the host leaves `hosts` out, which the Kubernetes API has. */
interface IngressTls {
  hosts?: string[];
  secretName?: string;
}

/** A wildcard covers exactly one label: `*.a.test` covers `b.a.test` and not `c.b.a.test`. */
function covers(pattern: string, host: string): boolean {
  return pattern.startsWith("*.") ? host.slice(host.indexOf(".")) === pattern.slice(1) : pattern === host;
}

/** The Secret the Ingress names for the host of the URL. */
export function tlsSecretName(tls: IngressTls[] | undefined, url: string): string | undefined {
  const { hostname } = new URL(url);
  const entries = (tls ?? []).filter(({ secretName }) => secretName);
  const match =
    entries.find(({ hosts }) => hosts?.includes(hostname)) ??
    entries.find(({ hosts }) => hosts?.some((pattern) => covers(pattern, hostname))) ??
    // An entry without hosts is for all hosts of the Ingress.
    entries.find(({ hosts }) => !hosts?.length);

  return match?.secretName;
}
