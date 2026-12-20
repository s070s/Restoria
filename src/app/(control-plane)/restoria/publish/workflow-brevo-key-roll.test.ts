/**
 * «Ανανέωση κλειδιού Brevo» (RS-AUTO-04-c) through the runner, with a fake Cloudflare, a fake Brevo and a temp keys file:
 * the plan only reads, a key Brevo refuses (or the current key) keeps the step open and saves nothing, a good key is
 * installed as the Worker secret and stored, the last step proves the OLD key now answers 401 (or, without the old key,
 * that the new one still works), a restart between the paste and the install is said plainly, and no key reaches the
 * run's row or the audit log.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { BREVO_KEY_SECRET_NAME } from "../lib/brevo-key-copy";
import { migrateControlPlaneDb } from "../lib/db";
import { cardLink } from "../lib/deep-links";
import { readSite, saveSiteContent } from "../lib/sites";
import { BREVO_KEY_ROLL } from "../lib/workflow-brevo-key-roll";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { deps, fakeFetch as fakeCloudflareFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, type FakeRoute, type RecordedCall } from "./operations-fixture";
import type { HttpFetch } from "./http";
import { readSiteKey, writeSiteKey } from "./site-keys";
import { BREVO_KEY_ROLL_IMPL, forgetBrevoRollsForTests } from "./workflow-brevo-key-roll-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";

const OLD = "xkeysib-0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab-OldKey1234567890";
const NEW = "xkeysib-fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876ab-NewKey1234567890";
const REFUSED_BY_BREVO = "xkeysib-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-Refused12345678";
const ALL_KEYS = [OLD, NEW, REFUSED_BY_BREVO];
const NOW = new Date("2026-12-09T10:00:00.000Z");
const DOMAIN = "iatreio-dokimi.gr";
const SITE_KEY = "0x4AAAAAAATestOnlySiteKey00";
const WIDGET = { sitekey: SITE_KEY, name: `${DOMAIN} forms`, domains: [DOMAIN], mode: "managed", created_on: "2026-10-01T00:00:00Z", secret: "0x4AAAAAAATestOnlyWidgetSecretXYZ0123456789" };

/** The Worker's secret names and its `PUT`s, the account's one widget: what `saveBrevoKey` reads and writes. */
function cloudflareRoutes(names: string[], puts: { name: string; text: string }[]): FakeRoute[] {
  return [
    ["GET", /\/workers\/scripts\/[^/]+\/secrets$/, () => names.map((name) => ({ name, type: "secret_text" }))],
    [
      "PUT",
      /\/workers\/scripts\/[^/]+\/secrets$/,
      (call: RecordedCall) => {
        const body = call.body as { name: string; text: string };
        puts.push({ name: body.name, text: body.text });
        names.push(body.name);
        return { name: body.name, type: "secret_text" };
      },
    ],
    ["GET", /\/challenges\/widgets$/, () => [] as unknown[]],
    ["GET", /\/challenges\/widgets\/[^/]+$/, () => WIDGET],
    ["POST", /\/challenges\/widgets$/, () => WIDGET],
  ];
}

