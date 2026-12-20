/**
 * The rows of the dashboard's «Τομείς» card (plan 66, D66-5): every site with a connected custom domain
 * (`deploy.domain` of its `site.json`), joined with what the editor remembers (`domain-store.ts`).
 * Server only; the routes under `/restoria/api/domains` answer these rows.
 */
import { checkDomain, lastOutcome, needsAutomaticCheck, saveTypedExpiry, type CheckOutcome, type FetchLike } from "./domain-expiry";
import type { DomainRecord } from "./domain-rules";
import { readDomainStore } from "./domain-store";
import { SiteError } from "./site-error";
import { listSites, readSiteDeployAndHandoff } from "./sites";

export interface DomainRow {
  readonly domain: string;
  readonly slug: string;
  readonly siteName: string;
  readonly record: DomainRecord | null;
  /** This editor session's last try: `failed` = "δεν ελέγχθηκε"; `null` = none yet. */
  readonly lastCheck: CheckOutcome | null;
  /** The dashboard should ask by itself now (it does, once, after it opens). */
  readonly needsCheck: boolean;
}

/** `{domain → site}` for every readable site with a connected domain; a domain two sites share is listed once. */
function connectedDomains(): { domain: string; slug: string; siteName: string }[] {
  const found = new Map<string, { domain: string; slug: string; siteName: string }>();
  for (const site of listSites()) {
    if (site.broken || site.readOnly) continue;
    const domain = readSiteDeployAndHandoff(site.slug).deploy?.domain ?? null;
    if (domain && !found.has(domain)) found.set(domain, { domain, slug: site.slug, siteName: site.displayName });
  }
  return [...found.values()];
}

export function listDomainRows(now: number): DomainRow[] {
  const store = readDomainStore();
  return connectedDomains().map((entry) => {
    const record = store[entry.domain] ?? null;
    return { ...entry, record, lastCheck: lastOutcome(entry.domain), needsCheck: needsAutomaticCheck(entry.domain, record, now) };
  });
}

function requireConnected(domain: string): string {
  if (connectedDomains().some((entry) => entry.domain === domain)) return domain;
  throw new SiteError("not_found", 404, "Αυτός ο τομέας δεν είναι συνδεδεμένος με κανέναν ιστότοπο.");
}

/** Checks the domains that need it (`onlyStale`, the automatic run) or every one («Έλεγχος τώρα»), one after another. */
export async function checkDomainRows(onlyStale: boolean, fetchFn: FetchLike, now: number): Promise<DomainRow[]> {
  for (const row of listDomainRows(now)) {
    if (onlyStale && !row.needsCheck) continue;
    await checkDomain(row.domain, fetchFn, now);
  }
  return listDomainRows(now);
}

/** Stores the date and auto-renew choice the Owner typed for a connected domain. */
export function typeDomainExpiry(domain: string, expires: string, autoRenew: boolean | null, now: number): DomainRow[] {
  saveTypedExpiry(requireConnected(domain), expires, autoRenew);
  return listDomainRows(now);
}
