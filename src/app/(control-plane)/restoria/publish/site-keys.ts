/**
 * Each site's build key and Brevo key (RS-AUTO-01-h): the Owner decided (2026-12-09) that the editor keeps them in the
 * encrypted publishing-keys file (`secrets.ts`, Windows encryption, this user only), so a key roll or a repair needs no
 * new paste. They live under `siteKeys[<slug>]` as `{buildKey?, buildKeyCreatedAt?, brevoKey?, brevoKeyCreatedAt?}`.
 *
 * `readSiteKey` registers what it reads with `redact()`; the dashboard only ever gets `siteKeyDates` (dates, never a
 * value). Writes go through the same serialised atomic save as every other key of the file.
 */
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { slugFormatProblem } from "@/lib/slug";
import { ui } from "@/lib/ui-text";
import { registerSecret } from "./redact";
import { changeSecretsFile, readSecretsObject, SITE_KEYS_KEY } from "./secrets";

export type SiteKeyKind = "build" | "brevo";

export interface SiteKeyDates {
  readonly build: string | null;
  readonly brevo: string | null;
}

const KINDS: readonly SiteKeyKind[] = ["build", "brevo"];
const VALUE_FIELD: Readonly<Record<SiteKeyKind, string>> = { build: "buildKey", brevo: "brevoKey" };
const DATE_FIELD: Readonly<Record<SiteKeyKind, string>> = { build: "buildKeyCreatedAt", brevo: "brevoKeyCreatedAt" };

function checkSlug(slug: string): void {
  const problem = typeof slug === "string" ? slugFormatProblem(slug) : "slug";
  if (problem !== null) throw new SiteError("invalid_request", 400, problem);
}

function checkKind(kind: SiteKeyKind): void {
  if (!KINDS.includes(kind)) throw new Error(`site key: unknown kind "${String(kind)}"`);
}

/** The stored record of `slug`, or `{}`. */
function recordOf(raw: Record<string, unknown> | null, slug: string): Record<string, unknown> {
  const all = raw?.[SITE_KEYS_KEY];
  if (!isRecord(all) || !Object.hasOwn(all, slug)) return {};
  const record = all[slug];
  return isRecord(record) ? record : {};
}

/** The site's key of `kind`, registered with `redact()`; `null` when none is stored. */
export async function readSiteKey(slug: string, kind: SiteKeyKind): Promise<string | null> {
  checkSlug(slug);
  checkKind(kind);
  const value = recordOf(await readSecretsObject(), slug)[VALUE_FIELD[kind]];
  if (typeof value !== "string" || !value) return null;
  registerSecret(value);
  return value;
}

/** Store the site's key of `kind` with its date (`now`, ISO); every other key of the file is kept. */
export async function writeSiteKey(slug: string, kind: SiteKeyKind, value: string, now: Date): Promise<void> {
  checkSlug(slug);
  checkKind(kind);
  if (typeof value !== "string" || !value) throw new SiteError("invalid_request", 400, ui("Το κλειδί είναι κενό."));
  registerSecret(value);
  await changeSecretsFile((raw) => {
    const all = isRecord(raw[SITE_KEYS_KEY]) ? raw[SITE_KEYS_KEY] : {};
    const record = { ...recordOf(raw, slug), [VALUE_FIELD[kind]]: value, [DATE_FIELD[kind]]: now.toISOString() };
    return { ...raw, [SITE_KEYS_KEY]: { ...all, [slug]: record } };
  });
}

/** Forget the site's key of `kind` and its date; the site's entry goes when nothing is left in it. */
export async function removeSiteKey(slug: string, kind: SiteKeyKind): Promise<void> {
  checkSlug(slug);
  checkKind(kind);
  await changeSecretsFile((raw) => {
    const all = isRecord(raw[SITE_KEYS_KEY]) ? { ...raw[SITE_KEYS_KEY] } : {};
    const { [VALUE_FIELD[kind]]: _value, [DATE_FIELD[kind]]: _date, ...rest } = recordOf(raw, slug);
    if (Object.keys(rest).length > 0) all[slug] = rest;
    else delete all[slug];
    const { [SITE_KEYS_KEY]: _old, ...others } = raw;
    return Object.keys(all).length > 0 ? { ...others, [SITE_KEYS_KEY]: all } : others;
  });
}

function datesOf(record: Record<string, unknown>): SiteKeyDates {
  const dateOf = (kind: SiteKeyKind): string | null => {
    const date = record[DATE_FIELD[kind]];
    return typeof date === "string" && typeof record[VALUE_FIELD[kind]] === "string" ? date : null;
  };
  return { build: dateOf("build"), brevo: dateOf("brevo") };
}

/** When each key of the site was stored (ISO, or `null`): dates only, never a value, so the dashboard may show it. */
export async function siteKeyDates(slug: string): Promise<SiteKeyDates> {
  checkSlug(slug);
  return datesOf(recordOf(await readSecretsObject(), slug));
}

/** `siteKeyDates` of every site that has a stored key, from one read of the file (the reminders' list). */
export async function allSiteKeyDates(): Promise<ReadonlyMap<string, SiteKeyDates>> {
  const all = (await readSecretsObject())?.[SITE_KEYS_KEY];
  if (!isRecord(all)) return new Map();
  return new Map(Object.entries(all).filter(([slug]) => slugFormatProblem(slug) === null).map(([slug, record]) => [slug, datesOf(isRecord(record) ? record : {})]));
}
