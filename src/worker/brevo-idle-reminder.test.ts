import assert from "node:assert/strict";
import { test } from "node:test";
import { IDLE_REMINDER_SUBJECT, isIdleReminderDay, runWeeklyCron } from "./brevo-idle-reminder";
import type { EmailMessageBuilder, SendEmail } from "./email";
import { content } from "./forms";
import worker from "./index";

/**
 * The Brevo idle reminder (RS-SCALE-07): the weekly cron (Mondays 05:23 UTC) e-mails the Doctor on the first Monday of
 * January, May and September, decided by the calendar date alone. Fake clock (a plain number), fake fetch and a fake
 * FORM_EMAIL binding: nothing is sent anywhere. The weekday and month are read in UTC, so the zone does not matter;
 * the test still pins one, like every test with a clock.
 */
process.env.TZ = "Europe/Athens";

const KEY = "xkeysib-test-0123456789abcdef";
const INBOX = "inbox@example.com";
const MONDAY_RUN_HOUR_MS = (5 * 60 + 23) * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function fakeEmail() {
  const sent: EmailMessageBuilder[] = [];
  const binding: SendEmail = {
    async send(message) {
      sent.push(message);
      return { messageId: "m1" };
    },
  };
  return { sent, binding };
}

function fakeBrevo(status: number) {
  const calls: string[] = [];
  const fetcher = (async (url: RequestInfo | URL) => {
    calls.push(String(url));
    return new Response("{}", { status });
  }) as typeof fetch;
  return { calls, fetcher };
}

/** Silences the keep-alive's log lines while `run` runs; they are collected in `lines`. */
async function quiet<T>(run: () => Promise<T>, lines: string[] = []): Promise<T> {
  const originals = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = (...args: unknown[]) => void lines.push(args.join(" "));
  try {
    return await run();
  } finally {
    Object.assign(console, originals);
  }
}

async function runAt(isoMonday: string, options: { status?: number; key?: string | undefined; listId?: number | null } = {}) {
  const { status = 200, listId = 12 } = options;
  const key = "key" in options ? options.key : KEY;
  const brevo = fakeBrevo(status);
  const email = fakeEmail();
  const scheduledTime = Date.parse(`${isoMonday}T00:00:00Z`) + MONDAY_RUN_HOUR_MS;
  const settings = content.integrations.brevo;
  const before = settings.listId;
  settings.listId = listId;
  try {
    await quiet(() => runWeeklyCron({ BREVO_API_KEY: key, FORM_EMAIL: email.binding, FORM_EMAIL_TO: INBOX },scheduledTime, { fetch: brevo.fetcher }));
  } finally {
    settings.listId = before;
  }
  return { brevo, email };
}

/** Every Monday of 2027 (the cron's weekly dates) as `YYYY-MM-DD`. */
function mondaysOf(year: number): string[] {
  const days: string[] = [];
  let time = Date.UTC(year, 0, 1);
  while (new Date(time).getUTCDay() !== 1) time += 24 * 60 * 60 * 1000;
  while (new Date(time).getUTCFullYear() === year) {
    days.push(new Date(time).toISOString().slice(0, 10));
    time += WEEK_MS;
  }
  return days;
}

test("the reminder is due on exactly three Mondays of a year: the first of January, May and September", () => {
  for (const year of [2026, 2027, 2028, 2030]) {
    const due = mondaysOf(year).filter((day) => isIdleReminderDay(Date.parse(`${day}T05:23:00Z`)));
    assert.equal(due.length, 3, `${year}: ${due.join(", ")}`);
    assert.deepEqual(
      due.map((day) => day.slice(5, 7)),
      ["01", "05", "09"],
    );
    for (const day of due) assert.ok(Number(day.slice(8, 10)) <= 7, `${day} is a first Monday`);
  }
});

test("known dates: 2027-01-04, 2027-05-03 and 2027-09-06 are due; the neighbouring Mondays are not", () => {
  for (const due of ["2027-01-04", "2027-05-03", "2027-09-06"]) {
    assert.equal(isIdleReminderDay(Date.parse(`${due}T05:23:00Z`)), true, due);
  }
  for (const notDue of ["2026-12-28", "2027-01-11", "2027-04-26", "2027-05-10", "2027-02-01", "2027-06-07", "2027-10-04"]) {
    assert.equal(isIdleReminderDay(Date.parse(`${notDue}T05:23:00Z`)), false, notDue);
  }
});

