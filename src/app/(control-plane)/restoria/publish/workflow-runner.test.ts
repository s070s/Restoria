import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { SiteError } from "../lib/site-error";
import { DESTRUCTIVE_CONFIRM_WORD, type WorkflowDefinition } from "../lib/workflow-model";
import { latestWorkflowRun, runById } from "../lib/workflow-runs";
import type { OperationDeps } from "./operation-base";
import {
  MAX_WAIT_SECONDS,
  parkWorkflowRun,
  planWorkflow,
  runWorkflow,
  submitHumanStep,
  type WorkflowEnv,
  type WorkflowImplementation,
  type WorkflowPlanState,
  type WorkflowStepHandler,
} from "./workflow-runner";

const ACCOUNT = "business";
const SECRET = "tok_workflowRunnerSecret0123456789";
const DEPS: OperationDeps = {
  fetch: async () => {
    throw new Error("no outside call in these tests");
  },
  run: async () => {
    throw new Error("no command in these tests");
  },
  now: () => new Date("2026-12-09T10:00:00.000Z"),
};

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
      human: { instructions: "Ανοίξτε τη σελίδα και επικολλήστε το κλειδί.", copyValues: [], paste: { label: "Κλειδί", secret: true, pattern: "^tok_[A-Za-z0-9]{12,}$" } },
    },
    { id: "use", title: "Χρήση", kind: "api" },
  ],
};

interface Fixture {
  readonly db: DatabaseSync;
  readonly env: WorkflowEnv;
  readonly auditText: () => string;
  readonly sleeps: number[];
  readonly secrets: [string, string][];
}

function fixture(t: TestContext): Fixture {
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const dir = mkdtempSync(join(tmpdir(), "restoria-workflow-"));
  const previous = process.env.RESTORIA_AUDIT_DIR;
  process.env.RESTORIA_AUDIT_DIR = dir;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_AUDIT_DIR;
    else process.env.RESTORIA_AUDIT_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  const sleeps: number[] = [];
  const secrets: [string, string][] = [];
  const env: WorkflowEnv = {
    db,
    deps: DEPS,
    accountKey: ACCOUNT,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    onSecret: (stepId, value) => secrets.push([stepId, value]),
  };
  const auditText = (): string => {
    try {
      return readFileSync(join(dir, "_workspace.jsonl"), "utf8");
    } catch {
      return "";
    }
  };
  return { db, env, auditText, sleeps, secrets };
}

function implementation(handlers: Record<string, Partial<WorkflowStepHandler>>, plans: Record<string, WorkflowPlanState> = {}): WorkflowImplementation {
  const full: Record<string, WorkflowStepHandler> = {};
  for (const step of DEFINITION.steps) {
    const given = handlers[step.id] ?? {};
    const run = step.kind === "api" ? { run: async () => ({}) } : {};
    full[step.id] = { plan: async () => ({ state: plans[step.id] ?? (step.kind === "human" ? "needs_you" : "will_create") }), ...run, ...given };
  }
  return { definition: DEFINITION, handlers: full };
}

async function refusal(work: Promise<unknown>): Promise<SiteError> {
  try {
    await work;
  } catch (err) {
    assert.ok(err instanceof SiteError, String(err));
    return err;
  }
  assert.fail("expected a refusal");
}

const slowDown = (seconds: number | undefined): SiteError =>
  new SiteError("provider_error", 502, "Το Cloudflare απάντησε με σφάλμα.", { status: 429, ...(seconds === undefined ? {} : { retryAfterSeconds: seconds }) });

test("a second run on the same account is busy while the first works; another account is not", async (t) => {
  const { env } = fixture(t);
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const impl = implementation({ make: { run: async () => (await gate, {}) } });
  const { planHash } = await planWorkflow(impl, env);
  const first = runWorkflow(impl, env, { planHash });
  const second = await refusal(runWorkflow(impl, env, { planHash }));
  assert.equal(second.code, "busy");
  release();
  const outcome = await first;
  assert.equal(outcome.state, "waiting_for_you");
  // The lock is gone once the run stopped.
  const again = await planWorkflow(impl, env);
  assert.equal((await runWorkflow(impl, env, { planHash: again.planHash })).runId > outcome.runId, true);
});

test("a stale plan hash is refused as plan_changed and nothing runs", async (t) => {
  const { env, db } = fixture(t);
  let ran = 0;
  const impl = implementation({ make: { run: async () => (ran++, {}) } });
  const error = await refusal(runWorkflow(impl, env, { planHash: "0".repeat(64) }));
  assert.equal(error.code, "plan_changed");
  assert.equal(ran, 0);
  assert.equal(latestWorkflowRun(db, "fake-flow", ACCOUNT), null);
});

