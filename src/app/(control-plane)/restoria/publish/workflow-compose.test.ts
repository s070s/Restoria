/**
 * A composed workflow (RS-AUTO-04-d, 13-a, 15-a): its parts' steps in order under their prefixes, each part reads its
 * own paste under its own step id, and a run stopped at a failed step resumes there without redoing the earlier ones.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { SiteError } from "../lib/site-error";
import { composeDefinition } from "../lib/workflow-compose";
import type { WorkflowDefinition } from "../lib/workflow-model";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { deps, fakeFetch, fakeGit, operationsWorkspace } from "./operations-fixture";
import { composeImplementation } from "./workflow-compose-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv, type WorkflowImplementation } from "./workflow-runner";

const PART_A: WorkflowDefinition = {
  id: "part-a",
  title: "Μέρος Α",
  description: "Δύο βήματα.",
  scope: "business",
  steps: [
    { id: "one", title: "Πρώτο", kind: "api" },
    { id: "two", title: "Δεύτερο", kind: "api" },
  ],
};
const PART_B: WorkflowDefinition = {
  id: "part-b",
  title: "Μέρος Β",
  description: "Ένα βήμα ανθρώπου και ένα που το χρησιμοποιεί.",
  scope: "business",
  steps: [
    { id: "one", title: "Αριθμός", kind: "human", human: { instructions: "Γράψτε έναν αριθμό.", copyValues: [], paste: { label: "Αριθμός", secret: false, pattern: "^[0-9]+$" } } },
    { id: "use", title: "Χρήση", kind: "api" },
  ],
};

function setup(t: TestContext) {
  operationsWorkspace(t);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const calls: string[] = [];
  let failUse = true;
  const partA: WorkflowImplementation = {
    definition: PART_A,
    handlers: {
      one: { plan: async () => ({ state: "will_create" }), run: async () => (calls.push("a-one"), {}) },
      two: { plan: async () => ({ state: "will_create" }), run: async () => (calls.push("a-two"), {}) },
    },
  };
  const partB: WorkflowImplementation = {
    definition: PART_B,
    handlers: {
      use: {
        plan: async () => ({ state: "will_create" }),
        run: async (ctx) => {
          calls.push(`b-use:${ctx.inputs.one ?? "none"}`);
          if (failUse) {
            failUse = false;
            throw new Error("η πρώτη φορά αποτυγχάνει");
          }
          return { detail: `αριθμός ${ctx.inputs.one}` };
        },
      },
    },
  };
  const definition = composeDefinition(
    { id: "toy", title: "Δοκιμή", description: "Δύο μέρη και ένα βήμα στο τέλος.", scope: "business" },
    [{ prefix: "a", definition: PART_A }, { prefix: "b", definition: PART_B }, { step: { id: "end", title: "Τέλος", kind: "check" } }],
  );
  const impl = composeImplementation(definition, [
    { prefix: "a", impl: partA },
    { prefix: "b", impl: partB },
    { stepId: "end", handler: { plan: async () => ({ state: "will_create" }), check: async () => ({ ok: true, detail: "εντάξει" }) } },
  ]);
  const env: WorkflowEnv = { db, deps: deps(fakeFetch([]).fetch, fakeGit().run), accountKey: "business" };
  return { impl, env, calls };
}

test("the parts' steps come in order under their prefixes, the extra step as it is", (t) => {
  const { impl } = setup(t);
  assert.deepEqual(impl.definition.steps.map((step) => step.id), ["a-one", "a-two", "b-one", "b-use", "end"]);
  assert.equal(impl.definition.steps[2].kind, "human");
});

test("a part's api step with no handler is refused when the workflow is composed", () => {
  const definition = composeDefinition({ id: "broken", title: "Χαλασμένο", description: "Λείπει δουλειά.", scope: "business" }, [{ prefix: "a", definition: PART_A }]);
  assert.throws(() => composeImplementation(definition, [{ stepId: "a-one", handler: { plan: async () => ({ state: "will_create" }) } }]), /no handler for a-two/);
});

test("a run stopped at a failed step resumes there: earlier steps are not done again, the paste is read under its own id", async (t) => {
  const { impl, env, calls } = setup(t);
  const plan = await planWorkflow(impl, env);
  const started = await runWorkflow(impl, env, { planHash: plan.planHash });
  assert.equal(started.steps[2].state, "waiting_for_you");
  await assert.rejects(submitHumanStep(impl, env, started.runId, "b-one", "42"), { code: "io_error" });
  const failed = latestWorkflowRun(env.db, "toy", "business");
  assert.equal(failed?.steps[3].state, "failed");
  const resumed = await runWorkflow(impl, env, { fromStepId: "b-use" });
  assert.equal(resumed.state, "done");
  assert.deepEqual(calls, ["a-one", "a-two", "b-use:42", "b-use:42"]);
  assert.equal(resumed.steps[3].detail, "αριθμός 42");
});

test("a part's plan that cannot be read yet stops the plan, unless the workflow defers it to the step's turn", async (t) => {
  const { env } = setup(t);
  const failing: WorkflowImplementation = {
    definition: PART_A,
    handlers: {
      one: { plan: async () => ({ state: "will_create" }), run: async () => ({}) },
      two: {
        plan: async () => {
          throw new SiteError("invalid_request", 400, "Δεν υπάρχει ακόμη τομέας.");
        },
        run: async () => ({}),
      },
    },
  };
  const definition = composeDefinition({ id: "later", title: "Αργότερα", description: "Ένα μέρος που περιμένει.", scope: "business" }, [{ prefix: "a", definition: PART_A }]);
  await assert.rejects(planWorkflow(composeImplementation(definition, [{ prefix: "a", impl: failing }]), env), /Δεν υπάρχει ακόμη τομέας/);
  const plan = await planWorkflow(composeImplementation(definition, [{ prefix: "a", impl: failing }], { deferPlanErrors: true }), env);
  assert.deepEqual(
    plan.steps.map((step) => [step.id, step.state, step.detail ?? null]),
    [
      ["a-one", "will_create", null],
      ["a-two", "will_create", "Ελέγχεται όταν έρθει η σειρά του: Δεν υπάρχει ακόμη τομέας."],
    ],
  );
});
