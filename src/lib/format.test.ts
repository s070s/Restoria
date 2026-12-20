// Pinned BEFORE any import: Intl reads the zone at first use, and
// `tsx --test` runs each test file in its own process, so this does not leak
// into the other test files. Without it the two timezone tests below pass on
// every machine this project is built on and protect nothing — the bug they
// guard only appears west of UTC.
process.env.TZ = "America/Los_Angeles";

import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMonthYear, intlLocale, siteMonthYear } from "@/lib/format";

test("the timezone is pinned to UTC, not the build machine's", () => {
  // A calendar date becomes UTC midnight; formatted in this file's simulated
  // Los Angeles zone it would slip back a day, and 2026-08-01 would print as
  // July. Delete `timeZone: "UTC"` from format.ts and these two fail.
  assert.equal(formatMonthYear("2026-08-01", "en"), "August 2026");
  assert.equal(formatMonthYear("2026-01-01", "el"), "Ιανουάριος 2026");
});

test("Greek renders in the nominative, which is what an apposition needs", () => {
  // These are the literal strings instance #1 shows beside its 4.7.
  assert.equal(formatMonthYear("2026-07-22", "el"), "Ιούλιος 2026");
  assert.equal(formatMonthYear("2026-07-22", "en"), "July 2026");
});

test("a two-digit year is rejected, not mapped into the 20th century", () => {
  // Date.UTC(26, 6, 22) is 1926-07-22, so a month/day-only round-trip would
  // print «Ιούλιος 1926» for this input.
  assert.equal(formatMonthYear("0026-07-22", "el"), null);
});

test("nothing printable yields null — a bad date drops the date, not the rating", () => {
  // announcement.ts's fail-open rule with the consequence inverted. The empty
  // string is load-bearing: it is what the seeder writes when it does not know
  // the capture date.
  for (const bad of [null, undefined, "", "   ", "next Tuesday", "2026-07", "22/07/2026", "July 2026", "2026"]) {
    assert.equal(formatMonthYear(bad, "el"), null, JSON.stringify(bad));
  }
});

test("month and day rollover are rejected, a real leap day is not", () => {
  assert.equal(formatMonthYear("2026-13-45", "el"), null);
  // 2026 is not a leap year — Date.UTC would quietly return 1 March.
  assert.equal(formatMonthYear("2026-02-29", "el"), null);
  assert.equal(formatMonthYear("2024-02-29", "el"), "Φεβρουάριος 2024");
});

test("a timestamp keeps its calendar date, offset and all", () => {
  assert.equal(formatMonthYear("2026-07-22T09:30:00Z", "el"), "Ιούλιος 2026");
  // This instant is 31 July in UTC, but the calendar date says August.
  assert.equal(formatMonthYear("2026-08-01T00:30:00+03:00", "en"), "August 2026");
});

test("intlLocale maps the site locales to the tags Intl needs", () => {
  assert.equal(intlLocale("el"), "el-GR");
  assert.equal(intlLocale("en"), "en-GB");
});

test("siteMonthYear: the publish month in Greece, whatever the build machine's zone (plan 53 CODE-010)", () => {
  // 00:30 in Greece on 1 November is still 31 October in UTC and in Los Angeles (this file's zone).
  assert.equal(siteMonthYear("el", Date.parse("2026-10-31T22:30:00Z")), "Νοέμβριος 2026");
  assert.equal(siteMonthYear("en", Date.parse("2026-10-31T22:30:00Z")), "November 2026");
  assert.equal(siteMonthYear("en", Date.parse("2026-10-31T21:59:00Z")), "October 2026");
});
