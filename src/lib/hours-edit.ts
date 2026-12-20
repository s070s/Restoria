/**
 * What the opening-hours form does when a day is ticked or a range is removed, and what it says about a range
 * (audit 38 SITE-01, SITE-02, SITE-12). Pure, so `npm test` pins it; the form is `HoursForm` in
 * `src/app/admin/hours-form.tsx`.
 */
import { TIME_PATTERN, type TimeRange } from "@/lib/hours";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";

type DayHours = Content["contact"]["hours"][number];

/** A weekday of the opening-hours form: the day, whether it is open, and its stretches (what the site keeps). */
export type HoursDay = DayHours;

/** The weekdays as the editor names them, in Greek (the keys of their English entries). */
export const WEEKDAY_LABELS_EL: Record<DayHours["day"], string> = {
  monday: "Δευτέρα",
  tuesday: "Τρίτη",
  wednesday: "Τετάρτη",
  thursday: "Πέμπτη",
  friday: "Παρασκευή",
  saturday: "Σάββατο",
  sunday: "Κυριακή",
};

/** A weekday's name in the editor's interface language. */
export function weekdayLabel(day: DayHours["day"]): string {
  return ui(WEEKDAY_LABELS_EL[day]);
}

/** The hours a day gets when it is ticked open and no other day can lend its own. */
export const DEFAULT_RANGE: Readonly<TimeRange> = { open: "09:00", close: "17:00" };

/** A copy of each range, so two days never share one object. */
function copyRanges(ranges: readonly TimeRange[]): TimeRange[] {
  return ranges.map((range) => ({ ...range }));
}

/**
 * The hours of the open day nearest to day `index` (the one before it wins a tie), else `DEFAULT_RANGE`: what a
 * day gets when ticked open with no hours, so the preview, the data and the form agree.
 */
export function rangesForTickedDay(days: readonly DayHours[], index: number): TimeRange[] {
  for (let distance = 1; distance < days.length; distance += 1) {
    const candidates = [days[index - distance], days[index + distance]];
    const lender = candidates.find((day) => day !== undefined && day.open && day.ranges.length > 0);
    if (lender) return copyRanges(lender.ranges);
  }
  return [{ ...DEFAULT_RANGE }];
}

/** What changes in day `index` when its box is ticked or unticked. */
export function dayPatchForTick(days: readonly DayHours[], index: number, open: boolean): Partial<DayHours> {
  const day = days[index];
  if (!open || day.ranges.length > 0) return { open };
  return { open, ranges: rangesForTickedDay(days, index) };
}

/** The stretch «+ δεύτερο διάστημα» adds: the evening one of a split day. */
const SECOND_STRETCH: Readonly<TimeRange> = { open: "17:00", close: "21:00" };

/** What changes in `day` when it is split: the evening stretch after the ones it has. */
export function dayPatchForSecondStretch(day: DayHours): Partial<DayHours> {
  return { ranges: [...day.ranges, { ...SECOND_STRETCH }] };
}

/** Whether the day is open with one stretch, so «+ δεύτερο διάστημα» can split it. */
export function canSplitDay(day: DayHours): boolean {
  return day.open && day.ranges.length === 1;
}

/** What changes in `day` when range `rangeIndex` is removed: a day left without hours is closed, as the site reads it. */
export function dayPatchForRemovedRange(day: DayHours, rangeIndex: number): Partial<DayHours> {
  const ranges = day.ranges.filter((_, index) => index !== rangeIndex);
  return ranges.length === 0 ? { open: false, ranges } : { ranges };
}

const CLOSING_BEFORE_OPENING =
  "Η ώρα κλεισίματος είναι πριν από την ώρα ανοίγματος. Ελέγξτε τις ώρες· ο ιστότοπος θα τις εμφανίσει όπως τις γράψατε.";

/** The minutes after midnight of a clock time such as «09:00» or «9.30», or `null` when it is not one. */
function minutesOf(time: string): number | null {
  if (!TIME_PATTERN.test(time)) return null;
  const [hours, minutes] = time.split(/[:.]/).map(Number);
  return hours * 60 + minutes;
}

// ---------------------------------------------------------------------------------------------------------
// «Ίδιο για όλες τις καθημερινές»: one click instead of typing the same hours five times (UXF-34)

