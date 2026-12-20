import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { appendAudit, auditCalls, auditedRunner, auditRoot, MAX_AUDIT_BYTES, readAudit, readAuditLinesWith, type AuditEntry } from "./audit";
import { AUDIT_ACTION_KINDS, auditAction, auditActionKind, type AuditAction, type AuditActionKind } from "./audit-actions";
import { auditSentence } from "../lib/publish-copy";
import { GH_TOKEN, operationsWorkspace } from "./operations-fixture";
import { registerSecret } from "./redact";
import { WORKING_COPY_SETTINGS } from "./publish-checkout";
import { GH_CREDENTIAL_ARGS, type PublishCommandRunner } from "./run-command";

/** The audit log (plan 35 WP1) in a temp folder (`RESTORIA_AUDIT_DIR`). */

function tempAuditDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-audit-"));
  const previous = process.env.RESTORIA_AUDIT_DIR;
  process.env.RESTORIA_AUDIT_DIR = dir;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_AUDIT_DIR;
    else process.env.RESTORIA_AUDIT_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

test("appendAudit adds one JSON line per entry and never rewrites an earlier one", (t) => {
  const dir = tempAuditDir(t);
  assert.equal(auditRoot(), dir);
  appendAudit("dr-a", { operation: "provision", step: "P1", action: auditAction.call("cloudflare", "GET", "/accounts/x/workers/subdomain"), ok: true, status: 200, at: "2026-10-03T10:00:00.000Z" });
  const file = join(dir, "dr-a.jsonl");
  const first = readFileSync(file, "utf8");
  appendAudit("dr-a", { operation: "provision", step: "P2", action: auditAction.call("cloudflare", "POST", "/accounts/x/storage/kv/namespaces"), ok: false, status: 500 });
  const both = readFileSync(file, "utf8");
  assert.ok(both.startsWith(first), "the first line is untouched");
  assert.equal(both.split("\n").filter(Boolean).length, 2);
  const entries = readAudit("dr-a");
  assert.equal(entries.length, 2);
  assert.equal(entries[0].at, "2026-10-03T10:00:00.000Z");
  assert.equal(entries[1].step, "P2");
  assert.ok(!Number.isNaN(Date.parse(entries[1].at)), "at defaults to now");
  assert.deepEqual(readAudit("dr-a", 1).map((entry) => entry.step), ["P2"], "the newest lines");
  assert.deepEqual(readAudit("dr-a", 0), [], "a limit of 0 is no lines, never the whole log");
  assert.deepEqual(readAudit("dr-a", -3), []);
  assert.deepEqual(readAudit("dr-none"), []);
});

test("every line is redacted before it is written", (t) => {
  const dir = tempAuditDir(t);
  const planted = "cf-audit-planted-token-1122334455";
  registerSecret(planted);
  appendAudit("dr-b", { operation: "publish", action: auditAction.command("curl", ["-H", `"Authorization: Bearer ${planted}"`]), ok: false, detail: `token ${planted} refused` });
  const text = readFileSync(join(dir, "dr-b.jsonl"), "utf8");
  assert.ok(!text.includes(planted), text);
  assert.match(text, /\*\*\*/);
});

test("a slug that is not a site folder name never names a file", (t) => {
  const dir = tempAuditDir(t);
  assert.throws(() => appendAudit("../escape", { operation: "status", action: auditAction.stepStarted(), ok: true }));
  assert.throws(() => readAudit("A B"));
  assert.equal(existsSync(join(dir, "..", "escape.jsonl")), false);
});

