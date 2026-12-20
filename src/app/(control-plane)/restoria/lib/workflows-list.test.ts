import assert from "node:assert/strict";
import { test } from "node:test";
import { accountChoices, accountKeyFor, clientAccountKey, doctorVisitSteps, groupWorkflows, listState, siteAccountKey, STATE_WORDS, type WorkflowListEntry, type WorkflowRunSummary } from "./workflows-list";
import { WORKFLOW_STATES, type WorkflowDefinition, type WorkflowScope, type WorkflowStepDefinition } from "./workflow-model";

const definition = (id: string, scope: WorkflowScope): WorkflowDefinition => ({
  id,
  title: `Ροή ${id}`,
  description: "Περιγραφή.",
  scope,
  steps: [{ id: "one", title: "Βήμα", kind: "check" }],
});

const run = (accountKey: string, state: WorkflowRunSummary["state"]): WorkflowRunSummary => ({ id: 1, accountKey, steps: [], parked: false, inputs: {}, state });

const entry = (id: string, scope: WorkflowScope, runs: WorkflowRunSummary[] = []): WorkflowListEntry => ({ definition: definition(id, scope), runs });

test("the state words are the Owner's six, one per state", () => {
  assert.deepEqual(
    WORKFLOW_STATES.map((state) => STATE_WORDS[state]),
    ["Δεν έχει τρέξει", "Σε εξέλιξη", "Περιμένει εσάς", "Για αργότερα", "Ολοκληρώθηκε", "Απέτυχε"],
  );
});

test("groups come in the order business, client, site, keep the catalogue order inside and drop an empty scope", () => {
  const groups = groupWorkflows([entry("s1", "site"), entry("b1", "business"), entry("s2", "site"), entry("b2", "business")]);
  assert.deepEqual(groups.map((group) => [group.title, group.entries.map((e) => e.definition.id)]), [["Επιχείρηση", ["b1", "b2"]], ["Ιστότοπος", ["s1", "s2"]]]);
  assert.deepEqual(groupWorkflows([]), []);
  assert.deepEqual(groupWorkflows([entry("c1", "client")]).map((group) => group.title), ["Πελάτης"]);
});

test("a workflow's state is its most urgent run's, never run with no run", () => {
  assert.equal(listState([]), "never_run");
  assert.equal(listState([run("site:a", "done"), run("site:b", "failed")]), "failed");
  assert.equal(listState([run("site:a", "failed"), run("site:b", "waiting_for_you")]), "waiting_for_you");
  assert.equal(listState([run("site:a", "done"), run("site:b", "parked")]), "parked");
  assert.equal(listState([run("business", "running")]), "running");
  assert.equal(listState([run("business", "done")]), "done");
});

test("account choices: business has its one; a site workflow lists the sites and any run's account once; a client workflow only its runs", () => {
  assert.deepEqual(accountChoices(entry("b", "business"), ["dr-a"]).map((c) => c.accountKey), ["business"]);
  const site = entry("s", "site", [run("site:dr-b", "done"), run("site:dr-a", "done")]);
  assert.deepEqual(accountChoices(site, ["dr-a", "Bad Slug"]).map((c) => c.accountKey), ["site:dr-a", "site:dr-b"]);
  assert.deepEqual(accountChoices(entry("c", "client", [run("client:7", "failed")]), ["dr-a"]), [{ accountKey: "client:7", label: "Πελάτης {name}", name: "7" }]);
});

test("accountKeyFor picks the business, or the first key of the workflow's own scope", () => {
  assert.equal(accountKeyFor("business", []), "business");
  assert.equal(accountKeyFor("site", ["client:7", "site:dr-a"]), "site:dr-a");
  assert.equal(accountKeyFor("client", ["client:7", "site:dr-a"]), "client:7");
  assert.equal(accountKeyFor("client", ["site:dr-a"]), null);
});

test("typed client numbers and site names become account keys only when well formed", () => {
  assert.equal(clientAccountKey("12"), "client:12");
  assert.equal(clientAccountKey("12 x"), null);
  assert.equal(clientAccountKey(""), null);
  assert.equal(siteAccountKey("dr-a"), "site:dr-a");
  assert.equal(siteAccountKey("Dr A"), null);
});

const doctorStep = (id: string): WorkflowStepDefinition => ({ id, title: `Γιατρός ${id}`, kind: "human", human: { instructions: "Ο γιατρός πατά.", copyValues: [], needsDoctor: true } });
const ownerStep: WorkflowStepDefinition = { id: "owner", title: "Εσείς", kind: "human", human: { instructions: "Εσείς πατάτε.", copyValues: [] } };
const withSteps = (id: string, scope: WorkflowScope, steps: WorkflowStepDefinition[], runs: WorkflowRunSummary[] = []): WorkflowListEntry => ({
  definition: { ...definition(id, scope), steps },
  runs,
});

test("Doctor-visit mode: the Doctor's steps account by account, in catalogue and step order, finished ones left out (RS-AUTO-05-d)", () => {
  const finishedA: WorkflowRunSummary = { ...run("site:dr-a", "waiting_for_you"), steps: [{ id: "d1", state: "done" }, { id: "d2", state: "waiting_for_you" }] };
  const entries = [
    withSteps("business-one", "business", [doctorStep("b1")]),
    withSteps("site-one", "site", [doctorStep("d1"), ownerStep, doctorStep("d2")], [finishedA]),
    withSteps("client-one", "client", [doctorStep("c1")], [run("client:42", "never_run")]),
    withSteps("site-two", "site", [doctorStep("s2")]),
  ];
  const steps = doctorVisitSteps(entries, ["dr-a", "dr-b"]).map((step) => `${step.accountKey} ${step.definition.id} ${step.stepId}`);
  assert.deepEqual(steps, ["site:dr-a site-one d2", "site:dr-a site-two s2", "site:dr-b site-one d1", "site:dr-b site-one d2", "site:dr-b site-two s2", "client:42 client-one c1"]);
});

test("Doctor-visit mode is empty when every Doctor step is finished or skipped", () => {
  const finished: WorkflowRunSummary = { ...run("site:dr-a", "done"), steps: [{ id: "d1", state: "done" }, { id: "d2", state: "skipped" }] };
  assert.deepEqual(doctorVisitSteps([withSteps("site-one", "site", [doctorStep("d1"), doctorStep("d2")], [finished])], ["dr-a"]), []);
});
