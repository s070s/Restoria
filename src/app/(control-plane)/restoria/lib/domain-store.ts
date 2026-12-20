/**
 * The editor's memory of its clients' domains (plan 66, D66-5): `<data>/domain-expiry.json`, keyed by the ASCII
 * domain, `{expires, autoRenew, source, checkedAt}` (`DomainRecord`). It lives in the editor's own data folder
 * (`RESTORIA_DATA_DIR`, else `<cwd>/data`), never in a site folder or `site.json`, which is published to the
 * client's repository.
 *
 * Server only. A file that is missing or does not parse counts as empty, and a record that fails validation is
 * dropped on read, so a hand edit cannot break the dashboard.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { controlPlaneDataDir } from "./db";
import { isRecord } from "./is-record";
import { dayStart, type DomainRecord } from "./domain-rules";
import { SiteError } from "./site-error";
import { writeFileAtomic } from "./sites";

const STORE_FILE_NAME = "domain-expiry.json";

type DomainStore = Readonly<Record<string, DomainRecord>>;

export function domainStoreFile(): string {
  return join(controlPlaneDataDir(), STORE_FILE_NAME);
}

/** `value` as a stored record, or `null` when any field is not what `DomainRecord` allows. */
export function parseDomainRecord(value: unknown): DomainRecord | null {
  if (!isRecord(value)) return null;
  const { expires, autoRenew, source, checkedAt } = value;
  if (expires !== null && dayStart(expires) === null) return null;
  if (autoRenew !== null && typeof autoRenew !== "boolean") return null;
  if (source !== "rdap" && source !== "manual") return null;
  if (checkedAt !== null && (typeof checkedAt !== "string" || Number.isNaN(Date.parse(checkedAt)))) return null;
  return { expires: expires as string | null, autoRenew, source, checkedAt };
}

export function readDomainStore(): DomainStore {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(domainStoreFile(), "utf8"));
  } catch {
    return {};
  }
  if (!isRecord(parsed)) return {};
  const records: Record<string, DomainRecord> = {};
  for (const [domain, value] of Object.entries(parsed)) {
    const record = parseDomainRecord(value);
    if (record) records[domain] = record;
  }
  return records;
}

/** Keeps `record` under `domain`, leaving every other domain as it was. */
export function saveDomainRecord(domain: string, record: DomainRecord): void {
  const file = domainStoreFile();
  mkdirSync(dirname(file), { recursive: true });
  writeFileAtomic(file, `${JSON.stringify({ ...readDomainStore(), [domain]: record }, null, 2)}\n`);
}

const INVALID_EXPIRES = "Γράψτε μια πραγματική ημερομηνία λήξης, π.χ. 2027-03-15.";
const INVALID_AUTO_RENEW = "Διαλέξτε αν η αυτόματη ανανέωση είναι Ναι, Όχι ή Άγνωστο.";

/** The typed expiry date and auto-renew choice from a request body; a `SiteError` 400 says what is wrong. */
export function parseManualRequest(body: unknown): { domain: string; expires: string; autoRenew: boolean | null } {
  if (!isRecord(body) || typeof body.domain !== "string") {
    throw new SiteError("invalid_request", 400, "Λείπει ο τομέας.");
  }
  if (dayStart(body.expires) === null) throw new SiteError("invalid_request", 400, INVALID_EXPIRES);
  if (body.autoRenew !== null && typeof body.autoRenew !== "boolean") {
    throw new SiteError("invalid_request", 400, INVALID_AUTO_RENEW);
  }
  return { domain: body.domain, expires: body.expires as string, autoRenew: body.autoRenew };
}
