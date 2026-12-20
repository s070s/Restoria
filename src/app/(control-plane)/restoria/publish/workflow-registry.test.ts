/**
 * Every workflow of the catalogue has its work: each api step a `run()`, each check step a `check()`. A step whose
 * plan is usually «skipped» still needs its work, since a paste before it makes it read its plan again at its turn.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { WORKFLOWS } from "../lib/workflow-catalogue";
import { implementationOf } from "./workflow-registry";

test("every api step of every workflow has a run() and every check step a check()", () => {
  const missing: string[] = [];
  for (const definition of WORKFLOWS) {
    const { handlers } = implementationOf(definition.id);
    for (const step of definition.steps) {
      if (step.kind === "api" && !handlers[step.id]?.run) missing.push(`${definition.id}/${step.id} run`);
      if (step.kind === "check" && !handlers[step.id]?.check) missing.push(`${definition.id}/${step.id} check`);
    }
  }
  assert.deepEqual(missing, []);
});