test("steps the plan found existing are skipped, not run", async (t) => {
  const { env } = fixture(t);
  let ran = 0;
  const impl = implementation({ make: { run: async () => (ran++, {}) } }, { make: "exists" });
  const { planHash } = await planWorkflow(impl, env);
  const outcome = await runWorkflow(impl, env, { planHash });
  assert.equal(ran, 0);
  assert.deepEqual(outcome.steps.map((step) => step.state), ["skipped", "waiting_for_you", "pending"]);
});

test("a 429 with retry-after 3 waits 3 seconds, shows the wait as the step's detail, retries once and goes on", async (t) => {
  const { env, db, sleeps } = fixture(t);
  let calls = 0;
  const detailsWhileWaiting: (string | undefined)[] = [];
  const impl = implementation({
    make: {
      run: async () => {
        calls++;
        if (calls === 1) throw slowDown(3);
        return { detail: "Έτοιμο" };
      },
    },
  });
  const waiting: WorkflowEnv = {
    ...env,
    sleep: async (ms) => {
      sleeps.push(ms);
      detailsWhileWaiting.push(latestWorkflowRun(db, "fake-flow", ACCOUNT)?.steps[0].detail);
    },
  };
  const { planHash } = await planWorkflow(impl, waiting);
  const outcome = await runWorkflow(impl, waiting, { planHash });
  assert.equal(calls, 2);
  assert.deepEqual(sleeps, [3000]);
  assert.deepEqual(detailsWhileWaiting, ["Αναμονή 3 δευτερόλεπτα…"]);
  assert.equal(outcome.steps[0].state, "done");
  assert.equal(outcome.steps[0].detail, "Έτοιμο");
});

test("a 429 above the bound stops the step with a sentence and waits for nothing", async (t) => {
  const { env, sleeps } = fixture(t);
  const impl = implementation({ make: { run: async () => Promise.reject(slowDown(MAX_WAIT_SECONDS + 1)) } });
  const { planHash } = await planWorkflow(impl, env);
  const error = await refusal(runWorkflow(impl, env, { planHash }));
  assert.equal(error.code, "provider_error");
  assert.match(error.message, /121 δευτερόλεπτα/);
  assert.deepEqual(sleeps, []);
  assert.equal(latestWorkflowRun(env.db, "fake-flow", ACCOUNT)?.steps[0].state, "failed");
});

test("a 429 with no readable retry-after is a plain failure, and a second 429 after the wait fails too", async (t) => {
  const { env, sleeps } = fixture(t);
  const impl = implementation({ make: { run: async () => Promise.reject(slowDown(undefined)) } });
  const { planHash } = await planWorkflow(impl, env);
  await refusal(runWorkflow(impl, env, { planHash }));
  assert.deepEqual(sleeps, []);
  const twice = implementation({ make: { run: async () => Promise.reject(slowDown(2)) } });
  const again = await planWorkflow(twice, env);
  await refusal(runWorkflow(twice, env, { planHash: again.planHash }));
  assert.deepEqual(sleeps, [2000]);
});

test("a failure keeps the finished steps, shows them in the error, and a retry starts at the failed step", async (t) => {
  const { env, db } = fixture(t);
  const counts = { make: 0, use: 0 };
  let useFails = true;
  const impl = implementation(
    {
      make: { run: async () => (counts.make++, {}) },
      use: {
        run: async () => {
          counts.use++;
          if (useFails) throw new Error("boom");
          return { detail: "Έγινε" };
        },
      },
    },
    { paste: "skipped" },
  );
  const { planHash } = await planWorkflow(impl, env);
  const error = await refusal(runWorkflow(impl, env, { planHash }));
  assert.equal(error.code, "io_error");
  const reported = (error.details.steps as { id: string; state: string }[]).map((step) => [step.id, step.state]);
  assert.deepEqual(reported, [["make", "done"], ["paste", "skipped"], ["use", "failed"]]);
  assert.deepEqual(latestWorkflowRun(db, "fake-flow", ACCOUNT)?.steps.map((step) => step.state), ["done", "skipped", "failed"]);

  useFails = false;
  const outcome = await runWorkflow(impl, env, { fromStepId: "use" });
  assert.deepEqual(counts, { make: 1, use: 2 });
  assert.equal(outcome.state, "done");
  assert.equal(runById(db, outcome.runId)?.steps[2].detail, "Έγινε");
});

