import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { SiteError } from "../lib/site-error";
import { redact } from "./redact";
import { EXIT_NOT_STARTED, type PublishCommandRunner } from "./run-command";
import { readBackupPassphrase, readGithubToken, readSecrets, requireSecrets, secretsFilePath, secretsStatus, writeBackupPassphrase, writeSecrets, type PublishSecrets } from "./secrets";

/**
 * The local credentials file (plan 35 WP1), always a temp file (`RESTORIA_SECRETS_FILE`): the operator's real
 * `%USERPROFILE%\.restoria\secrets.json` is never read — the reader itself refuses it under a test run.
 */

const TOKEN = "cf-secrets-test-token-abcdefghijklmnop";
const SECRETS: PublishSecrets = { cloudflareApiToken: TOKEN, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" };

function tempSecretsFile(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-secrets-"));
  const file = join(dir, "nested", "secrets.json");
  const previous = process.env.RESTORIA_SECRETS_FILE;
  process.env.RESTORIA_SECRETS_FILE = file;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SECRETS_FILE;
    else process.env.RESTORIA_SECRETS_FILE = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  return file;
}

async function refusal(run: () => unknown): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError, String(err));
    return err;
  }
  assert.fail("expected a refusal");
}

test("the default file is refused under a test run, so no test can read the operator's real token", async (t) => {
  const previous = process.env.RESTORIA_SECRETS_FILE;
  const previousNodeEnv = process.env.NODE_ENV;
  // Set explicitly: the guard must hold even if the runner did not mark the process as a test.
  (process.env as Record<string, string | undefined>).NODE_ENV = "test";
  delete process.env.RESTORIA_SECRETS_FILE;
  t.after(() => {
    if (previous !== undefined) process.env.RESTORIA_SECRETS_FILE = previous;
    if (previousNodeEnv === undefined) delete (process.env as Record<string, string | undefined>).NODE_ENV;
    else (process.env as Record<string, string | undefined>).NODE_ENV = previousNodeEnv;
  });
  assert.throws(() => secretsFilePath(), /refused under test/);
  await assert.rejects(() => readSecrets(), /refused under test/);
});

test("write then read round-trips the credentials; no file yet is null, and requireSecrets is not_configured", async (t) => {
  const file = tempSecretsFile(t);
  assert.equal(await readSecrets(), null);
  assert.equal((await refusal(() => requireSecrets())).code, "not_configured");
  await writeSecrets({ ...SECRETS, checkedAt: "2026-10-03T10:00:00.000Z", accountCount: 2 });
  assert.ok(existsSync(file), "the folder is created");
  assert.deepEqual(await readSecrets(), { ...SECRETS, checkedAt: "2026-10-03T10:00:00.000Z", accountCount: 2 });
  assert.match(readFileSync(file, "utf8"), /\n$/);
});

