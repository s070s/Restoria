/**
 * The sites' own clock (plan 53 CODE-009/010): every site is a Greek practice, so a date the owner types (an
 * announcement's first and last day) and the date a publish prints («last updated») are days in Greece, the same for
 * every visitor and every build machine. Pure, so the build and the visitor's browser agree.
 */

/** The time zone every site's dates are days in. */
export const SITE_TIME_ZONE = "Europe/Athens";

const MINUTE_MS = 60_000;

/** Reads an instant's wall clock in the site's time zone. */
const SITE_CLOCK = new Intl.DateTimeFormat("en-US", {
  timeZone: SITE_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** The site's wall clock at `instant`, as numbers. */
function siteClock(instant: number): { year: number; month: number; day: number; hour: number; minute: number } {
  const parts = Object.fromEntries(SITE_CLOCK.formatToParts(instant).map((part) => [part.type, Number(part.value)]));
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour, minute: parts.minute };
}

/** How far the site's wall clock is ahead of UTC at `instant` (Greece: 2 hours in winter, 3 in summer). */
function siteOffsetMs(instant: number): number {
  const clock = siteClock(instant);
  const wallAsUtc = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute);
  const wholeMinute = Math.floor(instant / MINUTE_MS) * MINUTE_MS;
  return wallAsUtc - wholeMinute;
}

/**
 * The instant the day `year`-`month`-`day` (month 1–12) starts in the site's time zone. A day past the month's end
 * rolls over (`day + 1` is the next day). Greece changes its clocks at 03:00/04:00, never at midnight, so one
 * correction of the offset is exact.
 */
export function siteDayStart(year: number, month: number, day: number): number {
  const midnightUtc = Date.UTC(year, month - 1, day);
  const guess = midnightUtc - siteOffsetMs(midnightUtc);
  return midnightUtc - siteOffsetMs(guess);
}

/** The date at `instant` in the site's time zone, as `YYYY-MM-DD`. */
export function siteDate(instant: number): string {
  const { year, month, day } = siteClock(instant);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The weekday (0 = Sunday … 6 = Saturday) and the minutes since midnight at `instant`, on the site's clock (opening hours, UXF-37). */
export function siteWeekdayAndMinutes(instant: number): { dayIndex: number; minutes: number } {
  const { year, month, day, hour, minute } = siteClock(instant);
  // The calendar date alone decides the weekday, so UTC arithmetic on it is exact whatever the machine's zone.
  const dayIndex = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { dayIndex, minutes: hour * 60 + minute };
}

/** The Athens day of `iso` as `dd/mm/yyyy` (the date half of `formatOperatorDateTime`); an unparseable value comes back as it came. */
export function formatOperatorDate(iso: string): string {
  const instant = Date.parse(iso);
  if (Number.isNaN(instant)) return iso;
  const { year, month, day } = siteClock(instant);
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

/**
 * The one way the editor and the control plane print a date and time for the Owner (UXF-17): Athens time whatever
 * the browser's zone, `dd/mm/yyyy HH:mm` on a 24-hour clock, no seconds, the same in both interface languages. An
 * unparseable value is returned as it came, never "Invalid Date".
 */
export function formatOperatorDateTime(iso: string): string {
  const instant = Date.parse(iso);
  if (Number.isNaN(instant)) return iso;
  const { year, month, day, hour, minute } = siteClock(instant);
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return `${twoDigits(day)}/${twoDigits(month)}/${year} ${twoDigits(hour)}:${twoDigits(minute)}`;
}
