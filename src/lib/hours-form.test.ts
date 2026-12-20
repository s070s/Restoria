import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HoursForm } from "@/app/admin/hours-form";
import {
  HOURS_SCHEDULES,
  HOURS_STEP_TIMES,
  copyAnnouncementFor,
  copyMondayAnnouncement,
  customWeekToHold,
  weekOfCustomChoice,
  dayPatchForSecondStretch,
  daysAfterCopyingMonday,
  daysOfSchedule,
  weekSummary,
  type HoursDay,
} from "@/lib/hours-edit";
import { setUiLanguage } from "@/lib/ui-text";

const DAY_NAMES: HoursDay["day"][] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** The opening-hours form shared by the site editor and «Νέος πελάτης…» (plan 62 H4). */

const WEEK: HoursDay[] = [
  { day: "monday", open: true, ranges: [{ open: "09:00", close: "17:00" }] },
  { day: "tuesday", open: true, ranges: [{ open: "09:00", close: "14:00" }, { open: "17:00", close: "21:00" }] },
  { day: "wednesday", open: false, ranges: [] },
];

const render = (value: readonly HoursDay[] = WEEK) => renderToStaticMarkup(createElement(HoursForm, { value, onChange: () => {}, heading: "h3" }));
const countOf = (markup: string, pattern: RegExp) => (markup.match(pattern) ?? []).length;

test("the grid: a row per day with a switch, a from–to pair, «+ δεύτερο διάστημα» for a day with one stretch, «Αφαίρεση» for the extra one and «Κλειστά»", () => {
  const markup = render();
  assert.equal(countOf(markup, /role="switch"/g), 3);
  assert.equal(countOf(markup, /<input[^>]*data-hours-time[^>]*>/g), 6);
  assert.equal(countOf(markup, /<select/g), 1, "only the «Συνηθισμένο ωράριο» drop-down, no select per day");
  assert.equal(countOf(markup, /\+ δεύτερο διάστημα</g), 1, "only Δευτέρα has exactly one stretch");
  assert.equal(countOf(markup, />Αφαίρεση</g), 1, "only Τρίτη's second time range");
  assert.equal(countOf(markup, />Κλειστά</g), 1);
  assert.equal(countOf(markup, />Ίδιο για όλες τις καθημερινές</g), 1);
  assert.ok(markup.includes('data-server-path="contact.hours.1.ranges.1.close"'), "«Μετάβαση» still finds a time by its server path");
  assert.match(markup, /<p id="hours-0-problem" role="status" class="hours-live"><\/p>/, "an empty live line under the row");
});

