import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ui } from "@/lib/ui-text";
import { POST } from "../api/mail-settings/route";
import { MailSettingsPanel } from "../components/mail-settings-panel";
import { readMailPassword, writeMailPassword } from "../publish/secrets";
import { migrateControlPlaneDb } from "./db";
import * as sender from "./mail-send";
import * as store from "./mail-settings";
import * as rules from "./mail-settings-rules";
import { SiteError } from "./site-error";

/**
 * The review round of «Ρυθμίσεις email» (UXF-19): the connection test's timeouts and its timeout sentence, the optional
 * SMTP login (Brevo), the stored password that never follows a changed server, the route's test branch, the typed
 * password kept out of the log, and the panel's helpers. Every transport is a mock: no mail is sent, no server contacted.
 * Namespace imports: a member that does not exist yet fails its own test instead of the whole file.
 */

const ENV_KEYS = ["RESTORIA_DATA_DIR", "RESTORIA_SECRETS_FILE"] as const;

function tempEnv(t: TestContext): void {
  const dir = mkdtempSync(join(tmpdir(), "restoria-mail-review-"));
  const previous = ENV_KEYS.map((key) => [key, process.env[key]] as const);
  process.env.RESTORIA_DATA_DIR = join(dir, "data");
  process.env.RESTORIA_SECRETS_FILE = join(dir, "secrets.json");
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(dir, { recursive: true, force: true });
  });
}

const GMAIL = { host: "smtp.gmail.com", port: 465, user: "owner@example.gr", senderName: "", password: "abcd efgh ijkl mnop" };
const SETTINGS = { host: "smtp.gmail.com", port: 465, user: "owner@example.gr", login: "", senderName: "" };

/** A transport that records the options it was created with and verifies, or fails as told. */
function recordingMailer(options: unknown[], failure?: { code?: string; message: string }): sender.MailerModule {
  return {
    createTransport(given) {
      options.push(given);
      return {
        async sendMail() {
          return {};
        },
        async verify() {
          if (failure) throw Object.assign(new Error(failure.message), { code: failure.code });
          return true;
        },
      };
    },
  };
}

test("M1: the connection test gives up after 15 s (connect, greeting, socket); a normal send keeps nodemailer's own limits", async () => {
  const options: Record<string, unknown>[] = [];
  await sender.verifyMailConnection(SETTINGS, "pw", async () => recordingMailer(options));
  assert.equal(options[0].connectionTimeout, 15_000);
  assert.equal(options[0].greetingTimeout, 15_000);
  assert.equal(options[0].socketTimeout, 15_000);

  const sendOptions: Record<string, unknown>[] = [];
  await sender.sendRawMail(SETTINGS, "pw", { from: "a@b.gr", to: "c@d.gr" }, "raw", async () => recordingMailer(sendOptions));
  for (const key of ["connectionTimeout", "greetingTimeout", "socketTimeout"]) assert.equal(key in sendOptions[0], false, key);
});

test("M1: a server that did not answer in time is told plainly, apart from a wrong address", async () => {
  const timedOut = await sender.verifyMailConnection(SETTINGS, "pw", async () => recordingMailer([], { code: "ETIMEDOUT", message: "Connection timeout" }));
  assert.equal(timedOut.ok === false && timedOut.problem, "timed_out");
  assert.match(timedOut.message, /δεν απάντησε εγκαίρως/);
  const refused = await sender.verifyMailConnection(SETTINGS, "pw", async () => recordingMailer([], { code: "ECONNECTION", message: "refused" }));
  assert.equal(refused.ok === false && refused.problem, "no_connection");
});

test("M2: the SMTP login is the auth user when set, else the email; the sender stays the email", () => {
  assert.equal(sender.smtpOptions({ ...SETTINGS, login: "" }, "pw").auth.user, "owner@example.gr");
  assert.equal(sender.smtpOptions({ ...SETTINGS, login: "a1b2c3@smtp-brevo.com" }, "pw").auth.user, "a1b2c3@smtp-brevo.com");
  const cleaned = rules.cleanMailSettings({ ...GMAIL, login: "  A1B2C3@smtp-brevo.com " });
  assert.equal(cleaned.login, "A1B2C3@smtp-brevo.com", "trimmed, case kept");
  assert.equal(rules.cleanMailSettings({ ...GMAIL }).login, "");
  assert.equal(Object.keys(rules.mailSettingsProblems(rules.cleanMailSettings({ ...GMAIL, login: "x".repeat(300) }))).join(), "login");
  assert.equal(rules.requiredMailSettingsFields().has("login" as never), false, "the login is optional");
});

