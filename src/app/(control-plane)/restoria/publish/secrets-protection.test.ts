import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { SiteError } from "../lib/site-error";
import { readMailPassword, readSecrets, writeMailPassword, writeSecrets, type PublishSecrets } from "./secrets";
import { ENCRYPTED_MARKER, setSecretsEncryptionForTests } from "./secrets-protection";

/**
 * The secrets file encrypted at rest with Windows DPAPI (plan 45, B-04). Always a temp file (`RESTORIA_SECRETS_FILE`);
 * the operator's real file is never touched. The real encryption runs only on Windows; elsewhere those tests skip.
 */

const TOKEN = "cf-protection-test-token-abcdefghijklmnop";
const MAIL_PASSWORD = "mail-app-password-for-the-test";
const SECRETS: PublishSecrets = { cloudflareApiToken: TOKEN, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" };
const ON_WINDOWS = process.platform === "win32";

function tempSecretsFile(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-protection-"));
  const file = join(dir, "secrets.json");
  const previous = process.env.RESTORIA_SECRETS_FILE;
  process.env.RESTORIA_SECRETS_FILE = file;
  t.after(() => {
    setSecretsEncryptionForTests(null);
    if (previous === undefined) delete process.env.RESTORIA_SECRETS_FILE;
    else process.env.RESTORIA_SECRETS_FILE = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  return file;
}

test("under a test run the file stays plain JSON by default, so other tests need no PowerShell", async (t) => {
  const file = tempSecretsFile(t);
  await writeSecrets(SECRETS);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).cloudflareApiToken, TOKEN);
});

test("on Windows the saved file is encrypted: no secret in it, and it reads back after the cache is cleared", { skip: !ON_WINDOWS }, async (t) => {
  const file = tempSecretsFile(t);
  setSecretsEncryptionForTests(true);
  await writeSecrets(SECRETS);
  await writeMailPassword(MAIL_PASSWORD);
  const stored = readFileSync(file, "utf8");
  assert.ok(stored.startsWith(`${ENCRYPTED_MARKER}\n`));
  assert.ok(!stored.includes(TOKEN) && !stored.includes(MAIL_PASSWORD) && !stored.includes("RestoriaTest03Oct"));
  // A fresh start: nothing cached, so this really decrypts the file with DPAPI.
  setSecretsEncryptionForTests(true);
  assert.deepEqual(await readSecrets(), SECRETS);
  assert.equal(await readMailPassword(), MAIL_PASSWORD);
});

test("an old plain file still reads, and the next save on Windows encrypts it (no backup copy is kept)", { skip: !ON_WINDOWS }, async (t) => {
  const file = tempSecretsFile(t);
  writeFileSync(file, `${JSON.stringify({ ...SECRETS, smtpPassword: MAIL_PASSWORD }, null, 2)}\n`);
  setSecretsEncryptionForTests(true);
  assert.deepEqual(await readSecrets(), SECRETS);
  await writeSecrets(SECRETS);
  assert.ok(readFileSync(file, "utf8").startsWith(ENCRYPTED_MARKER));
  assert.equal(await readMailPassword(), MAIL_PASSWORD);
  assert.deepEqual(readdirSync(dirname(file)), ["secrets.json"]);
});

test("an encrypted file that cannot be decrypted here (another PC or user) counts as unreadable", async (t) => {
  const file = tempSecretsFile(t);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${ENCRYPTED_MARKER}\nAAAAbm90LWEtcmVhbC1ibG9i\n`);
  setSecretsEncryptionForTests(true);
  await assert.rejects(() => readSecrets(), (err: unknown) => err instanceof SiteError && err.code === "not_configured");
  assert.equal(await readMailPassword(), null);
  await assert.rejects(() => writeMailPassword(MAIL_PASSWORD), (err: unknown) => err instanceof SiteError && err.code === "not_configured");
});

