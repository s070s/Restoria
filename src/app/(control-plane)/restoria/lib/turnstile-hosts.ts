/**
 * The Turnstile hostnames of a site, for the handover guide's required Turnstile step and the publish check
 * `turnstile_not_confirmed` (RS-TURNSTILE-HANDOVER). The widget must list the site's workers.dev address and its own
 * domain, and the Worker needs `TURNSTILE_SECRET_KEY`. The editor cannot read either without Cloudflare or a secret, so
 * the Owner confirms them once (`deploy.turnstileHosts`) and the editor only compares that list with the addresses the
 * site has now. Pure: no provider is asked and no secret is read.
 */
import type { DeployCloudflare, SiteDeploy } from "./deploy-settings";

/** Only what the hostnames are built from (a deploy block, or a test's few fields). */
type HostSource = Pick<SiteDeploy, "url" | "domain"> & {
  readonly cloudflare?: Pick<DeployCloudflare, "workerName" | "subdomain"> | null;
};

const WWW_PREFIX = "www.";
const WORKERS_DEV_SUFFIX = ".workers.dev";

/** What the publish check and the guide read: the addresses the widget must list, and the ones the Owner confirmed. */
export interface TurnstileHosts {
  readonly needed: readonly string[];
  readonly confirmed: readonly string[];
}

/** The hostname a widget is bound to: the domain without `www.`, so one widget covers both addresses. */
export function turnstileHostname(domain: string): string {
  const host = domain.trim().toLowerCase();
  return host.startsWith(WWW_PREFIX) ? host.slice(WWW_PREFIX.length) : host;
}

/**
 * The host of the site's workers.dev address, or `null` when it has none. Built from the Worker name and the account's
 * subdomain when both are known: for an attached site with a domain `deploy.url` is the domain, not workers.dev. Otherwise
 * `deploy.url`'s host counts only when it is a workers.dev one.
 */
function workersDevHost(deploy: HostSource): string | null {
  const { workerName, subdomain } = deploy.cloudflare ?? {};
  if (workerName && subdomain) return `${workerName}.${subdomain}.workers.dev`.toLowerCase();
  if (!deploy.url) return null;
  try {
    const host = new URL(deploy.url).hostname.toLowerCase();
    return host.endsWith(WORKERS_DEV_SUFFIX) ? host : null;
  } catch {
    return null;
  }
}

/** The addresses the widget must list now: the workers.dev one first, then the domain. Empty before the site has either. */
export function turnstileNeededHosts(deploy: HostSource | null): string[] {
  if (!deploy) return [];
  const hosts = [workersDevHost(deploy), deploy.domain ? turnstileHostname(deploy.domain) : null];
  const present = hosts.filter((host): host is string => host !== null);
  return [...new Set(present)];
}

/** The needed and the confirmed hostnames of a site's `deploy` block (`null` = no block). */
export function turnstileHostsOf(deploy: SiteDeploy | null): TurnstileHosts {
  return { needed: turnstileNeededHosts(deploy), confirmed: deploy?.turnstileHosts ?? [] };
}

/** The needed hostnames the Owner has not confirmed. */
export function unconfirmedTurnstileHosts(hosts: TurnstileHosts): string[] {
  const confirmed = new Set(hosts.confirmed.map((host) => host.toLowerCase()));
  return hosts.needed.filter((host) => !confirmed.has(host));
}
