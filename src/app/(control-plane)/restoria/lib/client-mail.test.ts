import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MailSettingsPanel } from "../components/mail-settings-panel";
import { readMailPassword, readSecrets, writeMailPassword, writeSecrets } from "../publish/secrets";
import { buildClientEmail, greeting, mailtoLink } from "./client-email";
import { parseMailRequest, runMailAction } from "./client-mail";
import type { Client } from "./client-rules";
import { createClient, readClientDetail } from "./clients";
import { emailLogLine } from "./clients-copy";
import { mailerMissingSentence } from "./mail-send-copy";
import { sendRawMail, smtpOptions, verifyMailConnection, type MailerModule, type MailTransport } from "./mail-send";
import { cleanMailSettings, mailSettingsProblem, MAIL_PROVIDERS, OTHER_PROVIDER_ID, providerIdOf } from "./mail-settings-rules";
import { mailSettingsStatus, parseMailSettings, saveMailSettings, testMailConnection } from "./mail-settings";
import { openCommand, openWithDefaultProgram, type OpenCommand } from "./open-file";
import { clientSampleDir } from "./prospect-sample";
import { SiteError } from "./site-error";

/**
 * The emails of «Πελάτες» (plan 39 task 6): the templates, the `.eml` draft, «Αποστολή» through a fake transport,
 * the mail settings and the password in a temp secrets file (never the real one).
 */

const ENV_KEYS = ["RESTORIA_DATA_DIR", "RESTORIA_SECRETS_FILE"] as const;

function tempEnv(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-mail-"));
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
  return dir;
}

const FIELDS = { status: "prospect" as const, specialtyId: "Urologic", city: "Πάτρα", phone: "", notes: "", siteSlug: "" };
const SETTINGS = { host: "smtp.gmail.com", port: 465, user: "owner@example.gr", login: "", senderName: "Γιώργος Σ.", password: "abcd efgh ijkl mnop" };

function fakeMailer(sent: { envelope: unknown; raw: string }[], options: unknown[], fail = false): MailerModule {
  return {
    createTransport(given) {
      options.push(given);
      const transport: MailTransport = {
        async sendMail(message) {
          if (fail) throw new Error("535 bad credentials abcdefghijklmnop");
          sent.push(message);
          return { messageId: "<id@gmail>" };
        },
        async verify() {
          return true;
        },
      };
      return transport;
    },
  };
}

test("the greeting follows the name: Greek man, Greek woman, a name in Latin letters", () => {
  assert.equal(greeting("Δρ. Ιωάννης Παπαδόπουλος"), "Αξιότιμε κύριε Παπαδόπουλε,");
  assert.equal(greeting("Ελένη Ιωαννίδου"), "Αξιότιμη κυρία Ιωαννίδου,");
  assert.equal(greeting("Νίκος Παπαδάκης"), "Αξιότιμε κύριε Παπαδάκη,");
  assert.equal(greeting("John Smith"), "Καλημέρα σας,");
  // A word before the name that is not a first name (a title, a specialty, «Ιατρείο») never decides.
  assert.equal(greeting("Ουρολόγος Ελένη Ιωαννίδου"), "Αξιότιμη κυρία Ιωαννίδου,");
  assert.equal(greeting("Καθηγητής Νίκος Παπαδάκης"), "Αξιότιμε κύριε Παπαδάκη,");
  assert.equal(greeting("Ιατρείο Παπαδόπουλος"), "Καλημέρα σας,");
  assert.equal(greeting("Παπαδόπουλος"), "Καλημέρα σας,");
});