test("the date is read in UTC: a run late on 2027-01-03 UTC is not a January day-4 run, 00:00 UTC on 2027-01-04 is", () => {
  assert.equal(isIdleReminderDay(Date.parse("2027-01-03T23:59:59Z")), false);
  assert.equal(isIdleReminderDay(Date.parse("2027-01-04T00:00:00Z")), true);
  assert.equal(isIdleReminderDay(Date.parse("2027-01-10T23:59:59Z")), false);
});

test("a whole year of weekly runs sends exactly three reminders, on the three dates, and no others", async () => {
  const sentOn: string[] = [];
  for (const day of mondaysOf(2027)) {
    const { email } = await runAt(day);
    if (email.sent.length > 0) {
      assert.equal(email.sent.length, 1, `${day}: one mail`);
      sentOn.push(day);
    }
  }
  assert.deepEqual(sentOn, ["2027-01-04", "2027-05-03", "2027-09-06"]);
});

test("the mail is plain Greek text through FORM_EMAIL to FORM_EMAIL_TO, asks for one login, has no key", async () => {
  const { email } = await runAt("2027-05-03");
  const message = email.sent[0];
  assert.equal(message.subject, IDLE_REMINDER_SUBJECT);
  assert.equal(message.from, `no-reply@${content.identity.domain}`);
  assert.equal(message.to, INBOX, "to is FORM_EMAIL_TO (AUD-05-a-002)");
  assert.equal(message.html, undefined);
  assert.match(message.text ?? "", /Brevo/);
  assert.match(message.text ?? "", /app\.brevo\.com|brevo\.com/);
  assert.ok(!JSON.stringify(message).includes(KEY));
});

test("the keep-alive call still happens every week, due day or not", async () => {
  assert.equal((await runAt("2027-05-03")).brevo.calls.length, 1);
  assert.equal((await runAt("2027-05-10")).brevo.calls.length, 1);
});

test("a site with no Brevo list or no key sends no reminder and makes no call, even on a due day", async () => {
  for (const options of [{ listId: null }, { key: undefined }, { key: "" }]) {
    const { brevo, email } = await runAt("2027-05-03", options);
    assert.equal(brevo.calls.length, 0);
    assert.equal(email.sent.length, 0);
  }
});

test("when Brevo refuses the key only the refusal e-mail goes out, never the reminder on top of it", async () => {
  const { email } = await runAt("2027-05-03", { status: 401 });
  assert.equal(email.sent.length, 1);
  assert.notEqual(email.sent[0].subject, IDLE_REMINDER_SUBJECT);
});

test("a reminder that cannot be sent is logged, never thrown", async () => {
  const failing: SendEmail = {
    async send() {
      throw new Error("quota exceeded");
    },
  };
  const brevo = fakeBrevo(200);
  const settings = content.integrations.brevo;
  const before = settings.listId;
  settings.listId = 12;
  const logged: string[] = [];
  try {
    await quiet(() => runWeeklyCron({ BREVO_API_KEY: KEY, FORM_EMAIL: failing, FORM_EMAIL_TO: INBOX },Date.parse("2027-05-03T05:23:00Z"), { fetch: brevo.fetcher }), logged);
  } finally {
    settings.listId = before;
  }
  assert.ok(logged.some((line) => line.includes("quota exceeded")), logged.join(" | "));
  assert.ok(!logged.join("\n").includes(KEY));
});

test("the worker's scheduled handler passes the cron's own scheduledTime and hands the work to waitUntil", async () => {
  const brevo = fakeBrevo(200);
  const email = fakeEmail();
  const waited: Promise<unknown>[] = [];
  const ctx = { waitUntil: (promise: Promise<unknown>) => void waited.push(promise), passThroughOnException() {} };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = brevo.fetcher;
  const settings = content.integrations.brevo;
  const before = settings.listId;
  settings.listId = 12;
  try {
    await quiet(async () => {
      const env = { ASSETS: { fetch: async () => new Response() }, TURNSTILE_SECRET_KEY: "t", BREVO_API_KEY: KEY, FORM_EMAIL: email.binding, FORM_EMAIL_TO: INBOX };
      worker.scheduled({ scheduledTime: Date.parse("2027-09-06T05:23:00Z"), cron: "23 5 * * MON" }, env, ctx);
      assert.equal(waited.length, 1);
      await Promise.all(waited);
    });
  } finally {
    globalThis.fetch = originalFetch;
    settings.listId = before;
  }
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0].subject, IDLE_REMINDER_SUBJECT);
});
