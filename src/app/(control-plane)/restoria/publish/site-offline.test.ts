import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import {
  ACCOUNT,
  deps,
  fakeFetch,
  fakeGit,
  operationsWorkspace,
  provisionedSite,
  SHA_NEW,
  SHA_PUBLISHED,
  SLUG,
  TAG,
  TRIGGER,
  versionRoutes,
  WORKER,
  type FakeRoute,
  type RecordedCall,
} from "./operations-fixture";
import {
  BUILD_RUNNING_SENTENCE,
  OFFLINE_PUSH_BUILD_TITLE,
  OFFLINE_WARNING,
  ONLINE_WARNING,
  parseOfflineRequest,
  setSiteOffline,
  TRIGGER_NOT_GATED_SENTENCE,
} from "./site-offline";
import type { OperationPlan, OperationResponse } from "./types";

/**
 * «Απόκρυψη από το κοινό…» / «Επανεμφάνιση στο κοινό…» (plan 35 WP4) against a fake Cloudflare that keeps the Worker's
 * workers.dev state and custom domains, so a run's effect is seen by the next plan.
 */

const DOMAIN = "dr-dokimi.gr";
const ZONE = "zone-0001";

interface FakeAccount {
  workersDev: boolean;
  domains: Array<{ id: string; hostname: string; service: string }>;
  zones: string[];
  variables: Record<string, string>;
  /** The Worker's builds as Workers Builds reports them (none by default). */
  builds?: Array<{ status: string; outcome: string | null; commit?: string }>;
}

function account(state: FakeAccount): FakeRoute[] {
  const builds = () =>
    (state.builds ?? []).map((build, index) => ({
      build_uuid: `build-${index}`,
      status: build.status,
      build_outcome: build.outcome,
      created_on: `2026-10-03T1${index}:00:00Z`,
      build_trigger_metadata: { commit_hash: build.commit ?? SHA_PUBLISHED, branch: "main" },
    }));
  return [
    // The newest Worker version is the published commit (`versionRoutes`).
    ...versionRoutes(),
    ["POST", /\/builds\/triggers\/[^/]+\/builds$/, () => ({ build_uuid: "build-new" })],
    ["GET", /\/workers\/scripts$/, () => [{ id: WORKER, tag: TAG }]],
    ["GET", new RegExp(`/builds/workers/${TAG}/builds$`), builds],
    ["GET", /\/workers\/scripts\/[^/]+\/subdomain$/, () => ({ enabled: state.workersDev, previews_enabled: state.workersDev })],
    [
      "POST",
      /\/workers\/scripts\/[^/]+\/subdomain$/,
      (call: RecordedCall) => {
        state.workersDev = (call.body as { enabled: boolean }).enabled;
        return call.body;
      },
    ],
    ["GET", /\/workers\/domains$/, () => state.domains],
    [
      "DELETE",
      /\/workers\/domains\/[^/]+$/,
      (call: RecordedCall) => {
        state.domains = state.domains.filter((domain) => !call.path.endsWith(`/${domain.id}`));
        return null;
      },
    ],
    [
      "PUT",
      /\/workers\/domains$/,
      (call: RecordedCall) => {
        const body = call.body as { hostname: string };
        state.domains.push({ id: `dom-${state.domains.length + 9}`, hostname: body.hostname, service: WORKER });
        return body;
      },
    ],
    // One listing of the account's zones (never a call per name).
    ["GET", /^\/zones$/, (call: RecordedCall) => (call.url.includes("name=") ? [] : state.zones.map((name) => ({ id: ZONE, name })))],
    [
      "GET",
      /\/builds\/triggers\/[^/]+\/environment_variables$/,
      () => Object.fromEntries(Object.entries(state.variables).map(([key, value]) => [key, { value, is_secret: false }])),
    ],
    [
      "PATCH",
      /\/builds\/triggers\/[^/]+\/environment_variables$/,
      (call: RecordedCall) => {
        for (const [key, value] of Object.entries(call.body as Record<string, { value: string }>)) state.variables[key] = value.value;
        return {};
      },
    ],
  ];
}

function offlineDeps(state: FakeAccount) {
  const http = fakeFetch(account(state));
  return { deps: deps(http.fetch, fakeGit().run), calls: http.calls };
}

function planOf(answer: OperationResponse): OperationPlan {
  assert.equal(answer.kind, "plan");
  return (answer as { plan: OperationPlan }).plan;
}