test("the sample template: the name, the picture by cid, the file attached, and a way to say no", () => {
  const client = { id: 1, name: "Δρ. Ελένη Ιωαννίδου", email: "eleni@example.gr", sampleSlug: "prospect-eleni", ...FIELDS } as unknown as Client;
  const email = buildClientEmail("sample", client, { email: "o@example.gr", name: "Γιώργος" }, { screenshot: new Uint8Array([1]), html: new Uint8Array([2]) });
  assert.match(email.text, /^Αξιότιμη κυρία Ιωαννίδου,/);
  assert.match(email.text, /απαντήστε «Όχι»/);
  assert.match(email.text, /Γιώργος$/);
  assert.match(email.html, /<img src="cid:sample-desktop@restoria"/);
  assert.equal(email.inline[0].cid, "sample-desktop@restoria");
  assert.equal(email.attachments[0].filename, "prospect-eleni.html");
  const without = buildClientEmail("sample", client, { email: "o@example.gr", name: "" }, { screenshot: null, html: null });
  assert.doesNotMatch(without.text, /εικόνα|συνημμένο/);
  assert.deepEqual([without.inline, without.attachments], [[], []]);
  const followUp = buildClientEmail("followUp", client, { email: "o@example.gr", name: "" }, { screenshot: new Uint8Array([1]), html: null });
  assert.deepEqual(followUp.inline, []);
  assert.match(followUp.text, /«Όχι»/);
  assert.match(mailtoLink(client, "Θέμα", "Κείμενο"), /^mailto:eleni%40example\.gr\?subject=%CE%98/);
});

test("«Άνοιγμα email»: an .eml draft (X-Unsent) with the sample's files, opened and logged", async (t) => {
  tempEnv(t);
  const client = createClient({ ...FIELDS, name: "Δρ. Ελένη Ιωαννίδου", email: "eleni@example.gr" }).client;
  const dir = clientSampleDir(client.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "desktop.png"), "PNG");
  writeFileSync(join(dir, "sample.html"), "<html>offline</html>");
  const opened: OpenCommand[] = [];
  const open = async (command: OpenCommand) => {
    opened.push(command);
    return { ok: true as const };
  };
  const result = await runMailAction(client.id, { action: "draft", template: "sample" }, { open, now: () => new Date("2026-10-06T14:25:01Z") });
  const file = join(dir, "email-20261006-142501.eml");
  assert.ok(existsSync(file));
  const eml = readFileSync(file, "utf8");
  assert.match(eml, /\r\nX-Unsent: 1\r\n/);
  assert.match(eml, /\r\nTo: .*<eleni@example\.gr>/);
  assert.match(eml, /Content-ID: <sample-desktop@restoria>/);
  // No sample folder name yet: the attachment has the plain name.
  assert.match(eml, /Content-Disposition: attachment; filename="deigma\.html"/);
  assert.ok(eml.includes(Buffer.from("<html>offline</html>").toString("base64")));
  assert.equal(opened.length, 1);
  assert.equal(result.sent, false);
  assert.equal(result.failed, false);

  // «Αποθήκευση ως αρχείο (.eml)»: the same draft, handed back to download (no file in the folder, nothing opened).
  const download = await runMailAction(client.id, { action: "download", template: "sample" }, { open, now: () => new Date("2026-10-06T14:26:00Z") });
  assert.equal(download.file?.name, "email-20261006-142600.eml");
  assert.match(download.file?.text ?? "", /\r\nX-Unsent: 1\r\n/);
  assert.equal(opened.length, 1);

  // The mail program does not open: the screen is told, the log keeps it as failed with its code.
  const notOpened = await runMailAction(client.id, { action: "draft", template: "sample" }, { open: async () => ({ ok: false, reason: "exit code 1" }) });
  assert.equal(notOpened.failed, true);
  assert.equal(notOpened.problem, "open_failed");
  assert.match(notOpened.message ?? "", /Αποθήκευση ως αρχείο \(\.eml\)/);
  const log = readClientDetail(client.id).emails;
  assert.deepEqual(
    log.map((entry) => [entry.way, entry.ok, entry.detail]),
    [
      ["draft", false, "open_failed"],
      ["draft", true, ""],
      ["draft", true, ""],
    ],
  );
  assert.match(emailLogLine(log[0]), /Δεν άνοιξε .*\(Το πρόγραμμα email δεν άνοιξε\./);
});

