import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { GET as listRoute } from "../api/workflows/route";
import { GET as stateRoute, POST as actionRoute } from "../api/workflows/[id]/route";
import { setDatabaseOpenerForTests } from "../lib/db";
import { WORKFLOWS } from "../lib/workflow-catalogue";
import { DESTRUCTIVE_CONFIRM_WORD, type WorkflowDefinition } from "../lib/workflow-model";
import { setWorkflowImplementationsForTests } from "./workflow-registry";
import type { WorkflowImplementation, WorkflowStepHandler } from "./workflow-runner";

/* `GET /restoria/api/workflows` and `GET|POST /restoria/api/workflows/<id>` over a fake workflow: no outside call, a temp audit folder. */

const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };
const BASE = "http://127.0.0.1:3200/restoria/api/workflows";
const params = { params: Promise.resolve({ id: "fake-flow" }) };
const KEY = "tok_routeTestKey0123456789";

const DEFINITION: WorkflowDefinition = {
  id: "fake-flow",
  title: "Δοκιμαστική ροή",
  description: "Μια ροή για τις δοκιμές.",
  scope: "business",
  steps: [
    { id: "make", title: "Δημιουργία", kind: "api" },
    {
      id: "paste",
      title: "Επικόλληση κλειδιού",
      kind: "human",
      human: { instructions: "Επικολλήστε το κλειδί.", copyValues: [], paste: { label: "Κλειδί", secret: true, pattern: "^tok_[A-Za-z0-9]{12,}$" } },
    },
  ],
};

const MAKE: WorkflowStepHandler = { plan: async () => ({ state: "will_create" }), run: async () => ({ detail: "Έτοιμο" }) };
const FAKE: WorkflowImplementation = { definition: DEFINITION, handlers: { make: MAKE, paste: { plan: async () => ({ state: "needs_you" }) } } };

function workspace(t: TestContext): void {
  const dir = mkdtempSync(join(tmpdir(), "restoria-workflow-route-"));
  const previous = process.env.RESTORIA_AUDIT_DIR;
  process.env.RESTORIA_AUDIT_DIR = dir;
  setDatabaseOpenerForTests(null);
  setWorkflowImplementationsForTests([FAKE]);
  t.after(() => {
    setWorkflowImplementationsForTests(null);
    setDatabaseOpenerForTests(null);
    if (previous === undefined) delete process.env.RESTORIA_AUDIT_DIR;
    else process.env.RESTORIA_AUDIT_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  });
}

function post(body: unknown, headers: Record<string, string> = LOCAL): Promise<Response> {
  return actionRoute(new Request(`${BASE}/fake-flow`, { method: "POST", headers, body: JSON.stringify(body) }), params as never);
}

async function planHashOf(): Promise<string> {
  const answer = (await (await post({ action: "plan", accountKey: "business" })).json()) as { plan: { planHash: string } };
  return answer.plan.planHash;
}

test("a request from a non-loopback host is refused, read or write", async (t) => {
  workspace(t);
  const host = { ...LOCAL, Host: "editor.example.com", Origin: "http://editor.example.com" };
  assert.equal((await post({ action: "plan", accountKey: "business" }, host)).status, 403);
  assert.equal((await stateRoute(new Request(`${BASE}/fake-flow?accountKey=business`, { headers: { Host: "editor.example.com" } }), params as never)).status, 403);
  assert.equal((await listRoute(new Request(BASE, { headers: { Host: "editor.example.com" } }))).status, 403);
});

test("a write from another origin is refused and nothing runs", async (t) => {
  workspace(t);
  const response = await post({ action: "plan", accountKey: "business" }, { ...LOCAL, Origin: "http://evil.example" });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "forbidden_origin" });
});

test("plan answers the steps and a hash; confirming a stale hash is plan_changed, the right one runs to the human step", async (t) => {
  workspace(t);
  const planned = (await (await post({ action: "plan", accountKey: "business" })).json()) as { kind: string; plan: { steps: { id: string; state: string }[]; planHash: string } };
  assert.equal(planned.kind, "plan");
  assert.deepEqual(planned.plan.steps.map((step) => [step.id, step.state]), [["make", "will_create"], ["paste", "needs_you"]]);

  const stale = await post({ action: "confirm", accountKey: "business", planHash: "a".repeat(64) });
  assert.equal(stale.status, 409);
  assert.equal(((await stale.json()) as { error: string }).error, "plan_changed");

  const confirmed = (await (await post({ action: "confirm", accountKey: "business", planHash: planned.plan.planHash })).json()) as { state: string; steps: { state: string }[] };
  assert.equal(confirmed.state, "waiting_for_you");
  assert.deepEqual(confirmed.steps.map((step) => step.state), ["done", "waiting_for_you"]);
});

