import { siteDate } from "@/lib/site-time";
import type { Locale } from "@/lib/types";

/**
 * The BCP 47 tag each site locale formats as. `Locale` is a bare language
 * code; Intl needs the region for the decimal separator and the month
 * names.
 */
const INTL_LOCALE: Record<Locale, string> = { el: "el-GR", en: "en-GB" };

export function intlLocale(locale: Locale): string {
  return INTL_LOCALE[locale];
}

/** A bare ISO calendar date, optionally followed by a time we ignore. */
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/;

/**
 * The month and year of an ISO date, in the visitor's language —
 * "2026-07-22" + "el" -> "Ιούλιος 2026", + "en" -> "July 2026".
 * `null` when the value is not a date this function is willing to print.
 *
 * Month precision, not day: the rating this exists to stamp is an aggregate
 * accumulated over years, and `asOf`'s day records only when an operator ran
 * the capture. Greek agrees — month+year is the nominative «Ιούλιος 2026»,
 * which sits correctly in an apposition, where day precision would force the
 * genitive «22 Ιουλίου 2026».
 *
 * `null` rather than a fallback string, and `null` rather than throwing: a
 * caller with no printable date falls back to its own undated copy. That is
 * `announcement.ts`'s "an unparseable date hides nothing" rule applied to a
 * different consequence — a bad date never suppresses the rating, only the
 * date.
 *
 * Only the calendar-date part is read; any time or offset after the "T" is
 * discarded, so "2026-08-01T00:30:00+03:00" is August 2026 even though that
 * instant is July in UTC. That is correct for a calendar stamp.
 */
export function formatMonthYear(
  iso: string | null | undefined,
  locale: Locale,
): string | null {
  if (!iso) return null;
  // Hand-parsed rather than handed to `new Date()`, which accepts "July 2026",
  // "2026" and a dozen other shapes and would print a month the content never
  // stated.
  const match = ISO_DATE.exec(iso.trim());
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  // `Date.UTC` rolls "2026-13-45" over into 2027, "2026-02-29" into March, and
  // maps a two-digit year into 1900+n — so "0026-07-22" would otherwise print
  // «Ιούλιος 1926». Round-tripping all three parts rejects all three.
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return null;
  }
  return new Intl.DateTimeFormat(intlLocale(locale), {
    year: "numeric",
    month: "long",
    // Mandatory. A calendar date becomes UTC midnight, so formatted in a build
    // machine's zone west of UTC "2026-08-01" renders as July 2026 — a month,
    // and at a year boundary a year, that the content never said.
    timeZone: "UTC",
  }).format(date);
}

/**
 * The month and year a publish prints at `now` («last updated»): the build's date in Greece (plan 53 CODE-010), so a
 * publish at 00:30 on 1 November says November, whatever the build machine's zone.
 */
export function siteMonthYear(locale: Locale, now: number = Date.now()): string | null {
  return formatMonthYear(siteDate(now), locale);
}

/**
 * Day-precision sibling of `formatMonthYear`, for content — blog posts so
 * far — where the day itself is part of what's being communicated, not just
 * an operator's capture timestamp. Same hand-parsed `ISO_DATE`/`Date.UTC`
 * round-trip and the same `null`-on-anything-unparseable contract; see that
 * function's docs for why both exist.
 */
export function formatDate(iso: string | null | undefined, locale: Locale): string | null {
  if (!iso) return null;
  const match = ISO_DATE.exec(iso.trim());
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return null;
  }
  return new Intl.DateTimeFormat(intlLocale(locale), {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** A featured review's own date as the Owner pasted it: «18/07/2026» (day precision) or «07/2026» (month only). */
const REVIEW_DAY_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const REVIEW_MONTH_DATE = /^(\d{1,2})\/(\d{4})$/;

/** A review date in words for the page's language, with its machine-readable form for a `<time>` element. */
interface ReviewDate {
  /** «12 Αυγ 2026» / «12 Aug 2026», or «Ιουλ 2026» / «Jul 2026» when the review has no day. */
  text: string;
  /** «2026-08-12» or «2026-07». */
  iso: string;
}

/**
 * A review's `originalDate` in words (B6-11): «12/08/2026» → «12 Αυγ 2026», «07/2026» → «Ιουλ 2026». A raw
 * «12/08/2026» read as it stands is ambiguous between a day-first and a month-first reader. Any other shape, or a
 * day or month that does not exist («31/02/2026»), is `null`: the caller prints the stored text unchanged, never a
 * date the content did not say. Read as UTC for the same reason as `formatMonthYear`.
 */
export function formatReviewDate(raw: string | null | undefined, locale: Locale): ReviewDate | null {
  if (!raw) return null;
  const text = raw.trim();
  const dayMatch = REVIEW_DAY_DATE.exec(text);
  const monthMatch = REVIEW_MONTH_DATE.exec(text);
  const day = dayMatch ? Number(dayMatch[1]) : null;
  const month = Number(dayMatch ? dayMatch[2] : monthMatch?.[1]);
  const year = Number(dayMatch ? dayMatch[3] : monthMatch?.[2]);
  if (!dayMatch && !monthMatch) return null;
  const date = new Date(Date.UTC(year, month - 1, day ?? 1));
  // `Date.UTC` rolls «31/02» over into March: the round trip rejects a day or month that does not exist.
  const exists = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === (day ?? 1);
  if (!exists) return null;
  const monthPart = String(month).padStart(2, "0");
  const options: Intl.DateTimeFormatOptions = day === null ? { month: "short", year: "numeric", timeZone: "UTC" } : { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
  const formatted = new Intl.DateTimeFormat(intlLocale(locale), options).format(date);
  return { text: formatted, iso: day === null ? `${year}-${monthPart}` : `${year}-${monthPart}-${String(day).padStart(2, "0")}` };
}
