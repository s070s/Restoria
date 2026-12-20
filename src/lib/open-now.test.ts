import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { OpeningHoursList, type HoursListLabels } from "@/components/shared/opening-hours-list";
import { hoursStatusAt, todayHoursAt, type HoursClosure } from "@/lib/open-now";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import type { DayHours } from "@/lib/types";
import el from "../messages/el.json";
import en from "../messages/en.json";

/**
 * UXF2-B6-B (B6-04): the «open now» line names the next change («έως 13:00», «ανοίγει Τρίτη 09:00») and knows the
 * Owner's closures («Κλειστό έως και 25 Αυγ»). Every instant is pinned in UTC and read on the Athens clock
 * (summer UTC+3, winter UTC+2), so the tests give the same answer on every machine.
 */

const day = (name: string, ranges: { open: string; close: string }[]) => ({ day: name, open: ranges.length > 0, ranges }) as unknown as DayHours;

/** Monday 09–13 and 17–20, Tuesday 09–13, Wednesday to Friday 09–13 and 17–20, the weekend closed. */
const WEEK: DayHours[] = [
  day("monday", [{ open: "09:00", close: "13:00" }, { open: "17:00", close: "20:00" }]),
  day("tuesday", [{ open: "09:00", close: "13:00" }]),
  day("wednesday", [{ open: "09:00", close: "13:00" }, { open: "17:00", close: "20:00" }]),
  day("thursday", [{ open: "09:00", close: "13:00" }, { open: "17:00", close: "20:00" }]),
  day("friday", [{ open: "09:00", close: "13:00" }, { open: "17:00", close: "20:00" }]),
  day("saturday", []),
  day("sunday", []),
];

/** Every day 09:00–21:00: the weekday cannot explain a closed answer. */
const EVERY_DAY: DayHours[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].map((name) => day(name, [{ open: "09:00", close: "21:00" }]));

const HOLIDAY: HoursClosure[] = [{ from: "2026-08-10", to: "2026-08-25", label: "διακοπές" }];

// Winter: Athens = UTC+2. Monday 23 Nov 2026.
const mondayAt = (hour: number, minute: number) => Date.UTC(2026, 10, 23, hour - 2, minute);

test("an open moment names when the office closes: 12:55 on Monday is open until 13:00", () => {
  const status = hoursStatusAt(WEEK, mondayAt(12, 55));
  assert.equal(status.open, true);
  assert.equal(status.openUntil, "13:00");
  assert.equal(status.opensNext, undefined);
});

test("a closed moment later the same day names that opening: 14:00 on Monday opens at 17:00", () => {
  const status = hoursStatusAt(WEEK, mondayAt(14, 0));
  assert.equal(status.open, false);
  assert.deepEqual(status.opensNext, { day: "monday", time: "17:00", sameDay: true });
});

test("after the last range the next day and time are named: Monday 20:30 opens Tuesday 09:00", () => {
  const status = hoursStatusAt(WEEK, mondayAt(20, 30));
  assert.deepEqual(status.opensNext, { day: "tuesday", time: "09:00", sameDay: false });
});

test("a closed weekend: Saturday 10:00 opens Monday 09:00", () => {
  const saturday = Date.UTC(2026, 10, 28, 10 - 2, 0);
  const status = hoursStatusAt(WEEK, saturday);
  assert.equal(status.today, "saturday");
  assert.deepEqual(status.opensNext, { day: "monday", time: "09:00", sameDay: false });
});

test("a range past midnight is open until its close on the next morning", () => {
  const nightShift = [day("monday", [{ open: "19:00", close: "01:00" }]), day("tuesday", [])];
  assert.equal(hoursStatusAt(nightShift, mondayAt(23, 0)).openUntil, "01:00");
  // Tuesday 00:30 is the tail of Monday's range.
  const tail = hoursStatusAt(nightShift, Date.UTC(2026, 10, 23, 22, 30));
  assert.equal(tail.open, true);
  assert.equal(tail.openUntil, "01:00");
});

test("back-to-back ranges are one stretch: 12:00 with 09–13 and 13–17 is open until 17:00 (review R4)", () => {
  const backToBack = [day("monday", [{ open: "09:00", close: "13:00" }, { open: "13:00", close: "17:00" }])];
  assert.equal(hoursStatusAt(backToBack, mondayAt(12, 0)).openUntil, "17:00");
  const overlapping = [day("monday", [{ open: "09:00", close: "14:00" }, { open: "13:00", close: "18:00" }])];
  assert.equal(hoursStatusAt(overlapping, mondayAt(10, 0)).openUntil, "18:00");
  const withGap = [day("monday", [{ open: "09:00", close: "13:00" }, { open: "13:30", close: "17:00" }])];
  assert.equal(hoursStatusAt(withGap, mondayAt(12, 0)).openUntil, "13:00", "a gap is a real close");
});

