import assert from "node:assert/strict";
import { test } from "node:test";
import { findWorkflow, WORKFLOWS } from "./workflow-catalogue";
import { definitionProblems, freshStepRuns, resumeStepId, workflowState, type WorkflowDefinition, type WorkflowStepRun } from "./workflow-model";
import { SiteError } from "./site-error";

const SAMPLE: WorkflowDefinition = {
  id: "sample-flow",
  title: "Δείγμα",
  description: "Δοκιμαστική ροή.",
  scope: "business",
  steps: [
    { id: "read", title: "Ανάγνωση", kind: "check" },
    {
      id: "make-key",
      title: "Νέο κλειδί",
      kind: "human",
      human: { instructions: "Πατήστε «Create».", linkId: "cf-token-create", copyValues: [{ label: "Όνομα", value: "restoria" }], paste: { label: "Κλειδί", secret: true, pattern: "^[\\x21-\\x7e]{20,200}$" } },
    },
    { id: "save", title: "Αποθήκευση", kind: "api", destructive: true },
  ],
};

test("a sample workflow with one step of each kind is sound", () => {
  assert.deepEqual(definitionProblems(SAMPLE), []);
});

test("every workflow of the catalogue is sound", () => {
  for (const workflow of WORKFLOWS) assert.deepEqual(definitionProblems(workflow), [], workflow.id);
  const ids = WORKFLOWS.map((workflow) => workflow.id);
  assert.equal(new Set(ids).size, ids.length, "workflow ids are unique");
});

test("definition problems: bad ids, repeated steps, cards on the wrong kind, a broken paste pattern", () => {
  const broken: WorkflowDefinition = {
    ...SAMPLE,
    id: "Bad Id",
    steps: [
      { id: "a", title: "x", kind: "human" },
      { id: "a", title: "x", kind: "api", human: { instructions: "x", copyValues: [] } },
      { id: "b", title: "x", kind: "human", human: { instructions: "x", copyValues: [], paste: { label: "x", secret: false, pattern: "(" } } },
      { id: "c", title: "x", kind: "human", human: { instructions: "x", copyValues: [], paste: { label: "x", secret: true, pattern: ".", multiline: true } } },
    ],
  };
  const problems = definitionProblems(broken);
  assert.equal(problems.length, 6, problems.join("\n"));
  assert.ok(problems.includes('step "c" has a secret paste box of several lines'));
  assert.deepEqual(definitionProblems({ ...SAMPLE, steps: [] }), ['workflow "sample-flow" has no steps']);
});

test("the list's state of a run", () => {
  const steps = (...states: WorkflowStepRun["state"][]): WorkflowStepRun[] => states.map((state, index) => ({ id: `s${index}`, state }));
  assert.equal(workflowState(null, false), "never_run");
  assert.equal(workflowState(steps("done", "failed"), true), "parked");
  assert.equal(workflowState(steps("done", "failed", "waiting_for_you"), false), "failed");
  assert.equal(workflowState(steps("done", "waiting_for_you", "pending"), false), "waiting_for_you");
  assert.equal(workflowState(steps("done", "pending"), false), "running");
  assert.equal(workflowState(steps("done", "skipped"), false), "done");
});

test("a run resumes at its failed or waiting step, else its first pending one", () => {
  assert.equal(resumeStepId([{ id: "a", state: "done" }, { id: "b", state: "failed" }, { id: "c", state: "pending" }]), "b");
  assert.equal(resumeStepId([{ id: "a", state: "done" }, { id: "b", state: "pending" }]), "b");
  assert.equal(resumeStepId([{ id: "a", state: "done" }, { id: "b", state: "skipped" }]), null);
  assert.deepEqual(freshStepRuns(SAMPLE).map((step) => step.state), ["pending", "pending", "pending"]);
});

test("an unknown workflow id is a not_found refusal", () => {
  assert.equal(findWorkflow("sample-flow", [SAMPLE]).id, "sample-flow");
  assert.throws(() => findWorkflow("missing", [SAMPLE]), (err: unknown) => err instanceof SiteError && err.code === "not_found");
});