// UXF2-B7-B (B7-01): the times are fields like every other: 42 px, the control border, 44 px on touch.
test("UXF2-B7-B B7-01: every time box carries the caller's field class (the editor's by default)", () => {
  const times = render().match(/<input[^>]*data-hours-time[^>]*>/g) ?? [];
  assert.equal(times.length, 6);
  for (const tag of times) assert.match(tag, /class="field-input /, tag);
});

// UXF2-B7-B (B7-08): the problem line of a row is in the page, empty, before a problem fills it.
test("UXF2-B7-B B7-08: a row with no problem still has its empty status line; an emptied time fills it", () => {
  assert.match(render(), /<p id="hours-0-problem" role="status" class="hours-live"><\/p>/);
  const emptied = render([{ day: "monday", open: true, ranges: [{ open: "", close: "17:00" }] }]);
  assert.match(emptied, /<p id="hours-0-problem" role="status" class="save-status save-status-error hours-message hours-error">Δευτέρα: [^<]+<\/p>/);
  assert.match(emptied, /aria-describedby="hours-0-problem"/);
});

test("a closing time before the opening time, or overlapping stretches, are said once in the row's line", () => {
  const backwards = render([{ day: "monday", open: true, ranges: [{ open: "14:00", close: "09:00" }] }]);
  assert.match(backwards, /<p id="hours-0-problem" role="status" class="save-status save-status-error hours-message hours-error">Δευτέρα: Η ώρα κλεισίματος είναι πριν από την ώρα ανοίγματος/);
  const overlapping = render([{ day: "monday", open: true, ranges: [{ open: "09:00", close: "14:00" }, { open: "13:00", close: "17:00" }] }]);
  assert.match(overlapping, /id="hours-0-problem"[^>]*>Δευτέρα: Τα διαστήματα της ημέρας επικαλύπτονται/);
  assert.equal(countOf(overlapping, /class="save-status save-status-error/g), 1, "one error under the row, not one per time");
});

test("the dialog's call: its own input class on every time, its button class on every button and no Ctrl+Z hint", () => {
  const props = { value: WEEK, onChange: () => {}, inputClass: "admin-dialog-input", buttonClass: "admin-dialog-button", undoHint: false };
  const markup = renderToStaticMarkup(createElement(HoursForm, props));
  assert.equal(countOf(markup, /class="admin-dialog-button"/g), countOf(markup, /<button /g));
  const times = markup.match(/<input[^>]*data-hours-time[^>]*>/g) ?? [];
  assert.equal(times.length, 6);
  for (const tag of times) assert.match(tag, /class="admin-dialog-input /, tag);
});

test("the form brings its own styles, so the admin stylesheet no longer carries them", () => {
  const markup = render();
  assert.ok(markup.includes(".hours-day {"), "the form hoists its own style");
});

/** The whole week, Monday first, as a new site starts: Monday open, the rest closed, the weekend closed. */
const FULL_WEEK: HoursDay[] = DAY_NAMES.map((day) => ({
  day,
  open: day === "monday",
  ranges: day === "monday" ? [{ open: "09:00", close: "17:00" }, { open: "18:00", close: "20:00" }] : [],
}));

test("UXF-34: copying Monday to Tue–Fri gives those days Monday's hours and leaves Saturday and Sunday as they were", () => {
  const week = FULL_WEEK.map((day) => (day.day === "saturday" ? { ...day, open: true, ranges: [{ open: "10:00", close: "12:00" }] } : day));
  const copied = daysAfterCopyingMonday(week, "weekdays");
  for (const name of ["tuesday", "wednesday", "thursday", "friday"]) {
    const day = copied.find((candidate) => candidate.day === name);
    assert.deepEqual(day, { day: name, open: true, ranges: week[0].ranges }, name);
  }
  assert.deepEqual(copied.find((day) => day.day === "saturday"), week[5], "Saturday keeps its own hours");
  assert.deepEqual(copied.find((day) => day.day === "sunday"), week[6], "Sunday is untouched");
  assert.deepEqual(copied[0], week[0], "Monday is untouched");
});

test("UXF-34: a closed Monday closes the days it is copied to", () => {
  const closedMonday = FULL_WEEK.map((day) => (day.day === "monday" ? { ...day, open: false } : { ...day, open: true, ranges: [{ open: "09:00", close: "10:00" }] }));
  const copied = daysAfterCopyingMonday(closedMonday, "weekdays");
  assert.equal(copied.find((day) => day.day === "tuesday")?.open, false);
});

test("UXF-34: one «Ίδιο για όλες τις καθημερινές» button sits on Monday's row, and the old «Αντιγραφή της Δευτέρας σε» row is gone", () => {
  const markup = render();
  assert.ok(!markup.includes("Αντιγραφή της Δευτέρας σε"));
  assert.equal(countOf(markup, /<button type="button"[^>]*>Ίδιο για όλες τις καθημερινές<\/button>/g), 1);
  const mondayRow = /<div class="hours-day" data-day="monday">(.*?)<div class="hours-day" data-day="tuesday">/.exec(markup)?.[1] ?? "";
  assert.ok(mondayRow.includes("Ίδιο για όλες τις καθημερινές"), "inside Monday's row");
  assert.ok(!markup.slice(markup.indexOf('data-day="tuesday"')).includes("Ίδιο για όλες τις καθημερινές"), "on no other row");
});

test("UXF-34 review L6: a copy says which days changed in a polite status line that is in the page before the click", () => {
  assert.equal(copyMondayAnnouncement("weekdays"), "Οι ώρες της Δευτέρας αντιγράφηκαν: Τρίτη–Παρασκευή. Αναίρεση με Ctrl+Z.");
  assert.equal(countOf(render(), /<p role="status" class="field-desc hours-copy-result"><\/p>/g), 1, "one empty live region for the copy");
});

test("UXF-34 review L6: the announcements have English entries", async () => {
  await setUiLanguage("en");
  try {
    const english = copyMondayAnnouncement("weekdays");
    assert.match(english, /^Monday's hours were copied: .+\. Undo with Ctrl\+Z\.$/, english);
  } finally {
    await setUiLanguage("el");
  }
});

test("UXF-34 re-review L-C: the copy line shows only while the days are the ones the copy made", () => {
  const week = DAY_NAMES.map((day) => ({ day, open: day === "monday", ranges: [{ open: "09:00", close: "17:00" }] }));
  const days = daysAfterCopyingMonday(week, "weekdays");
  const copied = { target: "weekdays" as const, days };
  assert.equal(copyAnnouncementFor(copied, days), copyMondayAnnouncement("weekdays"));
  assert.equal(copyAnnouncementFor(copied, week), "", "after an undo the line is gone");
  assert.equal(copyAnnouncementFor(copied, [...days]), "", "any other week hides it");
  assert.equal(copyAnnouncementFor(null, days), "");
});

// RS-UX-SCHEDULE-c-a: typed times with one step list

test("every time is a text field with the form's one step list", () => {
  const markup = render();
  const times = markup.match(/<input[^>]*data-hours-time[^>]*>/g) ?? [];
  assert.equal(times.length, 6);
  const listIds = new Set<string>();
  for (const tag of times) {
    assert.match(tag, /type="text"/, tag);
    assert.doesNotMatch(tag, /type="time"/, tag);
    listIds.add(/list="([^"]+)"/.exec(tag)?.[1] ?? "");
  }
  assert.equal(listIds.size, 1, "one list for every time");
  const [listId] = [...listIds];
  assert.deepEqual(markup.match(/<datalist id="[^"]+">/g) ?? [], [`<datalist id="${listId}">`]);
  const listMarkup = /<datalist[^>]*>(.*?)<\/datalist>/.exec(markup)?.[1] ?? "";
  assert.equal((listMarkup.match(/<option value="/g) ?? []).length, HOURS_STEP_TIMES.length);
});

test("the copy line without undoHint leaves out Ctrl+Z, in Greek and in English; with it, as before", async () => {
  const week = DAY_NAMES.map((day) => ({ day, open: day === "monday", ranges: [{ open: "09:00", close: "17:00" }] }));
  const days = daysAfterCopyingMonday(week, "weekdays");
  const copied = { target: "weekdays" as const, days };
  assert.equal(copyAnnouncementFor(copied, days, false), "Οι ώρες της Δευτέρας αντιγράφηκαν: Τρίτη–Παρασκευή.");
  assert.equal(copyAnnouncementFor(copied, week, false), "");
  assert.equal(copyAnnouncementFor(copied, days), copyMondayAnnouncement("weekdays"));
  assert.equal(copyAnnouncementFor(copied, days, true), copyMondayAnnouncement("weekdays"));
  try {
    await setUiLanguage("en");
    assert.equal(copyAnnouncementFor(copied, days, false), "Monday's hours were copied: Tue–Fri.");
  } finally {
    await setUiLanguage("el");
  }
});

// RS-UX-SCHEDULE-d: «Συνηθισμένο ωράριο», its summary, «Δικό μου ωράριο…» and «Αργότερα»

const scheduleWeek = (id: string) => daysOfSchedule(HOURS_SCHEDULES.find((schedule) => schedule.id === id)!);

test("a week that is a usual schedule shows it selected with its summary and «Αλλαγή ανά ημέρα», and no grid", () => {
  const markup = render(scheduleWeek("weekdays-day"));
  assert.ok(markup.includes('<option value="weekdays-day" selected="">'));
  assert.ok(markup.includes("Δευ–Παρ 09:00–17:00 · Σαβ–Κυρ: κλειστά</p>"));
  assert.match(markup, /<button type="button" class="button-ghost">Αλλαγή ανά ημέρα<\/button>/);
  assert.equal(countOf(markup, /data-hours-time/g), 0);
  assert.ok(markup.includes('<label for='), "the drop-down is named by its visible label");
  assert.ok(markup.includes("Συνηθισμένο ωράριο</label>"));
});

test("a week that is no usual schedule selects «Δικό μου ωράριο…» and draws the grid", () => {
  const markup = render();
  assert.ok(markup.includes('<option value="custom" selected="">Δικό μου ωράριο…</option>'));
  assert.equal(countOf(markup, /data-hours-time/g), 6);
  assert.doesNotMatch(markup, /hours-summary/);
});

test("with «later» chosen: «Αργότερα» is selected, the no-hours line shows, and there is no grid or summary; without it there is no such choice", () => {
  const withLater = renderToStaticMarkup(createElement(HoursForm, { value: WEEK, onChange: () => {}, later: { chosen: true, choose: () => {} } }));
  assert.ok(withLater.includes('<option value="later" selected="">Αργότερα</option>'));
  assert.ok(withLater.includes("Δεν έχει οριστεί ωράριο."));
  assert.equal(countOf(withLater, /data-hours-time/g), 0);
  assert.doesNotMatch(withLater, /hours-summary/);
  const offered = renderToStaticMarkup(createElement(HoursForm, { value: WEEK, onChange: () => {}, later: { chosen: false, choose: () => {} } }));
  assert.ok(offered.includes('<option value="later">Αργότερα</option>'));
  assert.doesNotMatch(render(), /value="later"/);
});

test("every usual schedule is offered, in order, before «Δικό μου ωράριο…»", () => {
  const select = /<select[^>]*>(.*?)<\/select>/.exec(render())?.[1] ?? "";
  const values = [...select.matchAll(/<option value="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(values, [...HOURS_SCHEDULES.map((schedule) => schedule.id), "custom"]);
});

test("splitting Tuesday of a usual week is one click: «Τρι» under the summary, which makes the evening stretch", () => {
  const week = scheduleWeek("weekdays-morning");
  const markup = render(week);
  assert.equal(countOf(markup, /data-hours-time/g), 0, "the click path starts on the summary, not on the grid");
  assert.ok(markup.includes('<button type="button" class="button-ghost" aria-label="+ δεύτερο διάστημα (Τρίτη)">Τρι</button>'));
  assert.equal(countOf(markup, /aria-label="\+ δεύτερο διάστημα \(/g), 5, "one button per day with one stretch, none for the closed weekend");
  // The click: that day's patch. The week it makes is no usual schedule, so the grid shows it.
  const split = week.map((day) => (day.day === "tuesday" ? { ...day, ...dayPatchForSecondStretch(day) } : day));
  assert.deepEqual(split[1].ranges, [{ open: "09:00", close: "14:00" }, { open: "17:00", close: "21:00" }]);
  assert.deepEqual(split.filter((day) => day.day !== "tuesday"), week.filter((day) => day.day !== "tuesday"), "no other day changes");
  assert.equal(week[1].ranges.length, 1, "the stored week is not changed in place");
  assert.ok(weekSummary(split).includes("Τρι 09:00–14:00 & 17:00–21:00"));
  assert.ok(render(split).includes('data-server-path="contact.hours.1.ranges.1.open"'), "where the focus goes");
});

test("a typed week of the Owner's own survives the choices passed over it, «Αργότερα» too, and «Δικό μου ωράριο…» brings it back", () => {
  // Arrow keys on the closed drop-down: a usual week, then «Αργότερα» (the dialog then shows the first usual week), then back.
  let held = customWeekToHold(WEEK, null, false);
  held = customWeekToHold(scheduleWeek("weekdays-split"), held, false);
  held = customWeekToHold(scheduleWeek("weekdays-day"), held, true);
  assert.deepEqual(weekOfCustomChoice(held, true), WEEK);
  assert.deepEqual(weekOfCustomChoice(held, false), WEEK);
  assert.equal(customWeekToHold(WEEK, null, true), null, "the week shown under «Αργότερα» is not the Owner's");
  assert.deepEqual(weekOfCustomChoice(null, true), daysOfSchedule(HOURS_SCHEDULES[0]));
  assert.equal(weekOfCustomChoice(null, false), null, "a usual week stays as shown, now in the grid");
});

test("a week with no day of one stretch has no split buttons under its summary", () => {
  assert.doesNotMatch(render(scheduleWeek("weekdays-split")), /δεύτερο διάστημα/);
});

// RS-UX-SCHEDULE parent AC-001: drawing a stored week never writes it back (nothing is normalised on load).
test("drawing the example doctor's hours and a usual week with closed days that keep old stretches never calls onChange or changes the value", () => {
  const example = JSON.parse(readFileSync("content/examples/doctor.content.json", "utf8")) as { contact: { hours: HoursDay[] } };
  const usualWithOldStretches = daysOfSchedule(HOURS_SCHEDULES[0]).map((day) => (day.open ? day : { ...day, ranges: [{ open: "10:00", close: "12:00" }] }));
  for (const week of [example.contact.hours, usualWithOldStretches]) {
    const before = JSON.stringify(week);
    const calls: unknown[] = [];
    const markup = renderToStaticMarkup(createElement(HoursForm, { value: week, onChange: (next: HoursDay[]) => calls.push(next) }));
    assert.equal(calls.length, 0);
    assert.deepEqual(week, JSON.parse(before));
    const selected = week === usualWithOldStretches ? "weekdays-day" : "custom";
    assert.ok(markup.includes(`<option value="${selected}" selected="">`), "the matching choice is selected");
  }
});