/** Give the test site its domain (or none), as the editor's «Τομέας» would; the newsletter's Turnstile widget needs it. */
function setDomain(domain: string | null): void {
  const { meta, content } = readSite(SLUG);
  saveSiteContent(SLUG, { ...content, identity: { ...content.identity, domain } }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
}

function setup(t: TestContext, domain: string | null = DOMAIN) {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(domain);
  forgetBrevoRollsForTests();
  t.after(forgetBrevoRollsForTests);
  const names: string[] = [];
  const puts: { name: string; text: string }[] = [];
  const cloudflare = fakeCloudflareFetch(cloudflareRoutes(names, puts));
  // Brevo answers 200 for the keys in `accepted`, a 401 for any other.
  const accepted = new Set<string>([OLD, NEW]);
  const brevoCalls: { method: string; apiKey: string | null }[] = [];
  const fetch: HttpFetch = async (url, init) => {
    if (!url.startsWith("https://api.brevo.com/")) return cloudflare.fetch(url, init);
    const apiKey = new Headers(init.headers).get("api-key");
    brevoCalls.push({ method: (init.method ?? "GET").toUpperCase(), apiKey });
    const ok = apiKey !== null && accepted.has(apiKey);
    return new Response(JSON.stringify(ok ? { email: "owner@example.invalid" } : { message: "Key not found" }), { status: ok ? 200 : 401, headers: { "content-type": "application/json" } });
  };
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const env: WorkflowEnv = { db, deps: { ...deps(fetch, fakeGit().run), now: () => NOW }, accountKey: `site:${SLUG}` };
  const auditText = (): string =>
    readdirSync(workspace.audit, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
      .join("\n");
  return { db, env, calls: cloudflare.calls, brevoCalls, accepted, puts, names, auditText };
}

async function start(env: WorkflowEnv) {
  const plan = await planWorkflow(BREVO_KEY_ROLL_IMPL, env);
  return { plan, outcome: await runWorkflow(BREVO_KEY_ROLL_IMPL, env, { planHash: plan.planHash }) };
}

const writes = (calls: readonly RecordedCall[]): RecordedCall[] => calls.filter((call) => call.method !== "GET");
const detailOf = (steps: readonly { id: string; detail?: string }[], id: string): string | undefined => steps.find((step) => step.id === id)?.detail;

test("the cards open Brevo's keys page; the first takes a secret in Brevo's key shape", () => {
  const [newKey, , deleteOld] = BREVO_KEY_ROLL.steps;
  assert.equal(cardLink(newKey.human ?? {}), "https://app.brevo.com/settings/keys/api");
  assert.equal(cardLink(deleteOld.human ?? {}), "https://app.brevo.com/settings/keys/api");
  assert.equal(newKey.human?.paste?.secret, true);
  assert.ok(new RegExp(newKey.human?.paste?.pattern ?? "").test(NEW));
});

test("the plan only reads: a Worker without a Brevo key says so", async (t) => {
  const { env, calls, brevoCalls } = setup(t);
  const plan = await planWorkflow(BREVO_KEY_ROLL_IMPL, env);
  assert.equal(writes(calls).length, 0);
  assert.equal(brevoCalls.length, 0);
  assert.deepEqual(plan.steps.map((step) => step.state), ["needs_you", "will_create", "needs_you"]);
  assert.equal(plan.steps[1].detail, "Ο ιστότοπος δεν έχει ακόμη κλειδί Brevo.");
});

test("new key → install → delete old: refused and current keys wait without saving, the old key must answer 401 at the end", async (t) => {
  const { db, env, calls, brevoCalls, accepted, puts, auditText } = setup(t);
  await writeSiteKey(SLUG, "brevo", OLD, NOW);
  const { outcome } = await start(env);
  assert.equal(outcome.state, "waiting_for_you");

  // Not shaped like a Brevo key: the box refuses it before anything is called.
  await assert.rejects(submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "new-key", "not-a-brevo-key"));
  const refused = await submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "new-key", REFUSED_BY_BREVO);
  assert.equal(refused.state, "waiting_for_you");
  const current = await submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "new-key", OLD);
  assert.equal(detailOf(current.steps, "new-key"), "Αυτό είναι το τωρινό κλειδί· φτιάξτε νέο στο Brevo.");
  assert.equal(await readSiteKey(SLUG, "brevo"), OLD, "nothing is saved while the new key is only checked");
  assert.equal(puts.length, 0);

  const installed = await submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "new-key", NEW);
  assert.equal(installed.state, "waiting_for_you");
  assert.deepEqual(installed.steps.map((step) => step.state), ["done", "done", "waiting_for_you"]);
  assert.deepEqual(puts.filter((put) => put.name === BREVO_KEY_SECRET_NAME), [{ name: BREVO_KEY_SECRET_NAME, text: NEW }]);
  assert.equal(await readSiteKey(SLUG, "brevo"), NEW);

  // The Owner presses «Έλεγχος» before deleting: the old key still answers.
  const notYet = await submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "delete-old");
  assert.equal(notYet.state, "waiting_for_you");
  assert.match(detailOf(notYet.steps, "delete-old") ?? "", /^Το παλιό κλειδί απαντά ακόμη/);
  accepted.delete(OLD);
  const writesBefore = writes(calls).length;
  const done = await submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "delete-old");
  assert.equal(done.state, "done");
  assert.equal(detailOf(done.steps, "delete-old"), "Το παλιό κλειδί δεν απαντά πια: το Brevo το αρνείται.");
  assert.equal(brevoCalls.at(-1)?.apiKey, OLD, "the proof asks Brevo about the old key");
  assert.equal(writes(calls).length, writesBefore, "the proof writes nothing");

  const row = JSON.stringify(latestWorkflowRun(db, "brevo-key-roll", `site:${SLUG}`));
  for (const key of ALL_KEYS) {
    assert.ok(!row.includes(key), "the run's row holds no key");
    assert.ok(!auditText().includes(key), "the audit log holds no key");
  }
});

