import assert from "node:assert/strict";
import { test } from "node:test";
import { formatTimeOfDay } from "@/lib/publish-status";
import { draftDateLabel } from "./client-sheet-draft";
import { dateLabel, dateTimeLabel, emailLogLine } from "./clients-copy";

// The browser's zone is far from Athens, so only Athens time passes (UXF-17 review M3, L10).
process.env.TZ = "America/Los_Angeles";

// 22:30 UTC on 6 October is 01:30 on 7 October in Athens (summer time, UTC+3), and still the 6th in Los Angeles.
const LATE_EVENING_UTC = "2026-10-06T22:30:00Z";

test("the client record's dates use Athens time and the one dd/mm/yyyy HH:mm style", () => {
  assert.equal(dateLabel(LATE_EVENING_UTC), "07/10/2026");
  assert.equal(dateTimeLabel(LATE_EVENING_UTC), "07/10/2026 01:30");
  assert.equal(dateTimeLabel("2026-01-04T08:05:00Z"), "04/01/2026 10:05", "winter time, padded");
  assert.equal(dateLabel(null), "—");
  assert.equal(dateTimeLabel(undefined), "—");
  assert.equal(dateLabel("not a date"), "—");
  assert.equal(dateTimeLabel("not a date"), "—");
});

test("the activity rows of the client record print the same style", () => {
  const line = emailLogLine({ way: "send", ok: true, subject: "Θέμα", detail: "", createdAt: LATE_EVENING_UTC });
  assert.ok(line.startsWith("07/10/2026 01:30 · "), line);
});

test("the draft offer names the Athens day the draft was saved", () => {
  assert.equal(draftDateLabel(LATE_EVENING_UTC), "07/10/2026");
  assert.equal(draftDateLabel("not a date"), "");
});

test("«Αποθηκεύτηκε στις …» shows the Athens time of day, the same clock as the history rows", () => {
  assert.equal(formatTimeOfDay("2026-09-15T10:30:00Z"), "13:30");
  assert.equal(formatTimeOfDay(LATE_EVENING_UTC), "01:30", "h23: midnight hour is 01, never 25 or 1 AM");
});
