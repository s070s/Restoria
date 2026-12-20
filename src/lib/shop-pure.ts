import type { TimeRange } from "@/lib/hours";
import type { DayHours, Weekday } from "@/lib/types";

/**
 * Content-free contact helpers — nothing here reads `content.json`, so the
 * `/admin` live preview can import them without `shop.ts`'s built bindings
 * (live-preview design §A2, Unit 1). Moved here from `shop.ts` verbatim;
 * `shop.ts` re-exports `phoneDisplay` for existing callers.
 */

// Legacy site order (sunday-first) kept for type/display compatibility.
export const DAY_ORDER: Weekday[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

/** The week as the site's hours table lists it: Monday first (`contact-details`, the «Ωράριο» list source). */
export const WEEK_FROM_MONDAY: Weekday[] = [...DAY_ORDER.slice(1), DAY_ORDER[0]];

const parseTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/**
 * Whether `minutes` falls inside one range.
 *
 * A range whose close is at or before its open runs past midnight
 * ("19:00-01:00"): its evening half belongs to the range's own day and its
 * after-midnight tail to the *next* calendar day, which is what
 * `fromPreviousDay` selects between. "24:00" is a normal same-day close.
 */
export function coversMinute(
  range: TimeRange,
  minutes: number,
  fromPreviousDay: boolean,
): boolean {
  const from = parseTime(range.open);
  const to = parseTime(range.close);
  const overnight = to <= from;
  if (fromPreviousDay) return overnight && minutes < to;
  return overnight ? minutes >= from : minutes >= from && minutes < to;
}

/**
 * Pure open/closed check for a given local weekday + minutes-since-midnight.
 * Separated from timezone handling so it can be unit-tested deterministically.
 *
 * A day may hold several ranges (a clinic's "09:00-13:00, 17:00-20:00"), and
 * the business is open if *any* of them covers the minute — so the siesta between
 * two surgeries reads as closed. The previous day is consulted as well, for
 * the after-midnight tail of a range that started the night before.
 *
 * @param dayIndex 0=Sunday … 6=Saturday (matches `Date.getDay()`)
 * @param minutes  minutes since local midnight, 0…1439
 */
export function isOpenAtTime(
  hours: readonly DayHours[],
  dayIndex: number,
  minutes: number,
): boolean {
  const rowFor = (index: number) =>
    hours.find((h) => h.day === DAY_ORDER[((index % 7) + 7) % 7]);

  const covered = (index: number, fromPreviousDay: boolean) => {
    const row = rowFor(index);
    return Boolean(
      row?.open &&
        row.ranges.some((r) => coversMinute(r, minutes, fromPreviousDay)),
    );
  };

  return covered(dayIndex, false) || covered(dayIndex - 1, true);
}

/** tel: link without spaces, e.g. tel:+302101234567 */
export function phoneHref(contact: { phone: string }): string {
  return `tel:${contact.phone.replace(/\s/g, "")}`;
}

/**
 * Human-readable phone, e.g. "+30 210 1234567".
 *
 * Only a *confirmed* Greek number is regrouped: an optional `+30`/`0030`
 * country code followed by exactly ten national digits. Anything else — a
 * foreign client's number, a short code, an already-formatted string — is
 * returned exactly as the owner entered it. The old version blind-stripped
 * the first literal "+30" and re-prefixed, so "+441234567890" rendered as
 * "+30 +44 1234567890" and leaked that into schema.org via `json-ld.tsx`.
 */
export function phoneDisplay(contact: { phone: string }): string {
  const compact = contact.phone.replace(/[^\d+]/g, "");
  const greek = /^(?:\+30|0030)?(\d{10})$/.exec(compact);
  if (!greek) return contact.phone;
  const national = greek[1];
  return `+30 ${national.slice(0, 3)} ${national.slice(3)}`;
}
