/**
 * Older sites hold the client's «Λογαριασμοί» in `site.json` (`handoff.accounts`, written by «Νέος πελάτης…» until
 * RS-UX-FIX-01). The «Πελάτες» record is now the one place (`site.json` goes to the client's repository), so the first
 * read of a site that still has them moves them into the record and drops them from `site.json`. Nothing is lost and
 * nothing breaks: a record that already has accounts keeps them and gets the site's missing ones added, a site with no record gets one,
 * and a site or a record that cannot be written is left as it was and tried again next time. Server only.
 */
import type { DatabaseSync } from "node:sqlite";
import { ACCOUNT_KINDS, ACCOUNT_PARTS, EMPTY_ACCOUNTS, hasAnyAccount, mergeAccounts, storedAccountsText, type ClientAccounts } from "./client-accounts";
import { readClientSiteFacts } from "./client-site-state";
import { MAX_CLIENT_NAME, MAX_CLIENT_NOTES } from "./client-rules";
import { createClient, readSiteClientRecord, updateClient } from "./clients";
import { SiteError } from "./site-error";
import { listSites, readSiteDeployAndHandoff, removeSiteHandoffAccounts } from "./sites";

/** The status of a record made for a site that had accounts written: its client file named the client's own. */
const MIGRATED_STATUS = "client" as const;

/** The site's texts that differ from a text the record already has in the same slot, one data line each (Greek
 *  data, not interface text: the record keeps them in «Σημειώσεις» so cleaning `site.json` loses none). */
function conflictLines(own: ClientAccounts, site: ClientAccounts): string[] {
  const lines: string[] = [];
  for (const kind of ACCOUNT_KINDS) {
    for (const part of ACCOUNT_PARTS) {
      const theirs = site[kind][part];
      if (own[kind][part] !== "" && theirs !== "" && theirs !== own[kind][part]) lines.push(`site.json ${kind} ${part}: ${theirs}`);
    }
  }
  return lines;
}

/** `notes` with each line added once; `null` when they would not fit (then nothing may be cleaned from `site.json`). */
function notesWithLines(notes: string, lines: readonly string[]): string | null {
  const missing = lines.filter((line) => !notes.includes(line));
  if (missing.length === 0) return notes;
  const joined = [notes, ...missing].filter((part) => part !== "").join("\n");
  return joined.length > MAX_CLIENT_NOTES ? null : joined;
}

/**
 * The record that gets the accounts: the site's own, else a new one made from what the site says. A record that has
 * some accounts written keeps them, every login or recovery text it lacks is filled from the site's, slot by slot, and
 * a site text that differs from the record's own goes into its notes. Answers whether every site text is now on the
 * record, i.e. whether `site.json` may be cleaned.
 */
function recordWithAccounts(slug: string, accounts: ClientAccounts, displayName: string, given?: DatabaseSync): boolean {
  const record = readSiteClientRecord(slug, given);
  if (record) {
    const own = record.accounts ?? EMPTY_ACCOUNTS;
    const merged = mergeAccounts(own, accounts);
    const notes = notesWithLines(record.notes, conflictLines(own, accounts));
    if (notes === null) return false;
    if (storedAccountsText(merged) !== storedAccountsText(own) || notes !== record.notes) updateClient(record.id, { ...record, notes, accounts: merged }, given);
    return true;
  }
  const facts = readClientSiteFacts(slug);
  const name = (facts?.name || displayName).slice(0, MAX_CLIENT_NAME);
  createClient(
    { name, status: MIGRATED_STATUS, specialtyId: facts?.specialtyId ?? "", city: facts?.city ?? "", email: "", phone: facts?.phone ?? "", notes: "", siteSlug: slug, accounts },
    given,
  );
  return true;
}

/**
 * Move site `slug`'s `handoff.accounts` into its «Πελάτες» record. Answers whether it moved something; never throws (a
 * failure is logged and the site keeps them for the next read).
 */
export function moveHandoffAccountsToRecord(slug: string, given?: DatabaseSync): boolean {
  try {
    const accounts = readSiteDeployAndHandoff(slug).handoff.accounts;
    if (!accounts || !hasAnyAccount(accounts)) return false;
    const displayName = listSites().find((site) => site.slug === slug)?.displayName ?? slug;
    // Notes too full for a differing text: the site keeps its accounts (the record's still win when read).
    if (!recordWithAccounts(slug, accounts, displayName, given)) return false;
    removeSiteHandoffAccounts(slug);
    return true;
  } catch (err) {
    // A site that is not there (trashed meanwhile) has nothing to move.
    if (err instanceof SiteError && err.code === "not_found") return false;
    console.error("[restoria/clients] the site's accounts could not be moved into its client record", slug, err);
    return false;
  }
}

/** The same for every local site of the workspace: «Πελάτες» runs it before it lists, so the record shows them. */
export function moveAllHandoffAccountsToRecords(given?: DatabaseSync): number {
  let moved = 0;
  for (const site of listSites()) {
    if (site.broken || site.readOnly) continue;
    if (moveHandoffAccountsToRecord(site.slug, given)) moved += 1;
  }
  return moved;
}