test("a human step stops the run; submitHumanStep refuses a wrong paste, then checks, completes and continues", async (t) => {
  const { env, db, secrets, auditText } = fixture(t);
  const seen: (string | undefined)[] = [];
  let useRan = 0;
  const impl = implementation({
    make: { run: async () => ({ detail: "Έτοιμο", outputs: { accountId: "abc123" } }) },
    paste: {
      check: async (_ctx, pasted) => {
        seen.push(pasted);
        return { ok: true, detail: `Το κλειδί ${pasted} δουλεύει.` };
      },
    },
    use: {
      run: async (ctx) => {
        useRan++;
        assert.equal(ctx.inputs.accountId, "abc123");
        return { detail: `Χρησιμοποιήθηκε το ${SECRET}` };
      },
    },
  });
  const { planHash } = await planWorkflow(impl, env);
  const paused = await runWorkflow(impl, env, { planHash });
  assert.equal(paused.state, "waiting_for_you");
  assert.equal(useRan, 0);

  assert.equal((await refusal(submitHumanStep(impl, env, paused.runId, "paste"))).details.field, "value");
  assert.equal((await refusal(submitHumanStep(impl, env, paused.runId, "paste", "not a key"))).details.field, "value");
  assert.equal((await refusal(submitHumanStep(impl, env, paused.runId, "make", SECRET))).details.field, "stepId");
  assert.equal((await refusal(submitHumanStep(impl, env, paused.runId + 9, "paste", SECRET))).details.field, "runId");
  assert.equal(useRan, 0);

  const finished = await submitHumanStep(impl, env, paused.runId, "paste", SECRET);
  assert.equal(finished.state, "done");
  assert.equal(useRan, 1);
  assert.deepEqual(seen, [SECRET]);
  assert.deepEqual(secrets, [["paste", SECRET]]);

  // The pasted key is in neither the audit lines nor the saved run, though handlers wrote it in their details.
  const saved = JSON.stringify(runById(db, paused.runId));
  assert.ok(!saved.includes(SECRET), saved);
  assert.ok(!auditText().includes(SECRET), auditText());
  assert.ok(auditText().includes("step done"));
  assert.match(saved, /\*\*\*/);
});

test("a check that does not agree keeps the human step waiting with its sentence", async (t) => {
  const { env, db } = fixture(t);
  const impl = implementation({ paste: { check: async () => ({ ok: false, detail: "Το κλειδί δεν έχει την άδεια." }) } });
  const { planHash } = await planWorkflow(impl, env);
  const paused = await runWorkflow(impl, env, { planHash });
  const answer = await submitHumanStep(impl, env, paused.runId, "paste", SECRET);
  assert.equal(answer.state, "waiting_for_you");
  assert.equal(runById(db, paused.runId)?.steps[1].detail, "Το κλειδί δεν έχει την άδεια.");
  assert.equal(runById(db, paused.runId)?.steps[2].state, "pending");
});

test("a parked run is not retried until it is taken out of parking", async (t) => {
  const { env, db } = fixture(t);
  const impl = implementation({ make: { run: async () => Promise.reject(new Error("boom")) } });
  const { planHash } = await planWorkflow(impl, env);
  await refusal(runWorkflow(impl, env, { planHash }));
  const run = latestWorkflowRun(db, "fake-flow", ACCOUNT);
  assert.ok(run);
  parkWorkflowRun(env, run.id, true);
  assert.equal(runById(db, run.id)?.parked, true);
  assert.equal((await refusal(runWorkflow(impl, env, { fromStepId: "make" }))).details.field, "action");
  parkWorkflowRun(env, run.id, false);
  assert.equal(runById(db, run.id)?.parked, false);
  assert.throws(() => parkWorkflowRun(env, run.id + 5, true), (err) => err instanceof SiteError && err.code === "invalid_request");
});

test("a plan with a destructive step needs the typed word: missing or wrong is invalid_request naming confirmWord and nothing runs", async (t) => {
  const { env, db } = fixture(t);
  let ran = 0;
  const base = implementation({ make: { run: async () => (ran++, {}) } });
  const impl: WorkflowImplementation = {
    ...base,
    definition: { ...DEFINITION, steps: DEFINITION.steps.map((step) => (step.id === "make" ? { ...step, destructive: true } : step)) },
  };
  const { planHash } = await planWorkflow(impl, env);
  for (const confirmWord of [undefined, "διαγραφη", "ΔΙΑΓΡΑΦΗ "]) {
    const error = await refusal(runWorkflow(impl, env, { planHash, confirmWord }));
    assert.equal(error.code, "invalid_request");
    assert.equal(error.details.field, "confirmWord");
  }
  assert.equal(ran, 0);
  assert.equal(latestWorkflowRun(db, "fake-flow", ACCOUNT), null);
  const outcome = await runWorkflow(impl, env, { planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD });
  assert.equal(ran, 1);
  assert.equal(outcome.state, "waiting_for_you");
});

test("a plan with no destructive step needs no typed word", async (t) => {
  const { env } = fixture(t);
  const impl = implementation({});
  const { planHash } = await planWorkflow(impl, env);
  assert.equal((await runWorkflow(impl, env, { planHash })).state, "waiting_for_you");
});