test("Windows opens the draft with start, the path in its own quotes", () => {
  const command = openCommand("C:\\Users\\GS\\Restoria data\\clients\\1\\email.eml", "win32");
  assert.deepEqual(command, { command: "cmd.exe", args: ["/d", "/s", "/c", 'start "" "C:\\Users\\GS\\Restoria data\\clients\\1\\email.eml"'], verbatim: true });
  assert.throws(() => openCommand('C:\\a"b.eml', "win32"));
});

test("a path with % is not handed to the Windows command line (AUD-17-e-001)", async () => {
  const path = "C:\\%TEMP%x\\a.eml";
  assert.throws(() => openCommand(path, "win32"));
  assert.equal(openCommand(path, "darwin").args[0], path);
  assert.equal(openCommand(path, "linux").args[0], path);
  const never = async (): Promise<{ ok: true }> => {
    assert.fail("the starter must not be called");
  };
  const result = await openWithDefaultProgram(path, never, "win32");
  assert.equal(result.ok, false);
});

test("«Αποστολή»: the package missing, settings missing, a mocked send (one recipient, the raw message), a refusal", async (t) => {
  tempEnv(t);
  const missing = await sendRawMail(null, null, { from: "a@b.gr", to: "c@d.gr" }, "raw", async () => null);
  assert.deepEqual(missing, { ok: false, problem: "mailer_missing", message: mailerMissingSentence() });
  const sent: { envelope: unknown; raw: string }[] = [];
  const options: unknown[] = [];
  const noSettings = await sendRawMail(null, "pw", { from: "a@b.gr", to: "c@d.gr" }, "raw", async () => fakeMailer(sent, options));
  assert.equal(noSettings.ok, false);

  await saveMailSettings(parseMailSettings(SETTINGS));
  const client = createClient({ ...FIELDS, name: "Νίκος Παππάς", email: "nikos@example.gr" }).client;
  const result = await runMailAction(client.id, { action: "send", template: "followUp" }, { loader: async () => fakeMailer(sent, options) });
  assert.equal(result.sent, true);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].envelope, { from: "owner@example.gr", to: ["nikos@example.gr"] });
  assert.doesNotMatch(sent[0].raw, /X-Unsent/);
  assert.match(sent[0].raw, /\r\nTo: .*<nikos@example\.gr>/);
  // Port 465: TLS from the start; the password as stored, without its spaces.
  assert.deepEqual(options[0], { host: "smtp.gmail.com", port: 465, secure: true, requireTLS: false, auth: { user: "owner@example.gr", pass: "abcdefghijklmnop" } });
  assert.equal(smtpOptions({ ...SETTINGS, port: 587 }, "x").requireTLS, true);

  const refused = await runMailAction(client.id, { action: "send", template: "followUp" }, { loader: async () => fakeMailer(sent, options, true) });
  assert.equal(refused.sent, false);
  assert.doesNotMatch(refused.message ?? "", /abcdefghijklmnop/);
  assert.deepEqual(
    readClientDetail(client.id).emails.map((entry) => [entry.way, entry.ok]),
    [
      ["send", false],
      ["send", true],
    ],
  );
  // The reason is stored as a code and said when shown; an older row's Greek sentence still reads.
  const failedRow = readClientDetail(client.id).emails[0];
  assert.equal(failedRow.detail, "send_failed");
  assert.match(emailLogLine(failedRow), /Δεν στάλθηκε .*\(Το μήνυμα δεν στάλθηκε\./);
  assert.match(emailLogLine({ ...failedRow, detail: "Παλιά αιτία." }), /\(Παλιά αιτία\.\)$/);
});

test("the request and the address are checked", async (t) => {
  tempEnv(t);
  assert.deepEqual(parseMailRequest({ action: "draft", template: "sample" }), { action: "draft", template: "sample" });
  assert.throws(() => parseMailRequest({ action: "bulk", template: "sample" }), SiteError);
  assert.throws(() => parseMailRequest({ action: "send", template: "other" }), SiteError);
  const noAddress = createClient({ ...FIELDS, name: "Άννα", email: "" }).client;
  await assert.rejects(runMailAction(noAddress.id, { action: "preview", template: "sample" }), (err: unknown) => err instanceof SiteError && err.details.field === "email");
});

