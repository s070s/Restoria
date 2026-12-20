import assert from "node:assert/strict";
import { test } from "node:test";
import { checkIsStale, daysLeft, dayStart, expiryState, hasNoRdap } from "./domain-rules";

/** «Τομείς» rules (plan 66, D66-5): whole UTC days, and the 60 / 30 / 7 day thresholds. */

const NOW = Date.UTC(2026, 9, 29, 15, 30); // 2026-10-29 15:30 UTC

test("daysLeft counts whole UTC days from today's date, whatever the hour", () => {
  assert.equal(daysLeft("2026-10-29", NOW), 0);
  assert.equal(daysLeft("2026-10-30", NOW), 1);
  assert.equal(daysLeft("2026-12-28", NOW), 60);
  assert.equal(daysLeft("2026-10-28", NOW), -1);
  assert.equal(daysLeft("2026-10-30", Date.UTC(2026, 9, 29, 23, 59)), 1);
});

test("daysLeft is null without a real date", () => {
  assert.equal(daysLeft(null, NOW), null);
  assert.equal(daysLeft("2026-02-30", NOW), null);
  assert.equal(daysLeft("29/10/2026", NOW), null);
  assert.equal(dayStart(20261029), null);
});

test("expiryState turns louder at 60, 30 and 7 days; expired is danger", () => {
  assert.equal(expiryState(null), "unknown");
  assert.equal(expiryState(61), "ok");
  assert.equal(expiryState(60), "notice");
  assert.equal(expiryState(31), "notice");
  assert.equal(expiryState(30), "warning");
  assert.equal(expiryState(8), "warning");
  assert.equal(expiryState(7), "danger");
  assert.equal(expiryState(0), "danger");
  assert.equal(expiryState(-3), "danger");
});

test("a check older than 7 days, or none, is stale", () => {
  assert.equal(checkIsStale(null, NOW), true);
  assert.equal(checkIsStale("nonsense", NOW), true);
  assert.equal(checkIsStale(new Date(NOW - 6 * 86_400_000).toISOString(), NOW), false);
  assert.equal(checkIsStale(new Date(NOW - 8 * 86_400_000).toISOString(), NOW), true);
});

test(".gr has no RDAP", () => {
  assert.equal(hasNoRdap("dr-example.gr"), true);
  assert.equal(hasNoRdap("dr-example.com"), false);
  assert.equal(hasNoRdap("xn--grexample.com"), false);
});