test("auditCalls and auditedRunner write the HTTP calls and the commands (never stdin or environment) of an operation", async (t) => {
  // A gh call runs as the settings' account (github-account.ts): the settings and gh's key for it exist.
  operationsWorkspace(t);
  const onCall = auditCalls("dr-c", "provision", "P4");
  onCall({ provider: "github", method: "POST", path: "/orgs/o/repos", status: 201, ok: true, durationMs: 12 });
  const stdinSecret = "stdin-audit-secret-99887766";
  const seen: Array<Record<string, string> | undefined> = [];
  const fake: PublishCommandRunner = async (command) => {
    seen.push(command.env);
    return { stdout: command.args[0] === "auth" ? `${GH_TOKEN}\n` : "", stderr: "", exitCode: 0, timedOut: false };
  };
  const run = auditedRunner("dr-c", "provision", fake, "P5");
  await run({ command: "gh", args: ["secret", "set", "CLOUDFLARE_API_TOKEN", "--repo", "o/dr-c"], purpose: "set the deploy secret", stdinSecret });
  const entries = readAudit("dr-c");
  assert.deepEqual(
    entries.map(({ operation, step, action, ok, status }) => ({ operation, step, action, ok, status })),
    [
      { operation: "provision", step: "P4", action: "github POST /orgs/o/repos", ok: true, status: 201 },
      { operation: "provision", step: "P5", action: "gh secret set CLOUDFLARE_API_TOKEN --repo o/dr-c", ok: true, status: 0 },
    ],
  );
  assert.ok(!JSON.stringify(entries).includes(stdinSecret));
  // The command ran with the account's key in its environment, and the log holds neither the key nor the environment.
  assert.equal(seen.at(-1)?.GH_TOKEN, GH_TOKEN);
  assert.ok(!JSON.stringify(entries).includes(GH_TOKEN));
});

test("a log that cannot be written never turns a command that ran, or a call that was answered, into a failure", async (t) => {
  const dir = tempAuditDir(t);
  // A file where the log's folder should be: every write of the log fails.
  const blocker = join(dir, "blocker");
  writeFileSync(blocker, "");
  // The failing write names this folder in its error; it is registered as a secret, so the console line must hide it.
  const secretFolder = "audit-key-ABCDEF123456";
  registerSecret(secretFolder);
  process.env.RESTORIA_AUDIT_DIR = join(blocker, secretFolder);
  const logged: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => void logged.push(args.join(" ")));
  assert.throws(() => appendAudit("dr-a", { operation: "publish", action: auditAction.stepStarted(), ok: true }));
  const run: PublishCommandRunner = async () => ({ stdout: "pushed", stderr: "", exitCode: 0, timedOut: false });
  const result = await auditedRunner("dr-a", "publish", run)({ command: "git", args: ["push"], purpose: "push" });
  assert.equal(result.stdout, "pushed");
  assert.doesNotThrow(() => auditCalls("dr-a", "publish")({ provider: "github", method: "GET", path: "/x", ok: true, status: 200, durationMs: 1 }));
  assert.ok(logged.length > 0, "the failure is reported on the console");
  assert.ok(logged.every((line) => !line.includes(secretFolder)), "CP-PUBLISH-14: through redact()");
});

test("a log past about 5 MB starts again, the older one kept once as .1, and the newest lines read from both ends (L11)", (t) => {
  const dir = tempAuditDir(t);
  const file = join(dir, "dr-a.jsonl");
  const filler = `${JSON.stringify({ at: "2026-10-01T00:00:00.000Z", operation: "publish", action: "old", ok: true })}\n`;
  writeFileSync(file, filler.repeat(Math.ceil(MAX_AUDIT_BYTES / filler.length) + 1));
  appendAudit("dr-a", { operation: "publish", action: auditAction.stepStarted(), ok: true });
  assert.equal(existsSync(`${file}.1`), true, "the full log is kept as .1");
  assert.equal(readFileSync(file, "utf8").split("\n").filter(Boolean).length, 1, "a new log begun");
  const newest = readAudit("dr-a", 3);
  assert.deepEqual(newest.map((entry) => entry.action), ["old", "old", "step started"]);
});

