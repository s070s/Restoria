/**
 * The site's domain for the workflows that work BEFORE the domain is attached (RS-AUTO-08: an old `www` record, the
 * nameservers, the DKIM records): the attached one, else the site's «Τομέας», else the client file's, and the zone
 * that holds it with its status and nameservers. `workflow-site.ts` `siteZone` is the one for an attached domain.
 * GET only; the steps decide what to write.
 */
import { SiteError } from "../lib/site-error";
import { ui } from "@/lib/ui-text";
import { defaultDomain, findZone, type Zone } from "./site-domain";
import { siteTarget, type SiteZone } from "./workflow-site";
import type { WorkflowStepContext } from "./workflow-runner";

export const NO_DOMAIN_SENTENCE = "Ο ιστότοπος δεν έχει τομέα. Γράψτε τον στις «Ρυθμίσεις ιστότοπου» → «Ταυτότητα» → «Τομέας» και ξεκινήστε τη ροή ξανά.";
export const NO_ZONE_SENTENCE = "Ο τομέας {domain} δεν είναι ακόμη στο Cloudflare. Προσθέστε τον πρώτα με «Σύνδεση τομέα…» και ξεκινήστε τη ροή ξανά.";

export interface SiteDomain extends Pick<SiteZone, "slug" | "site" | "cf" | "accountId"> {
  readonly domain: string;
  /** `null` while the domain is not a zone of the site's Cloudflare account. */
  readonly zone: Zone | null;
}

/** The site, its client, its domain and zone; refuses a site without a domain. */
export async function readSiteDomain(ctx: WorkflowStepContext): Promise<SiteDomain> {
  const target = await siteTarget(ctx);
  const domain = defaultDomain(target.slug, target.site);
  if (!domain) throw new SiteError("invalid_request", 409, ui(NO_DOMAIN_SENTENCE), { field: "domain" });
  return { ...target, domain, zone: await findZone(target.cf, target.accountId, domain) };
}

/** As `readSiteDomain`, but the zone must exist. */
export async function requireSiteDomainZone(ctx: WorkflowStepContext): Promise<SiteDomain & { readonly zone: Zone }> {
  const read = await readSiteDomain(ctx);
  if (!read.zone) throw new SiteError("invalid_request", 409, ui(NO_ZONE_SENTENCE, { domain: read.domain }), { field: "domain" });
  return { ...read, zone: read.zone };
}