/** The days Monday's hours can be copied to: Tuesday to Friday. */
type HoursCopyTarget = "weekdays";

const WORKING_DAYS_AFTER_MONDAY: ReadonlySet<DayHours["day"]> = new Set(["tuesday", "wednesday", "thursday", "friday"]);

/**
 * The week with Monday's hours (its tick and its stretches) copied to Tue–Fri (`"weekdays"`); the days not copied,
 * Saturday, Sunday and Monday itself, stay as they are. Each target gets its own copy of the
 * stretches, so editing one day never moves another. A week with no Monday comes back unchanged.
 */
export function daysAfterCopyingMonday(days: readonly DayHours[], target: HoursCopyTarget): DayHours[] {
  const monday = days.find((day) => day.day === "monday");
  if (!monday) return [...days];
  return days.map((day) => {
    if (day.day === "monday") return day;
    const copied = target === "weekdays" && WORKING_DAYS_AFTER_MONDAY.has(day.day);
    return copied ? { ...day, open: monday.open, ranges: copyRanges(monday.ranges) } : day;
  });
}

/** The days each copy target changes, in Greek (the keys of their English entries). */
const HOURS_COPY_DAYS_EL: Readonly<Record<HoursCopyTarget, string>> = { weekdays: "Τρίτη–Παρασκευή" };

/** What a copy says once it is done (a polite status line): which days changed, and how to undo it (the editor's own undo). */
export function copyMondayAnnouncement(target: HoursCopyTarget): string {
  return ui("Οι ώρες της Δευτέρας αντιγράφηκαν: {days}. Αναίρεση με Ctrl+Z.", { days: ui(HOURS_COPY_DAYS_EL[target]) });
}

/** A copy with the week it produced, so the status line can tell when the week has since changed (undo, outside edit). */
export interface HoursCopyResult {
  target: HoursCopyTarget;
  days: readonly DayHours[];
}

/** What a copy says where there is no Ctrl+Z to point at (the «Νέος πελάτης…» dialog): which days changed. */
function copyMondayAnnouncementWithoutUndo(target: HoursCopyTarget): string {
  return ui("Οι ώρες της Δευτέρας αντιγράφηκαν: {days}.", { days: ui(HOURS_COPY_DAYS_EL[target]) });
}

/**
 * The status line for the last copy: its sentence while the week is still the one the copy made, else nothing
 * (UXF-34 re-review L-C). `undoHint` false leaves out «Αναίρεση με Ctrl+Z.», for a form that has no undo.
 */
export function copyAnnouncementFor(copied: HoursCopyResult | null, value: readonly DayHours[], undoHint = true): string {
  if (!copied || copied.days !== value) return "";
  return undoHint ? copyMondayAnnouncement(copied.target) : copyMondayAnnouncementWithoutUndo(copied.target);
}

const CLOCK_TIME_REQUIRED = "{day}: γράψτε ώρα στη μορφή ΩΩ:ΛΛ, π.χ. 09:00.";

/** The first open day whose stretch has a time that is not a clock time (a cleared time field), said in a sentence, or `null`. */
export function hoursProblem(days: readonly DayHours[]): string | null {
  for (const day of days) {
    if (!day.open) continue;
    const incomplete = day.ranges.some((range) => !TIME_PATTERN.test(range.open) || !TIME_PATTERN.test(range.close));
    if (incomplete) return ui(CLOCK_TIME_REQUIRED, { day: weekdayLabel(day.day) });
  }
  return null;
}