test("the mail settings: checked, stored in the database; the password only in the secrets file, kept by a publishing save", async (t) => {
  tempEnv(t);
  assert.equal(mailSettingsProblem(cleanMailSettings({ ...SETTINGS, host: "not a host" }))?.field, "host");
  assert.equal(mailSettingsProblem(cleanMailSettings({ ...SETTINGS, port: "99999" }))?.field, "port");
  assert.equal(mailSettingsProblem(cleanMailSettings({ ...SETTINGS, user: "owner" }))?.field, "user");
  const status = await saveMailSettings(parseMailSettings(SETTINGS));
  assert.deepEqual(status, { settings: { host: "smtp.gmail.com", port: 465, user: "owner@example.gr", login: "", senderName: "Γιώργος Σ." }, passwordSet: true });
  assert.equal(JSON.stringify((await mailSettingsStatus())).includes("abcd"), false);
  assert.equal(await readMailPassword(), "abcdefghijklmnop");
  // A file with only the mail password: the publishing settings are simply not saved yet.
  assert.equal(await readSecrets(), null);
  // Saving the publishing settings keeps the mail password; saving the mail settings without one keeps it too.
  await writeSecrets({ cloudflareApiToken: "t".repeat(40), githubOrg: "org", expectedGithubLogin: "login" });
  assert.equal(await readMailPassword(), "abcdefghijklmnop");
  await saveMailSettings(parseMailSettings({ ...SETTINGS, password: "" }));
  assert.equal(await readMailPassword(), "abcdefghijklmnop");
  await writeMailPassword("newpassword1234");
  assert.equal((await readSecrets())?.githubOrg, "org");
});

test("the mail providers: each preset fills a valid host, port and security that the sender really uses", () => {
  assert.deepEqual(
    MAIL_PROVIDERS.map((provider) => provider.id),
    ["gmail", "brevo"],
  );
  for (const provider of MAIL_PROVIDERS) {
    const checked = mailSettingsProblem(cleanMailSettings({ host: provider.host, port: provider.port, user: "owner@example.gr" }));
    assert.equal(checked, null, provider.id);
    assert.equal(smtpOptions({ ...SETTINGS, host: provider.host, port: provider.port }, "x").secure, provider.secure, provider.id);
    assert.equal(providerIdOf(provider.host, provider.port), provider.id);
  }
  assert.deepEqual(MAIL_PROVIDERS.find((provider) => provider.id === "gmail"), { id: "gmail", label: "Gmail", host: "smtp.gmail.com", port: 465, secure: true });
  assert.equal(providerIdOf("smtp.gmail.com", 587), OTHER_PROVIDER_ID, "a known host on another port is not the preset");
  assert.equal(providerIdOf("mail.example.gr", 465), OTHER_PROVIDER_ID);
});

/** A transport whose `verify` answers or fails as told; `sendMail` must never be reached by a test of the connection. */
function verifyingMailer(calls: string[], failure?: { code?: string; message: string }): MailerModule {
  return {
    createTransport(given) {
      calls.push(`createTransport:${given.host}:${given.port}`);
      const transport: MailTransport = {
        async sendMail() {
          calls.push("sendMail");
          return {};
        },
        async verify() {
          calls.push("verify");
          if (failure) throw Object.assign(new Error(failure.message), { code: failure.code });
          return true;
        },
      };
      return transport;
    },
  };
}

