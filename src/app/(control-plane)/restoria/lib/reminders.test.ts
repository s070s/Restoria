import assert from "node:assert/strict";
import { test } from "node:test";
import { addUtcMonths, brevoReminderId, dismissalUntil, dueReminders, type ReminderFacts } from "./reminders";

/* RS-AUTO-01-i: which reminders are due, and what a dismissal hides. Fixed dates only; the result must not depend on the time zone. */

const SAVED = "2026-01-01T00:00:00.000Z";
const NO_BREVO: ReminderFacts["brevoSites"] = [];
const keyFacts = (date: string | null): ReminderFacts => ({ controlPlaneKeyDate: date, brevoSites: NO_BREVO });
const at = (iso: string) => new Date(iso);

test("cpKeyRoll: 179 days after the save nothing is due, day 180 and 181 it is", () => {
  assert.deepEqual(dueReminders(keyFacts(SAVED), [], at("2026-06-29T23:59:59.000Z")), []);
  const [reminder] = dueReminders(keyFacts(SAVED), [], at("2026-06-30T00:00:00.000Z"));
  assert.equal(reminder.id, "cpKeyRoll");
  assert.equal(reminder.kind, "cpKeyRoll");
  assert.equal(reminder.dueAt, "2026-06-30T00:00:00.000Z");
  assert.ok(reminder.title.length > 0 && reminder.body.includes("180"));
  assert.equal(dueReminders(keyFacts(SAVED), [], at("2026-07-01T00:00:00.000Z")).length, 1);
});

test("cpKeyRoll: no saved key, or an unreadable date, gives no reminder", () => {
  assert.deepEqual(dueReminders(keyFacts(null), [], at("2030-01-01T00:00:00.000Z")), []);
  assert.deepEqual(dueReminders(keyFacts("not a date"), [], at("2030-01-01T00:00:00.000Z")), []);
});

test("a dismissal hides cpKeyRoll until the next 180-day period starts, then it is due again", () => {
  const [reminder] = dueReminders(keyFacts(SAVED), [], at("2026-07-01T00:00:00.000Z"));
  const until = dismissalUntil(reminder);
  assert.equal(until, "2026-12-27T00:00:00.000Z");
  const dismissals = [{ id: reminder.id, until }];
  assert.deepEqual(dueReminders(keyFacts(SAVED), dismissals, at("2026-07-01T00:00:00.000Z")), []);
  assert.deepEqual(dueReminders(keyFacts(SAVED), dismissals, at("2026-12-26T23:59:59.000Z")), []);
  assert.equal(dueReminders(keyFacts(SAVED), dismissals, at("2026-12-27T00:00:00.000Z")).length, 1);
});

test("a dismissal of another reminder, or one of an old period after a roll, hides nothing", () => {
  const stale = [{ id: "cpKeyRoll", until: "2026-07-05T00:00:00.000Z" }];
  assert.equal(dueReminders(keyFacts(SAVED), stale, at("2026-07-06T00:00:00.000Z")).length, 1);
  assert.equal(dueReminders(keyFacts(SAVED), [{ id: "brevoSignIn:dr-a", until: "2030-01-01T00:00:00.000Z" }], at("2026-07-06T00:00:00.000Z")).length, 1);
  // The key was rolled on 2026-07-02: the next one is due 180 days after that, whatever was dismissed before.
  assert.deepEqual(dueReminders(keyFacts("2026-07-02T00:00:00.000Z"), [], at("2026-07-06T00:00:00.000Z")), []);
});

test("brevoSignIn: due 4 calendar months after the last confirm, one reminder per site", () => {
  const facts: ReminderFacts = {
    controlPlaneKeyDate: null,
    brevoSites: [
      { slug: "dr-b", lastConfirmedAt: "2026-02-10T09:00:00.000Z" },
      { slug: "dr-a", lastConfirmedAt: "2026-01-31T00:00:00.000Z" },
    ],
  };
  assert.deepEqual(dueReminders(facts, [], at("2026-05-30T23:59:59.000Z")), []);
  // 31 January + 4 months has no 31st: 31 May exists, so dr-a is due on 31 May; dr-b on 10 June 09:00.
  const dueMay = dueReminders(facts, [], at("2026-05-31T00:00:00.000Z"));
  assert.deepEqual(dueMay.map((reminder) => reminder.id), ["brevoSignIn:dr-a"]);
  assert.equal(dueMay[0].siteSlug, "dr-a");
  assert.ok(dueMay[0].title.includes("dr-a") && dueMay[0].body.includes("4"));
  const dueJune = dueReminders(facts, [], at("2026-06-10T09:00:00.000Z"));
  assert.deepEqual(dueJune.map((reminder) => reminder.id), ["brevoSignIn:dr-a", "brevoSignIn:dr-b"]);
  assert.equal(brevoReminderId("dr-a"), "brevoSignIn:dr-a");
});

test("brevoSignIn: a dismissal hides it until 4 months after its due date", () => {
  const facts: ReminderFacts = { controlPlaneKeyDate: null, brevoSites: [{ slug: "dr-a", lastConfirmedAt: "2026-01-15T00:00:00.000Z" }] };
  const [reminder] = dueReminders(facts, [], at("2026-05-20T00:00:00.000Z"));
  assert.equal(reminder.dueAt, "2026-05-15T00:00:00.000Z");
  const until = dismissalUntil(reminder);
  assert.equal(until, "2026-09-15T00:00:00.000Z");
  assert.deepEqual(dueReminders(facts, [{ id: reminder.id, until }], at("2026-09-14T23:59:59.000Z")), []);
  assert.equal(dueReminders(facts, [{ id: reminder.id, until }], at("2026-09-15T00:00:00.000Z")).length, 1);
});

test("addUtcMonths: calendar months, the last day of a shorter month, across a year", () => {
  assert.equal(addUtcMonths(at("2026-10-31T12:00:00.000Z"), 4).toISOString(), "2027-02-28T12:00:00.000Z");
  assert.equal(addUtcMonths(at("2027-10-31T12:00:00.000Z"), 4).toISOString(), "2028-02-29T12:00:00.000Z");
  assert.equal(addUtcMonths(at("2026-09-30T00:00:00.000Z"), 4).toISOString(), "2027-01-30T00:00:00.000Z");
});

test("the answer is the same in every time zone", () => {
  const previous = process.env.TZ;
  const answers = ["UTC", "Pacific/Kiritimati", "America/Los_Angeles"].map((zone) => {
    process.env.TZ = zone;
    return JSON.stringify(dueReminders({ controlPlaneKeyDate: SAVED, brevoSites: [{ slug: "dr-a", lastConfirmedAt: "2026-01-31T23:30:00.000Z" }] }, [], at("2026-06-30T00:00:00.000Z")));
  });
  if (previous === undefined) delete process.env.TZ;
  else process.env.TZ = previous;
  assert.equal(new Set(answers).size, 1);
  assert.ok(answers[0].includes("cpKeyRoll") && answers[0].includes("brevoSignIn:dr-a"));
});
