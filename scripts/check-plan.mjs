/**
 * The plan behind `npm run check` (`scripts/check-all.mjs`): which steps run, in which order, and what the
 * result means. Only plain data and small pure functions live here, so a unit test can check the order without
 * starting a single process (`src/lib/check-plan.test.ts`).
 *
 * A plan is a list of stages. The stages run one after the other. The steps inside one stage run at the same
 * time. A step is `{ name, program, args }`; `program` is "node", "npm" or "npx".
 */

/** The first stages: generated files and Next's route types must exist before the type check and the tests. */
const PREPARATION_STAGES = [
  { title: "prepare", steps: [{ name: "media-dimensions", program: "node", args: ["scripts/ensure-generated-media-dimensions.mjs"] }] },
  { title: "prepare", steps: [{ name: "fonts", program: "node", args: ["scripts/ensure-generated-fonts.mjs"] }] },
  { title: "prepare", steps: [{ name: "typegen", program: "npx", args: ["next", "typegen"] }] },
];

/** The checks that only read the source files, so they can share the machine (the editor-label check only where its script exists). */
const SOURCE_CHECK_STAGE = {
  title: "source checks",
  steps: [
    { name: "tsc", program: "npx", args: ["tsc", "--noEmit"] },
    { name: "lint", program: "npm", args: ["run", "lint"] },
    { name: "editor-labels", program: "npm", args: ["run", "lint:editor-labels"] },
    { name: "test", program: "npm", args: ["test"] },
  ],
};

/** The build writes `.next` and the output folder, so nothing else runs beside it. */
const BUILD_STAGE = { title: "build", steps: [{ name: "build", program: "npm", args: ["run", "build"] }] };

/** The four checks of the finished build. */
const BUILD_CHECK_STAGE = {
  title: "build checks",
  steps: [
    { name: "audit-headings", program: "npm", args: ["run", "audit-headings"] },
    { name: "audit-routes", program: "npm", args: ["run", "audit-routes"] },
    { name: "bundle-budget", program: "node", args: ["scripts/bundle-budget.mjs"] },
    // The unchanged-sites check (RS-UPG-GUARD): the built doctor example against its record.
    { name: "pinned-pages", program: "node", args: ["scripts/pinned-pages.mjs", "check"] },
  ],
};

export const EXIT_CODE_ALL_PASSED = 0;
export const EXIT_CODE_FAILED = 1;
/** A quick run that skipped the build: it must never look like a full pass. */
export const EXIT_CODE_PARTIAL = 2;

const LOG_LINES_ON_FAILURE = 40;

/**
 * The stages to run. `skipBuild` leaves out the build and the checks that need its output; `hasEditorLabels: false`
 * (a site repository, which does not carry the editor) leaves out the editor-label check; `hasPinnedPages: false` (a site
 * repository, which does not carry the unchanged-sites check) leaves out that check.
 */
export function buildCheckPlan({ skipBuild = false, hasEditorLabels = true, hasPinnedPages = true } = {}) {
  const sourceStage = hasEditorLabels ? SOURCE_CHECK_STAGE : { ...SOURCE_CHECK_STAGE, steps: SOURCE_CHECK_STAGE.steps.filter((step) => step.name !== "editor-labels") };
  const plan = [...PREPARATION_STAGES, sourceStage];
  if (skipBuild) return plan;
  const buildCheckStage = hasPinnedPages ? BUILD_CHECK_STAGE : { ...BUILD_CHECK_STAGE, steps: BUILD_CHECK_STAGE.steps.filter((step) => step.name !== "pinned-pages") };
  return [...plan, BUILD_STAGE, buildCheckStage];
}

/** The names of the steps a quick run leaves out. */
export function skippedStepNames() {
  return [...BUILD_STAGE.steps, ...BUILD_CHECK_STAGE.steps].map((step) => step.name);
}

/** 0 only for a full pass; 2 for a passing run that skipped the build; 1 for any failure. */
export function exitCodeFor({ allStepsPassed, skippedBuild }) {
  if (!allStepsPassed) return EXIT_CODE_FAILED;
  if (skippedBuild) return EXIT_CODE_PARTIAL;
  return EXIT_CODE_ALL_PASSED;
}

/** The last lines of a log, without the empty line a trailing newline leaves behind. */
export function lastLines(text, count = LOG_LINES_ON_FAILURE) {
  const lines = text.split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines.slice(-count);
}

/** One result line: `ok` or `FAIL`, the step, the seconds. */
export function formatResultLine({ name, passed, seconds }) {
  const verdict = passed ? "ok" : "FAIL";
  return `${verdict} ${name} ${seconds.toFixed(1)}s`;
}