test("secretsStatus tells the dashboard what is stored, never the token", async (t) => {
  tempSecretsFile(t);
  assert.deepEqual(await secretsStatus(), { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null });
  await writeSecrets({ ...SECRETS, checkedAt: "2026-10-03T10:00:00.000Z", accountCount: 1 });
  const status = await secretsStatus();
  assert.deepEqual(status, { configured: true, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s", checkedAt: "2026-10-03T10:00:00.000Z", accountCount: 1 });
  assert.ok(!JSON.stringify(status).includes(TOKEN));
});

test("an older file's App and broker fields (retired by plan 62) are ignored when read and dropped on the next save", async (t) => {
  const file = tempSecretsFile(t);
  const master = "broker-master-secrets-test-0123456789abcdef";
  const retired = {
    githubAppKeyFile: "C:\\keys\\app.pem",
    githubAppSlug: "Not A Valid Slug",
    githubAppId: 4898962,
    brokerUrl: "https://restoria-token-broker.example.workers.dev",
    brokerMaster: master,
  };
  await writeSecrets(SECRETS);
  writeFileSync(file, JSON.stringify({ ...SECRETS, ...retired }));
  assert.deepEqual(await readSecrets(), SECRETS, "even malformed retired values never make the file unreadable");
  assert.equal(redact(`master ${master}`), "master ***", "the old master stays a secret until the save drops it");
  assert.deepEqual(Object.keys((await secretsStatus())).sort(), ["accountCount", "checkedAt", "configured", "expectedGithubLogin", "githubOrg"]);

  await writeSecrets(await requireSecrets());
  const saved = readFileSync(file, "utf8");
  for (const field of Object.keys(retired)) assert.ok(!saved.includes(field), `${field} is dropped on save`);
  assert.ok(!saved.includes(master));
});

test("a malformed file is not_configured, and its content (the token) never reaches the message", async (t) => {
  const file = tempSecretsFile(t);
  await writeSecrets(SECRETS);
  writeFileSync(file, JSON.stringify({ cloudflareApiToken: TOKEN, githubOrg: "-bad-", expectedGithubLogin: "s070s" }));
  const err = await refusal(() => readSecrets());
  assert.equal(err.code, "not_configured");
  assert.ok(!JSON.stringify({ message: err.message, details: err.details }).includes(TOKEN));
  assert.equal((await secretsStatus()).configured, false);
  writeFileSync(file, "{not json");
  assert.equal((await refusal(() => readSecrets())).code, "not_configured");
});

test("writeSecrets refuses a missing or malformed field and writes nothing", async (t) => {
  const file = tempSecretsFile(t);
  assert.equal((await refusal(() => writeSecrets({ ...SECRETS, cloudflareApiToken: "short" }))).code, "invalid_request");
  assert.equal((await refusal(() => writeSecrets({ ...SECRETS, githubOrg: "has space" }))).code, "invalid_request");
  assert.equal((await refusal(() => writeSecrets({ ...SECRETS, expectedGithubLogin: "" }))).code, "invalid_request");
  assert.equal(existsSync(file), false);
});

test("writeSecrets names the wrong field in its refusal, and accepts a pasted token with stray spaces", async (t) => {
  const file = tempSecretsFile(t);
  const badToken = await refusal(() => writeSecrets({ ...SECRETS, cloudflareApiToken: "short" }));
  assert.equal(badToken.details.field, "cloudflareApiToken");
  assert.match(badToken.message, /κλειδί Cloudflare/);
  const badOrg = await refusal(() => writeSecrets({ ...SECRETS, githubOrg: "has space" }));
  assert.equal(badOrg.details.field, "githubOrg");
  assert.match(badOrg.message, /οργανισμός GitHub/);
  const badLogin = await refusal(() => writeSecrets({ ...SECRETS, expectedGithubLogin: "" }));
  assert.equal(badLogin.details.field, "expectedGithubLogin");
  assert.match(badLogin.message, /λογαριασμός GitHub/);

  await writeSecrets({ ...SECRETS, cloudflareApiToken: `  ${TOKEN.slice(0, 10)}\n${TOKEN.slice(10)} `, githubOrg: " RestoriaTest03Oct " });
  assert.deepEqual(await readSecrets(), SECRETS);
  assert.ok(existsSync(file));
});

test("reading the file registers the token: redact() hides it from then on", async (t) => {
  const file = tempSecretsFile(t);
  const planted = "cf-planted-on-disk-token-0987654321";
  await writeSecrets(SECRETS);
  writeFileSync(file, JSON.stringify({ ...SECRETS, cloudflareApiToken: planted }));
  await readSecrets();
  assert.equal(redact(`error near ${planted}`), "error near ***");
});

test("readGithubToken asks gh, returns the trimmed token and registers it; a signed-out gh is provider_auth", async () => {
  // Not shaped like a GitHub token (no gho_ prefix), so only the registration can hide it.
  const ghToken = "fake-cli-token-for-tests-only-1234567890";
  assert.equal(redact(`token: ${ghToken}`), `token: ${ghToken}`, "not hidden before it is read");
  const calls: string[][] = [];
  const signedIn: PublishCommandRunner = async (command) => {
    calls.push([command.command, ...command.args]);
    return { stdout: `${ghToken}\n`, stderr: "", exitCode: 0, timedOut: false };
  };
  assert.equal(await readGithubToken(signedIn, "restoria95"), ghToken);
  // The account the settings name, whichever account gh has as its default.
  assert.deepEqual(calls, [["gh", "auth", "token", "--hostname", "github.com", "--user", "restoria95"]]);
  assert.equal(redact(`token: ${ghToken}`), "token: ***");

  // gh's answer for an account it holds no key for (exit 1, "no oauth token found for github.com account <login>").
  const signedOut: PublishCommandRunner = async () => ({ stdout: "", stderr: "no oauth token found for github.com account restoria95", exitCode: 1, timedOut: false });
  await assert.rejects(
    () => readGithubToken(signedOut, "restoria95"),
    (err: unknown) =>
      err instanceof SiteError &&
      err.code === "provider_auth" &&
      err.message.includes("τεχνικό σας") &&
      err.message.includes("«restoria95»") &&
      !err.message.includes("gh auth"),
  );

  const notInstalled: PublishCommandRunner = async () => ({ stdout: "", stderr: "spawn gh ENOENT", exitCode: EXIT_NOT_STARTED, timedOut: false });
  await assert.rejects(
    () => readGithubToken(notInstalled, "restoria95"),
    (err: unknown) => err instanceof SiteError && err.code === "provider_auth" &&
      err.message.includes("δεν βρέθηκε") &&
      // who installs it, and the editor opened again from its icon so the new PATH is seen (UXF-18: no command)
      err.message.includes("τεχνικό σας") &&
      err.message.includes("εικονίδιο «Restoria»") &&
      !err.message.includes("gh auth"),
  );

  // gh older than 2.40 has no --user: the sentence asks for an update, not a sign-in.
  const tooOld: PublishCommandRunner = async () => ({ stdout: "", stderr: "unknown flag: --user\n\nUsage:  gh auth token [flags]", exitCode: 1, timedOut: false });
  await assert.rejects(
    () => readGithubToken(tooOld, "restoria95"),
    (err: unknown) => err instanceof SiteError && err.code === "provider_auth" &&
      err.message.includes("παλιό") &&
      err.message.includes("ενημερώσει") &&
      !err.message.includes("winget") &&
      !err.message.includes("gh auth login"),
  );
});

test("the backup passphrase (RS-SCALE-05) is its own key: stored beside the settings, kept by a settings save, never in the status", async (t) => {
  tempSecretsFile(t);
  const passphrase = "fake-backup-passphrase-for-tests-only";
  assert.equal(await readBackupPassphrase(), null);
  await writeBackupPassphrase(passphrase);
  assert.equal(await readBackupPassphrase(), passphrase);
  assert.equal(await readSecrets(), null, "a file with only the passphrase is still \"settings not saved yet\"");
  await writeSecrets(SECRETS);
  assert.equal(await readBackupPassphrase(), passphrase, "saving the publishing settings kept it");
  assert.deepEqual(await readSecrets(), SECRETS);
  assert.ok(!JSON.stringify(await secretsStatus()).includes(passphrase));
  assert.ok(!redact(`failed with ${passphrase}`).includes(passphrase), "registered with redact()");
});
