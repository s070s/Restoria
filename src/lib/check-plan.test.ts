import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EXIT_CODE_ALL_PASSED,
  EXIT_CODE_FAILED,
  EXIT_CODE_PARTIAL,
  buildCheckPlan,
  exitCodeFor,
  formatResultLine,
  lastLines,
  skippedStepNames,
} from "../../scripts/check-plan.mjs";

/** The order and the exit codes of `npm run check` (scripts/check-all.mjs). Nothing here starts a process. */

type PlannedStep = { name: string; program: string; args: string[] };
type PlannedStage = { title: string; steps: PlannedStep[] };

const fullPlan = buildCheckPlan() as PlannedStage[];
const quickPlan = buildCheckPlan({ skipBuild: true }) as PlannedStage[];

const namesOf = (plan: PlannedStage[]) => plan.flatMap((stage) => stage.steps.map((step) => step.name));
const stageIndexOf = (plan: PlannedStage[], stepName: string) =>
  plan.findIndex((stage) => stage.steps.some((step) => step.name === stepName));
const commandOf = (plan: PlannedStage[], stepName: string) => {
  const step = plan.flatMap((stage) => stage.steps).find((candidate) => candidate.name === stepName);
  return `${step?.program} ${step?.args.join(" ")}`;
};

test("the full plan keeps every step of the old long chain", () => {
  const commands = fullPlan.flatMap((stage) => stage.steps.map((step) => commandOf(fullPlan, step.name)));
  const required = [
    "node scripts/ensure-generated-media-dimensions.mjs",
    "node scripts/ensure-generated-fonts.mjs",
    "npx next typegen",
    "npx tsc --noEmit",
    "npm run lint",
    "npm run lint:editor-labels",
    "npm test",
    "npm run build",
    "npm run audit-headings",
    "npm run audit-routes",
    "node scripts/bundle-budget.mjs",
    "node scripts/pinned-pages.mjs check",
  ];
  for (const command of required) assert.ok(commands.includes(command), `missing step: ${command}`);
  assert.equal(commands.length, required.length, "no extra steps");
});

test("step names are unique, because each one owns a log file", () => {
  const names = namesOf(fullPlan);
  assert.equal(new Set(names).size, names.length);
});

test("generated files and route types come before every check, and the build comes after the source checks", () => {
  for (const preparation of ["media-dimensions", "fonts", "typegen"]) {
    for (const check of ["tsc", "lint", "editor-labels", "test"]) {
      assert.ok(stageIndexOf(fullPlan, preparation) < stageIndexOf(fullPlan, check), `${preparation} before ${check}`);
    }
  }
  for (const check of ["tsc", "lint", "editor-labels", "test"]) {
    assert.ok(stageIndexOf(fullPlan, check) < stageIndexOf(fullPlan, "build"), `${check} before build`);
  }
});

test("the four source checks run together, and so do the four build checks", () => {
  const sourceStage = fullPlan[stageIndexOf(fullPlan, "tsc")];
  assert.deepEqual(sourceStage.steps.map((step) => step.name).sort(), ["editor-labels", "lint", "test", "tsc"]);
  const buildCheckStage = fullPlan[stageIndexOf(fullPlan, "bundle-budget")];
  assert.deepEqual(buildCheckStage.steps.map((step) => step.name).sort(), ["audit-headings", "audit-routes", "bundle-budget", "pinned-pages"]);
});

test("the build runs alone, before the checks that read its output", () => {
  const buildStage = fullPlan[stageIndexOf(fullPlan, "build")];
  assert.equal(buildStage.steps.length, 1);
  for (const check of ["audit-headings", "audit-routes", "bundle-budget", "pinned-pages"]) {
    assert.ok(stageIndexOf(fullPlan, "build") < stageIndexOf(fullPlan, check), `build before ${check}`);
  }
});

test("a site repository without the editor-label script skips that check and nothing else", () => {
  const sitePlan = buildCheckPlan({ hasEditorLabels: false }) as PlannedStage[];
  assert.ok(!namesOf(sitePlan).includes("editor-labels"));
  assert.deepEqual(namesOf(sitePlan), namesOf(fullPlan).filter((name) => name !== "editor-labels"));
  assert.equal(stageIndexOf(sitePlan, "tsc"), stageIndexOf(sitePlan, "test"), "the source checks still run together");
  assert.ok(namesOf(fullPlan).includes("editor-labels"), "Restoria keeps it");
});

test("the pinned-pages check is a node script run after the build, and a site repository without it skips only that", () => {
  assert.equal(commandOf(fullPlan, "pinned-pages"), "node scripts/pinned-pages.mjs check");
  const sitePlan = buildCheckPlan({ hasPinnedPages: false }) as PlannedStage[];
  assert.ok(!namesOf(sitePlan).includes("pinned-pages"));
  assert.deepEqual(namesOf(sitePlan), namesOf(fullPlan).filter((name) => name !== "pinned-pages"));
  assert.ok(namesOf(fullPlan).includes("pinned-pages"), "Restoria keeps it");
});

test("--skip-build leaves out exactly the build and its checks", () => {
  const skipped = skippedStepNames().sort();
  assert.deepEqual(skipped, ["audit-headings", "audit-routes", "build", "bundle-budget", "pinned-pages"]);
  assert.deepEqual(
    namesOf(quickPlan),
    namesOf(fullPlan).filter((name) => !skipped.includes(name)),
  );
});

test("only a full pass exits 0; a passing quick run exits 2; any failure exits 1", () => {
  assert.equal(exitCodeFor({ allStepsPassed: true, skippedBuild: false }), EXIT_CODE_ALL_PASSED);
  assert.equal(exitCodeFor({ allStepsPassed: true, skippedBuild: true }), EXIT_CODE_PARTIAL);
  assert.equal(exitCodeFor({ allStepsPassed: false, skippedBuild: false }), EXIT_CODE_FAILED);
  assert.equal(exitCodeFor({ allStepsPassed: false, skippedBuild: true }), EXIT_CODE_FAILED);
  assert.equal(new Set([EXIT_CODE_ALL_PASSED, EXIT_CODE_PARTIAL, EXIT_CODE_FAILED]).size, 3);
});

test("lastLines keeps the end of a log and ignores the final newline", () => {
  const log = Array.from({ length: 100 }, (_, index) => `line ${index + 1}`).join("\r\n") + "\r\n";
  const lines = lastLines(log, 40);
  assert.equal(lines.length, 40);
  assert.equal(lines[0], "line 61");
  assert.equal(lines[39], "line 100");
  assert.deepEqual(lastLines("only\n", 40), ["only"]);
  assert.deepEqual(lastLines("", 40), []);
});

test("a result line is `ok|FAIL <step> <seconds>s`", () => {
  assert.equal(formatResultLine({ name: "tsc", passed: true, seconds: 12.34 }), "ok tsc 12.3s");
  assert.equal(formatResultLine({ name: "lint", passed: false, seconds: 0.5 }), "FAIL lint 0.5s");
});
