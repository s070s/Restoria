import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { mock, test, type TestContext } from "node:test";
import { SiteError } from "../lib/site-error";
import { backupQueue, createBackupQueue, flushBackup, resumeFinished, type BackupQueue } from "./backup-queue";
import type { PublishCommand, PublishCommandResult, PublishCommandRunner } from "./run-command";
import { readMailPassword, readSecrets, secretsStatus, writeMailPassword, writeSecrets, type PublishSecrets } from "./secrets";
import { ENCRYPTED_MARKER, isDecryptBusy, setDpapiRunnerForTests, setSecretsEncryptionForTests } from "./secrets-protection";

/**
 * RS-FIX-DRAFT-LOAD-HANG: reading the saved, encrypted settings (what the first request after a start does) runs
 * PowerShell asynchronously through the command runner, never with a synchronous child process that would freeze the
 * server. PowerShell is a test double here; the file is a temp file with fake data.
 */

const ON_WINDOWS = process.platform === "win32";
const SECRETS: PublishSecrets = { cloudflareApiToken: "cf-async-test-token-abcdefghijklmnop", githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" };
const QUEUE_KEY = Symbol.for("restoria.backupQueue");
const RESUME_KEY = Symbol.for("restoria.backupQueue.resume");
const DPAPI_CACHE_KEY = Symbol.for("restoria.dpapiCache");

type Holder = Record<symbol, unknown>;

/** A temp secrets file holding an encrypted-looking file (the double decrypts it), and a clean cache. */
function encryptedSettingsFile(t: TestContext): void {
  const dir = mkdtempSync(join(tmpdir(), "restoria-secrets-async-"));
  const file = join(dir, "secrets.json");
  const previousFile = process.env.RESTORIA_SECRETS_FILE;
  const previousSites = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SECRETS_FILE = file;
  process.env.RESTORIA_SITES_DIR = join(dir, "sites");
  mkdirSync(dirname(file), { recursive: true });
  mkdirSync(join(dir, "sites"), { recursive: true });
  writeFileSync(file, `${ENCRYPTED_MARKER}\nQUJDRA==\n`);
  setSecretsEncryptionForTests(true);
  t.after(() => {
    setDpapiRunnerForTests(null);
    setSecretsEncryptionForTests(null);
    delete (globalThis as unknown as Holder)[QUEUE_KEY];
    delete (globalThis as unknown as Holder)[RESUME_KEY];
    delete (globalThis as unknown as Holder)[DPAPI_CACHE_KEY];
    if (previousFile === undefined) delete process.env.RESTORIA_SECRETS_FILE;
    else process.env.RESTORIA_SECRETS_FILE = previousFile;
    if (previousSites === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previousSites;
    rmSync(dir, { recursive: true, force: true });
  });
}

const decrypted = (): PublishCommandResult => ({
  stdout: Buffer.from(JSON.stringify(SECRETS), "utf8").toString("base64"),
  stderr: "",
  exitCode: 0,
  timedOut: false,
});
const TIMED_OUT: PublishCommandResult = { stdout: "", stderr: "", exitCode: 124, timedOut: true };
/** What run-command answers when Windows never started PowerShell (an antivirus holding the start). */
const NOT_STARTED: PublishCommandResult = { stdout: "", stderr: "", exitCode: 127, timedOut: false };

/** A PowerShell double that answers `answers` in turn (then the last one again) and records how often it ran. */
function dpapiDouble(answers: PublishCommandResult[]): { calls: PublishCommand[] } {
  const calls: PublishCommand[] = [];
  const runner: PublishCommandRunner = async (command) => {
    calls.push(command);
    return answers[Math.min(calls.length - 1, answers.length - 1)];
  };
  setDpapiRunnerForTests(runner);
  return { calls };
}

/** Every synchronous way to start a child process, counted (and still real, if something did call one). */
function watchSyncSpawns(t: TestContext): () => number {
  const spies = [mock.method(childProcess, "spawnSync"), mock.method(childProcess, "execSync"), mock.method(childProcess, "execFileSync")];
  // A module that imported `{ spawnSync }` by name holds its own binding: it follows the replaced function only
  // after the built-in's ESM exports are synchronised.
  syncBuiltinESMExports();
  t.after(() => {
    spies.forEach((spy) => spy.mock.restore());
    syncBuiltinESMExports();
  });
  return () => spies.reduce((total, spy) => total + spy.mock.callCount(), 0);
}

test("reading saved encrypted settings starts no synchronous child process, and decrypts once per process", { skip: !ON_WINDOWS }, async (t) => {
  encryptedSettingsFile(t);
  const syncSpawns = watchSyncSpawns(t);
  const powershell = dpapiDouble([decrypted()]);
  assert.deepEqual(await readSecrets(), SECRETS);
  assert.deepEqual(await readSecrets(), SECRETS);
  assert.equal((await secretsStatus()).configured, true);
  assert.equal(powershell.calls.length, 1, "the second and third read come from the process's memory");
  assert.equal(syncSpawns(), 0, "no spawnSync, execSync or execFileSync");
  assert.equal(powershell.calls[0].stdinSecret !== undefined && !powershell.calls[0].args.includes(powershell.calls[0].stdinSecret), true, "the data goes on stdin, not in an argument");
});

test("two readers at the same moment share one decrypt", { skip: !ON_WINDOWS }, async (t) => {
  encryptedSettingsFile(t);
  const powershell = dpapiDouble([decrypted()]);
  const [first, second] = await Promise.all([readSecrets(), readSecrets()]);
  assert.deepEqual(first, SECRETS);
  assert.deepEqual(second, SECRETS);
  assert.equal(powershell.calls.length, 1);
});

test("a decrypt that timed out is not remembered: the next read tries again and works", { skip: !ON_WINDOWS }, async (t) => {
  encryptedSettingsFile(t);
  const powershell = dpapiDouble([TIMED_OUT, TIMED_OUT, decrypted()]);
  await assert.rejects(() => readSecrets(), (err: unknown) => isDecryptBusy(err), "a timeout is «try again», not «unreadable»");
  assert.deepEqual(
    await secretsStatus(),
    { configured: true, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null, busy: true },
    "the dashboard is told «busy», not «not configured»",
  );
  assert.equal(powershell.calls.length, 2, "nothing was remembered: each read asked again");
  assert.deepEqual(await readSecrets(), SECRETS, "once PowerShell answers, the settings read");
  assert.equal(powershell.calls.length, 3);
  assert.deepEqual(await readSecrets(), SECRETS);
  assert.equal(powershell.calls.length, 3, "the success is remembered");
});

test("a PowerShell that never started is «try again» too, never «unreadable», and is not remembered", { skip: !ON_WINDOWS }, async (t) => {
  encryptedSettingsFile(t);
  const powershell = dpapiDouble([NOT_STARTED, decrypted()]);
  await assert.rejects(() => readSecrets(), (err: unknown) => isDecryptBusy(err));
  assert.deepEqual(await readSecrets(), SECRETS, "the next read starts PowerShell again and works");
  assert.equal(powershell.calls.length, 2);
});

test("the first use of the backup queue does not read the settings inside the request; the catch-up runs after it", { skip: !ON_WINDOWS }, async (t) => {
  encryptedSettingsFile(t);
  const syncSpawns = watchSyncSpawns(t);
  const powershell = dpapiDouble([decrypted()]);
  backupQueue();
  assert.equal(powershell.calls.length, 0, "nothing was decrypted before the request's own work ended");
  await resumeFinished();
  assert.equal(powershell.calls.length, 1, "then the catch-up read the settings, asynchronously");
  assert.equal(syncSpawns(), 0);
});

test("flushBackup answers at once, before the backup it started has finished, and starts no synchronous child process", async (t) => {
  const syncSpawns = watchSyncSpawns(t);
  let finishBackup: () => void = () => undefined;
  const started: string[] = [];
  const queue: BackupQueue = createBackupQueue({
    runBackup: (slug) => {
      started.push(slug);
      return new Promise<void>((resolve) => (finishBackup = resolve));
    },
  });
  (globalThis as unknown as Holder)[QUEUE_KEY] = queue;
  t.after(() => {
    finishBackup();
    delete (globalThis as unknown as Holder)[QUEUE_KEY];
  });
  queue.schedule("dr-a");

  await flushBackup("dr-a");
  // It resolved while the backup is still running: the request is not held for the (minutes-long) backup.
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(started, ["dr-a"], "the backup was started");
  assert.equal(queue.entry("dr-a").state, "running", "and is still running when flushBackup has already answered");
  assert.equal(syncSpawns(), 0);

  finishBackup();
  await queue.settled();
  assert.equal(queue.entry("dr-a").state, "idle");
});

test("the sync-spawn watcher really sees a synchronous child process started through a named import", async (t) => {
  const syncSpawns = watchSyncSpawns(t);
  execFileSync(process.execPath, ["-e", "0"]);
  assert.ok(syncSpawns() >= 1, "a deliberate execFileSync is counted, so a count of 0 elsewhere means something");
});

test("a decrypt that times out while saving the settings loses nothing: the mail password is still in the file after the retry", { skip: !ON_WINDOWS }, async (t) => {
  encryptedSettingsFile(t);
  const file = process.env.RESTORIA_SECRETS_FILE ?? "";
  const before = readFileSync(file, "utf8");
  let timeoutNext = true;
  const stored = { ...SECRETS, smtpPassword: "the-mail-app-password" };
  setDpapiRunnerForTests(async (command) => {
    if (command.purpose.includes("Unprotect") && timeoutNext) {
      timeoutNext = false;
      return TIMED_OUT;
    }
    const plain = command.purpose.includes("Unprotect") ? JSON.stringify(stored) : "encrypted";
    return { stdout: Buffer.from(plain, "utf8").toString("base64"), stderr: "", exitCode: 0, timedOut: false };
  });
  const changed = { ...SECRETS, githubOrg: "OtherOrg03Oct" };
  await assert.rejects(() => writeSecrets(changed), (err: unknown) => isDecryptBusy(err));
  assert.equal(readFileSync(file, "utf8"), before, "a timed-out save wrote nothing");
  await writeSecrets(changed);
  assert.ok(readFileSync(file, "utf8").startsWith(ENCRYPTED_MARKER));
  assert.equal(await readMailPassword(), "the-mail-app-password", "the retry kept the mail password");
  assert.equal((await readSecrets())?.githubOrg, "OtherOrg03Oct");
});

test("two saves at the same moment both keep their change", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "restoria-secrets-turn-"));
  const file = join(dir, "secrets.json");
  const previous = process.env.RESTORIA_SECRETS_FILE;
  process.env.RESTORIA_SECRETS_FILE = file;
  t.after(() => {
    delete (globalThis as unknown as Holder)[Symbol.for("restoria.secretsFileTurn")];
    if (previous === undefined) delete process.env.RESTORIA_SECRETS_FILE;
    else process.env.RESTORIA_SECRETS_FILE = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  await Promise.all([writeSecrets(SECRETS), writeMailPassword("password-saved-at-the-same-time")]);
  assert.deepEqual(await readSecrets(), SECRETS);
  assert.equal(await readMailPassword(), "password-saved-at-the-same-time");
});
