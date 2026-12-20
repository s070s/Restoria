import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadFailureMessage } from "@/app/admin/host";
import { RATING_SCAN_FAILED, RATING_SCAN_NO_ANSWER } from "@/app/admin/rating-scan";
import { describeNetworkFailure, LOCAL_SENTENCES } from "@/lib/publish-status";
import { gitFailure as checkoutGitFailure } from "./publish-checkout";
import { INGEST_PURGE_NOTE } from "../lib/clients-copy";
import { ATTACH_REQUIREMENTS } from "../lib/publish-copy";
import { readEngineState, type UpgradeDeps } from "./upgrade";
import { EDITOR_START, ENGINE_PACKAGES, ENGINE_STATUS, FLEET_HEALTH, FOLDER_UPDATE, GH_INSTALL, GH_LOGIN, GH_UPDATE, INGEST_PURGE } from "../lib/technician-commands";
import { SiteError } from "../lib/site-error";
import type { GithubClient } from "./http";
import type { PublishCommandRunner } from "./run-command";
import { EXIT_NOT_STARTED } from "./run-command";
import { buildNoteOf } from "../lib/handover-build-note";
import { NO_GITHUB_TODO } from "../lib/handover-verify";
import { backupSite, BACKUP_SENTENCES, backupFailureOf, gitFailure } from "./backup";
import { publishError } from "./errors";
import { createBackupQueue } from "./backup-queue";
import { backupKit, blankSite } from "./backup-test-kit";
import { backupLibrary, libraryBackupStatus } from "./library-backup";
import { mkdirSync, writeFileSync } from "node:fs";
import { libraryRoot } from "../lib/component-library";
import { readSitePublishInfo } from "../lib/publish-overview";
import { assertGithubLogin, wrongLoginSentence } from "./github-login";
import { GH_NOT_INSTALLED, GH_UPDATE_NEEDED, ghAccountMissingSentence, readGithubToken } from "./secrets";
import { SENTENCES as ATTACH_SENTENCES } from "./site-attach";
import { NO_NPM_SENTENCE, NO_PACKAGES_SENTENCE, npmCliPath, siteBuilder } from "./site-build";

/**
 * UXF-18 (R-097): a message the Owner reads never asks them to type a command. The Owner is not technical: the
 * sentence says what happened and who can fix it («τον τεχνικό σας»); the commands stay out of every shown message.
 */

const COMMAND_WORDS = /\bnpm\b|\bnpx\b|\bgh\b|\bwinget\b|\bgit\b|Git Bash|fleet-health/i;

const NOW = new Date("2026-11-19T12:00:00.000Z");
const HOUR_MS = 60 * 60 * 1000;

/** The notes of the guide that used to name `npm run fleet-health`: no report, an old one, one read mid-build. */
function fleetNotes(): string[] {
  const entry = { slug: "dr-a", address: "https://dr-a.example.gr", commit: "match" as const, home: "ok" as const };
  const report = (hoursAgo: number, commit: "match" | "building") => ({
    at: new Date(NOW.getTime() - hoursAgo * HOUR_MS).toISOString(),
    checked: 1,
    skipped: 0,
    sites: [{ ...entry, commit }],
  });
  const publishedAt = new Date(NOW.getTime() - HOUR_MS).toISOString();
  return [
    buildNoteOf(null, "dr-a", NOW).text,
    buildNoteOf(report(2, "match"), "dr-a", NOW, publishedAt).text,
    buildNoteOf(report(100, "match"), "dr-a", NOW).text,
    buildNoteOf(report(1, "building"), "dr-a", NOW).text,
  ];
}

const SHOWN_MESSAGES: Record<string, string> = {
  "editor not answering (load failure)": loadFailureMessage({ kind: "unavailable" }),
  "editor not answering (save)": describeNetworkFailure(),
  "rating scan: no answer": RATING_SCAN_NO_ANSWER,
  "rating scan failed": RATING_SCAN_FAILED,
  "build: no packages": NO_PACKAGES_SENTENCE,
  "build: no npm": NO_NPM_SENTENCE,
  "gh not installed": GH_NOT_INSTALLED,
  "gh too old": GH_UPDATE_NEEDED,
  "gh account missing": ghAccountMissingSentence("s070s"),
  "gh wrong login": wrongLoginSentence("personal", "s070s"),
  "backup refused": BACKUP_SENTENCES.auth,
  "ingest purge note": INGEST_PURGE_NOTE,
  "guide: no GitHub": NO_GITHUB_TODO,
  "attach: folder not current": ATTACH_SENTENCES.notCurrent,
  "attach: requirements": ATTACH_REQUIREMENTS,
  ...Object.fromEntries(fleetNotes().map((text, index) => [`guide: fleet note ${index + 1}`, text])),
};

for (const [name, message] of Object.entries(SHOWN_MESSAGES)) {
  test(`UXF-18: «${name}» asks the Owner to type no command`, () => {
    assert.ok(message.length > 20, "a real sentence");
    assert.doesNotMatch(message, COMMAND_WORDS);
  });
}

