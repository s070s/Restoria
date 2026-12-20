import { coversMinute, DAY_ORDER, isOpenAtTime } from "@/lib/shop-pure";
import { siteDate, siteWeekdayAndMinutes } from "@/lib/site-time";
import type { DayHours, TimeRange, Weekday } from "@/lib/types";

/** A stretch of days the office is closed whatever the weekly hours say: `YYYY-MM-DD`, both ends included, with the reason in the page's language (or `""`). */
export interface HoursClosure {
  from: string;
  to: string;
  label?: string;
}

/** The next opening of a closed office: the weekday and the clock time, and whether it is later today. */
interface NextOpening {
  day: Weekday;
  time: string;
  sameDay: boolean;
}

/**
 * What the «open now» line says. `closedUntil` (the last closed day) is set inside a closure; `openUntil` while open;
 * `opensNext` when closed outside a closure and the week has an opening within the next seven days.
 */
export interface HoursStatus {
  today: Weekday;
  open: boolean;
  openUntil?: string;
  opensNext?: NextOpening;
  closedUntil?: { date: string; label: string };
}

/** The week is looked through for the next opening this many days ahead (a closed weekday comes back a week later). */
const DAYS_AHEAD = 7;

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const DAY_MS = 86_400_000;

const toMinutes = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * MINUTES_PER_HOUR + minute;
};

/** `YYYY-MM-DD` plus `days` calendar days (UTC arithmetic on the date alone, so it is exact in every zone). */
function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The closures that cover `isoDate`; ISO dates compare correctly as text. */
function closuresCovering(closures: readonly HoursClosure[], isoDate: string): HoursClosure[] {
  return closures.filter((closure) => closure.from <= isoDate && isoDate <= closure.to);
}

/** A range's close in minutes from its own day's midnight: a range that runs past midnight ends after 24:00. */
function closeMinutesOf(range: TimeRange): number {
  const close = toMinutes(range.close);
  return close <= toMinutes(range.open) ? close + MINUTES_PER_DAY : close;
}

/**
 * The close of `range`, carried on through the day's ranges that start before it ends: 09–13 then 13–17 is open until
 * 17:00, not 13:00 (the schema keeps back-to-back and overlapping ranges as written).
 */
function stretchClose(ranges: readonly TimeRange[], range: TimeRange): string {
  let current = range;
  // Each step moves to a range that ends later, so there are at most as many steps as ranges.
  for (let step = 0; step < ranges.length; step++) {
    const end = closeMinutesOf(current);
    const next = ranges.find((other) => toMinutes(other.open) <= end && closeMinutesOf(other) > end);
    if (!next) break;
    current = next;
  }
  return current.close;
}

/** The close time of the range that holds `minutes` today, or of yesterday's range that runs past midnight into now. */
function closingTimeAt(hours: readonly DayHours[], dayIndex: number, minutes: number): string | undefined {
  const rowOf = (index: number) => hours.find((row) => row.day === DAY_ORDER[(index + 7) % 7]);
  const today = rowOf(dayIndex);
  const holdingToday = today?.open ? today.ranges.find((range) => coversMinute(range, minutes, false)) : undefined;
  if (holdingToday && today) return stretchClose(today.ranges, holdingToday);
  const yesterday = rowOf(dayIndex - 1);
  const holdingYesterday = yesterday?.open ? yesterday.ranges.find((range) => coversMinute(range, minutes, true)) : undefined;
  return holdingYesterday?.close;
}

/** The earliest opening time of `row` after `afterMinutes` (use -1 for the whole day), or `undefined`. */
function firstOpeningAfter(row: DayHours | undefined, afterMinutes: number): string | undefined {
  if (!row?.open) return undefined;
  const times = row.ranges.map((range) => range.open).filter((open) => toMinutes(open) > afterMinutes);
  return times.sort((a, b) => toMinutes(a) - toMinutes(b))[0];
}

/** The next opening from now: later today, else the first coming day (inside the next week) that is not closed by a closure. */
function nextOpening(hours: readonly DayHours[], closures: readonly HoursClosure[], today: string, dayIndex: number, minutes: number): NextOpening | undefined {
  for (let ahead = 0; ahead <= DAYS_AHEAD; ahead++) {
    const weekday = DAY_ORDER[(dayIndex + ahead) % 7];
    const closedByClosure = ahead > 0 && closuresCovering(closures, addDays(today, ahead)).length > 0;
    const time = closedByClosure ? undefined : firstOpeningAfter(hours.find((row) => row.day === weekday), ahead === 0 ? minutes : -1);
    if (time) return { day: weekday, time, sameDay: ahead === 0 };
  }
  return undefined;
}

/**
 * Which day of the week it is, whether the office is open at `instant`, and what changes next, on the site's own
 * clock (Europe/Athens, `SITE_TIME_ZONE`): the same answer for every visitor, whatever zone their device is in
 * (UXF-37). A closure (`contact.closures`) that covers the Athens date makes the office closed until its last day
 * (the longest of overlapping ones). Read in the browser, never at build time: the site is a static export, so a
 * build-time answer would be wrong an hour later.
 */
export function hoursStatusAt(hours: readonly DayHours[], instant: number, closures: readonly HoursClosure[] = []): HoursStatus {
  const { dayIndex, minutes } = siteWeekdayAndMinutes(instant);
  const today = DAY_ORDER[dayIndex];
  const todayDate = siteDate(instant);

  const covering = closuresCovering(closures, todayDate);
  if (covering.length > 0) {
    const longest = covering.reduce((best, closure) => (closure.to > best.to ? closure : best));
    return { today, open: false, closedUntil: { date: longest.to, label: longest.label ?? "" } };
  }

  if (isOpenAtTime(hours, dayIndex, minutes)) {
    return { today, open: true, openUntil: closingTimeAt(hours, dayIndex, minutes) };
  }
  return { today, open: false, opensNext: nextOpening(hours, closures, todayDate, dayIndex, minutes) };
}

/** Today's opening hours: the day's ranges, or closed. */
type TodayHours = { open: true; ranges: TimeRange[] } | { open: false };

/** What the office's day at `instant` looks like on the site's own clock (as `hoursStatusAt`): closed on a closed or missing
 *  weekday and inside a closure. */
export function todayHoursAt(hours: readonly DayHours[], instant: number, closures: readonly HoursClosure[] = []): TodayHours {
  const { dayIndex } = siteWeekdayAndMinutes(instant);
  const day = DAY_ORDER[dayIndex];
  if (closuresCovering(closures, siteDate(instant)).length > 0) return { open: false };
  const row = hours.find((entry) => entry.day === day);
  return row && row.open && row.ranges.length > 0 ? { open: true, ranges: [...row.ranges] } : { open: false };
}
