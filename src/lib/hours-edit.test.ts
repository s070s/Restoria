import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_RANGE,
  HOURS_SCHEDULES,
  dayPatchForRemovedRange,
  dayPatchForTick,
  HOURS_STEP_TIMES,
  dayRowProblem,
  daysOfSchedule,
  hoursProblem,
  parseTypedTime,
  rangesForTickedDay,
  scheduleIdOf,
  weekSummary,
} from "@/lib/hours-edit";
import { setUiLanguage } from "@/lib/ui-text";
import { normalizeDayHours } from "@/lib/hours";
import type { Content } from "@/lib/schema";

/** Audit 38 SITE-01, SITE-12: ticking a day gives it hours, removing the last hours closes it, odd ranges are said. */

type Day = Content["contact"]["hours"][number];
const day = (name: Day["day"], open: boolean, ...ranges: [string, string][]): Day => ({
  day: name,
  open,
  ranges: ranges.map(([from, to]) => ({ open: from, close: to })),
});

test("ticking a day with no hours copies the nearest open day's hours, else 09:00–17:00", () => {
  const week = [day("monday", true, ["08:00", "14:00"]), day("tuesday", false), day("wednesday", false), day("thursday", true, ["10:00", "18:00"])];
  assert.deepEqual(rangesForTickedDay(week, 1), [{ open: "08:00", close: "14:00" }], "the day before wins a tie");
  assert.deepEqual(rangesForTickedDay(week, 2), [{ open: "10:00", close: "18:00" }], "the nearer day after");
  assert.deepEqual(rangesForTickedDay([day("monday", false), day("tuesday", false)], 1), [DEFAULT_RANGE]);
  const copy = rangesForTickedDay(week, 1);
  copy[0].open = "11:11";
  assert.equal(week[0].ranges[0].open, "08:00", "a copy, not the lender's own object");
});

test("the patch of a tick: hours are added only when the day has none; unticking keeps what the day had", () => {
  const week = [day("monday", true, ["08:00", "14:00"]), day("tuesday", false), day("wednesday", false, ["09:00", "10:00"])];
  assert.deepEqual(dayPatchForTick(week, 1, true), { open: true, ranges: [{ open: "08:00", close: "14:00" }] });
  assert.deepEqual(dayPatchForTick(week, 2, true), { open: true }, "its own hours come back");
  assert.deepEqual(dayPatchForTick(week, 0, false), { open: false });
  // The result is what the schema keeps: an open day with hours stays open.
  const ticked = { ...week[1], ...dayPatchForTick(week, 1, true) };
  assert.equal(normalizeDayHours(ticked).open, true);
});

test("removing a day's last range closes the day; another range leaves it open", () => {
  assert.deepEqual(dayPatchForRemovedRange(day("monday", true, ["09:00", "13:00"]), 0), { open: false, ranges: [] });
  assert.deepEqual(dayPatchForRemovedRange(day("monday", true, ["09:00", "13:00"], ["17:00", "20:00"]), 0), {
    ranges: [{ open: "17:00", close: "20:00" }],
  });
});

test("an open day with a cleared time is a problem naming the day; closed days and complete hours are not", () => {
  assert.equal(hoursProblem([day("monday", true, ["09:00", "17:00"]), day("tuesday", false, ["", ""])]), null);
  assert.match(hoursProblem([day("monday", true, ["09:00", "17:00"]), day("tuesday", true, ["09:00", ""])]) ?? "", /^Τρίτη: γράψτε ώρα/);
});

// RS-UX-SCHEDULE-a: the usual schedules, the matcher and the one-line summary

const scheduleNamed = (id: string) => HOURS_SCHEDULES.find((schedule) => schedule.id === id)!;
const closedWeek = () => daysOfSchedule({ id: "closed", label: "", week: {} });

