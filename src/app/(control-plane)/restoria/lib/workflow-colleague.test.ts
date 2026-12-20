/**
 * «Συνεργάτης: ένταξη» / «Συνεργάτης: αποχώρηση» (RS-AUTO-18-a), the definitions: every joining step has its leaving
 * counterpart, the doing steps leave in the reverse order, the steps that collect a name come before the step that uses
 * it, the Doctor's step needs the Doctor, and no card carries an install command.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardLink } from "./deep-links";
import { COLLEAGUE_ADD, COLLEAGUE_REMOVAL_COUNTERPARTS, COLLEAGUE_REMOVE } from "./workflow-colleague";
import { definitionProblems } from "./workflow-model";

const ids = (steps: readonly { id: string }[]): string[] => steps.map((step) => step.id);

test("both definitions are sound and the joining steps are the ones the Owner manual lists", () => {
  assert.deepEqual(definitionProblems(COLLEAGUE_ADD), []);
  assert.deepEqual(definitionProblems(COLLEAGUE_REMOVE), []);
  assert.deepEqual(ids(COLLEAGUE_ADD.steps), ["gh-username", "gh-invite", "editor-copy", "cf-email", "cf-invite"]);
  assert.deepEqual(ids(COLLEAGUE_REMOVE.steps), ["cf-email", "cf-remove", "editor-copy-back", "gh-username", "gh-confirm-name", "gh-remove"]);
});

test("every joining step has its leaving counterpart, and every leaving step is the counterpart of one", () => {
  const leaving = new Set(ids(COLLEAGUE_REMOVE.steps));
  for (const step of COLLEAGUE_ADD.steps) {
    const counterparts = COLLEAGUE_REMOVAL_COUNTERPARTS[step.id];
    assert.ok(counterparts && counterparts.length > 0, `${step.id} has a counterpart`);
    for (const counterpart of counterparts) assert.ok(leaving.has(counterpart), `${counterpart} is a leaving step`);
  }
  assert.deepEqual(Object.keys(COLLEAGUE_REMOVAL_COUNTERPARTS).sort(), ids(COLLEAGUE_ADD.steps).sort());
  const counterpartIds = Object.values(COLLEAGUE_REMOVAL_COUNTERPARTS).flat();
  assert.deepEqual([...leaving].sort(), [...new Set(counterpartIds)].sort());
});

test("the steps that do something leave in the reverse order of joining; the steps that collect a name come first", () => {
  const leavingOrder = ids(COLLEAGUE_REMOVE.steps);
  const doing = COLLEAGUE_ADD.steps.filter((step) => step.kind !== "human" || !step.human?.paste).map((step) => step.id);
  const collecting = COLLEAGUE_ADD.steps.filter((step) => step.kind === "human" && step.human?.paste).map((step) => step.id);
  const doingLeaves = doing.map((id) => COLLEAGUE_REMOVAL_COUNTERPARTS[id][0]);
  const positions = doingLeaves.map((id) => leavingOrder.indexOf(id));
  assert.deepEqual(positions, [...positions].sort((a, b) => b - a), "reverse order");
  for (const id of collecting) {
    for (const counterpart of COLLEAGUE_REMOVAL_COUNTERPARTS[id]) {
      const lastUse = Math.max(...doing.filter((step) => step !== "editor-copy").map((step) => leavingOrder.indexOf(COLLEAGUE_REMOVAL_COUNTERPARTS[step][0])));
      assert.ok(leavingOrder.indexOf(counterpart) < lastUse, `${counterpart} is asked before the step that uses it`);
    }
  }
});

test("the removal of the GitHub member is the destructive step", () => {
  assert.deepEqual(COLLEAGUE_REMOVE.steps.filter((step) => step.destructive).map((step) => step.id), ["gh-remove"]);
  assert.deepEqual(COLLEAGUE_ADD.steps.filter((step) => step.destructive), []);
});

test("the Doctor's Cloudflare steps open the members page and need the Doctor; no card carries an install command", () => {
  for (const definition of [COLLEAGUE_ADD, COLLEAGUE_REMOVE]) {
    for (const step of definition.steps.filter((entry) => entry.id.startsWith("cf-") && entry.id !== "cf-email")) {
      assert.equal(step.human?.needsDoctor, true, step.id);
      assert.equal(cardLink(step.human ?? {}), "https://dash.cloudflare.com/?to=/:account/members", step.id);
    }
    for (const step of definition.steps) {
      const text = JSON.stringify(step.human ?? {});
      assert.ok(!/npm|pnpm|install|git clone|powershell|pwsh/i.test(text), `${step.id} has no command`);
    }
  }
});
