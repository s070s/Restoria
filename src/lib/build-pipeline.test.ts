import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { MEDIA_CACHE_FOLDER } from "../../scripts/media-cache.mjs";
import { skipInSiteRepository } from "./test-fixtures/site-repository";

/** What the site build and CI must run, and in which order (plan 39 A5, A12, A13, A20). */

const ROOT = process.cwd();
const packageJson = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> };
const stepsOf = (script: string) => packageJson.scripts[script].split("&&").map((step) => step.trim());
const CI_SKIP = skipInSiteRepository(".github/workflows/ci.yml is the engine's own CI (RESTORIA_ONLY_PATHS)");

test("prebuild stops on dropped fields before anything else is prepared", () => {
  assert.equal(stepsOf("prebuild")[0], "tsx scripts/check-dropped-keys.mjs");
});

test("postbuild ends with the route and heading audits, so a site build fails on a real problem", () => {
  const steps = stepsOf("postbuild");
  assert.deepEqual(steps.slice(-2), ["tsx scripts/audit-routes.mjs", "node scripts/audit-headings.mjs"]);
  assert.ok(steps.indexOf("tsx scripts/prune-disabled-pages.mjs") < steps.length - 2, "the audits come after the prune step they check");
});

test("postbuild copies the home page's font preloads into the 404 page before the audits (AUD-13-b-003)", () => {
  const steps = stepsOf("postbuild");
  const preloadStep = steps.indexOf("node scripts/preload-404-fonts.mjs");
  assert.ok(preloadStep >= 0, "the preload step is in postbuild");
  assert.ok(preloadStep < steps.indexOf("tsx scripts/audit-routes.mjs"), "it runs before the audits");
  assert.equal(preloadStep, steps.length - 3, "the last two steps stay the audits");
});

test("CI keeps the image variant cache between runs, restored before the build that fills it (p30-05)", { skip: CI_SKIP }, () => {
  const workflow = readFileSync(join(ROOT, ".github", "workflows", "ci.yml"), "utf8");
  const cacheStep = workflow.indexOf("uses: actions/cache@");
  assert.ok(cacheStep > 0, "an actions/cache step");
  assert.ok(cacheStep < workflow.indexOf("npm run build"), "restored before the build");
  assert.match(workflow, new RegExp(`path: \\.next/cache/${MEDIA_CACHE_FOLDER}\\s`), "the folder media-cache.mjs writes into");
  assert.match(workflow, /key: media-variants-\$\{\{ runner\.os \}\}-.*hashFiles\('package-lock\.json'\).*hashFiles\('content\/media\/\*\*'\)/, "the key follows the lockfile and the photos");
  assert.match(workflow, /restore-keys: \|\s+media-variants-\$\{\{ runner\.os \}\}-\s/, "the last run's entries come along when either changed");
});

test("a docs-only push skips CI by the same paths the upgrade's CI gate skips, and the audits run once (OPS-015)", { skip: CI_SKIP }, async () => {
  // Loaded here, not imported at the top: the script is Restoria-only, and this file also runs in site repositories.
  const { CI_SKIPPED_PATHS } = (await import(pathToFileURL(join(ROOT, "scripts", "engine-ci-state.mjs")).href)) as { CI_SKIPPED_PATHS: string[] };
  const workflow = readFileSync(join(ROOT, ".github", "workflows", "ci.yml"), "utf8");
  const pushTrigger = workflow.slice(workflow.indexOf("  push:"), workflow.indexOf("  pull_request:"));
  const ignored = pushTrigger.match(/paths-ignore:\s*\[([^\]]*)\]/);
  assert.ok(ignored, "push has paths-ignore");
  assert.deepEqual(JSON.parse(`[${ignored[1]}]`), CI_SKIPPED_PATHS);
  const pullRequestTrigger = workflow.slice(workflow.indexOf("  pull_request:"), workflow.indexOf("concurrency:"));
  assert.doesNotMatch(pullRequestTrigger, /paths/, "a pull request always runs, so a required check never waits");
  // `npm run build`'s postbuild runs both audits already.
  assert.doesNotMatch(workflow, /npm run audit-(headings|routes)/);
});

test("every action CI uses is pinned to a full commit SHA, the cache step included", { skip: CI_SKIP }, () => {
  const workflow = readFileSync(join(ROOT, ".github", "workflows", "ci.yml"), "utf8");
  const uses = [...workflow.matchAll(/^\s*(?:-\s+)?uses:\s*(\S+)/gm)].map((match) => match[1]);
  assert.ok(uses.length >= 3, uses.join(", "));
  for (const reference of uses) assert.match(reference, /@[0-9a-f]{40}$/, reference);
});

test("CI reads Node from .nvmrc and runs the bundle budget after the build", { skip: CI_SKIP }, () => {
  const workflow = readFileSync(join(ROOT, ".github", "workflows", "ci.yml"), "utf8");
  assert.match(workflow, /node-version-file: \.nvmrc/);
  assert.doesNotMatch(workflow, /^\s+node-version: \d+/m);
  const build = workflow.indexOf("npm run build");
  const budget = workflow.indexOf("node scripts/bundle-budget.mjs");
  assert.ok(build > 0 && budget > build, "the bundle budget runs after the build that writes its numbers");
});
