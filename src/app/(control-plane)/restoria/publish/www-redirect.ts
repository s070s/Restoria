/**
 * «Σύνδεση τομέα…» (plan 45, C1): `www.<domain>` sends visitors to the bare domain with a permanent redirect, so
 * patients who type `www.` reach the site and search engines see one site, not two.
 *
 * The `www` name is attached to the Worker like the domain (that gives it a proxied DNS record and an HTTPS
 * certificate); a free Cloudflare «Single Redirect» rule then answers it with 301 before the Worker runs. A host check
 * inside the Worker would not do: the Worker runs only for `/api/*` and the videos (`run_worker_first`), every other
 * page is a static file served without it.
 */
import type { CloudflareClient } from "./http";

/** The Ruleset phase that holds a zone's Single Redirect rules (one «entry point» ruleset per zone). */
const REDIRECT_PHASE = "http_request_dynamic_redirect";
/** The rule's stable id inside the ruleset: how a second run finds the rule it created. */
export const WWW_REDIRECT_REF = "restoria_www_to_domain";
/** Permanent: search engines move everything to the bare domain. */
const PERMANENT_REDIRECT_STATUS = 301;
/** The DNS record types that would stop Cloudflare attaching `www` to the Worker (it adds its own record there). */
const BLOCKING_RECORD_TYPES = ["A", "AAAA", "CNAME"];

/** A zone's Single Redirect ruleset as `GET …/rulesets/phases/{phase}/entrypoint` answers it. */
export interface RedirectRuleset {
  readonly id: string;
  readonly rules?: ReadonlyArray<{ readonly ref?: string }>;
}

/** A DNS record of the zone, as `GET /zones/{id}/dns_records` lists it. */
interface DnsRecord {
  readonly type: string;
  readonly name: string;
}

export function wwwHostname(domain: string): string {
  return `www.${domain}`;
}

/** The redirect rule: any address on `www.<domain>` → the same path and query on `https://<domain>`. */
export function wwwRedirectRule(domain: string) {
  return {
    ref: WWW_REDIRECT_REF,
    description: `www.${domain} → ${domain} (Restoria)`,
    expression: `(http.host eq "${wwwHostname(domain)}")`,
    action: "redirect",
    action_parameters: {
      from_value: {
        status_code: PERMANENT_REDIRECT_STATUS,
        target_url: { expression: `concat("https://${domain}", http.request.uri.path)` },
        preserve_query_string: true,
      },
    },
  };
}

function entrypointPath(zoneId: string): string {
  return `/zones/${zoneId}/rulesets/phases/${REDIRECT_PHASE}/entrypoint`;
}

/** The zone's redirect ruleset, or `null` when the zone has none yet. GET only. */
export async function readRedirectRuleset(cf: CloudflareClient, zoneId: string): Promise<RedirectRuleset | null> {
  return cf.getOrNull<RedirectRuleset>(entrypointPath(zoneId));
}

export function hasWwwRedirect(ruleset: RedirectRuleset | null): boolean {
  if (!ruleset) return false;
  return (ruleset.rules ?? []).some((rule) => rule.ref === WWW_REDIRECT_REF);
}

/**
 * Adds the rule. An existing ruleset gets one more rule (`POST …/rules` keeps the rules already there, e.g. ones the
 * Owner made by hand); a zone without one gets a new ruleset holding only this rule.
 */
export async function createWwwRedirect(cf: CloudflareClient, zoneId: string, ruleset: RedirectRuleset | null, domain: string): Promise<void> {
  const rule = wwwRedirectRule(domain);
  if (ruleset) {
    await cf.send("POST", `/zones/${zoneId}/rulesets/${ruleset.id}/rules`, rule);
    return;
  }
  await cf.send("POST", `/zones/${zoneId}/rulesets`, { name: "Restoria redirects", kind: "zone", phase: REDIRECT_PHASE, rules: [rule] });
}

/** The zone already has a record on `www.<domain>` (e.g. the old host's), which Cloudflare refuses to replace. */
export function wwwRecordInTheWay(zoneRecords: readonly DnsRecord[], domain: string): boolean {
  const www = wwwHostname(domain);
  return zoneRecords.some((record) => BLOCKING_RECORD_TYPES.includes(record.type) && record.name.toLowerCase() === www);
}
