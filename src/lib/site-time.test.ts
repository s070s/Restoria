import assert from "node:assert/strict";
import { test } from "node:test";
import { formatOperatorDate, formatOperatorDateTime } from "./site-time";

test("formatOperatorDateTime writes Athens time as dd/mm/yyyy HH:mm: summer time starts at 01:00 UTC on 2026-03-29", () => {
  // 01:30 UTC is already summer time (UTC+3): 04:30 in Athens, on the 29th.
  assert.equal(formatOperatorDateTime("2026-03-29T01:30:00Z"), "29/03/2026 04:30");
  // Half an hour before the change it is still winter time (UTC+2).
  assert.equal(formatOperatorDateTime("2026-03-29T00:30:00Z"), "29/03/2026 02:30");
});

test("formatOperatorDateTime uses a 24-hour clock with no seconds and no am/pm", () => {
  // 21:05 UTC in winter is 23:05 in Athens; 22:30 UTC is 00:30 the next day (hour 00, never 24).
  assert.equal(formatOperatorDateTime("2026-01-10T21:05:42Z"), "10/01/2026 23:05");
  assert.equal(formatOperatorDateTime("2026-01-10T22:30:00Z"), "11/01/2026 00:30");
});

test("formatOperatorDateTime passes an unparseable value through instead of printing Invalid Date", () => {
  assert.equal(formatOperatorDateTime("not a date"), "not a date");
  assert.equal(formatOperatorDateTime(""), "");
});

test("formatOperatorDate writes the Athens day as dd/mm/yyyy (UXF-17 review M3)", () => {
  // 22:30 UTC in summer is 01:30 the next day in Athens.
  assert.equal(formatOperatorDate("2026-10-06T22:30:00Z"), "07/10/2026");
  assert.equal(formatOperatorDate("2026-01-04T12:00:00Z"), "04/01/2026");
  assert.equal(formatOperatorDate("not a date"), "not a date");
});
