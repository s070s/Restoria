/**
 * «Τομείς» of the dashboard (plan 66, D66-5): the facts and rules about a domain's expiry that need no disk and no
 * network, so the browser and the server share them. A date is always `YYYY-MM-DD` and counted in whole UTC days.
 *
 * Imported by client components: no server modules here.
 */

/** Where an expiry date came from: the public RDAP lookup, or typed by hand. */
type ExpirySource = "rdap" | "manual";

/** What the editor remembers about one domain (`domain-store.ts`); nothing of it enters a site folder. */
export interface DomainRecord {
  readonly expires: string | null;
  /** Typed by hand always: RDAP cannot tell it. `null` = unknown. */
  readonly autoRenew: boolean | null;
  readonly source: ExpirySource;
  /** When the last successful RDAP check ran (ISO), `null` = never. */
  readonly checkedAt: string | null;
}

export type ExpiryState = "unknown" | "ok" | "notice" | "warning" | "danger";

/** Days left at or below which the state turns notice, warning and danger. */
const NOTICE_DAYS = 60;
const WARNING_DAYS = 30;
const DANGER_DAYS = 7;
/** A stored RDAP check older than this is repeated when the dashboard opens. */
const RECHECK_AFTER_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The UTC midnight of a real `YYYY-MM-DD` date in milliseconds, else `null` (`2026-02-30` is not real). */
export function dayStart(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = ISO_DAY.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? time : null;
}

/** Whole UTC days from `now` to the `expires` date (negative = already expired); `null` when there is no real date. */
export function daysLeft(expires: string | null, now: number): number | null {
  const start = dayStart(expires);
  if (start === null) return null;
  const today = Math.floor(now / DAY_MS) * DAY_MS;
  return Math.round((start - today) / DAY_MS);
}

/** ok (> 60 days), notice (≤ 60), warning (≤ 30), danger (≤ 7 or expired); `unknown` without a date. */
export function expiryState(days: number | null): ExpiryState {
  if (days === null) return "unknown";
  if (days <= DANGER_DAYS) return "danger";
  if (days <= WARNING_DAYS) return "warning";
  if (days <= NOTICE_DAYS) return "notice";
  return "ok";
}

/** Whether the stored RDAP check is missing or older than `RECHECK_AFTER_DAYS` at `now`. */
export function checkIsStale(checkedAt: string | null, now: number): boolean {
  if (checkedAt === null) return true;
  const time = Date.parse(checkedAt);
  return Number.isNaN(time) || now - time > RECHECK_AFTER_DAYS * DAY_MS;
}

/** A top-level domain the public RDAP service does not cover: its date is typed by hand, nothing is asked. */
export function hasNoRdap(domain: string): boolean {
  return domain === "gr" || domain.endsWith(".gr");
}