test("a publish line far back in the log, even in the older .1, is still found by its marker (UXF-23 review)", (t) => {
  const dir = tempAuditDir(t);
  const file = join(dir, "dr-a.jsonl");
  const publishLine = `${JSON.stringify({ at: "2026-09-01T00:00:00.000Z", operation: "publish", action: "published 0123456", ok: true, sha: "0123456789abcdef" })}\n`;
  const filler = `${JSON.stringify({ at: "2026-10-01T00:00:00.000Z", operation: "status", action: "site GET /build-info.json", ok: true })}\n`;
  // The publish line, then more than 5 MB of status lines: beyond readAudit's tail, and rotated into .1 by the next line.
  writeFileSync(file, publishLine + filler.repeat(Math.ceil(MAX_AUDIT_BYTES / filler.length) + 1));
  appendAudit("dr-a", { operation: "publish", action: auditAction.published("fedcba9876543210"), ok: true, sha: "fedcba9876543210" });
  assert.ok(!readAudit("dr-a", 5000).some((entry) => entry.sha === "0123456789abcdef"), "the tail no longer reaches it");
  assert.deepEqual(
    readAuditLinesWith("dr-a", '"sha":').map((entry) => entry.sha),
    ["0123456789abcdef", "fedcba9876543210"],
  );
});

test("a log file that cannot be read is skipped: the other one is still searched (UXF-23, N4)", (t) => {
  const dir = tempAuditDir(t);
  const line = `${JSON.stringify({ at: "2026-09-01T00:00:00.000Z", operation: "publish", action: "published 0123456", ok: true, sha: "0123456789abcdef" })}
`;
  writeFileSync(join(dir, "dr-a.jsonl"), line);
  // A folder where the older log should be: reading it fails like a file held open by another program does.
  mkdirSync(join(dir, "dr-a.jsonl.1"));
  const errors = t.mock.method(console, "error", () => {});
  assert.deepEqual(readAuditLinesWith("dr-a", '"sha":').map((entry) => entry.sha), ["0123456789abcdef"]);
  assert.equal(errors.mock.callCount(), 1);
});

/**
 * One line of every kind the code writes, each made by its real builder. Typed by the kind, so a new builder in
 * `audit-actions.ts` without a line here does not compile; the test also compares the keys with the list itself.
 */
const ONE_LINE_PER_KIND: Readonly<Record<AuditActionKind, AuditAction>> = {
  call: auditAction.call("cloudflare", "GET", "/accounts/x/workers/subdomain"),
  command: auditAction.command("git", ["push", "origin", "HEAD:main"]),
  confirmed: auditAction.confirmed(),
  unexpectedError: auditAction.unexpectedError(),
  stepStarted: auditAction.stepStarted(),
  stepFailed: auditAction.stepFailed(),
  stepDone: auditAction.stepDone(),
  stepWaiting: auditAction.stepWaiting(),
  provisionFinished: auditAction.provisionFinished(),
  provisionStopped: auditAction.provisionStopped(),
  buildStartedAgain: auditAction.buildStartedAgain(),
  buildStartedByHand: auditAction.buildStartedByHand(),
  buildListed: auditAction.buildListed("0123456789abcdef"),
  published: auditAction.published("0123456789abcdef"),
  pushedNotRecorded: auditAction.pushedNotRecorded("0123456789abcdef"),
  liveVersionRead: auditAction.liveVersionRead("https://dr-a.example.workers.dev", "0123456789abcdef"),
  seoReportRead: auditAction.seoReportRead(),
  handoverPagesRead: auditAction.handoverPagesRead(),
  handoverAdminRead: auditAction.handoverAdminRead(),
  linkPreviewRead: auditAction.linkPreviewRead(),
  siteAttached: auditAction.siteAttached(),
  securityAlertsOff: auditAction.securityAlertsOff(),
  prospectsCleaned: auditAction.prospectsCleaned(2, 0, 0),
  workerSecretSaved: auditAction.workerSecretSaved("BREVO_API_KEY"),
  turnstileWidget: auditAction.turnstileWidget(true, "0x4AAA"),
  turnstileSiteKeySaved: auditAction.turnstileSiteKeySaved(),
  pagesCompared: auditAction.pagesCompared(12, 12),
  differencesFound: auditAction.differencesFound(3),
  liveDifferencesFound: auditAction.liveDifferencesFound(2),
  liveCompareStarted: auditAction.liveCompareStarted(),
  livePagesIdentical: auditAction.livePagesIdentical(4),
  liveCompareSkipped: auditAction.liveCompareSkipped("editor_closed"),
  differencesAccepted: auditAction.differencesAccepted(["/el 390 dark"]),
};

