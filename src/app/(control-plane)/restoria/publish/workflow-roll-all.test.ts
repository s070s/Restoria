/**
 * «Ανανέωση όλων των κλειδιών» (RS-AUTO-04-d): the four renewals in the routine's order under one run, the typed word kept
 * for the Cloudflare roll, the start time noted from the clock, and the Brevo step waiting until every site with a Brevo
 * key has one dated after the start. Resuming at a stopped step is proved for every composed workflow in
 * `workflow-compose.test.ts`.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { BUILD_KEYS_ROLL } from "../lib/workflow-build-keys-roll";
import { CP_KEY_ROLL } from "../lib/workflow-cp-roll";
import { GITHUB_ROLL } from "../lib/workflow-github-roll";
import { ROLL_ALL, ROLL_ALL_BREVO_STEP, ROLL_ALL_START_STEP, ROLL_ALL_STARTED_INPUT } from "../lib/workflow-roll-all";
import { deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG } from "./operations-fixture";
import { writeSiteKey } from "./site-keys";
import { ROLL_ALL_IMPL } from "./workflow-roll-all-impl";
import type { WorkflowStepContext } from "./workflow-runner";

const NOW = new Date("2026-12-10T08:00:00.000Z");
const BEFORE = new Date("2026-08-01T08:00:00.000Z");
const AFTER = new Date("2026-12-10T09:30:00.000Z");
const BREVO_KEY = "xkeysib-0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab-TestOnly12345678";

function context(t: TestContext, inputs: Record<string, string> = {}): WorkflowStepContext {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  return { deps: { ...deps(fakeFetch([]).fetch, fakeGit().run), now: () => NOW }, accountKey: "business", inputs, readOnly: false, audit: () => undefined };
}

test("the renewals come in the routine's order: start, Cloudflare key, GitHub, build keys, Brevo keys", () => {
  const ids = ROLL_ALL.steps.map((step) => step.id);
  const expected = [
    ROLL_ALL_START_STEP,
    ...CP_KEY_ROLL.steps.map((step) => `cp-${step.id}`),
    ...GITHUB_ROLL.steps.map((step) => `github-${step.id}`),
    ...BUILD_KEYS_ROLL.steps.map((step) => `build-${step.id}`),
    ROLL_ALL_BREVO_STEP,
  ];
  assert.deepEqual(ids, expected);
  assert.equal(ROLL_ALL.scope, "business");
  assert.deepEqual(
    ROLL_ALL.steps.filter((step) => step.destructive).map((step) => step.id),
    CP_KEY_ROLL.steps.filter((step) => step.destructive).map((step) => `cp-${step.id}`),
  );
  for (const step of ROLL_ALL.steps) assert.ok(step.kind === "human" || ROLL_ALL_IMPL.handlers[step.id], `${step.id} has its work`);
});

test("the first step notes the start time from the clock", async (t) => {
  const result = await ROLL_ALL_IMPL.handlers[ROLL_ALL_START_STEP].run?.(context(t));
  assert.deepEqual(result?.outputs, { [ROLL_ALL_STARTED_INPUT]: NOW.toISOString() });
});

test("no site with a Brevo key: the Brevo step is skipped", async (t) => {
  const plan = await ROLL_ALL_IMPL.handlers[ROLL_ALL_BREVO_STEP].plan(context(t));
  assert.equal(plan.state, "skipped");
});

test("the Brevo step names the sites and waits until each Brevo key is newer than the start", async (t) => {
  const ctx = context(t, { [ROLL_ALL_STARTED_INPUT]: NOW.toISOString() });
  await writeSiteKey(SLUG, "brevo", BREVO_KEY, BEFORE);
  const handler = ROLL_ALL_IMPL.handlers[ROLL_ALL_BREVO_STEP];
  assert.deepEqual(await handler.plan(ctx), { state: "needs_you", detail: `Ιστότοποι με κλειδί Brevo: ${SLUG}.` });
  const waiting = await handler.check?.(ctx);
  assert.equal(waiting?.ok, false);
  assert.match(waiting?.detail ?? "", new RegExp(`^Μένουν: ${SLUG}\\.`));
  await writeSiteKey(SLUG, "brevo", BREVO_KEY, AFTER);
  assert.deepEqual(await handler.check?.(ctx), { ok: true, detail: "Κάθε ιστότοπος με κλειδί Brevo έχει νέο κλειδί." });
});
