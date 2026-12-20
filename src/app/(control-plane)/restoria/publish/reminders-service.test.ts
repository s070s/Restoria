import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { GET, POST } from "../api/workflows/reminders/route";
import { migrateControlPlaneDb } from "../lib/db";
import { readConfirmations, readDismissals } from "../lib/reminder-store";
import { SiteError } from "../lib/site-error";
import { answerReminder, parseReminderAnswer, readDueReminders } from "./reminders-service";
import { writeSecrets } from "./secrets";
import { writeSiteKey } from "./site-keys";

/* RS-AUTO-01-i: the facts, the stored answers and the route. A temp secrets file and an in-memory database; fake keys only. */

const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };
const SAVED_AT = "2026-01-01T00:00:00.000Z";

function memory(): DatabaseSync {
  const database = new DatabaseSync(":memory:");
  migrateControlPlaneDb(database);
  return database;
}

function tempSecretsFile(t: TestContext): void {
  const dir = mkdtempSync(join(tmpdir(), "restoria-reminders-"));
  const file = join(dir, "nested", "secrets.json");
  mkdirSync(dirname(file), { recursive: true });
  const previous = process.env.RESTORIA_SECRETS_FILE;
  process.env.RESTORIA_SECRETS_FILE = file;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SECRETS_FILE;
    else process.env.RESTORIA_SECRETS_FILE = previous;
    rmSync(dir, { recursive: true, force: true });
  });
}

/** The settings as saved on 1 January 2026 (`checkedAt` is the date the key was last saved). */
const settings = { cloudflareApiToken: "cf-reminders-test-token-abcdefghijklmnop", githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s", checkedAt: SAVED_AT };

test("reminders: nothing is due with no saved key; the key's save date makes it due after 180 days", async (t) => {
  tempSecretsFile(t);
  const database = memory();
  assert.deepEqual(await readDueReminders(new Date("2030-01-01T00:00:00.000Z"), database), []);
  await writeSecrets(settings);
  assert.deepEqual(await readDueReminders(new Date("2026-06-29T00:00:00.000Z"), database), []);
  const due = await readDueReminders(new Date("2026-07-01T00:00:00.000Z"), database);
  assert.deepEqual(due.map((reminder) => reminder.id), ["cpKeyRoll"]);
});

test("reminders: dismiss hides it and is kept; confirm starts the period again from the day of the confirm", async (t) => {
  tempSecretsFile(t);
  const database = memory();
  await writeSecrets(settings);
  const july = new Date("2026-07-01T00:00:00.000Z");
  assert.deepEqual(await answerReminder({ action: "dismiss", id: "cpKeyRoll" }, july, database), []);
  assert.deepEqual(readDismissals(database), [{ id: "cpKeyRoll", until: "2026-12-27T00:00:00.000Z" }]);
  assert.deepEqual(await readDueReminders(new Date("2026-12-26T00:00:00.000Z"), database), []);
  assert.equal((await readDueReminders(new Date("2026-12-27T00:00:00.000Z"), database)).length, 1);
  const confirmed = new Date("2026-12-28T00:00:00.000Z");
  assert.deepEqual(await answerReminder({ action: "confirm", id: "cpKeyRoll" }, confirmed, database), []);
  assert.equal(readConfirmations(database).get("cpKeyRoll"), confirmed.toISOString());
  assert.deepEqual(await readDueReminders(new Date("2027-06-01T00:00:00.000Z"), database), []);
});

test("reminders: a dismissal of something that is not due is refused and stores nothing", async (t) => {
  tempSecretsFile(t);
  const database = memory();
  await writeSecrets(settings);
  await assert.rejects(
    () => answerReminder({ action: "dismiss", id: "cpKeyRoll" }, new Date("2026-02-01T00:00:00.000Z"), database),
    (err: unknown) => err instanceof SiteError && err.code === "not_found",
  );
  assert.deepEqual(readDismissals(database), []);
});

test("reminders: a site with a stored Brevo key is due 4 months after it was stored; the answer holds no key", async (t) => {
  tempSecretsFile(t);
  const database = memory();
  const brevoKey = "fake-brevo-key-for-reminder-tests-01";
  await writeSiteKey("dr-a", "brevo", brevoKey, new Date("2026-01-15T00:00:00.000Z"));
  assert.deepEqual(await readDueReminders(new Date("2026-05-14T00:00:00.000Z"), database), []);
  const due = await readDueReminders(new Date("2026-05-15T00:00:00.000Z"), database);
  assert.deepEqual(due.map((reminder) => reminder.id), ["brevoSignIn:dr-a"]);
  assert.ok(!JSON.stringify(due).includes(brevoKey));
  await answerReminder({ action: "confirm", id: "brevoSignIn:dr-a" }, new Date("2026-05-16T00:00:00.000Z"), database);
  assert.deepEqual(await readDueReminders(new Date("2026-06-01T00:00:00.000Z"), database), []);
});

test("reminders: parseReminderAnswer takes only a known action on a known id", () => {
  assert.deepEqual(parseReminderAnswer({ action: "dismiss", id: "brevoSignIn:dr-a" }), { action: "dismiss", id: "brevoSignIn:dr-a" });
  for (const body of [null, "x", {}, { action: "delete", id: "cpKeyRoll" }, { action: "dismiss", id: "other" }, { action: "dismiss", id: "brevoSignIn:Bad Slug" }, { action: "dismiss", id: 5 }]) {
    assert.throws(() => parseReminderAnswer(body), (err: unknown) => err instanceof SiteError && err.code === "invalid_request", JSON.stringify(body));
  }
});

test("reminders route: a foreign Host or Origin, a wrong media type and a bad body are refused", async () => {
  const url = "http://127.0.0.1:3200/restoria/api/workflows/reminders";
  assert.equal((await GET(new Request(url, { headers: { Host: "evil.example" } }))).status, 403);
  const post = (headers: Record<string, string>, body: unknown) => POST(new Request(url, { method: "POST", headers, body: JSON.stringify(body) }));
  assert.equal((await post({ ...LOCAL, Origin: "http://evil.example" }, { action: "confirm", id: "cpKeyRoll" })).status, 403);
  assert.equal((await post({ ...LOCAL, "Content-Type": "text/plain" }, {})).status, 415);
  const bad = await post(LOCAL, { action: "nope", id: "cpKeyRoll" });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, "invalid_request");
});