function onlineAccount(): FakeAccount {
  return { workersDev: true, domains: [{ id: "dom-1", hostname: DOMAIN, service: WORKER }], zones: [DOMAIN], variables: {} };
}

test("the offline plan lists every step, marks the destructive ones, and is built from GET calls only", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = offlineDeps(onlineAccount());
  const plan = planOf(await setSiteOffline(SLUG, { offline: true }, fake.deps));
  assert.deepEqual(
    plan.steps.map((step) => [step.id, step.state, step.destructive === true]),
    [
      ["O1", "will_create", false],
      ["O2", "will_create", true],
      ["O3-1", "will_create", true],
      ["O4", "will_create", false],
    ],
  );
  assert.equal(plan.steps[2].detail, DOMAIN);
  assert.deepEqual(plan.warnings, [OFFLINE_WARNING]);
  assert.ok(fake.calls.every((call) => call.method === "GET"));
});

test("going offline needs the slug typed; then it stops builds deploying, switches workers.dev off and detaches the domain", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const state = onlineAccount();
  const plan = planOf(await setSiteOffline(SLUG, { offline: true }, offlineDeps(state).deps));

  const untyped = offlineDeps(state);
  await assert.rejects(
    setSiteOffline(SLUG, { offline: true, confirm: true, planHash: plan.planHash }, untyped.deps),
    (err: unknown) => err instanceof SiteError && err.code === "invalid_request" && err.details.field === "typedConfirmation",
  );
  assert.ok(untyped.calls.every((call) => call.method === "GET"));

  const run = offlineDeps(state);
  const done = await setSiteOffline(SLUG, { offline: true, confirm: true, planHash: plan.planHash, typedConfirmation: ` ${SLUG} ` }, run.deps);
  assert.equal(done.kind, "done");
  assert.deepEqual(state.variables, { RESTORIA_OFFLINE: "true" });
  assert.equal(state.workersDev, false);
  assert.deepEqual(state.domains, []);
  const patch = run.calls.find((call) => call.method === "PATCH");
  assert.equal(patch?.path, `/accounts/${ACCOUNT}/builds/triggers/${TRIGGER}/environment_variables`);
  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.offline, true);
  assert.deepEqual(deploy?.detachedDomains, [DOMAIN]);

  // Run again: everything is already so, nothing is sent.
  const again = offlineDeps(state);
  const replan = planOf(await setSiteOffline(SLUG, { offline: true }, again.deps));
  assert.ok(replan.steps.every((step) => step.state === "exists"));
});

test("going offline while a build runs is refused (busy): that build would deploy and switch workers.dev back on", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const state: FakeAccount = { ...onlineAccount(), builds: [{ status: "running", outcome: null }] };
  const fake = offlineDeps(state);
  await assert.rejects(
    setSiteOffline(SLUG, { offline: true }, fake.deps),
    (err: unknown) => err instanceof SiteError && err.code === "busy" && err.message === BUILD_RUNNING_SENTENCE,
  );
  assert.ok(fake.calls.every((call) => call.method === "GET"), "nothing changed");
  assert.equal(readSiteDeploy(SLUG)?.offline, false);

  // Once the build has stopped, the same request plans as usual.
  state.builds = [{ status: "stopped", outcome: "success" }];
  assert.equal((await setSiteOffline(SLUG, { offline: true }, offlineDeps(state).deps)).kind, "plan");
});

test("a domain is remembered before it is detached, so a run that fails half-way loses none", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const state = onlineAccount();
  const plan = planOf(await setSiteOffline(SLUG, { offline: true }, offlineDeps(state).deps));
  const failing = fakeFetch([
    ["DELETE", /\/workers\/domains\//, () => new Response(JSON.stringify({ success: false, errors: [{ code: 7000, message: "down" }] }), { status: 503 })],
    ...account(state),
  ]);
  const err = await setSiteOffline(
    SLUG,
    { offline: true, confirm: true, planHash: plan.planHash, typedConfirmation: SLUG },
    deps(failing.fetch, fakeGit().run),
  ).catch((caught: unknown) => caught);
  assert.ok(err instanceof SiteError && err.code === "provider_error");
  const steps = (err as SiteError).details.steps as Array<{ id: string; state: string }>;
  assert.deepEqual(
    steps.map((step) => step.state),
    ["done", "done", "failed", "will_create"],
  );
  const deploy = readSiteDeploy(SLUG);
  assert.deepEqual(deploy?.detachedDomains, [DOMAIN]);
  assert.equal(deploy?.offline, false);
});