test("UXF-18: the messages that need a technician say so in plain words", () => {
  for (const name of ["gh not installed", "gh too old", "gh account missing", "gh wrong login", "backup refused", "build: no packages"]) {
    assert.match(SHOWN_MESSAGES[name], /τεχνικό σας/, name);
  }
});

test("UXF-18: a lost editor says to open the «Restoria» icon again, never a command", () => {
  for (const message of [loadFailureMessage({ kind: "unavailable" }), describeNetworkFailure(), RATING_SCAN_NO_ANSWER]) {
    assert.match(message, /εικονίδιο «Restoria»/);
  }
});

test("UXF-18 review: an answered failure never says the editor is not answering (M3, L6)", () => {
  assert.doesNotMatch(RATING_SCAN_FAILED, /εικονίδιο|δεν απαντά/);
  assert.doesNotMatch(loadFailureMessage({ kind: "server" }), /δεν απαντά/);
  assert.match(loadFailureMessage({ kind: "server" }), /απάντησε με σφάλμα/);
});

// ---- UXF-18 review M1: the command is not gone, it travels as `details.technician` ----

/** The error `run` throws, as a `SiteError`. */
async function thrown(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError, "a SiteError");
    return err;
  }
  assert.fail("expected a refusal");
}

const runnerAnswering = (stderr: string, exitCode: number): PublishCommandRunner => async () => ({ stdout: "", stderr, exitCode, timedOut: false });

test("UXF-18 M1: the GitHub sign-in failures carry the technician's command, not the Owner's sentence", async () => {
  const notInstalled = await thrown(() => readGithubToken(runnerAnswering("spawn gh ENOENT", EXIT_NOT_STARTED), "s070s"));
  assert.equal(notInstalled.details.technician, GH_INSTALL);
  const tooOld = await thrown(() => readGithubToken(runnerAnswering("unknown flag: --user", 1), "s070s"));
  assert.equal(tooOld.details.technician, GH_UPDATE);
  const missing = await thrown(() => readGithubToken(runnerAnswering("no token", 1), "s070s"));
  assert.equal(missing.details.technician, GH_LOGIN);
  for (const err of [notInstalled, tooOld, missing]) assert.doesNotMatch(err.message, COMMAND_WORDS);
});

test("UXF-18 M1: a wrong GitHub login carries GH_LOGIN", async () => {
  const gh = { get: async () => ({ login: "personal" }) } as unknown as GithubClient;
  const err = await thrown(() => assertGithubLogin(gh, "s070s"));
  assert.equal(err.details.technician, GH_LOGIN);
});

test("UXF2-B5-E (B5-10): a dirty engine folder refuses with the technician's `git status` and a sentence that asks the technician", async () => {
  const answers: Record<string, string> = { "rev-parse": "main", status: " M src/app.ts" };
  const run: PublishCommandRunner = async (command) => ({ stdout: answers[command.args[0]] ?? "", stderr: "", exitCode: 0, timedOut: false });
  const err = await thrown(() => readEngineState({ run, enginePath: join(tmpdir(), "no-such-engine-folder") } as unknown as UpgradeDeps));
  assert.equal(err.code, "engine_dirty");
  assert.equal(err.details.technician, ENGINE_STATUS);
  assert.equal(ENGINE_STATUS, "git status");
  assert.match(err.message, /Ζητήστε από τον τεχνικό σας/);
  assert.doesNotMatch(err.message, COMMAND_WORDS);
});

test("UXF2-B5-E review: a refused git login while publishing or upgrading carries GH_LOGIN; other git failures carry none", () => {
  const result = (stderr: string) => ({ stdout: "", stderr, exitCode: 128, timedOut: false });
  const refused = checkoutGitFailure("push the site", result("fatal: Authentication failed for 'https://github.com/o/r.git/'"), true);
  assert.equal(refused.code, "provider_auth");
  assert.equal(refused.details.technician, GH_LOGIN);
  assert.match(refused.message, /Ζητήστε από τον τεχνικό σας/);
  assert.equal(checkoutGitFailure("push the site", result("fatal: unable to access 'x': Could not resolve host: github.com"), true).details.technician, undefined);
});

test("UXF2-B5-E (B5-10): no shown sentence tells the Owner to commit or undo changes", () => {
  const status = readFileSync(join(process.cwd(), "src", "lib", "publish-status.ts"), "utf8");
  assert.doesNotMatch(status, /Καταχωρίστε/);
  assert.match(LOCAL_SENTENCES.engine_dirty, /τεχνικό σας/);
  assert.match(LOCAL_SENTENCES.provider_auth, /τεχνικό σας/);
});

test("UXF-18 M1: a refused backup push carries GH_LOGIN; other git failures carry none", () => {
  const result = (stderr: string) => ({ stdout: "", stderr, exitCode: 128, timedOut: false });
  assert.equal(gitFailure("push", result("remote: Repository not found.\nfatal: Authentication failed")).details.technician, GH_LOGIN);
  assert.equal(gitFailure("push", result("fatal: Could not resolve host: github.com")).details.technician, undefined);
});