test("every usual schedule is seven days, Monday first, and scheduleIdOf finds it again", () => {
  for (const schedule of HOURS_SCHEDULES) {
    const week = daysOfSchedule(schedule);
    assert.deepEqual(week.map((entry) => entry.day), ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"], schedule.id);
    for (const entry of week) assert.equal(entry.open, entry.ranges.length > 0, `${schedule.id} ${entry.day}`);
    assert.equal(scheduleIdOf(week), schedule.id);
  }
});

test("scheduleIdOf: a closed day keeps its old stretches and still matches; any different open stretch does not", () => {
  const week = daysOfSchedule(scheduleNamed("weekdays-split"));
  const saturdayKeepsOldHours = week.map((entry) => (entry.day === "saturday" ? { ...entry, open: false, ranges: [{ open: "10:00", close: "12:00" }] } : entry));
  assert.equal(scheduleIdOf(saturdayKeepsOldHours), "weekdays-split");
  const changedClose = week.map((entry) => (entry.day === "friday" ? { ...entry, ranges: [entry.ranges[0], { open: "17:00", close: "21:30" }] } : entry));
  assert.equal(scheduleIdOf(changedClose), null);
  const lostRange = week.map((entry) => (entry.day === "monday" ? { ...entry, ranges: entry.ranges.slice(0, 1) } : entry));
  assert.equal(scheduleIdOf(lostRange), null);
  assert.equal(scheduleIdOf(week.slice(0, 6)), null);
});

test("weekSummary groups days of the same shape, in Greek and in English", async () => {
  const split = daysOfSchedule(scheduleNamed("weekdays-split"));
  const twoEvenings = daysOfSchedule(scheduleNamed("mornings-two-evenings"));
  try {
    await setUiLanguage("el");
    assert.equal(weekSummary(split), "Δευ–Παρ 09:00–14:00 & 17:00–21:00 · Σαβ–Κυρ: κλειστά");
    assert.equal(
      weekSummary(twoEvenings),
      "Δευ 09:00–14:00 · Τρι 09:00–14:00 & 17:00–21:00 · Τετ 09:00–14:00 · Πεμ 09:00–14:00 & 17:00–21:00 · Παρ 09:00–14:00 · Σαβ–Κυρ: κλειστά",
    );
    assert.equal(weekSummary(closedWeek()), "Κλειστά όλες τις ημέρες");
    assert.equal(weekSummary([]), "Κλειστά όλες τις ημέρες");
    await setUiLanguage("en");
    assert.equal(weekSummary(split), "Mon–Fri 09:00–14:00 & 17:00–21:00 · Sat–Sun: closed");
    assert.equal(weekSummary(closedWeek()), "Closed every day");
  } finally {
    await setUiLanguage("el");
  }
});

// RS-UX-SCHEDULE-b: typed times, the step list and one problem sentence per day row

test("parseTypedTime reads 9, 9.30, 09:00, 930 and 1730; anything else is null", () => {
  const readings: [string, string | null][] = [
    ["9", "09:00"], ["9.30", "09:30"], ["9,30", "09:30"], ["09:00", "09:00"], [" 17:30 ", "17:30"], ["930", "09:30"], ["1730", "17:30"],
    ["25", null], ["9:7", null], ["24:00", null], ["abc", null], ["", null],
  ];
  for (const [typed, expected] of readings) assert.equal(parseTypedTime(typed), expected, JSON.stringify(typed));
});

test("the step times run from 07:00 to 22:00 every 30 minutes", () => {
  assert.equal(HOURS_STEP_TIMES.length, 31);
  assert.equal(HOURS_STEP_TIMES[0], "07:00");
  assert.equal(HOURS_STEP_TIMES[1], "07:30");
  assert.equal(HOURS_STEP_TIMES[30], "22:00");
});

test("a day row's problem: none for a closed day or good stretches; clock time, order and overlap are said", async () => {
  assert.equal(dayRowProblem(day("monday", false, ["14:00", "09:00"])), null);
  assert.equal(dayRowProblem(day("monday", true, ["09:00", "14:00"], ["17:00", "21:00"])), null);
  assert.match(dayRowProblem(day("tuesday", true, ["09:00", ""])) ?? "", /^Τρίτη: γράψτε ώρα/);
  assert.match(dayRowProblem(day("tuesday", true, ["14:00", "09:00"])) ?? "", /^Τρίτη: Η ώρα κλεισίματος είναι πριν/);
  const overlap = /^Τετάρτη: Τα διαστήματα της ημέρας επικαλύπτονται/;
  assert.match(dayRowProblem(day("wednesday", true, ["09:00", "14:00"], ["13:00", "17:00"])) ?? "", overlap);
  assert.match(dayRowProblem(day("wednesday", true, ["13:00", "17:00"], ["09:00", "14:00"])) ?? "", overlap, "listed in reverse");
  assert.equal(dayRowProblem(day("wednesday", true, ["09:00", "14:00"], ["14:00", "17:00"])), null, "touching is not overlapping");
  try {
    await setUiLanguage("en");
    assert.equal(dayRowProblem(day("wednesday", true, ["09:00", "14:00"], ["13:00", "17:00"])), "Wednesday: The day's time ranges overlap; each must start after the previous one ends.");
  } finally {
    await setUiLanguage("el");
  }
});

test("hoursProblem still says only an unreadable time (old content with odd hours saves)", () => {
  assert.equal(hoursProblem([day("monday", true, ["14:00", "09:00"], ["13:00", "17:00"])]), null);
});