test("a closure turns the answer to closed with its last day: 15 August inside 10–25 August", () => {
  const status = hoursStatusAt(EVERY_DAY, Date.UTC(2026, 7, 15, 9, 0), HOLIDAY);
  assert.equal(status.open, false);
  assert.deepEqual(status.closedUntil, { date: "2026-08-25", label: "διακοπές" });
  assert.equal(status.opensNext, undefined);
});

test("a closure covers its first and last day whole, and not the days around it", () => {
  const at = (month: number, dayOfMonth: number) => hoursStatusAt(EVERY_DAY, Date.UTC(2026, month, dayOfMonth, 9, 0), HOLIDAY);
  assert.equal(at(7, 9).open, true, "9 August is before");
  assert.equal(at(7, 10).open, false, "10 August is the first day");
  assert.equal(at(7, 25).open, false, "25 August is the last day");
  assert.equal(at(7, 26).open, true, "26 August is after");
});

test("the next opening skips a closed day: a closure on Tuesday moves Monday evening's answer to Wednesday", () => {
  const closure: HoursClosure[] = [{ from: "2026-11-24", to: "2026-11-24" }];
  const status = hoursStatusAt(WEEK, mondayAt(20, 30), closure);
  assert.deepEqual(status.opensNext, { day: "wednesday", time: "09:00", sameDay: false });
});

test("overlapping closures: the one that lasts longest names the end", () => {
  const closures: HoursClosure[] = [
    { from: "2026-08-10", to: "2026-08-20", label: "α" },
    { from: "2026-08-12", to: "2026-08-30", label: "β" },
  ];
  const status = hoursStatusAt(EVERY_DAY, Date.UTC(2026, 7, 15, 9, 0), closures);
  assert.deepEqual(status.closedUntil, { date: "2026-08-30", label: "β" });
});

// ---- the line the visitor reads

const labels = (messages: typeof el): HoursListLabels => ({
  today: messages.common.today,
  openNow: messages.common.openNow,
  closedNow: messages.common.closedNow,
  openUntil: messages.hours.openUntil,
  opensAt: messages.hours.opensAt,
  opensOn: messages.hours.opensOn,
  closedUntil: messages.hours.closedUntil,
  closedUntilLabel: messages.hours.closedUntilLabel,
  days: messages.days as HoursListLabels["days"],
});

const lineAt = (instant: number, locale: "el" | "en", closures: HoursClosure[] = []) => {
  const html = renderToStaticMarkup(
    createElement(OpeningHoursList, {
      rows: [{ day: "monday", label: "Δευτέρα", text: "09:00-13:00" }],
      hours: locale === "el" && closures.length > 0 ? EVERY_DAY : WEEK,
      closures,
      locale,
      labels: labels(locale === "el" ? el : en),
      now: instant,
    }),
  );
  const status = /<p data-hours-status="[^"]*"[^>]*>(.*?)<\/p>/.exec(html);
  assert.ok(status, html);
  return status[1];
};

test("the line in Greek and English: until, opens at, opens on", () => {
  assert.equal(lineAt(mondayAt(12, 55), "el"), "Ανοιχτό τώρα · έως 13:00");
  assert.equal(lineAt(mondayAt(12, 55), "en"), "Open now · until 13:00");
  assert.equal(lineAt(mondayAt(14, 0), "el"), "Κλειστό τώρα · ανοίγει στις 17:00");
  assert.equal(lineAt(mondayAt(14, 0), "en"), "Closed now · opens at 17:00");
  assert.equal(lineAt(mondayAt(20, 30), "el"), "Κλειστό τώρα · ανοίγει Τρίτη 09:00");
  assert.equal(lineAt(mondayAt(20, 30), "en"), "Closed now · opens Tuesday 09:00");
});

test("the line during a closure: «Κλειστό έως και 25 Αυγ · διακοπές» and «Closed through 25 Aug · holiday»", () => {
  const instant = Date.UTC(2026, 7, 15, 9, 0);
  assert.equal(lineAt(instant, "el", HOLIDAY), "Κλειστό έως και 25 Αυγ · διακοπές");
  assert.equal(lineAt(instant, "en", [{ from: "2026-08-10", to: "2026-08-25", label: "holiday" }]), "Closed through 25 Aug · holiday");
  assert.equal(lineAt(instant, "el", [{ from: "2026-08-10", to: "2026-08-25" }]), "Κλειστό έως και 25 Αυγ");
});