test("UXF-18 M1: a build without the engine's packages carries `npm ci`", async () => {
  const noPackages = mkdtempSync(join(process.env.TEMP ?? tmpdir(), "uxf18-engine-"));
  if (npmCliPath() === null) return; // no npm here: the `no_npm` answer comes first
  const err = await thrown(() => siteBuilder(runnerAnswering("", 0), noPackages)(noPackages));
  assert.equal(err.details.reason, "no_packages");
  assert.equal(err.details.technician, ENGINE_PACKAGES);
});

test("UXF-18 M1: the build's `no_npm` answer carries EDITOR_START", { skip: npmCliPath() !== null && "npm is installed beside Node here" }, async () => {
  const folder = mkdtempSync(join(process.env.TEMP ?? tmpdir(), "uxf18-engine-"));
  const err = await thrown(() => siteBuilder(runnerAnswering("", 0), folder)(folder));
  assert.equal(err.details.technician, EDITOR_START);
});

test("UXF-18 M1: the commands are written once, each in technician-commands.ts", () => {
  assert.deepEqual([GH_LOGIN, GH_INSTALL, GH_UPDATE, ENGINE_PACKAGES, EDITOR_START, FLEET_HEALTH, INGEST_PURGE, FOLDER_UPDATE], [
    "gh auth login",
    "winget install GitHub.cli",
    "winget upgrade GitHub.cli",
    "npm ci",
    "npm run editor",
    "npm run fleet-health",
    "npm run purge",
    "git pull",
  ]);
});

test("UXF-18 M1: the guide's fleet notes that ask for a report carry FLEET_HEALTH", () => {
  const notes = [buildNoteOf(null, "dr-a", NOW)];
  const entry = { slug: "dr-a", address: "https://dr-a.example.gr", commit: "match" as const, home: "ok" as const };
  const report = (hoursAgo: number, commit: "match" | "building") => ({ at: new Date(NOW.getTime() - hoursAgo * HOUR_MS).toISOString(), checked: 1, skipped: 0, sites: [{ ...entry, commit }] });
  notes.push(buildNoteOf(report(100, "match"), "dr-a", NOW), buildNoteOf(report(1, "building"), "dr-a", NOW));
  for (const note of notes) assert.equal(note.technician, FLEET_HEALTH, note.state);
  assert.equal(buildNoteOf(report(1, "match"), "dr-a", NOW).technician, undefined, "a pass asks for nothing");
});

/** The backup kit with `gh auth token` answered by `ghAnswer` (a missing gh, no signed-in account). */
function backupWithGh(t: import("node:test").TestContext, ghAnswer: { exitCode: number; stderr: string }) {
  const kit = backupKit(t);
  const run = kit.deps.run as PublishCommandRunner;
  const deps = { ...kit.deps, run: (async (command) => (command.command === "gh" ? { stdout: "", ...ghAnswer, timedOut: false } : run(command))) as PublishCommandRunner };
  return { base: kit.base, deps };
}

const GH_ANSWERS = [
  { name: "gh missing", answer: { exitCode: EXIT_NOT_STARTED, stderr: "spawn gh ENOENT" }, command: GH_INSTALL },
  { name: "not signed in", answer: { exitCode: 1, stderr: "no oauth token found" }, command: GH_LOGIN },
];

for (const { name, answer, command } of GH_ANSWERS) {
  test(`UXF-18 re-review F1: a backup that failed with "${name}" keeps its command for the site row`, async (t) => {
    const kit = backupWithGh(t, answer);
    blankSite("dr-a");
    const queue = createBackupQueue({ delayMs: 1, retryMs: 60_000, lastingRetryMs: 60_000, runBackup: (slug) => backupSite(slug, kit.deps) });
    const holder = globalThis as Record<symbol, unknown>;
    const key = Symbol.for("restoria.backupQueue");
    holder[key] = queue;
    t.after(() => {
      delete holder[key];
    });
    queue.schedule("dr-a");
    await queue.flush("dr-a");
    assert.equal(queue.entry("dr-a").technician, command);
    assert.equal(readSitePublishInfo("dr-a").backupTechnician, command);
  });

  test(`UXF-18 re-review F1: a library backup that failed with "${name}" keeps its command for the dialog`, async (t) => {
    const kit = backupWithGh(t, answer);
    const previous = process.env.RESTORIA_DATA_DIR;
    process.env.RESTORIA_DATA_DIR = join(kit.base, "data");
    t.after(() => {
      if (previous === undefined) delete process.env.RESTORIA_DATA_DIR;
      else process.env.RESTORIA_DATA_DIR = previous;
    });
    mkdirSync(libraryRoot(), { recursive: true });
    writeFileSync(join(libraryRoot(), "a.json"), "{}");
    await assert.rejects(backupLibrary(kit.deps));
    const status = libraryBackupStatus();
    assert.ok(status.lastError);
    assert.equal(status.technician, command);
  });
}

test("UXF-18 re-review F1: a failure without a command (offline) keeps none", () => {
  assert.equal(backupFailureOf(new Error("boom")).technician, null);
  assert.equal(backupFailureOf(publishError("provider_error", { method: "GET" }, "x")).technician, null);
});