function publishEntry(action: string): AuditEntry {
  return { at: "2026-10-03T12:00:00.000Z", operation: "publish", action, ok: true };
}

/** A sentence in Greek: no English word is left once the brand names are taken out. */
function assertGreekSentence(sentence: string, what: string): void {
  assert.match(sentence, /[Α-Ωα-ωά-ώ]{4}/, `${what}: ${sentence}`);
  // A page view («/el 390 dark») is an address and its picture's name, as the log holds it.
  assert.doesNotMatch(sentence.replace(/Cloudflare|GitHub|Turnstile|\/el 390 dark/g, ""), /[A-Za-z]/, `${what}: ${sentence}`);
}

test("every kind of line the code writes reads as its own Greek sentence, never its English (UXF-23, R-078)", () => {
  assert.deepEqual(Object.keys(ONE_LINE_PER_KIND).sort(), [...AUDIT_ACTION_KINDS].sort());
  const fallback = auditSentence(publishEntry("something nobody foresaw"));
  assert.equal(fallback, "Δημοσίευση: έγινε μια ενέργεια", "an unknown line still reads as Greek");
  for (const kind of AUDIT_ACTION_KINDS) {
    const action = ONE_LINE_PER_KIND[kind];
    assert.equal(auditActionKind(action), kind, `«${action}» is recognised as ${kind}`);
    const sentence = auditSentence(publishEntry(action));
    assert.notEqual(sentence, fallback, `${kind} has a sentence of its own`);
    assertGreekSentence(sentence, kind);
  }
  // Lines older logs hold, written before the builders, read the same way.
  assert.equal(auditActionKind("Turnstile widget found (site key 0x4AAA)"), "turnstileWidget");
  assert.equal(auditActionKind("GET https://dr-a.example.workers.dev/build-info.json"), "liveVersionRead");
  // The one operation that hides and shows the site again is named for both.
  assert.equal(auditSentence({ ...publishEntry(auditAction.confirmed()), operation: "offline" }), "Απόκρυψη από το κοινό ή επανεμφάνιση: εγκρίθηκε από εσάς");
});

test("the calls and commands the producers really write read as Greek sentences; the raw call stays behind «Λεπτομέρειες» (UXF-23, R-078)", async (t) => {
  operationsWorkspace(t);
  const onCall = auditCalls("dr-s", "publish", "U2");
  onCall({ provider: "cloudflare", method: "GET", path: "/accounts/x/workers/subdomain", status: 200, ok: true, durationMs: 4 });
  onCall({ provider: "github", method: "POST", path: "/orgs/o/repos", status: 201, ok: true, durationMs: 4 });
  const fake: PublishCommandRunner = async (command) => ({ stdout: command.args[0] === "auth" ? `${GH_TOKEN}\n` : "", stderr: "", exitCode: 0, timedOut: false });
  const run = auditedRunner("dr-s", "publish", fake, "U2");
  const gitCommands = [
    ["push", "origin", "HEAD:main"],
    // The identity pairs come first, and a commit message may hold any word: the subcommand decides.
    ["-c", "user.name=s070s", "-c", "user.email=s070s@users.noreply.github.com", "commit", "-m", "push the new text"],
    ["fetch", "origin"],
    ["reset", "--hard", "origin/main"],
  ];
  for (const args of gitCommands) await run({ command: "git", args, purpose: "test", cwd: "." });
  await run({ command: "gh", args: ["auth", "status"], purpose: "test" });
  const sentences = readAudit("dr-s").map((entry) => auditSentence(entry));
  for (const sentence of sentences) assertGreekSentence(sentence, "producer line");
  assert.deepEqual(sentences, [
    "Δημοσίευση: διαβάστηκαν στοιχεία από το Cloudflare",
    "Δημοσίευση: έγινε αλλαγή στο GitHub",
    "Δημοσίευση: οι αλλαγές στάλθηκαν στο GitHub",
    "Δημοσίευση: οι αλλαγές καταγράφηκαν σε αυτόν τον υπολογιστή",
    "Δημοσίευση: διαβάστηκαν τα αρχεία από το GitHub",
    "Δημοσίευση: ετοιμάστηκαν τα αρχεία σε αυτόν τον υπολογιστή",
    "Δημοσίευση: ελέγχθηκε ο λογαριασμός GitHub",
  ]);
});

