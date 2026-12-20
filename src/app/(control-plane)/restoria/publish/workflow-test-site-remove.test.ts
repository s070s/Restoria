/**
 * «Αφαίρεση δοκιμαστικού ιστότοπου» (RS-AUTO-17-a) through the runner, with a fake Cloudflare and GitHub: a site that is not
 * a test site is refused with nothing read or deleted; the plan only reads; nothing is deleted without the typed word; the
 * run deletes in order (domain, the site's own key, the Worker's build trigger, the Worker), waits for the repository
 * until it is gone, and last moves the folder to the trash; no key reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardLink } from "../lib/deep-links";
import { listTrash, readSite, updateSiteDeploy } from "../lib/sites";
import { TEST_SITE_REMOVE } from "../lib/workflow-test-site-remove";
import { DESTRUCTIVE_CONFIRM_WORD } from "../lib/workflow-model";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { ACCOUNT, REPO, SLUG, WORKER, TOKEN, type FakeRoute, type RecordedCall } from "./operations-fixture";
import { TEST_SITE_REMOVE_IMPL } from "./workflow-test-site-remove-impl";
import { planWorkflow, runWorkflow, submitHumanStep } from "./workflow-runner";
import { SITE_DOMAIN, workflowSetup, writesOf } from "./workflow-test-kit";

const KEY_ID = "aaaaaaaa11111111aaaaaaaa11111111";
const DOMAIN_ID = "dom-1";
const WORKER_TAG = "worker-tag-1";
const TRIGGER_UUID = "eeeeeeee-0000-4000-8000-000000000001";
const NOT_FOUND = JSON.stringify({ success: false, errors: [{ code: 1003, message: "not found" }], messages: [], result: null });

interface World {
  worker: boolean;
  repo: boolean;
  keyName: string;
  domain: boolean;
}

function routes(world: World): FakeRoute[] {
  const lastSegment = (call: RecordedCall): string => call.path.split("/").at(-1) ?? "";
  return [
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/workers/domains$`), () => (world.domain ? [{ id: DOMAIN_ID, hostname: SITE_DOMAIN, service: WORKER }] : [])],
    ["DELETE", new RegExp(`^/accounts/${ACCOUNT}/workers/domains/${DOMAIN_ID}$`), () => {
      world.domain = false;
      return { id: DOMAIN_ID };
    }],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/workers/scripts$`), () => (world.worker ? [{ id: WORKER, tag: WORKER_TAG }] : [])],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/builds/workers/${WORKER_TAG}/triggers$`), () => [{ trigger_uuid: TRIGGER_UUID, trigger_name: "Restoria" }]],
    ["DELETE", new RegExp(`^/accounts/${ACCOUNT}/builds/triggers/${TRIGGER_UUID}$`), () => null],
    ["DELETE", new RegExp(`^/accounts/${ACCOUNT}/workers/scripts/${WORKER}$`), () => {
      world.worker = false;
      return null;
    }],
    ["GET", /^\/user\/tokens\/[0-9a-f]{32}$/, (call) => (lastSegment(call) === KEY_ID ? { id: KEY_ID, name: world.keyName, status: "active", policies: [] } : new Response(NOT_FOUND, { status: 404 }))],
    ["DELETE", /^\/user\/tokens\/[0-9a-f]{32}$/, () => ({ id: KEY_ID })],
    ["GET", new RegExp(`^/repos/${REPO}$`), () => (world.repo ? { full_name: REPO } : new Response(NOT_FOUND, { status: 404 }))],
  ];
}

function setup(t: Parameters<typeof workflowSetup>[0], patch: { test?: boolean; keyName?: string } = {}) {
  const world: World = { worker: true, repo: true, keyName: patch.keyName ?? `restoria-deploy-${SLUG}`, domain: true };
  const kit = workflowSetup(t, routes(world), { site: true });
  updateSiteDeploy(SLUG, { test: patch.test ?? true, cloudflare: { deployTokenId: KEY_ID } });
  return { ...kit, world };
}

const deletes = (calls: readonly RecordedCall[]): string[] => writesOf(calls).map((call) => `${call.method} ${call.path}`);

test("a site that is not a test site is refused at the plan and at the run, with nothing read or deleted", async (t) => {
  const { env, calls, db } = setup(t, { test: false });
  await assert.rejects(planWorkflow(TEST_SITE_REMOVE_IMPL, env), /δεν είναι δοκιμαστικός/);
  await assert.rejects(runWorkflow(TEST_SITE_REMOVE_IMPL, env, { planHash: "x", confirmWord: DESTRUCTIVE_CONFIRM_WORD }), /δεν είναι δοκιμαστικός/);
  assert.deepEqual(calls, []);
  assert.equal(latestWorkflowRun(db, TEST_SITE_REMOVE.id, `site:${SLUG}`), null);
  assert.ok(readSite(SLUG));
});

test("the plan only reads: it lists the six steps, marks the deleting ones, and makes no write", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(TEST_SITE_REMOVE_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "will_create", "will_create", "will_create", "needs_you", "will_create"]);
  assert.deepEqual(plan.steps.map((step) => step.destructive === true), [false, true, true, true, false, true]);
  assert.match(plan.steps[1].detail ?? "", new RegExp(SITE_DOMAIN));
  assert.match(plan.steps[2].detail ?? "", new RegExp(`restoria-deploy-${SLUG}`));
  assert.ok(calls.length > 0);
  assert.deepEqual(writesOf(calls), []);
});

test("nothing is deleted without the typed word", async (t) => {
  const { env, calls, db } = setup(t);
  const plan = await planWorkflow(TEST_SITE_REMOVE_IMPL, env);
  await assert.rejects(runWorkflow(TEST_SITE_REMOVE_IMPL, env, { planHash: plan.planHash }), /ΔΙΑΓΡΑΦΗ/);
  await assert.rejects(runWorkflow(TEST_SITE_REMOVE_IMPL, env, { planHash: plan.planHash, confirmWord: "διαγραφη" }), /ΔΙΑΓΡΑΦΗ/);
  assert.deepEqual(writesOf(calls), []);
  assert.equal(latestWorkflowRun(db, TEST_SITE_REMOVE.id, `site:${SLUG}`), null);
  assert.ok(readSite(SLUG));
});

test("the whole run: domain, key, build trigger and Worker deleted first, then it waits for the Owner's repository, and the folder goes last to the trash", async (t) => {
  const { db, env, calls, world, auditText } = setup(t);
  const plan = await planWorkflow(TEST_SITE_REMOVE_IMPL, env);
  const started = await runWorkflow(TEST_SITE_REMOVE_IMPL, env, { planHash: plan.planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD });
  assert.deepEqual(started.steps.map((step) => step.state), ["done", "done", "done", "done", "waiting_for_you", "pending"]);
  const removed = [
    `DELETE /accounts/${ACCOUNT}/workers/domains/${DOMAIN_ID}`,
    `DELETE /user/tokens/${KEY_ID}`,
    `DELETE /accounts/${ACCOUNT}/builds/triggers/${TRIGGER_UUID}`,
    `DELETE /accounts/${ACCOUNT}/workers/scripts/${WORKER}`,
  ];
  assert.deepEqual(deletes(calls), removed);
  assert.equal(world.worker, false);
  assert.ok(readSite(SLUG), "the folder waits for the repository");

  const inputs = latestWorkflowRun(db, TEST_SITE_REMOVE.id, `site:${SLUG}`)?.inputs ?? {};
  assert.equal(cardLink(TEST_SITE_REMOVE.steps[4].human ?? {}, inputs), `https://github.com/${REPO}/settings`);

  const runId = latestWorkflowRun(db, TEST_SITE_REMOVE.id, `site:${SLUG}`)?.id ?? 0;
  const repoThere = await submitHumanStep(TEST_SITE_REMOVE_IMPL, env, runId, "repo");
  assert.match(repoThere.steps[4].detail ?? "", /υπάρχει ακόμη/);
  world.repo = false;
  const finished = await submitHumanStep(TEST_SITE_REMOVE_IMPL, env, runId, "repo");
  assert.equal(finished.state, "done");

  assert.deepEqual(deletes(calls), removed);
  assert.throws(() => readSite(SLUG));
  assert.equal(listTrash().filter((entry) => entry.slug === SLUG).length, 1, "the folder is in the trash, not deleted");

  const rowText = JSON.stringify(latestWorkflowRun(db, TEST_SITE_REMOVE.id, `site:${SLUG}`));
  for (const text of [rowText, auditText()]) assert.ok(!text.includes(TOKEN), "the editor's key is nowhere in the row or the audit log");
});

test("a deploy key that is not named for the site is not deleted, and the plan says so", async (t) => {
  const { env, calls } = setup(t, { keyName: "someone else's key" });
  const plan = await planWorkflow(TEST_SITE_REMOVE_IMPL, env);
  assert.equal(plan.steps[2].state, "skipped");
  await runWorkflow(TEST_SITE_REMOVE_IMPL, env, { planHash: plan.planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD });
  assert.ok(!deletes(calls).some((line) => line.includes("/user/tokens/")));
});

test("a Worker and a repository that are already gone are skipped, and the folder goes to the trash at once", async (t) => {
  const { env, world } = setup(t);
  world.worker = false;
  world.repo = false;
  world.domain = false;
  const plan = await planWorkflow(TEST_SITE_REMOVE_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "skipped", "will_create", "skipped", "skipped", "will_create"]);
  const outcome = await runWorkflow(TEST_SITE_REMOVE_IMPL, env, { planHash: plan.planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD });
  assert.equal(outcome.state, "done");
  assert.equal(listTrash().filter((entry) => entry.slug === SLUG).length, 1);
});
