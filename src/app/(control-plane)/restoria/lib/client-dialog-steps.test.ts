import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/** AUD-12-f-003: a step change of «Νέος πελάτης» is said, and the focus never falls to the page (source checks). */
const componentSource = (file: string): string => readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components", file), "utf8");
const source = (componentSource("client-dialog.tsx") + componentSource("client-dialog-parts.tsx")).replace(/\r\n/g, "\n");

/** The text of the first function-like block that starts with `start`, up to its closing `};` line. */
const blockFrom = (start: string): string => {
  const from = source.indexOf(start);
  assert.notEqual(from, -1, `${start} is missing`);
  const end = source.indexOf("\n  };", from);
  return source.slice(from, end);
};

test("AUD-12-f-003: goToStep sets the step and announces its name", () => {
  const block = blockFrom("const goToStep = ");
  assert.match(block, /setStep\(next\)/);
  assert.match(block, /announce\(ui\(CLIENT_STEPS\[next - 1\]\)\)/);
});

test("AUD-12-f-003: «Επόμενο», «Πίσω», the step bar and Enter on an earlier step go through goToStep", () => {
  assert.match(blockFrom("const goForward = "), /goToStep\(next\)/);
  assert.match(blockFrom("const goBack = "), /goToStep\(previous\)/);
  assert.match(source, /onClick=\{goForward\}/);
  assert.match(source, /onClick=\{goBack\}/);
  assert.match(source, /onStep=\{goToStep\}/);
  assert.match(source, /if \(step !== LAST_STEP\) \{\s+goForward\(\);/);
});

test("AUD-12-f-003: the last step takes the focus to «Δημιουργία ιστότοπου», the first to «Επόμενο»", () => {
  assert.match(blockFrom("const goForward = "), /next === LAST_STEP\) focusAfterStep\.current = "create"/);
  assert.match(blockFrom("const goBack = "), /previous === FIRST_STEP\) focusAfterStep\.current = "next"/);
  assert.match(source, /createButton\.current\?\.focus\(\)/);
  assert.match(source, /nextButton\.current\?\.focus\(\)/);
});

test("AUD-12-f-003: a refused «Δημιουργία» and «Αλλαγή» keep the plain setStep (they focus a field themselves)", () => {
  assert.match(source, /setStep\(refusedStep\);\s+setRefusals/);
  assert.match(source, /setStep\(nextStepNumber\);\s+setJumps/);
});