test("when the old key is already deleted at the first check, the last step finishes at once and writes nothing", async (t) => {
  const { env, calls, accepted } = setup(t);
  await writeSiteKey(SLUG, "brevo", OLD, NOW);
  const { outcome } = await start(env);
  accepted.delete(OLD);
  const installed = await submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "new-key", NEW);
  const writesAfterInstall = writes(calls).length;
  const done = await submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "delete-old");
  assert.equal(installed.state, "waiting_for_you");
  assert.equal(done.state, "done");
  assert.equal(writes(calls).length, writesAfterInstall);
});

test("with no old key known the last step only proves the new key still works, and says so", async (t) => {
  const { env, brevoCalls, accepted } = setup(t);
  const { outcome } = await start(env);
  await submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "new-key", NEW);
  // The Owner deleted the wrong key: the new one is gone.
  accepted.delete(NEW);
  const wrong = await submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "delete-old");
  assert.equal(wrong.state, "waiting_for_you");
  assert.match(detailOf(wrong.steps, "delete-old") ?? "", /^Το νέο κλειδί δεν γίνεται δεκτό από το Brevo/);
  accepted.add(NEW);
  const done = await submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "delete-old");
  assert.equal(done.state, "done");
  assert.match(detailOf(done.steps, "delete-old") ?? "", /^Το νέο κλειδί λειτουργεί\. Το παλιό κλειδί δεν ήταν γνωστό/);
  assert.ok(brevoCalls.every((call) => call.apiKey === NEW));
});

test("an install the site refuses keeps the new key in memory, so a retry installs it", async (t) => {
  const { env, puts } = setup(t, null);
  const { outcome } = await start(env);
  // No domain: saveBrevoKey refuses before it writes anything, and the editor's copy stays as it was.
  await assert.rejects(submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "new-key", NEW));
  assert.equal(puts.length, 0);
  assert.equal(await readSiteKey(SLUG, "brevo"), null);

  setDomain(DOMAIN);
  const retried = await runWorkflow(BREVO_KEY_ROLL_IMPL, env, { fromStepId: "install" });
  assert.deepEqual(retried.steps.map((step) => step.state), ["done", "done", "waiting_for_you"]);
  assert.deepEqual(puts.filter((put) => put.name === BREVO_KEY_SECRET_NAME), [{ name: BREVO_KEY_SECRET_NAME, text: NEW }]);
});

test("after a restart the memory is empty: the install asks for a new paste and installs nothing", async (t) => {
  const { env, puts } = setup(t, null);
  const { outcome } = await start(env);
  await assert.rejects(submitHumanStep(BREVO_KEY_ROLL_IMPL, env, outcome.runId, "new-key", NEW));
  forgetBrevoRollsForTests();
  setDomain(DOMAIN);
  await assert.rejects(runWorkflow(BREVO_KEY_ROLL_IMPL, env, { fromStepId: "install" }), /δεν είναι πια στη μνήμη του επεξεργαστή/);
  assert.equal(puts.length, 0);
});

test("a site that is not published yet is refused before anything is asked", async (t) => {
  operationsWorkspace(t);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const fake = fakeCloudflareFetch([]);
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey: `site:${SLUG}` };
  await assert.rejects(planWorkflow(BREVO_KEY_ROLL_IMPL, env));
  assert.equal(fake.calls.length, 0);
});