test("after a human step with no paste the run follows the confirmed plan: a skipped step stays skipped, one that needs a person waits and a retry runs it", async (t) => {
  const { env, db } = fixture(t);
  let useRan = 0;
  const later: { state: WorkflowPlanState } = { state: "exists" };
  const handlers = implementation({
    paste: { check: async () => ({ ok: true, detail: "" }) },
    use: {
      plan: async () => later,
      run: async () => {
        useRan++;
        return {};
      },
    },
  }).handlers;
  const noPaste: WorkflowDefinition = {
    ...DEFINITION,
    steps: DEFINITION.steps.map((step) => (step.human ? { ...step, human: { instructions: step.human.instructions, copyValues: [] } } : step)),
  };
  const impl: WorkflowImplementation = { definition: noPaste, handlers };
  const paused = await runWorkflow(impl, env, { planHash: (await planWorkflow(impl, env)).planHash });
  assert.equal(runById(db, paused.runId)?.steps[2].state, "skipped", "skipped from the start, as the Owner saw it");
  later.state = "will_create"; // a read now would differ: the run does not read the plan again
  assert.equal((await submitHumanStep(impl, env, paused.runId, "paste")).state, "done");
  assert.equal(useRan, 0);

  later.state = "needs_you";
  const again = await runWorkflow(impl, env, { planHash: (await planWorkflow(impl, env)).planHash });
  later.state = "will_create";
  assert.equal((await submitHumanStep(impl, env, again.runId, "paste")).state, "waiting_for_you");
  assert.equal(runById(db, again.runId)?.steps[2].state, "waiting_for_you");
  assert.equal(useRan, 0);
  assert.equal((await runWorkflow(impl, env, { fromStepId: "use" })).state, "done");
  assert.equal(useRan, 1);
});

test("a paste makes the steps the plan skipped read their plan again at their turn: still nothing to do is skipped, else they run", async (t) => {
  const { env, db } = fixture(t);
  let useRan = 0;
  const later: { state: WorkflowPlanState } = { state: "exists" };
  // «use» has no run of its own here beyond counting: a step whose plan is skipped again must not run.
  const impl = implementation(
    {
      paste: { check: async () => ({ ok: true, detail: "" }) },
      use: {
        plan: async () => later,
        run: async () => {
          useRan++;
          return {};
        },
      },
    },
  );
  const first = await runWorkflow(impl, env, { planHash: (await planWorkflow(impl, env)).planHash });
  assert.equal(runById(db, first.runId)?.steps[2].state, "skipped");
  assert.equal((await submitHumanStep(impl, env, first.runId, "paste", SECRET)).state, "done");
  assert.equal(useRan, 0, "read again at its turn, it still has nothing to do");
  assert.equal(runById(db, first.runId)?.steps[2].state, "skipped");

  const second = await runWorkflow(impl, env, { planHash: (await planWorkflow(impl, env)).planHash });
  later.state = "will_create"; // the paste changed what the plan reads
  assert.equal((await submitHumanStep(impl, env, second.runId, "paste", SECRET)).state, "done");
  assert.equal(useRan, 1);
  assert.equal(runById(db, second.runId)?.steps[2].state, "done");
});

test("a retry goes again only from the step the run stopped at, never from a later one or a waiting card", async (t) => {
  const { env } = fixture(t);
  const impl = implementation({ make: { run: async () => Promise.reject(new Error("boom")) } });
  const { planHash } = await planWorkflow(impl, env);
  await refusal(runWorkflow(impl, env, { planHash }));
  assert.equal((await refusal(runWorkflow(impl, env, { fromStepId: "use" }))).details.field, "fromStepId");

  const waits = implementation({});
  const paused = await runWorkflow(waits, env, { planHash: (await planWorkflow(waits, env)).planHash });
  assert.equal(paused.state, "waiting_for_you");
  assert.equal((await refusal(runWorkflow(waits, env, { fromStepId: "paste" }))).details.field, "fromStepId");
  assert.equal((await refusal(runWorkflow(waits, env, { fromStepId: "use" }))).details.field, "fromStepId");
});

test("a parked run takes no paste until it is taken out of parking", async (t) => {
  const { env, db } = fixture(t);
  const impl = implementation({ paste: { check: async () => ({ ok: true, detail: "" }) } });
  const paused = await runWorkflow(impl, env, { planHash: (await planWorkflow(impl, env)).planHash });
  parkWorkflowRun(env, paused.runId, true);
  assert.equal((await refusal(submitHumanStep(impl, env, paused.runId, "paste", SECRET))).details.field, "action");
  assert.equal(runById(db, paused.runId)?.steps[1].state, "waiting_for_you");
  parkWorkflowRun(env, paused.runId, false);
  assert.equal((await submitHumanStep(impl, env, paused.runId, "paste", SECRET)).state, "done");
});