test("«Δοκιμή σύνδεσης»: verify() only, wrong password / no connection / anything else in plain words, nothing is sent", async () => {
  const settings = { host: "smtp.gmail.com", port: 465, user: "owner@example.gr", login: "", senderName: "" };
  const calls: string[] = [];
  assert.deepEqual(await verifyMailConnection(settings, "pw", async () => verifyingMailer(calls)), { ok: true, message: "Η σύνδεση λειτουργεί." });
  assert.deepEqual(calls, ["createTransport:smtp.gmail.com:465", "verify"]);

  const wrong = await verifyMailConnection(settings, "secretpassword1", async () => verifyingMailer([], { code: "EAUTH", message: "535 bad secretpassword1" }));
  assert.deepEqual(wrong, { ok: false, problem: "wrong_password", message: "Λάθος κωδικός ή όνομα χρήστη." });
  // ETIMEDOUT has its own sentence (see mail-settings-review.test.ts).
  for (const code of ["ECONNECTION", "ESOCKET", "EDNS"]) {
    const down = await verifyMailConnection(settings, "pw", async () => verifyingMailer([], { code, message: "x" }));
    assert.equal(down.ok === false && down.problem, "no_connection", code);
  }
  const other = await verifyMailConnection(settings, "secretpassword1", async () => verifyingMailer([], { message: "boom secretpassword1" }));
  assert.equal(other.ok === false && other.problem, "test_failed");
  assert.doesNotMatch(JSON.stringify([wrong, other]), /secretpassword1/);

  assert.deepEqual(await verifyMailConnection(settings, "pw", async () => null), { ok: false, problem: "mailer_missing", message: mailerMissingSentence() });
  const noPassword = await verifyMailConnection(settings, null, async () => verifyingMailer([]));
  assert.equal(noPassword.ok === false && noPassword.problem, "settings_missing");
  assert.doesNotMatch(mailerMissingSentence(), /npm/);
  assert.equal(calls.includes("sendMail"), false);
});

test("«Δοκιμή σύνδεσης» of the route: the typed password, else the stored one; the form is checked; nothing is saved", async (t) => {
  tempEnv(t);
  const body = { host: "smtp.gmail.com", port: 465, user: "someone.else@example.gr", senderName: "", password: "" };
  // The stored password is used for the server it was stored with, so settings for that server are saved first.
  await saveMailSettings(parseMailSettings({ ...SETTINGS, password: "" }));
  // The control-plane database outlives a test, so "nothing saved" is: the stored settings are the same after.
  const settingsBefore = (await mailSettingsStatus()).settings;
  const none = await testMailConnection(body, async () => verifyingMailer([]));
  assert.equal(none.ok === false && none.problem, "settings_missing", "no typed and no stored password");

  const passwords: string[] = [];
  const spying = (): MailerModule => ({
    createTransport(given) {
      passwords.push(given.auth.pass);
      return { sendMail: async () => ({}), verify: async () => true };
    },
  });
  assert.equal((await testMailConnection({ ...body, password: "abcd efgh" }, async () => spying())).ok, true);
  await writeMailPassword("storedpassword12");
  assert.equal((await testMailConnection(body, async () => spying())).ok, true);
  assert.deepEqual(passwords, ["abcdefgh", "storedpassword12"]);

  await assert.rejects(testMailConnection({ ...body, host: "not a host" }, async () => spying()), (err: unknown) => err instanceof SiteError && err.details.field === "host");
  assert.deepEqual((await mailSettingsStatus()).settings, settingsBefore, "a test never saves the settings");
});

test("the «Ρυθμίσεις email» panel: a provider choice, the server and port under «Για προχωρημένους», a test button, no npm", () => {
  const markup = renderToStaticMarkup(createElement(MailSettingsPanel, { onClose: () => {} }));
  assert.match(markup, /<select[^>]*>[\s\S]*Gmail[\s\S]*Brevo SMTP[\s\S]*Άλλος/);
  assert.match(markup, /Δοκιμή σύνδεσης/);
  assert.doesNotMatch(markup, /npm|SMTP\)/);
  const [beforeFold, insideFold] = markup.split(/<details[^>]*>/);
  assert.match(insideFold, /Διεύθυνση διακομιστή αλληλογραφίας/);
  assert.doesNotMatch(beforeFold, /Διεύθυνση διακομιστή αλληλογραφίας/);
  // The legend stands alone on its own full-width row, not as the first cell of the two-column form.
  assert.match(markup, /class="cp-clients-wide"><p class="required-legend">/);
});
