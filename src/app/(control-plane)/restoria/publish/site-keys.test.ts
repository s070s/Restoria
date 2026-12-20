import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { SiteError } from "../lib/site-error";
import { redact } from "./redact";
import { readBackupPassphrase, readSecrets, secretsStatus, writeBackupPassphrase, writeSecrets, type PublishSecrets } from "./secrets";
import { readSiteKey, removeSiteKey, siteKeyDates, writeSiteKey } from "./site-keys";

/* RS-AUTO-01-h: per-site build and Brevo keys in the secrets file. A temp `RESTORIA_SECRETS_FILE`, fake keys only. */

const SECRETS: PublishSecrets = { cloudflareApiToken: "cf-sitekeys-test-token-abcdefghijklmnop", githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" };
const BUILD_KEY = "fake-build-key-for-tests-only-0001";
const BREVO_KEY = "fake-brevo-key-for-tests-only-0002";
const NOW = new Date("2026-12-09T10:00:00.000Z");

function tempSecretsFile(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-site-keys-"));
  const file = join(dir, "nested", "secrets.json");
  mkdirSync(dirname(file), { recursive: true });
  const previous = process.env.RESTORIA_SECRETS_FILE;
  process.env.RESTORIA_SECRETS_FILE = file;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SECRETS_FILE;
    else process.env.RESTORIA_SECRETS_FILE = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  return file;
}

test("site keys: a written key reads back, per site and per kind, with its date", async (t) => {
  tempSecretsFile(t);
  assert.equal(await readSiteKey("dr-a", "build"), null);
  await writeSiteKey("dr-a", "build", BUILD_KEY, NOW);
  await writeSiteKey("dr-a", "brevo", BREVO_KEY, new Date("2026-12-10T08:00:00.000Z"));
  await writeSiteKey("dr-b", "build", "another-fake-build-key-000003", NOW);
  assert.equal(await readSiteKey("dr-a", "build"), BUILD_KEY);
  assert.equal(await readSiteKey("dr-a", "brevo"), BREVO_KEY);
  assert.equal(await readSiteKey("dr-b", "brevo"), null);
  assert.deepEqual(await siteKeyDates("dr-a"), { build: "2026-12-09T10:00:00.000Z", brevo: "2026-12-10T08:00:00.000Z" });
  assert.deepEqual(await siteKeyDates("dr-b"), { build: "2026-12-09T10:00:00.000Z", brevo: null });
});

test("site keys: a file without siteKeys still loads, and a site-key write keeps its other keys", async (t) => {
  const file = tempSecretsFile(t);
  await writeSecrets(SECRETS);
  await writeBackupPassphrase("fake-backup-passphrase-for-tests");
  await writeSiteKey("dr-a", "build", BUILD_KEY, NOW);
  assert.deepEqual(await readSecrets(), SECRETS);
  assert.equal(await readBackupPassphrase(), "fake-backup-passphrase-for-tests");
  assert.equal(await readSiteKey("dr-a", "build"), BUILD_KEY);
  await writeSecrets({ ...SECRETS, githubOrg: "RestoriaTest04Oct" });
  assert.equal(await readSiteKey("dr-a", "build"), BUILD_KEY, "saving the publishing settings kept the site keys");
  assert.equal((await readSecrets())?.githubOrg, "RestoriaTest04Oct");
  assert.ok(readFileSync(file, "utf8").length > 0);
});

test("site keys: a file with only site keys is still \"settings not saved yet\"", async (t) => {
  tempSecretsFile(t);
  await writeSiteKey("dr-a", "brevo", BREVO_KEY, NOW);
  assert.equal(await readSecrets(), null);
  assert.equal((await secretsStatus()).configured, false);
});

test("site keys: siteKeyDates and the status never contain a value", async (t) => {
  tempSecretsFile(t);
  await writeSecrets(SECRETS);
  await writeSiteKey("dr-a", "build", BUILD_KEY, NOW);
  await writeSiteKey("dr-a", "brevo", BREVO_KEY, NOW);
  const shown = JSON.stringify([await siteKeyDates("dr-a"), await secretsStatus()]);
  assert.ok(!shown.includes(BUILD_KEY) && !shown.includes(BREVO_KEY));
});

test("site keys: a value read is redacted afterwards", async (t) => {
  const file = tempSecretsFile(t);
  const secret = "plain-file-brevo-key-never-seen-before-77";
  writeFileSync(file, JSON.stringify({ siteKeys: { "dr-a": { brevoKey: secret, brevoKeyCreatedAt: NOW.toISOString() } } }));
  assert.equal(await readSiteKey("dr-a", "brevo"), secret);
  assert.ok(!redact(`failed with ${secret}`).includes(secret));
});

test("site keys: removing one kind keeps the other; removing the last drops the site's entry", async (t) => {
  tempSecretsFile(t);
  await writeSiteKey("dr-a", "build", BUILD_KEY, NOW);
  await writeSiteKey("dr-a", "brevo", BREVO_KEY, NOW);
  await removeSiteKey("dr-a", "build");
  assert.equal(await readSiteKey("dr-a", "build"), null);
  assert.equal(await readSiteKey("dr-a", "brevo"), BREVO_KEY);
  await removeSiteKey("dr-a", "brevo");
  assert.deepEqual(await siteKeyDates("dr-a"), { build: null, brevo: null });
});

test("site keys: an invalid slug is refused everywhere, and nothing is written", async (t) => {
  const file = tempSecretsFile(t);
  for (const slug of ["", "Dr A", "../x", "__proto__", "a--b"]) {
    for (const run of [() => readSiteKey(slug, "build"), () => writeSiteKey(slug, "build", BUILD_KEY, NOW), () => removeSiteKey(slug, "build"), () => siteKeyDates(slug)]) {
      await assert.rejects(run, (err: unknown) => err instanceof SiteError && err.code === "invalid_request", slug);
    }
  }
  assert.throws(() => readFileSync(file), "no file was created");
});

test("site keys: two writes at the same moment both land", async (t) => {
  tempSecretsFile(t);
  await Promise.all([writeSiteKey("dr-a", "build", BUILD_KEY, NOW), writeSiteKey("dr-b", "brevo", BREVO_KEY, NOW)]);
  assert.equal(await readSiteKey("dr-a", "build"), BUILD_KEY);
  assert.equal(await readSiteKey("dr-b", "brevo"), BREVO_KEY);
});