test("the table is named for screen readers and the open-now line is announced politely when it changes (RS-UI-C10)", () => {
  const html = renderToStaticMarkup(
    createElement(OpeningHoursList, { rows: [], hours: WEEK, locale: "el", labels: labels(el), listLabel: el.hours.listLabel }),
  );
  assert.match(html, /<p data-hours-status="" aria-live="polite"[^>]*><[/]p><ul aria-label="Ώρες λειτουργίας" /);
  const section = readFileSync("src/components/sections/contact-details.tsx", "utf8");
  assert.ok(section.includes('listLabel={hoursTitle || tHours("listLabel")}'));
});

test("the static HTML (before the browser knows the time) still has an empty status line and no closure text", () => {
  const html = renderToStaticMarkup(
    createElement(OpeningHoursList, { rows: [], hours: WEEK, closures: HOLIDAY, locale: "el", labels: labels(el) }),
  );
  assert.match(html, /<p data-hours-status="[^"]*"[^>]*><\/p>/);
  assert.ok(!html.includes("διακοπές"));
});

// ---- the document

const closuresOf = (content: unknown) => (content as { contact: { closures: unknown } }).contact.closures;

test("contact.closures defaults to an empty list, so every site today parses and saves as before", () => {
  const parsed = parseContent(structuredClone(doctorExample));
  assert.deepEqual(closuresOf(parsed), []);
});

test("contact.closures keeps valid ranges with a Greek/English label and rejects a bad date", () => {
  const withClosure = structuredClone(doctorExample) as unknown as { contact: Record<string, unknown> };
  withClosure.contact.closures = [{ from: "2026-08-10", to: "2026-08-25", label: { el: "διακοπές", en: "holiday" } }];
  assert.deepEqual(closuresOf(parseContent(withClosure)), [{ from: "2026-08-10", to: "2026-08-25", label: { el: "διακοπές", en: "holiday" } }]);
  withClosure.contact.closures = [{ from: "10/08/2026", to: "2026-08-25" }];
  assert.throws(() => parseContent(withClosure));
});

test("getHoursClosures gives the label in the page's language", () => {
  const content = structuredClone(doctorExample) as unknown as { contact: Record<string, unknown> };
  content.contact.closures = [{ from: "2026-08-10", to: "2026-08-25", label: { el: "διακοπές", en: "holiday" } }, { from: "2026-12-24", to: "2026-12-26" }];
  const readers = createReaders(parseContent(content), { assertSample: false });
  assert.deepEqual(readers.getHoursClosures("en"), [
    { from: "2026-08-10", to: "2026-08-25", label: "holiday" },
    { from: "2026-12-24", to: "2026-12-26", label: "" },
  ]);
  assert.equal(readers.getHoursClosures("el")[0].label, "διακοπές");
  assert.equal(readers.getContactFacts("el").hours.length, 7, "the contact facts the footer gets are not extended");
  assert.ok(!("closures" in readers.getContactFacts("el")));
});

// ---- today's hours alone (RS-UI-HERO-CARD)

test("today's hours are those of the Athens day, also when UTC is still the day before", () => {
  const lateTuesday = Date.UTC(2026, 10, 24, 21, 30);
  assert.deepEqual(todayHoursAt(WEEK, lateTuesday), { open: true, ranges: [{ open: "09:00", close: "13:00" }] });
  // Wednesday 00:10 in Athens is Tuesday 22:10 UTC.
  const justAfterMidnight = Date.UTC(2026, 10, 24, 22, 10);
  assert.deepEqual(todayHoursAt(WEEK, justAfterMidnight), {
    open: true,
    ranges: [{ open: "09:00", close: "13:00" }, { open: "17:00", close: "20:00" }],
  });
});

test("today is closed on a closed weekday, on a weekday the hours do not list, and inside a closure with both ends", () => {
  const saturday = Date.UTC(2026, 10, 28, 8, 0);
  assert.deepEqual(todayHoursAt(WEEK, saturday), { open: false });
  assert.deepEqual(todayHoursAt(WEEK.filter((row) => row.day !== "monday"), mondayAt(10, 0)), { open: false });
  for (const dayOfMonth of [10, 25]) {
    assert.deepEqual(todayHoursAt(EVERY_DAY, Date.UTC(2026, 7, dayOfMonth, 9, 0), HOLIDAY), { open: false }, String(dayOfMonth));
  }
  assert.equal(todayHoursAt(EVERY_DAY, Date.UTC(2026, 7, 26, 9, 0), HOLIDAY).open, true);
});
