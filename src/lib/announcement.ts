/**
 * When a site-wide announcement starts and stops being shown, and how it looks.
 *
 * Pure and separate from `content.ts` so it can be evaluated in two places:
 * once at build time, to avoid shipping a banner that was already stale when
 * the site was generated, and again in the browser, which is the only clock
 * that keeps running. This is a static export — `content.ts` used to make
 * this decision with `Date.now()` at module scope, so the banner documented
 * as self-expiring never expired at all: whatever the build decided was true
 * until someone happened to rebuild.
 */
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { siteDayStart } from "@/lib/site-time";

/**
 * `showUntil` is a date, not an instant, so the banner is shown through the
 * whole of that day rather than vanishing at its midnight.
 */
const ONE_DAY_MS = 86_400_000;

/**
 * The bar's two looks (plan 34, `announcement.tone`): `info` is the bar the
 * site always drew, `warning` a light amber one for something a visitor must
 * notice (changed hours, a closure). Stored optionally, so a document that
 * never set it reads `info` — the reader applies that default, never the
 * schema, which would write the key into every saved document.
 */
export const ANNOUNCEMENT_TONES = ["info", "warning"] as const;
export type AnnouncementTone = (typeof ANNOUNCEMENT_TONES)[number];
export const DEFAULT_ANNOUNCEMENT_TONE: AnnouncementTone = "info";

/** A stored tone, or the default when it is missing or not one of the two. */
export function announcementTone(value: unknown): AnnouncementTone {
  return (ANNOUNCEMENT_TONES as readonly unknown[]).includes(value) ? (value as AnnouncementTone) : DEFAULT_ANNOUNCEMENT_TONE;
}

/** A date alone (`2026-10-01`, what the editor's date field stores) as year, month and day; null for anything else. */
function bareDate(value: string): { year: number; month: number; day: number } | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  return day ? { year: Number(day[1]), month: Number(day[2]), day: Number(day[3]) } : null;
}

/**
 * Whether the banner's last day (`showUntil`) is over. A date alone ends at the midnight after that day in Greece
 * (`SITE_TIME_ZONE`, plan 53 CODE-009) for every visitor, the same clock `hasStarted` reads; a value with a time is
 * read as `Date` reads it, and the banner stays one more day after it.
 */
export function hasExpired(showUntil: string | null | undefined, now: number): boolean {
  if (!showUntil) return false;
  const until = new Date(showUntil).getTime();
  // An unparseable date hides nothing. The owner typed something wrong, and
  // silently swallowing their announcement is a worse answer than showing it.
  if (Number.isNaN(until)) return false;
  const date = bareDate(showUntil);
  if (!date) return now > until + ONE_DAY_MS;
  return now >= siteDayStart(date.year, date.month, date.day + 1);
}

/**
 * Whether the banner's start date (`showFrom`, a date like `showUntil`) has
 * come. The mirror image of `hasExpired`: shown from the start of the day it
 * names. Decided in the visitor's browser only — the build ships a banner
 * whose start is still ahead, since nothing rebuilds the site on that day.
 * No date, or one that does not parse, holds nothing back (same reason as
 * above).
 *
 * A date alone (`2026-10-01`, what the editor's date field stores) starts at
 * midnight in Greece (`SITE_TIME_ZONE`, plan 53 CODE-009) for every visitor,
 * not at UTC midnight — which `Date` would read it as, and which in Greece is
 * already 03:00 (02:00 in winter). A value with a time is read as `Date`
 * reads it.
 */
export function hasStarted(showFrom: string | null | undefined, now: number): boolean {
  if (!showFrom) return true;
  const parsed = new Date(showFrom).getTime();
  if (Number.isNaN(parsed)) return true;
  const date = bareDate(showFrom);
  const from = date ? siteDayStart(date.year, date.month, date.day) : parsed;
  return now >= from;
}

const DISMISSED_KEY_PREFIX = "announcement-dismissed";

/** A short, stable hash of the text (djb2, base 36): the storage key only has to tell two texts apart. */
function textHash(text: string): string {
  let hash = 5381;
  for (const character of text) hash = ((hash << 5) + hash + (character.codePointAt(0) ?? 0)) >>> 0;
  return hash.toString(36);
}

/** The storage key of one announcement's dismissal: a changed text is a new announcement and shows again. */
export function announcementDismissKey(message: string): string {
  return `${DISMISSED_KEY_PREFIX}:${textHash(message)}`;
}

/** Whether this browser dismissed this announcement; kept in `localStorage`, so a new tab or visit remembers it. */
export function isAnnouncementDismissed(message: string): boolean {
  return readStorage("local", announcementDismissKey(message)) === "1";
}

/** Remembers the dismissal; never throws (a browser that blocks site data keeps it for this page only). */
export function dismissAnnouncement(message: string): void {
  writeStorage("local", announcementDismissKey(message), "1");
}
