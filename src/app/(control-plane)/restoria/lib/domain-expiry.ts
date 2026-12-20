/**
 * Where a domain's expiry date comes from (plan 66, D66-5): the public RDAP service (`GET https://rdap.org/domain/<name>`,
 * which redirects to the registry), or the date the Owner typed. Server only: the browser never asks anyone.
 *
 * - Only the domain name leaves this computer. A failure (no RDAP for the extension — `.gr` has none —, a timeout, an
 *   answer without an expiration event) keeps the last known date and reports "failed"; nothing is retried in a loop.
 * - A typed date wins until a later successful check returns a later date (`recordAfterCheck`).
 * - `fetch` is a parameter, so tests never touch the network.
 */
import { isRecord } from "./is-record";
import { checkIsStale, dayStart, hasNoRdap, type DomainRecord } from "./domain-rules";
import { readDomainStore, saveDomainRecord } from "./domain-store";

const RDAP_URL = "https://rdap.org/domain/";
const RDAP_TIMEOUT_MS = 10_000;
/** rdap.org refuses (403) a request without a User-Agent of its own, as Node's `fetch` sends by default. */
export const RDAP_USER_AGENT = "Restoria-editor/1.0 (domain expiry check)";
const EXPIRATION_ACTION = "expiration";
/** After a failed or empty try the dashboard waits this long before it asks again by itself («Έλεγχος τώρα» always asks). */
const AUTO_RETRY_AFTER_MS = 60 * 60 * 1000;

export type FetchLike = (url: string, init: { redirect: "follow"; signal: AbortSignal; headers: Record<string, string> }) => Promise<Response>;

/** The `YYYY-MM-DD` of the first `expiration` event in an RDAP answer, else `null`. */
export function parseRdapExpiry(body: unknown): string | null {
  if (!isRecord(body) || !Array.isArray(body.events)) return null;
  for (const event of body.events) {
    if (!isRecord(event) || event.eventAction !== EXPIRATION_ACTION || typeof event.eventDate !== "string") continue;
    const time = Date.parse(event.eventDate);
    if (Number.isNaN(time)) continue;
    const day = new Date(time).toISOString().slice(0, 10);
    if (dayStart(day) !== null) return day;
  }
  return null;
}

/** Asks RDAP for `domain` (an ASCII name); the expiry date, or `null` for any kind of failure. */
export async function lookupExpiry(domain: string, fetchFn: FetchLike): Promise<string | null> {
  try {
    const response = await fetchFn(`${RDAP_URL}${encodeURIComponent(domain)}`, {
      redirect: "follow",
      signal: AbortSignal.timeout(RDAP_TIMEOUT_MS),
      headers: { Accept: "application/rdap+json, application/json", "User-Agent": RDAP_USER_AGENT },
    });
    if (!response.ok) return null;
    return parseRdapExpiry(await response.json());
  } catch {
    return null;
  }
}

/**
 * The record after a successful check that found `found`. A typed date is kept unless the check returns a later
 * one; the auto-renew choice is always kept (RDAP cannot tell it).
 */
export function recordAfterCheck(existing: DomainRecord | null, found: string, now: number): DomainRecord {
  const checkedAt = new Date(now).toISOString();
  const autoRenew = existing?.autoRenew ?? null;
  const typed = existing?.source === "manual" ? existing.expires : null;
  if (typed !== null && found <= typed) return { expires: typed, autoRenew, source: "manual", checkedAt };
  return { expires: found, autoRenew, source: "rdap", checkedAt };
}

/** The record after the Owner typed `expires` and the auto-renew choice (the last check's time stays). */
function recordAfterTyping(existing: DomainRecord | null, expires: string, autoRenew: boolean | null): DomainRecord {
  return { expires, autoRenew, source: "manual", checkedAt: existing?.checkedAt ?? null };
}

export type CheckOutcome = "ok" | "failed";

/** What this editor session tried last, per domain: it keeps the dashboard from asking again on every load. */
const lastAttempts = new Map<string, { at: number; outcome: CheckOutcome }>();

export function lastOutcome(domain: string): CheckOutcome | null {
  return lastAttempts.get(domain)?.outcome ?? null;
}

/** Whether the dashboard should check `domain` by itself now: RDAP covers it, the stored check is old, and no try ran lately. */
export function needsAutomaticCheck(domain: string, record: DomainRecord | null, now: number): boolean {
  if (hasNoRdap(domain)) return false;
  if (!checkIsStale(record?.checkedAt ?? null, now)) return false;
  const attempt = lastAttempts.get(domain);
  return !attempt || now - attempt.at > AUTO_RETRY_AFTER_MS;
}

/** Checks one domain and stores a better date when RDAP gave one. A `.gr` name is not asked (`failed` is not claimed). */
export async function checkDomain(domain: string, fetchFn: FetchLike, now: number): Promise<CheckOutcome | "skipped"> {
  if (hasNoRdap(domain)) return "skipped";
  const found = await lookupExpiry(domain, fetchFn);
  const outcome: CheckOutcome = found === null ? "failed" : "ok";
  lastAttempts.set(domain, { at: now, outcome });
  if (found === null) return outcome;
  saveDomainRecord(domain, recordAfterCheck(readDomainStore()[domain] ?? null, found, now));
  return outcome;
}

/** Stores the typed date and auto-renew choice of `domain`. */
export function saveTypedExpiry(domain: string, expires: string, autoRenew: boolean | null): DomainRecord {
  const record = recordAfterTyping(readDomainStore()[domain] ?? null, expires, autoRenew);
  saveDomainRecord(domain, record);
  return record;
}

/** Test seam: forget the session's tries, so one test's checks do not hold back the next one's. */
export function forgetAttempts(): void {
  lastAttempts.clear();
}
