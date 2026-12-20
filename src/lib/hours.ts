/**
 * Opening-hours parsing, shared by `schema.ts` (which normalizes content on
 * load) and `shop.ts` (which asks whether a moment falls inside them).
 *
 * It lives in its own module with no local imports so those two can both use
 * it without a cycle.
 */

/** One continuous stretch of a day, as clock times ("09:00", "13:00"). */
export interface TimeRange {
  open: string;
  close: string;
}

/**
 * A single clock time as authored: "9:00", "09:00" or the dotted "9.00" form
 * common in Greek listings. Kept permissive on purpose — `normalizeDayHours`
 * canonicalizes what this matches; the schema reuses it so a hand-written
 * `ranges` entry is validated rather than trusted.
 */
export const TIME_PATTERN = /^\d{1,2}[:.][0-5]\d$/;

/**
 * A whole range: two clock times joined by a separator that means "until".
 *
 * Anchored on the SEPARATOR, not on the times. The first version of this
 * parser collected every clock token and paired them positionally, which
 * fabricated hours out of incidental numbers: given
 * "12:00-16:00 (τελευταία παραγγελία 15:45), 19:00-23:00" it returned
 * 12:00-16:00 and an invented 15:45-19:00, silently swallowing the real
 * evening service. Requiring a separator between the two halves means a time
 * that is not part of a range is ignored instead of absorbed.
 */
const RANGE =
  /(\d{1,2})[:.]([0-5]\d)\s*(?:[-‐-―−]|έως|to|until)\s*(\d{1,2})[:.]([0-5]\d)/giu;

/** "9", "00" -> "09:00"; null when the clock time cannot exist. */
function clock(hours: string, minutes: string): string | null {
  const h = Number(hours);
  if (h > 24 || (h === 24 && minutes !== "00")) return null;
  return `${String(h).padStart(2, "0")}:${minutes}`;
}

/**
 * Read a hand-authored hours string into ranges.
 *
 * Deliberately separator-agnostic: `times` is typed by owners in
 * `content.json` and by importers, and has already arrived as an
 * ASCII hyphen, an en-dash, an em-dash with spaces, two ranges joined by
 * "και", and the dotted "9.00" form. Anchoring on one spelling meant a new one
 * silently produced NaN bounds and a day that read as closed at every minute.
 *
 * Anything that is not a well-formed range is skipped rather than guessed at,
 * and an impossible clock time ("25:00", "12:60") is rejected outright — this
 * feeds schema.org via `json-ld.tsx`, so a wrong value is published, not just
 * displayed.
 */
export function parseRanges(times: string | null | undefined): TimeRange[] {
  if (!times) return [];
  const ranges: TimeRange[] = [];
  for (const m of times.matchAll(RANGE)) {
    const open = clock(m[1], m[2]);
    const close = clock(m[3], m[4]);
    if (open && close) ranges.push({ open, close });
  }
  return ranges;
}

/**
 * Ranges back to one display string: "09:00-13:00, 17:00-20:00".
 *
 * The canonical form the hours table and the legacy `times` field both use —
 * so a split shift reads the way an owner would write it.
 */
export function formatRanges(ranges: TimeRange[]): string {
  return ranges.map(formatRange).join(", ");
}

/** One range as the site prints it: "09:00-13:00". */
export function formatRange(range: TimeRange): string {
  return `${range.open}-${range.close}`;
}

/** A day as it may appear in `content.json`: either shape, or both. */
interface RawDayHours<Day extends string = string> {
  day: Day;
  open: boolean;
  times?: string | null;
  ranges?: TimeRange[];
}

/** A day after normalization: `ranges` is the only source of truth. */
interface NormalizedDayHours<Day extends string = string> {
  day: Day;
  open: boolean;
  ranges: TimeRange[];
}

/**
 * Collapse either authored shape into `ranges`.
 *
 * `ranges` wins when both are present, so a site can migrate one day at a time
 * and a `times` string left behind after the migration cannot resurrect old
 * hours. A day flagged `open` whose hours parse to nothing is reported closed:
 * that is what every consumer already does with it (`isOpenAtTime` returns
 * false, the hours table would otherwise print an empty cell instead of
 * "Κλειστά"), so saying so once here keeps them from disagreeing.
 */
export function normalizeDayHours<Day extends string>(
  day: RawDayHours<Day>,
): NormalizedDayHours<Day> {
  // Hand-written `ranges` go through the same canonicalization as a parsed
  // `times` string, so "9:00" and "9.00" reach json-ld.tsx as "09:00" —
  // schema.org has no single-digit hour.
  const ranges = day.ranges
    ? day.ranges.flatMap((r) => parseRanges(`${r.open}-${r.close}`))
    : parseRanges(day.times);
  return { day: day.day, open: day.open && ranges.length > 0, ranges };
}
