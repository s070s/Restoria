/**
 * Whether a site's analytics is live: the ONE gate for the cookie-consent
 * banner and the Cloudflare Web Analytics beacon (engine-doctor-parity spec
 * §3.11). Both render only when `enabled && beaconToken`.
 *
 * `SiteShell` used to gate the banner on `integrations.analytics` merely
 * existing — and it always does: the schema prefaults it to
 * `{ enabled: true, beaconToken: null }`, so every site, provisioned or not,
 * asked visitors to consent to tracking that did not exist. `enabled` is a
 * client preference that defaults on; the real switch is the token, which
 * defaults to `null` and stays `null` until Cloudflare's dashboard hands one
 * out. With no token there is nothing to load and nothing to consent to.
 *
 * A type guard, so a caller that passes the check may read `beaconToken` as a
 * `string`. An empty token (a cleared field) counts as none.
 */
interface AnalyticsConfigLike {
  enabled: boolean;
  beaconToken: string | null;
}

export function analyticsActive<T extends AnalyticsConfigLike>(
  cfg: T | null,
): cfg is T & { enabled: true; beaconToken: string } {
  return Boolean(cfg && cfg.enabled && cfg.beaconToken);
}
