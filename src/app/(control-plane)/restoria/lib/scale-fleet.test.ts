import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, isAbsolute } from "node:path";
import { test } from "node:test";
import { installFakeFetch, markdownTable, runColdPage, runFleet, SLOW_STEP_MS, slowSteps } from "../../../../../scripts/scale-fleet.mjs";

/**
 * The fleet-size simulation (`scripts/scale-fleet.mjs`, RS-SCALE-01) at a small size: every step returns the count it
 * should, and the run stays in temp folders, never creates the secrets file and makes no network call.
 */

const SMALL_FLEET = 20;

const ENVIRONMENT_KEYS = ["RESTORIA_SITES_DIR", "RESTORIA_DATA_DIR", "RESTORIA_REPOS_DIR", "RESTORIA_AUDIT_DIR", "RESTORIA_SECRETS_FILE", "RESTORIA_CONTROL_PLANE_DB"];

test("a 20-site fleet: every step counts right, temp folders only, no secrets file, no network call", async (t) => {
  const work = mkdtempSync(join(tmpdir(), "restoria-scale-test-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const before = Object.fromEntries(ENVIRONMENT_KEYS.map((key) => [key, process.env[key]]));

  const result = await runFleet({ size: SMALL_FLEET, work });

  for (const step of result.steps) {
    if (step.expected !== undefined) assert.equal(step.count, step.expected, `${step.name} counted ${step.count}, expected ${step.expected}`);
    if (step.expectedAtLeast !== undefined) assert.ok(step.count >= step.expectedAtLeast, `${step.name} answered too little`);
    assert.ok(Number.isFinite(step.ms) && step.ms >= 0, `${step.name} has a time`);
    assert.ok(step.heapMb > 0 && step.rssMb > 0, `${step.name} has its memory`);
  }
  const stepNames = result.steps.map((step) => step.name);
  for (const name of ["list_sites_cold", "publish_overview_cold", "filter_chips", "search_commands", "upgrade_dry_run_pass", "db_open_cold", "clients_page_load_first", "clients_page_load"]) {
    assert.ok(stepNames.includes(name), `${name} was measured`);
  }

  assert.equal(result.networkCalls, 0);
  assert.equal(result.blockedCalls, 0);
  assert.equal(result.secretsFileExists, false);
  const inside = relative(work, result.run);
  assert.ok(inside !== "" && !inside.startsWith("..") && !isAbsolute(inside), "the run folder is inside the temp folder");
  assert.equal(existsSync(result.run), false, "the run folder is removed at the end");
  for (const key of ENVIRONMENT_KEYS) assert.equal(process.env[key], before[key], `${key} is put back`);

  assert.match(markdownTable([result]), /list_sites_cold/);
  // No wall-clock limit here: the suite runs its files side by side (this step took 682 ms alone and over 3 s on a busy PC).
  // The script's own run at 2,000 sites applies SLOW_STEP_MS; the rule itself is tested below with fixed times.
  assert.deepEqual(result.steps.filter((step) => step.stopped).map((step) => step.name), [], "no step was stopped");
});

test("slowSteps names the steps over the limit and the stopped ones, and no other", () => {
  const step = (name: string, ms: number, stopped = false) => ({ name, ms, stopped });
  const result = { steps: [step("at_limit", SLOW_STEP_MS), step("over", SLOW_STEP_MS + 1), step("stopped", 1, true), step("quick", 5)] };
  assert.deepEqual(slowSteps(result), ["over", "stopped"]);
  assert.deepEqual(slowSteps(result, 4), ["at_limit", "over", "stopped", "quick"]);
});

test("the cold first open of the dashboard and of the clients page counts right and leaves nothing behind", async (t) => {
  const work = mkdtempSync(join(tmpdir(), "restoria-scale-cold-test-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const before = Object.fromEntries(ENVIRONMENT_KEYS.map((key) => [key, process.env[key]]));

  for (const [page, stepName] of [
    ["dashboard", "dashboard_page_load_cold"],
    ["clients", "clients_page_load_cold"],
  ] as const) {
    const result = await runColdPage({ size: SMALL_FLEET, work, page });
    assert.deepEqual(
      result.steps.map((step: { name: string }) => step.name),
      [stepName],
    );
    assert.equal(result.steps[0].count, result.steps[0].expected);
    assert.equal(result.blockedCalls, 0);
    assert.equal(existsSync(result.run), false, "the run folder is removed at the end");
  }
  for (const key of ENVIRONMENT_KEYS) assert.equal(process.env[key], before[key], `${key} is put back`);
});

test("the fake fetch records every call and refuses an address that is not this computer's", async () => {
  const calls: { address: string; loopback: boolean }[] = [];
  const restore = installFakeFetch(calls);
  try {
    assert.equal((await fetch("http://127.0.0.1:3200/restoria")).status, 200);
    await assert.rejects(() => fetch("https://api.github.com/user"), /non-loopback/);
  } finally {
    restore();
  }
  assert.deepEqual(
    calls.map((call) => call.loopback),
    [true, false],
  );
});
