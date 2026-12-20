/**
 * «Κλειδί για όλους τους πελάτες» (RS-AUTO-03-d): the key's policies rebuilt per scope (every account, every zone, the
 * login for user groups), missing permissions added from Cloudflare's group list, denying policies kept, nothing
 * written when the key is already wide, and nothing guessed for a group without a known scope.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { REQUIRED_KEY_PERMISSIONS } from "../lib/key-permissions";
import { groupFor, widePolicies, type PermissionGroupInfo } from "./key-policies";
import { deps, fakeFetch, fakeGit, operationsWorkspace, type FakeRoute, type RecordedCall } from "./operations-fixture";
import type { TokenPolicy } from "./user-tokens";
import { CP_KEY_WIDEN_IMPL } from "./workflow-cp-widen-impl";
import { planWorkflow, runWorkflow, type WorkflowEnv } from "./workflow-runner";

const ID = "0123456789abcdef0123456789abcdef";
const USER = "7c5dae5552338874e5053f2534d2767a";
const API_LEVEL = { Edit: "Write", Read: "Read", Revoke: "Revoke" } as const;
const SCOPE = { Account: "com.cloudflare.api.account", Zone: "com.cloudflare.api.account.zone", User: "com.cloudflare.api.user" } as const;
const OFFERED: PermissionGroupInfo[] = REQUIRED_KEY_PERMISSIONS.map((permission) => ({
  id: `g-${permission.name.replaceAll(" ", "-")}`,
  name: `${(permission.apiNames ?? [permission.name])[0]} ${API_LEVEL[permission.level]}`,
  scopes: [SCOPE[permission.scope]],
}));
const DENY: TokenPolicy = { id: "d1", effect: "deny", permission_groups: [{ id: "g-billing" }], resources: { "com.cloudflare.api.account.a1": "*" } };

function groupsOf(scope: keyof typeof SCOPE): { id: string }[] {
  return OFFERED.filter((group) => group.scopes[0] === SCOPE[scope]).map((group) => ({ id: group.id }));
}

/** The key as it is today: chosen account only, everything but DNS. */
const NARROW: TokenPolicy[] = [
  { id: "p1", effect: "allow", permission_groups: groupsOf("Account"), resources: { "com.cloudflare.api.account.a1": "*" } },
  { id: "p2", effect: "allow", permission_groups: groupsOf("Zone").filter((group) => group.id !== "g-DNS"), resources: { "com.cloudflare.api.account.a1": { "com.cloudflare.api.account.zone.*": "*" } } },
  { id: "p3", effect: "allow", permission_groups: groupsOf("User"), resources: { [`com.cloudflare.api.user.${USER}`]: "*" } },
  DENY,
];

function setup(t: TestContext, policies: readonly TokenPolicy[], offered: readonly PermissionGroupInfo[] = OFFERED) {
  operationsWorkspace(t);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  // Cloudflare's copy of the key: a PUT replaces it, so the proof after the widening reads the new policies.
  let token = { id: ID, name: "Restoria editor", status: "active", policies };
  const routes: FakeRoute[] = [
    ["GET", /^\/user\/tokens\/verify$/, () => ({ id: ID, status: "active" })],
    ["GET", /^\/user\/tokens\/permission_groups$/, () => offered],
    ["GET", new RegExp(`^/user/tokens/${ID}$`), () => token],
    ["PUT", new RegExp(`^/user/tokens/${ID}$`), (call: RecordedCall) => (token = { ...token, ...(call.body as typeof token) })],
    ["GET", /^\/user$/, () => ({ id: USER, email: "owner@example.com" })],
    ["GET", /^\/accounts$/, () => [{ id: "a1", name: "Restoria" }]],
  ];
  const fake = fakeFetch(routes);
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey: "business" };
  return { env, calls: fake.calls };
}

test("groupFor takes the exact API name first, an alias next", () => {
  const dns = REQUIRED_KEY_PERMISSIONS.find((permission) => permission.name === "DNS");
  const turnstile = REQUIRED_KEY_PERMISSIONS.find((permission) => permission.name === "Turnstile");
  assert.ok(dns && turnstile);
  assert.equal(groupFor(dns, [{ id: "r", name: "DNS Read", scopes: [SCOPE.Zone] }, ...OFFERED])?.id, "g-DNS");
  assert.equal(groupFor(turnstile, OFFERED)?.name, "Turnstile Sites Write");
  assert.equal(groupFor(dns, []), null);
});

test("widePolicies: one policy per scope; a group without a known scope gives null", () => {
  const policies = widePolicies(OFFERED, USER);
  assert.deepEqual(policies?.map((policy) => policy.resources), [
    { "com.cloudflare.api.account.*": "*" },
    { "com.cloudflare.api.account.zone.*": "*" },
    { [`com.cloudflare.api.user.${USER}`]: "*" },
  ]);
  assert.equal(widePolicies([{ id: "x", name: "Odd Write", scopes: ["com.cloudflare.edge.r2.bucket"] }], USER), null);
});

test("a narrow key becomes wide with DNS added and its denying policy kept, in one PUT", async (t) => {
  const { env, calls } = setup(t, NARROW);
  const plan = await planWorkflow(CP_KEY_WIDEN_IMPL, env);
  assert.ok(calls.every((call) => call.method === "GET"));
  assert.equal(plan.steps[0]?.detail, "Όλοι οι λογαριασμοί και όλες οι διευθύνσεις. Προστίθενται: DNS.");
  const outcome = await runWorkflow(CP_KEY_WIDEN_IMPL, env, { planHash: plan.planHash });
  assert.equal(outcome.state, "done");
  const puts = calls.filter((call) => call.method === "PUT");
  assert.equal(puts.length, 1);
  const body = puts[0]?.body as { name: string; policies: TokenPolicy[] };
  assert.equal(body.name, "Restoria editor");
  assert.deepEqual(body.policies.at(-1), DENY);
  const zone = body.policies.find((policy) => Object.hasOwn(policy.resources, "com.cloudflare.api.account.zone.*"));
  assert.ok(zone?.permission_groups.some((group) => group.id === "g-DNS"));
});

test("a key that is already wide is left alone: no PUT", async (t) => {
  const wide = [...(widePolicies(OFFERED, USER) ?? []), DENY];
  const { env, calls } = setup(t, wide);
  const plan = await planWorkflow(CP_KEY_WIDEN_IMPL, env);
  assert.equal(plan.steps[0]?.state, "exists");
  await runWorkflow(CP_KEY_WIDEN_IMPL, env, { planHash: plan.planHash });
  assert.equal(calls.filter((call) => call.method === "PUT").length, 0);
});

test("a granted group Cloudflare does not list stops the step without a write", async (t) => {
  const odd: TokenPolicy[] = [{ id: "p9", effect: "allow", permission_groups: [{ id: "g-unknown" }], resources: { "com.cloudflare.api.account.a1": "*" } }, ...NARROW];
  const { env, calls } = setup(t, odd);
  const plan = await planWorkflow(CP_KEY_WIDEN_IMPL, env);
  await assert.rejects(runWorkflow(CP_KEY_WIDEN_IMPL, env, { planHash: plan.planHash }), /δεν λέει πού ισχύει/);
  assert.equal(calls.filter((call) => call.method === "PUT").length, 0);
});
