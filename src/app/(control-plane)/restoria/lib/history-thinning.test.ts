import assert from "node:assert/strict";
import { test } from "node:test";
import { DAILY_WINDOW_MS, HOURLY_WINDOW_MS, KEEP_SNAPSHOTS, PRE_RESTORE_KEEP_MS, snapshotsToRemove, type ThinnableSnapshot } from "./history-thinning";

/**
 * The history retention policy (plan 40, ROBUSTNESS L1), as a pure function: a named list in, the names to remove
 * out. «Now» is 7 October 2026, 12:30 UTC, the middle of an hour and of a day, so no hour or day edge falls between
 * two snapshots of a test.
 */

interface Named extends ThinnableSnapshot {
  readonly name: string;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const NOW = Date.UTC(2026, 9, 7, 12, 30);

/** A snapshot written `days` days before the 7th, at `hour:minute` UTC. */
function daysAgo(name: string, days: number, hour: number, minute: number, reason = "manual"): Named {
  return { name, time: Date.UTC(2026, 9, 7 - days, hour, minute), reason };
}

/** A snapshot written `ageMs` before now. */
function olderBy(name: string, ageMs: number, reason = "manual"): Named {
  return { name, time: NOW - ageMs, reason };
}

/** The newest `KEEP_SNAPSHOTS` snapshots, all from the last twenty minutes: with them in the list, older ones are judged by age. */
function freshSnapshots(): Named[] {
  return Array.from({ length: KEEP_SNAPSHOTS }, (_, index) => olderBy(`fresh-${index}`, index * MINUTE_MS));
}

/** The names the policy removes from `list`, sorted. The list is put newest first, as `listSnapshots` gives it. */
function removed(list: readonly Named[]): string[] {
  const newestFirst = [...list].sort((a, b) => b.time - a.time);
  return snapshotsToRemove(newestFirst, NOW).map((snapshot) => snapshot.name).sort();
}

test("the windows are the Owner's: 2 days hourly, 30 days daily, 30 days for a before-restore copy, 20 newest", () => {
  assert.equal(HOURLY_WINDOW_MS, 2 * DAY_MS);
  assert.equal(DAILY_WINDOW_MS, 30 * DAY_MS);
  assert.equal(PRE_RESTORE_KEEP_MS, 30 * DAY_MS);
  assert.equal(KEEP_SNAPSHOTS, 20);
});

test("nothing is removed from an empty list or a short one", () => {
  assert.deepEqual(removed([]), []);
  assert.deepEqual(removed([daysAgo("create", 6, 8, 0, "create"), daysAgo("a", 0, 12, 0), daysAgo("b", 0, 12, 10)]), []);
});

test("the creation snapshot is never removed, however old", () => {
  const creation = { name: "create", time: Date.UTC(2020, 0, 1), reason: "create" };
  const list = [...freshSnapshots(), creation, daysAgo("old-save", 40, 10, 0)];
  assert.deepEqual(removed(list), ["old-save"]);
});

test("the newest 20 stay whatever their age: a site opened again after months keeps its last saves", () => {
  const lastSaves = Array.from({ length: KEEP_SNAPSHOTS }, (_, index) => ({ name: `save-${index}`, time: Date.UTC(2026, 0, 1, 10, index), reason: "manual" }));
  const earlier = { name: "earlier", time: Date.UTC(2025, 11, 1), reason: "manual" };
  assert.deepEqual(removed([...lastSaves, earlier]), ["earlier"]);
});

test("beyond the newest 20, the newest snapshot of each hour stays for two days", () => {
  const list = [
    ...freshSnapshots(),
    daysAgo("yesterday-15-10", 1, 15, 10),
    daysAgo("yesterday-15-40", 1, 15, 40),
    daysAgo("yesterday-15-55", 1, 15, 55),
    daysAgo("yesterday-16-05", 1, 16, 5),
    daysAgo("today-09-30", 0, 9, 30),
  ];
  assert.deepEqual(removed(list), ["yesterday-15-10", "yesterday-15-40"]);
});

test("from the third day to the thirtieth, the newest snapshot of each day stays", () => {
  const list = [
    ...freshSnapshots(),
    daysAgo("oct4-08", 3, 8, 0),
    daysAgo("oct4-13", 3, 13, 0),
    daysAgo("oct4-21", 3, 21, 0),
    daysAgo("oct3-10", 4, 10, 0),
    daysAgo("sep17-09", 20, 9, 0),
  ];
  assert.deepEqual(removed(list), ["oct4-08", "oct4-13"]);
});

test("the hourly and the daily window meet without a gap or a double count", () => {
  const list = [
    ...freshSnapshots(),
    olderBy("47-hours", 47 * HOUR_MS),
    olderBy("49-hours", 49 * HOUR_MS),
    // 20 minutes before the 49-hour one: the same UTC day, so only the newer of the two stays.
    olderBy("49-hours-earlier", 49 * HOUR_MS + 20 * MINUTE_MS),
  ];
  assert.deepEqual(removed(list), ["49-hours-earlier"]);
});

test("a snapshot older than 30 days goes, beyond the newest 20; one of 29 days stays", () => {
  const list = [...freshSnapshots(), olderBy("29-days", 29 * DAY_MS), olderBy("31-days", 31 * DAY_MS), olderBy("90-days", 90 * DAY_MS)];
  assert.deepEqual(removed(list), ["31-days", "90-days"]);
});

test("«Πριν από την επαναφορά» stays 30 days besides the daily one, and goes after that", () => {
  const list = [
    ...freshSnapshots(),
    daysAgo("before-restore", 4, 13, 30, "pre-restore"),
    daysAgo("oct3-13-20", 4, 13, 20),
    daysAgo("oct3-13-10", 4, 13, 10),
    olderBy("before-restore-29-days", 29 * DAY_MS, "pre-restore"),
    olderBy("before-restore-40-days", 40 * DAY_MS, "pre-restore"),
  ];
  // The day's own snapshot is the newest one that is not a before-restore copy: the copy does not take its place.
  assert.deepEqual(removed(list), ["before-restore-40-days", "oct3-13-10"]);
});

test("a stamp ahead of the clock counts as new, and one that is not a real date is never removed", () => {
  const future = { name: "future", time: NOW + 3 * DAY_MS, reason: "manual" };
  const unknown = { name: "unknown", time: Number.NaN, reason: "manual" };
  const eighty = olderBy("80-days", 80 * DAY_MS);
  // Put in order by hand: no sort can place a time that is not a number. 19 fresh ones and the future one are the newest 20.
  const newestFirst = [future, ...freshSnapshots().slice(0, KEEP_SNAPSHOTS - 1), unknown, eighty];
  assert.deepEqual(snapshotsToRemove(newestFirst, NOW), [eighty]);
});

test("the answer holds the very objects it was given, so the caller can map them back to its files", () => {
  const list = [...freshSnapshots(), olderBy("old", 40 * DAY_MS)].sort((a, b) => b.time - a.time);
  const [first] = snapshotsToRemove(list, NOW);
  assert.equal(first, list[list.length - 1]);
});
