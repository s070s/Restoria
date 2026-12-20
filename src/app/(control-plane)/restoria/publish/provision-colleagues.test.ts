import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { updateSiteDeploy } from "../lib/sites";
import { colleagueSteps, COLLEAGUE_ROLE_NAME, INVITE_PERMISSION_SENTENCE, INVITE_WARNING, inviteColleagues } from "./provision-colleagues";
import { ACCOUNT, deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, type FakeRoute, type RecordedCall } from "./operations-fixture";
import type { OperationResponse } from "./types";

/**
 * «Πρόσκληση συνεργατών…» (plan 39 task 1) against a fake Cloudflare: who is invited, with which role, never twice,
 * the plan/confirm flow and its audit lines, and the refusals in Greek. No network: `fetch` is a fake.
 */

const MEMBERS = new RegExp(`^/accounts/${ACCOUNT}/members$`);
const ROLES = new RegExp(`^/accounts/${ACCOUNT}/roles$`);
const COLLEAGUES = ["maria@example.gr", "nikos@example.gr"];

interface Account {
  members: string[];
  roles: { id: string; name: string }[];
}

function list(items: unknown[]): Response {
  const body = { success: true, errors: [], messages: [], result: items, result_info: { page: 1, per_page: 50, count: items.length, total_count: items.length } };
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

function forbidden(): Response {
  const body = { success: false, errors: [{ code: 10000, message: "Authentication error" }], messages: [], result: null };
  return new Response(JSON.stringify(body), { status: 403, headers: { "content-type": "application/json" } });
}

/** The account's members and roles; a POST to the members adds one (as Cloudflare's pending invitation). */
function accountRoutes(account: Account, refuse = false): FakeRoute[] {
  return [
    ["GET", MEMBERS, () => (refuse ? forbidden() : list(account.members.map((email, index) => ({ id: `m-${index}`, status: "accepted", user: { email } }))))],
    ["GET", ROLES, () => list(account.roles)],
    [
      "POST",
      MEMBERS,
      (call: RecordedCall) => {
        account.members.push(String((call.body as { email: string }).email));
        return { id: "new", status: "pending" };
      },
    ],
  ];
}

function newAccount(): Account {
  return {
    members: ["owner@example.gr", "Maria@Example.gr"],
    roles: [
      { id: "role-super", name: "Super Administrator - All Privileges" },
      { id: "role-admin", name: "Administrator" },
      { id: "role-ro", name: "Administrator Read Only" },
    ],
  };
}

function asPlan(answer: OperationResponse) {
  assert.equal(answer.kind, "plan");
  return (answer as Extract<OperationResponse, { kind: "plan" }>).plan;
}

async function refusal(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError, String(err));
    return err;
  }
  assert.fail("expected a refusal");
}

test("only the colleagues who are not members yet are invited, with «Administrator», once confirmed", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const account = newAccount();
  const fake = fakeFetch(accountRoutes(account));
  const operation = deps(fake.fetch, fakeGit().run);

  const plan = asPlan(await inviteColleagues(SLUG, {}, operation, COLLEAGUES));
  assert.equal(plan.operation, "invite");
  assert.deepEqual(plan.steps.map((step) => [step.id, step.state]), [["C1", "will_create"]]);
  assert.match(plan.steps[0].detail ?? "", /^Πρόσκληση nikos@example\.gr με ρόλο «Administrator»/, "maria is a member already (any case)");
  assert.deepEqual(plan.warnings, [INVITE_WARNING]);
  assert.ok(fake.calls.every((call) => call.method === "GET"), "the plan reads only");

  const done = await inviteColleagues(SLUG, { confirm: true, planHash: plan.planHash }, operation, COLLEAGUES);
  assert.equal(done.kind, "done");
  const posts = fake.calls.filter((call) => call.method === "POST");
  assert.deepEqual(posts.map((call) => call.body), [{ email: "nikos@example.gr", roles: ["role-admin"], status: "pending" }]);

  // Again: everyone is a member or invited, nothing is sent.
  const again = asPlan(await inviteColleagues(SLUG, {}, operation, COLLEAGUES));
  assert.equal(again.steps[0].state, "exists");
  await inviteColleagues(SLUG, { confirm: true, planHash: again.planHash }, operation, COLLEAGUES);
  assert.equal(fake.calls.filter((call) => call.method === "POST").length, 1, "never invited twice");

  const audit = readFileSync(join(workspace.audit, `${SLUG}.jsonl`), "utf8");
  assert.match(audit, /"operation":"invite"/);
  assert.match(audit, /confirmed by the operator/);
  assert.match(audit, /cloudflare POST \/accounts\/[0-9a-f]+\/members/);
});

test("no colleagues: the plan says where to add them; a missing role is a step for the operator", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const account = newAccount();
  const operation = deps(fakeFetch(accountRoutes(account)).fetch, fakeGit().run);
  const empty = asPlan(await inviteColleagues(SLUG, {}, operation, []));
  assert.equal(empty.steps[0].state, "needs_you");
  assert.match(empty.steps[0].manual?.instructions ?? "", /«Συνεργάτες»/);

  account.roles = account.roles.filter((role) => role.name !== COLLEAGUE_ROLE_NAME);
  const noRole = asPlan(await inviteColleagues(SLUG, {}, operation, COLLEAGUES));
  assert.equal(noRole.steps[0].state, "needs_you");
  assert.equal(noRole.steps[0].manual?.url, `https://dash.cloudflare.com/${ACCOUNT}/members`);
});

test("a key without «Account Settings: Edit» is told so in Greek; an attached site is refused", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const operation = deps(fakeFetch(accountRoutes(newAccount(), true)).fetch, fakeGit().run);
  const refused = await refusal(() => inviteColleagues(SLUG, {}, operation, COLLEAGUES));
  assert.equal(refused.code, "provider_auth");
  assert.equal(refused.message, INVITE_PERMISSION_SENTENCE);

  updateSiteDeploy(SLUG, { mode: "attached" });
  const attached = await refusal(() => inviteColleagues(SLUG, {}, operation, COLLEAGUES));
  assert.equal(attached.code, "invalid_request");
  assert.equal(attached.details.reason, "attached");
});

test("provisioning adds step C1 only while «Συνεργάτες» has someone in it", () => {
  assert.deepEqual(colleagueSteps([]), []);
  assert.deepEqual(colleagueSteps(COLLEAGUES).map((step) => step.id), ["C1"]);
  // Under a test run the editor's database is in memory and empty: the real provisioning plans as before.
  assert.deepEqual(colleagueSteps(), []);
});
