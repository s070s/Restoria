/**
 * What the site-scoped account workflows (`site:<slug>`, RS-AUTO) need to find first: the site's Cloudflare account, its
 * domain, and the zone that holds the domain, with a Cloudflare client signed with the control-plane key. The site must
 * be set up (`requireProvisioned`, the rule of every operation that talks to its account); a site with no domain yet, or
 * a domain Cloudflare has no zone for, is refused with a sentence that says what to do first.
 */
import { SiteError } from "../lib/site-error";
import { ui } from "@/lib/ui-text";
import type { CloudflareClient } from "./http";
import { requireProvisioned, type ProvisionedSite } from "./operation-base";
import { listZones, zoneIdFor } from "./workers-api";
import { workflowControlPlaneCloudflare } from "./workflow-clients";
import type { WorkflowStepContext } from "./workflow-runner";

const SITE_ACCOUNT_PREFIX = "site:";

const NOT_A_SITE_SENTENCE = "Αυτή η ροή εργασιών δουλεύει πάνω σε έναν ιστότοπο· ανοίξτε την από τον ιστότοπο.";
const NO_DOMAIN_SENTENCE = "Ο ιστότοπος δεν έχει ακόμη δικό του τομέα. Συνδέστε πρώτα τον τομέα με τη «Σύνδεση τομέα…».";
const NO_ZONE_SENTENCE = "Ο τομέας «{domain}» δεν υπάρχει ως ζώνη στον λογαριασμό Cloudflare του ιστότοπου. Συνδέστε πρώτα τον τομέα με τη «Σύνδεση τομέα…».";

export interface SiteZone {
  readonly slug: string;
  readonly site: ProvisionedSite;
  readonly cf: CloudflareClient;
  readonly accountId: string;
  readonly domain: string;
  readonly zoneId: string;
}

/** The slug of a `site:<slug>` account key; `invalid_request` for any other key. */
export function siteSlugOf(accountKey: string): string {
  if (!accountKey.startsWith(SITE_ACCOUNT_PREFIX)) throw new SiteError("invalid_request", 400, ui(NOT_A_SITE_SENTENCE), { field: "accountKey" });
  return accountKey.slice(SITE_ACCOUNT_PREFIX.length);
}

/** The set-up site of the run and a Cloudflare client for its account. */
export async function siteTarget(ctx: WorkflowStepContext): Promise<Pick<SiteZone, "slug" | "site" | "cf" | "accountId">> {
  const slug = siteSlugOf(ctx.accountKey);
  const site = requireProvisioned(slug);
  return { slug, site, cf: await workflowControlPlaneCloudflare(ctx), accountId: site.accountId };
}

/** The site, its domain and the zone of that domain in the site's own Cloudflare account. GET only. */
export async function siteZone(ctx: WorkflowStepContext): Promise<SiteZone> {
  const target = await siteTarget(ctx);
  const domain = target.site.deploy.domain?.trim() ?? "";
  if (domain === "") throw new SiteError("invalid_request", 400, ui(NO_DOMAIN_SENTENCE), { reason: "no_domain" });
  const zoneId = zoneIdFor(await listZones(target.cf, target.accountId), domain);
  if (zoneId === null) throw new SiteError("invalid_request", 400, ui(NO_ZONE_SENTENCE, { domain }), { reason: "no_zone" });
  return { ...target, domain, zoneId };
}