/** A time typed the way people write it: «9», «9.30», «9,30», «09:00», «930», «1730» as «ΩΩ:ΛΛ», or `null` when it is not a time. */
export function parseTypedTime(text: string): string | null {
  const typed = text.trim();
  let hours: number;
  let minutes: number;
  if (/^\d{1,2}$/.test(typed)) {
    hours = Number(typed);
    minutes = 0;
  } else if (/^\d{1,2}[:.,]\d{2}$/.test(typed)) {
    [hours, minutes] = typed.split(/[:.,]/).map(Number);
  } else if (/^\d{3,4}$/.test(typed)) {
    hours = Number(typed.slice(0, -2));
    minutes = Number(typed.slice(-2));
  } else {
    return null;
  }
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

const FIRST_STEP_HOUR = 7;
const LAST_STEP_HOUR = 22;

/** The times the time fields suggest: every half hour from 07:00 to 22:00. */
export const HOURS_STEP_TIMES: readonly string[] = Array.from({ length: (LAST_STEP_HOUR - FIRST_STEP_HOUR) * 2 + 1 }, (_, step) => {
  const hours = FIRST_STEP_HOUR + Math.floor(step / 2);
  return `${String(hours).padStart(2, "0")}:${step % 2 === 0 ? "00" : "30"}`;
});

const STRETCHES_OVERLAP = "Τα διαστήματα της ημέρας επικαλύπτονται· το καθένα πρέπει να αρχίζει μετά το τέλος του προηγούμενου.";

/**
 * The one problem to say under a day's row, or `null`: an unreadable time, a stretch that closes at or before it opens,
 * or stretches that overlap (checked in opening order). A closed day has none. Words only: the save refuses just an unreadable time.
 */
export function dayRowProblem(day: HoursDay): string | null {
  if (!day.open) return null;
  const name = weekdayLabel(day.day);
  const incomplete = day.ranges.some((range) => !TIME_PATTERN.test(range.open) || !TIME_PATTERN.test(range.close));
  if (incomplete) return ui(CLOCK_TIME_REQUIRED, { day: name });
  const spans = day.ranges.map((range) => ({ opens: minutesOf(range.open) ?? 0, closes: minutesOf(range.close) ?? 0 }));
  if (spans.some((span) => span.closes <= span.opens)) return `${name}: ${ui(CLOSING_BEFORE_OPENING)}`;
  const byOpening = [...spans].sort((first, second) => first.opens - second.opens);
  const overlaps = byOpening.some((span, index) => index > 0 && span.opens < byOpening[index - 1].closes);
  return overlaps ? `${name}: ${ui(STRETCHES_OVERLAP)}` : null;
}

// ---------------------------------------------------------------------------------------------------------
// The usual schedules («Συνηθισμένο ωράριο») and a one-line summary of a week (RS-UX-SCHEDULE)

/** A usual weekly schedule: its stretches per day, written «ΩΩ:ΛΛ-ΩΩ:ΛΛ» as a client file writes them; a day left out is closed. */
interface HoursSchedule {
  readonly id: string;
  readonly label: string;
  readonly week: Readonly<Partial<Record<DayHours["day"], readonly string[]>>>;
}

const WORKING_DAYS: readonly DayHours["day"][] = ["monday", "tuesday", "wednesday", "thursday", "friday"];

/** The same stretches on Monday to Friday. */
function sameEveryWorkingDay(ranges: readonly string[]): HoursSchedule["week"] {
  return Object.fromEntries(WORKING_DAYS.map((day) => [day, ranges]));
}

/** The usual schedules, in the order the drop-down lists them (the first two stay where the tests expect them). No «only by appointment»: the stored hours cannot say it. */
export const HOURS_SCHEDULES: readonly HoursSchedule[] = [
  { id: "weekdays-day", label: "Δευ–Παρ 09:00–17:00", week: sameEveryWorkingDay(["09:00-17:00"]) },
  { id: "weekdays-split", label: "Δευ–Παρ 09:00–14:00 & 17:00–21:00", week: sameEveryWorkingDay(["09:00-14:00", "17:00-21:00"]) },
  { id: "weekdays-morning", label: "Δευ–Παρ 09:00–14:00", week: sameEveryWorkingDay(["09:00-14:00"]) },
  {
    id: "mornings-two-evenings",
    label: "Δευ–Παρ 09:00–14:00 · Τρι, Πεμ επίσης 17:00–21:00",
    week: {
      monday: ["09:00-14:00"],
      tuesday: ["09:00-14:00", "17:00-21:00"],
      wednesday: ["09:00-14:00"],
      thursday: ["09:00-14:00", "17:00-21:00"],
      friday: ["09:00-14:00"],
    },
  },
  {
    id: "alternating",
    label: "Δευ, Τετ, Παρ 09:00–14:00 · Τρι, Πεμ 17:00–21:00",
    week: { monday: ["09:00-14:00"], tuesday: ["17:00-21:00"], wednesday: ["09:00-14:00"], thursday: ["17:00-21:00"], friday: ["09:00-14:00"] },
  },
];

/** `"09:00-14:00"` as its two times. */
export function rangeOfText(text: string): { open: string; close: string } {
  const [open, close] = text.split("-");
  return { open, close };
}

/** The seven days of a schedule, Monday first: a day with stretches is open, any other is closed with none. */
export function daysOfSchedule(schedule: HoursSchedule): HoursDay[] {
  return (Object.keys(WEEKDAY_LABELS_EL) as DayHours["day"][]).map((day) => {
    const ranges = (schedule.week[day] ?? []).map(rangeOfText);
    return { day, open: ranges.length > 0, ranges };
  });
}

/** Whether two days are the same shape: both closed (whatever stretches a closed day keeps), or both open with the same stretches in order. */
function sameShape(first: DayHours, second: DayHours): boolean {
  if (first.open !== second.open) return false;
  if (!first.open) return true;
  if (first.ranges.length !== second.ranges.length) return false;
  return first.ranges.every((range, index) => range.open === second.ranges[index].open && range.close === second.ranges[index].close);
}

/** The id of the first usual schedule the week is exactly (a closed day matches a closed day), or `null` for a week of the Owner's own. */
export function scheduleIdOf(days: readonly HoursDay[]): string | null {
  if (days.length !== 7) return null;
  const match = HOURS_SCHEDULES.find((schedule) => {
    const expected = daysOfSchedule(schedule);
    return expected.every((day, index) => days[index].day === day.day && sameShape(days[index], day));
  });
  return match ? match.id : null;
}

/**
 * The week of the Owner's own to hold on to before a choice of «Συνηθισμένο ωράριο» can write over it (the arrow keys of
 * a closed drop-down choose every line they pass, and «Νέος πελάτης…» has no undo): the shown week when it is no usual
 * schedule and hours are set, else the one already held.
 */
export function customWeekToHold(shown: readonly HoursDay[], held: readonly HoursDay[] | null, laterChosen: boolean): readonly HoursDay[] | null {
  return !laterChosen && scheduleIdOf(shown) === null ? shown : held;
}

/**
 * The week «Δικό μου ωράριο…» brings: the held one; with none, leaving «Αργότερα» starts the grid from the first usual
 * week, not from nothing; `null` keeps the shown week.
 */
export function weekOfCustomChoice(held: readonly HoursDay[] | null, laterChosen: boolean): HoursDay[] | null {
  if (held) return [...held];
  return laterChosen ? daysOfSchedule(HOURS_SCHEDULES[0]) : null;
}

/** The short day names, in Greek (the keys of their English entries). */
export const WEEKDAY_SHORT_EL: Readonly<Record<DayHours["day"], string>> = {
  monday: "Δευ",
  tuesday: "Τρι",
  wednesday: "Τετ",
  thursday: "Πεμ",
  friday: "Παρ",
  saturday: "Σαβ",
  sunday: "Κυρ",
};

/** «Δευ» for one day, «Δευ–Παρ» for a run of days. */
function dayRunName(run: readonly DayHours[]): string {
  const first = ui(WEEKDAY_SHORT_EL[run[0].day]);
  if (run.length === 1) return first;
  return `${first}–${ui(WEEKDAY_SHORT_EL[run[run.length - 1].day])}`;
}

/** A day's stretches as «09:00–14:00 & 17:00–21:00». */
function rangesText(day: DayHours): string {
  return day.ranges.map((range) => `${range.open}–${range.close}`).join(" & ");
}

/**
 * The week in one line: consecutive days of the same shape are one group, «Δευ–Παρ 09:00–14:00 & 17:00–21:00»,
 * closed groups «Σαβ–Κυρ: κλειστά», groups joined by « · »; a week closed every day says so in one sentence.
 */
export function weekSummary(days: readonly HoursDay[]): string {
  const runs: DayHours[][] = [];
  for (const day of days) {
    const last = runs[runs.length - 1];
    if (last && sameShape(last[0], day)) last.push(day);
    else runs.push([day]);
  }
  if (runs.every((run) => !run[0].open)) return ui("Κλειστά όλες τις ημέρες");
  return runs
    .map((run) => {
      const name = dayRunName(run);
      return run[0].open ? `${name} ${rangesText(run[0])}` : ui("{days}: κλειστά", { days: name });
    })
    .join(" · ");
}
