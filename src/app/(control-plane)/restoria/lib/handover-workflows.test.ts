import assert from "node:assert/strict";
import { test } from "node:test";
import type { HandoverStep } from "./handover";
import { clientFlowProgress, HANDOVER_WORKFLOWS, runFactsFor, withWorkflowTicks, type WorkflowRunFact } from "./handover-workflows";
import type { WorkflowDefinition, WorkflowScope } from "./workflow-model";
import type { WorkflowListEntry, WorkflowRunSummary } from "./workflows-list";

const step = (id: string, state: HandoverStep["state"] = "needs_you"): HandoverStep => ({
  id,
  group: "now",
  title: `Βήμα ${id}`,
  actor: "you",
  state,
  checked: false,
  detail: "Κάντε το.",
  minutes: 1,
});

const fact = (id: number, workflowId: string, state: string, accountKey = "site:dr-a"): WorkflowRunFact => ({ id, workflowId, accountKey, state });
const MAP = { brevo: "brevo-account" } as const;

test("the shipped map: each guide step an account workflow does names that workflow", () => {
  assert.deepEqual(HANDOVER_WORKFLOWS, {
    account: "client-cf-account",
    domain: "domain-nameservers",
    mail: "domain-email",
    https: "zone-public",
    indexing: "google-checks",
    newsletter: "brevo-newsletter",
  });
});

test("with an empty map the steps come back as they were", () => {
  const steps = [step("brevo"), step("domain")];
  assert.deepEqual(withWorkflowTicks(steps, [fact(1, "brevo-account", "done")], {}), steps);
});

test("a mapped step gets its workflowId; it is done only when the newest run of that workflow is done", () => {
  const steps = [step("brevo"), step("domain")];
  const open = withWorkflowTicks(steps, [], MAP);
  assert.equal(open[0].workflowId, "brevo-account");
  assert.equal(open[0].state, "needs_you");
  assert.equal(open[1].workflowId, undefined);
  assert.equal(withWorkflowTicks(steps, [fact(1, "brevo-account", "waiting_for_you")], MAP)[0].state, "needs_you");
  assert.equal(withWorkflowTicks(steps, [fact(1, "brevo-account", "done")], MAP)[0].state, "done");
  assert.equal(withWorkflowTicks(steps, [fact(1, "other-flow", "done")], MAP)[0].state, "needs_you");
});

test("of several runs the highest id decides, so a newer failed run takes the tick away", () => {
  const steps = [step("brevo")];
  assert.equal(withWorkflowTicks(steps, [fact(2, "brevo-account", "failed", "client:3"), fact(1, "brevo-account", "done")], MAP)[0].state, "needs_you");
  assert.equal(withWorkflowTicks(steps, [fact(1, "brevo-account", "failed"), fact(5, "brevo-account", "done", "client:3")], MAP)[0].state, "done");
});

test("a done step stays done and the input steps are not changed", () => {
  const steps = [step("brevo", "done")];
  const result = withWorkflowTicks(steps, [], MAP);
  assert.equal(result[0].state, "done");
  assert.equal(steps[0].workflowId, undefined);
});

const definition = (id: string, scope: WorkflowScope): WorkflowDefinition => ({ id, title: id, description: "x", scope, steps: [{ id: "one", title: "Βήμα", kind: "check" }] });
const run = (id: number, accountKey: string, state: WorkflowRunSummary["state"]): WorkflowRunSummary => ({ id, accountKey, steps: [], parked: false, inputs: {}, state });
const entry = (id: string, scope: WorkflowScope, runs: WorkflowRunSummary[]): WorkflowListEntry => ({ definition: definition(id, scope), runs });

test("runFactsFor keeps only the runs of the given accounts", () => {
  const entries = [entry("a", "site", [run(1, "site:dr-a", "done"), run(2, "site:dr-b", "done")]), entry("b", "client", [run(3, "client:7", "failed")])];
  assert.deepEqual(runFactsFor(entries, ["site:dr-a", "client:7"]), [
    { id: 1, workflowId: "a", accountKey: "site:dr-a", state: "done" },
    { id: 3, workflowId: "b", accountKey: "client:7", state: "failed" },
  ]);
});

test("a client's «Ροές: N/M» counts only client-scope workflows that have a run for him", () => {
  const entries = [
    entry("c1", "client", [run(1, "client:7", "done"), run(2, "client:8", "failed")]),
    entry("c2", "client", [run(3, "client:7", "waiting_for_you")]),
    entry("c3", "client", [run(4, "client:8", "done")]),
    entry("s1", "site", [run(5, "client:7", "done")]),
    entry("c4", "client", []),
  ];
  assert.deepEqual(clientFlowProgress(entries, 7), { done: 1, total: 2 });
  assert.deepEqual(clientFlowProgress(entries, 8), { done: 1, total: 2 });
  assert.equal(clientFlowProgress(entries, 9), null);
  assert.equal(clientFlowProgress([], 7), null);
});
