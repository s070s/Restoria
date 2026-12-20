import assert from "node:assert/strict";
import { test } from "node:test";
import { announcementDismissKey, dismissAnnouncement, hasExpired, hasStarted, isAnnouncementDismissed } from "@/lib/announcement";
import { siteDate, siteDayStart } from "@/lib/site-time";

const at = (iso: string) => new Date(iso).getTime();

test("no showUntil means the banner never expires", () => {
  assert.equal(hasExpired(null, at("2030-01-01T00:00:00Z")), false);
  assert.equal(hasExpired(undefined, at("2030-01-01T00:00:00Z")), false);
  assert.equal(hasExpired("", at("2030-01-01T00:00:00Z")), false);
});

test("the banner survives the whole of its last day in Greece", () => {
  // showUntil is a date the owner typed, not an instant. Expiring at its
  // midnight would take the banner down before the day it names.
  assert.equal(hasExpired("2026-09-05", at("2026-09-05T00:00:00+03:00")), false);
  assert.equal(hasExpired("2026-09-05", at("2026-09-05T23:59:00+03:00")), false);
});

test("the banner is gone the day after, at midnight in Greece for every visitor (plan 53 CODE-009)", () => {
  assert.equal(hasExpired("2026-09-05", at("2026-09-06T00:00:00+03:00")), true);
  assert.equal(hasExpired("2026-09-05", at("2027-01-01T00:00:00Z")), true);
  // Winter time (UTC+2): 15 Dec ends at 22:00 UTC.
  assert.equal(hasExpired("2026-12-15", at("2026-12-15T21:59:00Z")), false);
  assert.equal(hasExpired("2026-12-15", at("2026-12-15T22:00:00Z")), true);
  // A visitor in New York sees the same instant: 15 Oct ends at 17:00 there, not at 20:00.
  assert.equal(hasExpired("2026-10-15", at("2026-10-15T16:59:00-04:00")), false);
  assert.equal(hasExpired("2026-10-15", at("2026-10-15T17:00:00-04:00")), true);
});

test("start and end read the same clock: a one-day announcement shows exactly that day in Greece", () => {
  const day = "2026-10-01";
  const shown = (now: number) => hasStarted(day, now) && !hasExpired(day, now);
  assert.equal(shown(at("2026-09-30T23:59:00+03:00")), false);
  assert.equal(shown(at("2026-10-01T00:00:00+03:00")), true);
  assert.equal(shown(at("2026-10-01T23:59:00+03:00")), true);
  assert.equal(shown(at("2026-10-02T00:00:00+03:00")), false);
});

test("an unparseable date hides nothing", () => {
  // The owner typed something wrong. Swallowing their announcement without a
  // word is a worse answer than showing it.
  assert.equal(hasExpired("next Tuesday", at("2030-01-01T00:00:00Z")), false);
  assert.equal(hasExpired("2026-13-45", at("2030-01-01T00:00:00Z")), false);
});

test("the site's days: midnight in Greece in summer and winter, a day past the month's end rolls over", () => {
  assert.equal(siteDayStart(2026, 7, 1), at("2026-06-30T21:00:00Z"));
  assert.equal(siteDayStart(2026, 1, 15), at("2026-01-14T22:00:00Z"));
  assert.equal(siteDayStart(2026, 10, 25), at("2026-10-24T21:00:00Z"), "the day the clocks go back starts in summer time");
  assert.equal(siteDayStart(2026, 10, 26), at("2026-10-25T22:00:00Z"));
  assert.equal(siteDayStart(2026, 10, 32), siteDayStart(2026, 11, 1));
  assert.equal(siteDate(at("2026-10-31T22:30:00Z")), "2026-11-01", "00:30 in Greece on 1 November");
  assert.equal(siteDate(at("2026-10-31T21:59:00Z")), "2026-10-31");
});

// --- dismissal is remembered per announcement text, across tabs (UXF-36, R-091) ---

/** A minimal working `Storage`. */
function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, String(value)),
  };
}

test("a dismissed announcement stays dismissed in a new tab, and a changed text shows again", () => {
  const globals = globalThis as { window?: unknown };
  const sharedLocalStorage = memoryStorage();
  try {
    // Tab one: the visitor closes the bar.
    globals.window = { localStorage: sharedLocalStorage, sessionStorage: memoryStorage() };
    assert.equal(isAnnouncementDismissed("Κλειστά τον Αύγουστο."), false);
    dismissAnnouncement("Κλειστά τον Αύγουστο.");
    assert.equal(isAnnouncementDismissed("Κλειστά τον Αύγουστο."), true);

    // Tab two: a fresh session storage, the same local storage.
    globals.window = { localStorage: sharedLocalStorage, sessionStorage: memoryStorage() };
    assert.equal(isAnnouncementDismissed("Κλειστά τον Αύγουστο."), true, "survives a new tab");
    assert.equal(isAnnouncementDismissed("Νέο ωράριο από Δευτέρα."), false, "another text is a new announcement");
  } finally {
    delete globals.window;
  }
});

test("the dismissal key follows the text: equal texts share a key, different texts do not", () => {
  assert.equal(announcementDismissKey("Α"), announcementDismissKey("Α"));
  assert.notEqual(announcementDismissKey("Α"), announcementDismissKey("Β"));
  assert.match(announcementDismissKey("Α"), /^announcement-dismissed:[0-9a-z]+$/);
});