test("submit without a value for a paste step, or with a wrong one, is invalid_request naming value; a good one finishes the run", async (t) => {
  workspace(t);
  await post({ action: "confirm", accountKey: "business", planHash: await planHashOf() });

  const missing = await post({ action: "submit", accountKey: "business", stepId: "paste" });
  assert.equal(missing.status, 400);
  const refused = (await missing.json()) as { error: string; field: string };
  assert.deepEqual([refused.error, refused.field], ["invalid_request", "value"]);
  const wrong = await post({ action: "submit", accountKey: "business", stepId: "paste", value: "no" });
  assert.equal(((await wrong.json()) as { field: string }).field, "value");
  const notAString = await post({ action: "submit", accountKey: "business", stepId: "paste", value: 5 });
  assert.equal(((await notAString.json()) as { field: string }).field, "value");

  const done = await post({ action: "submit", accountKey: "business", stepId: "paste", value: KEY });
  assert.equal(done.status, 200);
  const text = JSON.stringify(await done.json());
  assert.match(text, /"state":"done"/);
  assert.ok(!text.includes(KEY), "the pasted key is never answered back");
});

test("an unknown action, a bad account key and an unknown workflow are refused", async (t) => {
  workspace(t);
  const action = await post({ action: "explode", accountKey: "business" });
  assert.equal(action.status, 400);
  const answer = (await action.json()) as { error: string; field: string };
  assert.deepEqual([answer.error, answer.field], ["invalid_request", "action"]);
  assert.equal(((await (await post({ action: "plan", accountKey: "../etc" })).json()) as { field: string }).field, "accountKey");
  const unknown = await actionRoute(new Request(`${BASE}/nope`, { method: "POST", headers: LOCAL, body: JSON.stringify({ action: "plan", accountKey: "business" }) }), { params: Promise.resolve({ id: "nope" }) } as never);
  assert.equal(unknown.status, 404);
  // A confirm without a plan hash, and park or submit before any run.
  assert.equal(((await (await post({ action: "confirm", accountKey: "business" })).json()) as { field: string }).field, "planHash");
  assert.equal((await post({ action: "park", accountKey: "client:9" })).status, 400);
});

test("GET answers the run state for an account, and park and unpark change the list's state", async (t) => {
  workspace(t);
  const stateOf = async (): Promise<{ run: { state: string; parked: boolean } | null }> =>
    (await (await stateRoute(new Request(`${BASE}/fake-flow?accountKey=business`, { headers: { Host: LOCAL.Host } }), params as never)).json()) as { run: { state: string; parked: boolean } | null };
  assert.equal((await stateOf()).run, null);
  await post({ action: "confirm", accountKey: "business", planHash: await planHashOf() });
  assert.equal((await stateOf()).run?.state, "waiting_for_you");
  assert.deepEqual(await (await post({ action: "park", accountKey: "business" })).json(), { ok: true, kind: "parked", parked: true });
  assert.equal((await stateOf()).run?.state, "parked");
  await post({ action: "unpark", accountKey: "business" });
  assert.equal((await stateOf()).run?.state, "waiting_for_you");
  const bad = await stateRoute(new Request(`${BASE}/fake-flow`, { headers: { Host: LOCAL.Host } }), params as never);
  assert.equal(bad.status, 400);
});

test("the list answers the catalogue, each workflow with its runs", async (t) => {
  workspace(t);
  const response = await listRoute(new Request(BASE, { headers: { Host: LOCAL.Host } }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, workflows: WORKFLOWS.map((definition) => ({ definition, runs: [] })) });
});

test("confirming a plan with a destructive step needs confirmWord «ΔΙΑΓΡΑΦΗ»; missing or wrong is invalid_request naming confirmWord", async (t) => {
  workspace(t);
  const destructive: WorkflowImplementation = {
    ...FAKE,
    definition: { ...DEFINITION, steps: DEFINITION.steps.map((step) => (step.id === "make" ? { ...step, destructive: true } : step)) },
  };
  setWorkflowImplementationsForTests([destructive]);
  const planHash = await planHashOf();
  for (const extra of [{}, { confirmWord: "διαγραφη" }]) {
    const refused = await post({ action: "confirm", accountKey: "business", planHash, ...extra });
    assert.equal(refused.status, 400);
    const body = (await refused.json()) as { error: string };
    assert.equal(body.error, "invalid_request");
    assert.match(JSON.stringify(body), /confirmWord/);
  }
  const accepted = (await (await post({ action: "confirm", accountKey: "business", planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD })).json()) as { state: string };
  assert.equal(accepted.state, "waiting_for_you");
});

test("a workflow refuses an account key of another scope, before anything is read", async (t) => {
  workspace(t);
  for (const accountKey of ["site:dr-a", "client:c1"]) {
    const response = await post({ action: "plan", accountKey });
    assert.equal(response.status, 400);
    const refused = (await response.json()) as { error: string; field: string };
    assert.deepEqual([refused.error, refused.field], ["invalid_request", "accountKey"]);
  }
});
