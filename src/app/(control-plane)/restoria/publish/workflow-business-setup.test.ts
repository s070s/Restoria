/**
 * «Πρώτη ρύθμιση της επιχείρησης» and «Νέος υπολογιστής» (RS-AUTO-15-a) compose existing workflows only: every non-human
 * step is a step of an existing workflow under its prefix, and the extra steps are a person's clicks on a service's
 * page with no paste box (no password or code ever goes into them).
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { deepLink } from "../lib/deep-links";
import { BUSINESS_SETUP, NEW_PC } from "../lib/workflow-business-setup";
import { CP_KEY_CLEANUP } from "../lib/workflow-cp-cleanup";
import { CP_KEY_NEW } from "../lib/workflow-cp-new";
import { GITHUB_ORG } from "../lib/workflow-github-org";
import { GITHUB_ROLL } from "../lib/workflow-github-roll";
import type { WorkflowDefinition } from "../lib/workflow-model";
import { deps, fakeFetch, fakeGit, operationsWorkspace } from "./operations-fixture";
import { BUSINESS_SETUP_IMPL, NEW_PC_IMPL } from "./workflow-business-setup-impl";
import { planWorkflow, type WorkflowEnv } from "./workflow-runner";

const PARTS: Readonly<Record<string, WorkflowDefinition>> = { github: GITHUB_ROLL, key: CP_KEY_NEW, org: GITHUB_ORG, cleanup: CP_KEY_CLEANUP };
const EXTRA_STEPS = new Set(["cloudflare-account", "github-account", "mail-password"]);

function partOf(stepId: string): string | null {
  const prefix = stepId.split("-")[0];
  const part = PARTS[prefix];
  if (!part) return null;
  return part.steps.some((step) => `${prefix}-${step.id}` === stepId) ? prefix : null;
}

for (const workflow of [BUSINESS_SETUP, NEW_PC]) {
  test(`${workflow.id}: every step is an existing workflow's step or a person's click with no paste box`, () => {
    for (const step of workflow.steps) {
      if (partOf(step.id)) continue;
      assert.ok(EXTRA_STEPS.has(step.id), `${step.id} is neither a part's step nor a known extra step`);
      assert.equal(step.kind, "human");
      assert.equal(step.human?.paste, undefined, `${step.id} has no paste box`);
    }
  });
}

test("the business setup: accounts with two-step sign-in, the editor's key (it saves the settings), gh sign-in, the organization, then the email", () => {
  const order = BUSINESS_SETUP.steps.map((step) => partOf(step.id) ?? step.id).filter((id, index, all) => all.indexOf(id) === index);
  assert.deepEqual(order, ["cloudflare-account", "github-account", "key", "github", "org", "mail-password"]);
  assert.equal(BUSINESS_SETUP.scope, "business");
});

test("a new PC: a new key (it saves the settings), a new gh sign-in, the old PC's keys cleaned up, then the email", () => {
  const order = NEW_PC.steps.map((step) => partOf(step.id) ?? step.id).filter((id, index, all) => all.indexOf(id) === index);
  assert.deepEqual(order, ["key", "github", "cleanup", "mail-password"]);
});

for (const [name, impl] of [["business setup", BUSINESS_SETUP_IMPL], ["new PC", NEW_PC_IMPL]] as const) {
  test(`${name}: the plan can be read with no saved publishing settings`, async (t) => {
    operationsWorkspace(t, false); // RESTORIA_SECRETS_FILE names a file that does not exist
    const db = new DatabaseSync(":memory:");
    migrateControlPlaneDb(db);
    const env: WorkflowEnv = { db, deps: deps(fakeFetch([]).fetch, fakeGit().run), accountKey: "business" };
    const plan = await planWorkflow(impl, env);
    assert.equal(plan.steps.length, impl.definition.steps.length);
    assert.equal(plan.steps.find((step) => step.id === "key-github-org")?.state, "needs_you");
  });
}

test("the extra steps open real pages: the sign-ups and the two mailbox providers' app-password pages", () => {
  const extras = BUSINESS_SETUP.steps.filter((step) => EXTRA_STEPS.has(step.id));
  assert.deepEqual(
    extras.map((step) => step.human?.linkId ?? step.human?.choiceLinkIds?.join(",")),
    ["cf-signup", "gh-signup", "google-app-passwords,ms-app-passwords"],
  );
  assert.equal(deepLink("gh-signup", {}), "https://github.com/signup");
  assert.equal(deepLink("google-app-passwords", {}), "https://myaccount.google.com/apppasswords");
});

test("both implementations build: every api and check step has its work", () => {
  for (const impl of [BUSINESS_SETUP_IMPL, NEW_PC_IMPL]) {
    for (const step of impl.definition.steps) assert.ok(step.kind === "human" || impl.handlers[step.id], `${impl.definition.id} ${step.id}`);
  }
});