test("«Βήμα-βήμα» runs one step and answers the new plan", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const state = onlineAccount();
  const plan = planOf(await setSiteOffline(SLUG, { offline: true }, offlineDeps(state).deps));
  const next = planOf(
    await setSiteOffline(SLUG, { offline: true, confirm: true, planHash: plan.planHash, typedConfirmation: SLUG, stepByStep: true }, offlineDeps(state).deps),
  );
  assert.deepEqual(state.variables, { RESTORIA_OFFLINE: "true" });
  assert.equal(state.workersDev, true);
  assert.equal(next.steps[0].state, "exists");
  assert.equal(next.steps[1].state, "will_create");
});

test("back online: builds deploy again, workers.dev on, the domain attached again, the site marked online", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { offline: true, detachedDomains: [DOMAIN] });
  const state: FakeAccount = { workersDev: false, domains: [], zones: [DOMAIN], variables: { RESTORIA_OFFLINE: "true" } };
  const plan = planOf(await setSiteOffline(SLUG, { offline: false }, offlineDeps(state).deps));
  assert.deepEqual(
    plan.steps.map((step) => [step.id, step.state]),
    [
      ["N1", "will_create"],
      ["N2", "will_create"],
      ["N3-1", "will_create"],
      ["N4", "will_create"],
    ],
  );
  assert.deepEqual(plan.warnings, [ONLINE_WARNING]);
  assert.ok(plan.steps.every((step) => step.destructive !== true));

  const run = offlineDeps(state);
  await setSiteOffline(SLUG, { offline: false, confirm: true, planHash: plan.planHash }, run.deps);
  assert.deepEqual(state.variables, { RESTORIA_OFFLINE: "false" });
  assert.equal(state.workersDev, true);
  assert.deepEqual(
    state.domains.map((domain) => domain.hostname),
    [DOMAIN],
  );
  const put = run.calls.find((call) => call.method === "PUT");
  assert.deepEqual(put?.body, { hostname: DOMAIN, service: WORKER, environment: "production", zone_id: ZONE });
  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.offline, false);
  assert.deepEqual(deploy?.detachedDomains, []);
});

test("back online with its own domain: workers.dev stays off (plan 62), the domain comes back", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { offline: true, detachedDomains: [DOMAIN], domain: DOMAIN });
  const state: FakeAccount = { workersDev: false, domains: [], zones: [DOMAIN], variables: { RESTORIA_OFFLINE: "true" } };
  const plan = planOf(await setSiteOffline(SLUG, { offline: false }, offlineDeps(state).deps));
  const workersDev = plan.steps.find((step) => step.id === "N2");
  assert.equal(workersDev?.state, "skipped");
  assert.ok(workersDev?.detail?.includes(DOMAIN));

  await setSiteOffline(SLUG, { offline: false, confirm: true, planHash: plan.planHash }, offlineDeps(state).deps);
  assert.equal(state.workersDev, false, "never switched on");
  assert.deepEqual(
    state.domains.map((domain) => domain.hostname),
    [DOMAIN],
  );
});

test("back online after a push made while offline: the plan ends with a new build, so that push goes live", async (t) => {
  const workspace = operationsWorkspace(t);
  // «Επεξεργασία ιδιοκτήτη…» pushed SHA_NEW while offline; its build skipped the deploy.
  provisionedSite(workspace, { offline: true, github: { lastPublishedSha: SHA_NEW } });
  const state: FakeAccount = {
    workersDev: false,
    domains: [],
    zones: [],
    variables: { RESTORIA_OFFLINE: "true" },
    builds: [{ status: "stopped", outcome: "success", commit: SHA_NEW }],
  };
  const plan = planOf(await setSiteOffline(SLUG, { offline: false }, offlineDeps(state).deps));
  const build = plan.steps.at(-1);
  assert.deepEqual([build?.id, build?.title, build?.state], ["N5", OFFLINE_PUSH_BUILD_TITLE, "will_create"]);

  const run = offlineDeps(state);
  await setSiteOffline(SLUG, { offline: false, confirm: true, planHash: plan.planHash }, run.deps);
  const writes = run.calls.filter((call) => call.method !== "GET").map((call) => call.path);
  const buildsPath = `/accounts/${ACCOUNT}/builds/triggers/${TRIGGER}/builds`;
  const variablesPath = `/accounts/${ACCOUNT}/builds/triggers/${TRIGGER}/environment_variables`;
  assert.equal(writes.at(-1), buildsPath);
  assert.ok(writes.indexOf(variablesPath) < writes.indexOf(buildsPath), "the build starts after builds deploy again");
});