/** A fresh database: the control-plane one outlives a test, so a test that stores settings brings its own. */
function freshDatabase(t: TestContext): DatabaseSync {
  const database = new DatabaseSync(":memory:");
  migrateControlPlaneDb(database);
  t.after(() => database.close());
  return database;
}

test("M2: the login is stored and read back; a row saved before the field loads with an empty login", async (t) => {
  tempEnv(t);
  const saved = await store.saveMailSettings(store.parseMailSettings({ ...GMAIL, host: "smtp-relay.brevo.com", port: 587, login: "a1b2c3@smtp-brevo.com" }), freshDatabase(t));
  assert.equal(saved.settings?.login, "a1b2c3@smtp-brevo.com");

  const database = new DatabaseSync(":memory:");
  try {
    migrateControlPlaneDb(database);
    database.exec(`ALTER TABLE mail_settings DROP COLUMN login`);
    database.exec(`UPDATE schema_meta SET value = '11' WHERE key = 'schema_version'`);
    database.exec(`INSERT INTO mail_settings (id, host, port, user, sender_name, updated_at) VALUES (1, 'smtp.office365.com', 587, 'a@b.gr', 'A', 'now')`);
    migrateControlPlaneDb(database);
    const loaded = store.readMailSettings(database);
    assert.deepEqual(loaded, { host: "smtp.office365.com", port: 587, user: "a@b.gr", login: "", senderName: "A" });
    assert.equal(rules.providerIdOf(loaded?.host ?? "", loaded?.port ?? 0), rules.OTHER_PROVIDER_ID, "an Outlook server loads as «Άλλος»");
  } finally {
    database.close();
  }
});

test("M2/L8: Brevo has a hint that says where the login is; Outlook is no preset any more", () => {
  assert.deepEqual(rules.MAIL_PROVIDERS.map((provider) => provider.id), ["gmail", "brevo"]);
  const brevo = rules.MAIL_PROVIDERS.find((provider) => provider.id === "brevo");
  assert.match(brevo?.hint ?? "", /Brevo/);
  assert.match(brevo?.hint ?? "", /SMTP/);
});

test("L3: the stored password is not reused for another server: the test and the save both ask for it again", async (t) => {
  tempEnv(t);
  const db = freshDatabase(t);
  await store.saveMailSettings(store.parseMailSettings(GMAIL), db);
  assert.equal(await readMailPassword(), "abcdefghijklmnop");
  const options: unknown[] = [];
  const loader = async () => recordingMailer(options);

  const sameServer = await store.testMailConnection({ ...GMAIL, password: "" }, loader, db);
  assert.equal(sameServer.ok, true, "the same server reuses the stored password");
  assert.equal(options.length, 1);

  const otherServer = await store.testMailConnection({ ...GMAIL, host: "smtp.example.gr", port: 587, password: "" }, loader, db);
  assert.equal(otherServer.ok === false && otherServer.problem, "settings_missing");
  assert.equal(options.length, 1, "no transport is created, so the stored password goes nowhere");

  await assert.rejects(store.saveMailSettings(store.parseMailSettings({ ...GMAIL, host: "smtp.example.gr", port: 587, password: "" }), db), (err: unknown) => {
    return err instanceof SiteError && err.details.field === "password";
  });
  assert.equal((await store.mailSettingsStatus(db)).settings?.host, "smtp.gmail.com", "the refused save changed nothing");
  await store.saveMailSettings(store.parseMailSettings({ ...GMAIL, host: "smtp.example.gr", port: 587, password: "new password 12" }), db);
  assert.equal(await readMailPassword(), "newpassword12");
});

test("L3: the rule itself: only the stored host keeps the stored password", () => {
  assert.equal(rules.storedPasswordFits(SETTINGS, "smtp.gmail.com"), true);
  assert.equal(rules.storedPasswordFits(SETTINGS, "smtp.example.gr"), false);
  assert.equal(rules.storedPasswordFits(null, "smtp.gmail.com"), false);
});