test("a publish leaves one line with its commit, the account and what changed, for the rollback list (UXF-23, R-079)", (t) => {
  tempAuditDir(t);
  const changed = { groups: ["pages"], fields: 2 };
  appendAudit("dr-a", { operation: "publish", action: auditAction.published("0123456789abcdef0123456789abcdef01234567"), ok: true, sha: "0123456789abcdef0123456789abcdef01234567", by: "s070s", changed });
  const [entry] = readAudit("dr-a");
  assert.deepEqual([entry.sha, entry.by, entry.changed], ["0123456789abcdef0123456789abcdef01234567", "s070s", changed]);
});

test("the git commands read as their Greek sentence with the sign-in and folder settings the producers put first (UXF-23, N1)", () => {
  const backupSettings = ["-c", "core.autocrlf=false", "-c", "core.excludesFile=", "-c", "core.longpaths=true"];
  const backupFolder = ["--git-dir", "C:/x/Doc Sites/b.git", "--work-tree", "C:/x/Doc Sites/site"];
  const commands: Array<{ args: string[]; sentence: string }> = [
    { args: [...GH_CREDENTIAL_ARGS, ...WORKING_COPY_SETTINGS, "push", "--quiet", "origin", "HEAD:main"], sentence: "Δημοσίευση: οι αλλαγές στάλθηκαν στο GitHub" },
    { args: [...GH_CREDENTIAL_ARGS, ...WORKING_COPY_SETTINGS, "fetch", "-q", "--depth", "1", "origin"], sentence: "Δημοσίευση: διαβάστηκαν τα αρχεία από το GitHub" },
    { args: [...backupSettings, ...GH_CREDENTIAL_ARGS, ...backupFolder, "push", "origin", "main"], sentence: "Δημοσίευση: οι αλλαγές στάλθηκαν στο GitHub" },
    { args: [...backupSettings, ...backupFolder, "add", "-A"], sentence: "Δημοσίευση: ετοιμάστηκαν τα αρχεία σε αυτόν τον υπολογιστή" },
    { args: ["-C", "C:/x/Doc Sites/site", "commit", "-m", "push"], sentence: "Δημοσίευση: οι αλλαγές καταγράφηκαν σε αυτόν τον υπολογιστή" },
    // A folder whose name has lower-case words between spaces («and») is quoted in the line, so it is not read as the subcommand.
    { args: [...backupSettings, "--git-dir", "C:/x/Restoria CMS and Businesses/b.git", "--work-tree", "C:/x/Restoria CMS and Businesses/site", "add", "-A"], sentence: "Δημοσίευση: ετοιμάστηκαν τα αρχεία σε αυτόν τον υπολογιστή" },
  ];
  for (const { args, sentence } of commands) {
    assert.equal(auditSentence(publishEntry(auditAction.command("git", args))), sentence, args.join(" "));
  }
});

test("the rows that may be a failed check do not claim the opposite (UXF-23, N2, N3)", () => {
  assert.equal(auditSentence(publishEntry(auditAction.buildListed("0123456789abcdef"))), "Δημοσίευση: ελέγχθηκε αν η κατασκευή εμφανίστηκε στο Cloudflare");
  assert.equal(auditSentence(publishEntry(auditAction.handoverAdminRead())), "Δημοσίευση: ελέγχθηκε αν ο δημοσιευμένος ιστότοπος δείχνει τον επεξεργαστή («Έλεγχος παράδοσης»)");
});