test("a remembered domain whose zone left the account is left for «Σύνδεση τομέα…» and stays remembered", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { offline: true, detachedDomains: [`www.${DOMAIN}`] });
  const state: FakeAccount = { workersDev: false, domains: [], zones: [], variables: {} };
  const plan = planOf(await setSiteOffline(SLUG, { offline: false }, offlineDeps(state).deps));
  const reattach = plan.steps.find((step) => step.id === "N3-1");
  assert.equal(reattach?.state, "needs_you");
  assert.match(reattach?.manual?.instructions ?? "", /«Σύνδεση τομέα…»/);
  await setSiteOffline(SLUG, { offline: false, confirm: true, planHash: plan.planHash }, offlineDeps(state).deps);
  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.offline, false);
  assert.deepEqual(deploy?.detachedDomains, [`www.${DOMAIN}`]);
});

/** The attached site's own trigger, with `deployCommand` (dr-deigmatias's is a plain `npx wrangler deploy`). */
function triggerRoute(deployCommand: string): FakeRoute {
  return ["GET", /\/builds\/workers\/[^/]+\/triggers$/, () => [{ trigger_uuid: TRIGGER, deploy_command: deployCommand, branch_includes: ["main"], branch_excludes: [] }]];
}

test("an attached site whose own trigger ignores RESTORIA_OFFLINE is refused offline, and its trigger is never changed", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { mode: "attached" });
  const state = onlineAccount();
  const plain = fakeFetch([triggerRoute("npx wrangler deploy"), ...account(state)]);
  await assert.rejects(
    setSiteOffline(SLUG, { offline: true }, deps(plain.fetch, fakeGit().run)),
    (err: unknown) => err instanceof SiteError && err.details.reason === "trigger_not_gated" && err.message === TRIGGER_NOT_GATED_SENTENCE,
  );
  assert.ok(plain.calls.every((call) => call.method === "GET"), "nothing changed, the trigger included");
  assert.equal(readSiteDeploy(SLUG)?.offline, false);
  assert.match(TRIGGER_NOT_GATED_SENTENCE, /RESTORIA_OFFLINE/);

  // Once the operator gave the trigger the gate, the plan is the usual one.
  const gated = fakeFetch([triggerRoute('[ "$RESTORIA_OFFLINE" = "true" ] || npx wrangler deploy'), ...account(state)]);
  assert.equal(planOf(await setSiteOffline(SLUG, { offline: true }, deps(gated.fetch, fakeGit().run))).steps[0].id, "O1");
});

test("going back online is never refused for the trigger, and Restoria's own sites are not asked about it", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = offlineDeps(onlineAccount());
  await setSiteOffline(SLUG, { offline: true }, fake.deps);
  assert.ok(!fake.calls.some((call) => call.path.endsWith("/triggers")), "an operator site's trigger is Restoria's");

  updateSiteDeploy(SLUG, { mode: "attached", offline: true });
  const back = offlineDeps({ workersDev: false, domains: [], zones: [], variables: { RESTORIA_OFFLINE: "true" } });
  assert.equal(planOf(await setSiteOffline(SLUG, { offline: false }, back.deps)).steps[0].id, "N1");
});

test("a site without a build trigger is not set up; parseOfflineRequest needs the offline field", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  updateSiteDeploy(SLUG, { cloudflare: { buildTriggerId: null } });
  await assert.rejects(
    () => setSiteOffline(SLUG, { offline: true }, offlineDeps(onlineAccount()).deps),
    (err: unknown) => err instanceof SiteError && err.code === "not_provisioned",
  );
  assert.deepEqual(parseOfflineRequest({ offline: true, typedConfirmation: SLUG }).offline, true);
  assert.throws(() => parseOfflineRequest({}), (err: unknown) => err instanceof SiteError && err.details.field === "offline");
});