function guardedPost(body: unknown): Request {
  return new Request("http://127.0.0.1:3200/restoria/api/mail-settings", {
    method: "POST",
    headers: { host: "127.0.0.1:3200", origin: "http://127.0.0.1:3200", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("L4: the route's test branch answers {ok, works, message} and saves nothing, the typed password included", async (t) => {
  tempEnv(t);
  const before = (await store.mailSettingsStatus()).settings;
  const response = await POST(guardedPost({ action: "test", host: "smtp.gmail.com", port: 465, user: "a@example.gr", password: "" }));
  assert.equal(response.status, 200);
  // The route applies the stored editor language, so the sentence is compared as the screen would say it.
  assert.deepEqual(await response.json(), { ok: true, works: false, message: ui("Γράψτε πρώτα τον κωδικό εφαρμογής.") });
  assert.deepEqual((await store.mailSettingsStatus()).settings, before);
});

test("L4: a typed password of the test is not stored (nothing saved)", async (t) => {
  tempEnv(t);
  const db = freshDatabase(t);
  await store.testMailConnection({ ...GMAIL }, async () => recordingMailer([]), db);
  assert.equal(await readMailPassword(), null);
  await writeMailPassword("storedpassword12");
  await store.saveMailSettings(store.parseMailSettings({ ...GMAIL, password: "" }), db);
  await store.testMailConnection({ ...GMAIL, password: "typedpassword99" }, async () => recordingMailer([]), db);
  assert.equal(await readMailPassword(), "storedpassword12");
});

test("L6: a password typed for the test is hidden from the log, even when the server echoes it", async (t) => {
  const lines: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => void lines.push(args.map(String).join(" ")));
  const result = await sender.verifyMailConnection(SETTINGS, "typedpassword1", async () => recordingMailer([], { code: "EAUTH", message: "535 bad login typedpassword1 (typedpassword1)" }));
  assert.equal(result.ok, false);
  assert.equal(lines.length, 1);
  assert.doesNotMatch(lines[0], /typedpassword1/);
  assert.match(lines[0], /\[redacted\]/);

  const sentLines: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => void sentLines.push(args.map(String).join(" ")));
  const failing: sender.MailerModule = {
    createTransport: () => ({
      sendMail: async () => {
        throw new Error("bad typedpassword2");
      },
      verify: async () => true,
    }),
  };
  await sender.sendRawMail(SETTINGS, "typedpassword2", { from: "a@b.gr", to: "c@d.gr" }, "raw", async () => failing);
  assert.doesNotMatch(sentLines.join("\n"), /typedpassword2/);
});

test("the panel: the login sits in the fold, Brevo's hint is shown, the test button follows «Αποθήκευση» and the saved status comes last", () => {
  const markup = renderToStaticMarkup(createElement(MailSettingsPanel, { onClose: () => {} }));
  const [beforeFold, insideFold] = markup.split(/<details[^>]*>/);
  // The route test above applied the stored editor language, so the texts are compared as the screen says them.
  assert.ok(insideFold.includes(ui("Όνομα χρήστη SMTP")));
  assert.equal(beforeFold.includes(ui("Όνομα χρήστη SMTP")), false);
  assert.doesNotMatch(markup, /Outlook/);
  assert.match(markup, new RegExp(`${ui("Αποθήκευση")}</button><button[^>]*>${ui("Δοκιμή σύνδεσης")}</button><p role="status" class="cp-muted">`));
});

test("L1: a wrong field in a closed fold opens the fold before it takes the focus", async () => {
  const helpers = await import("./mail-panel-helpers");
  const fold = { open: false };
  const events: string[] = [];
  helpers.revealAndFocus({
    closest: (selector: string) => (selector === "details" ? fold : null),
    focus: () => events.push(`focus while open=${fold.open}`),
  });
  assert.deepEqual(events, ["focus while open=true"]);
  helpers.revealAndFocus({ closest: () => null, focus: () => events.push("plain focus") });
  assert.equal(events[1], "plain focus");
  assert.doesNotThrow(() => helpers.revealAndFocus(null));
});

test("L2: only the newest test request may show its answer; any edit makes the running one stale", async () => {
  const helpers = await import("./mail-panel-helpers");
  const latest = helpers.createLatestRequest();
  const first = latest.start();
  assert.equal(latest.isCurrent(first), true);
  latest.cancel();
  assert.equal(latest.isCurrent(first), false, "an edit while the test runs");
  const second = latest.start();
  const third = latest.start();
  assert.equal(latest.isCurrent(second), false);
  assert.equal(latest.isCurrent(third), true);
});
