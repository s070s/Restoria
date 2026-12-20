/**
 * «Ρυθμίσεις του τομέα για το κοινό» (RS-AUTO-12-a) through the runner, with a fake Cloudflare and a provisioned test site:
 * the plan only reads, a good run writes only the settings that differ, settings already right cost no write, a bot
 * setting Cloudflare refuses ends the step with its sentence (not a failed run), Crawler Hints always points at the zone
 * overview page, and the key never reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { SLUG, TOKEN, type FakeRoute } from "./operations-fixture";
import { planWorkflow, runWorkflow, type WorkflowEnv } from "./workflow-runner";
import { SITE_DOMAIN, workflowSetup, writesOf } from "./workflow-test-kit";
import { ZONE_PUBLIC_IMPL } from "./workflow-zone-public-impl";

const ZONE = "z".repeat(32);
const ACCOUNT = "c37183c7ff194115979e93e5b6228d1b";

interface Zone {
  https: "on" | "off";
  fightMode: boolean;
  robotsManaged: boolean;
  /** Cloudflare refuses the bot-management write. */
  refuseBots?: boolean;
}

function routes(zone: Zone): FakeRoute[] {
  return [
    ["GET", /^\/zones$/, () => [{ id: ZONE, name: SITE_DOMAIN }]],
    ["GET", /^\/zones\/z+$/, () => ({ id: ZONE, name: SITE_DOMAIN })],
    ["GET", /^\/zones\/z+\/settings\/always_use_https$/, () => ({ id: "always_use_https", value: zone.https })],
    ["PATCH", /^\/zones\/z+\/settings\/always_use_https$/, (call) => ({ value: (call.body as { value: "on" | "off" }).value })],
    ["GET", /^\/zones\/z+\/bot_management$/, () => ({ fight_mode: zone.fightMode, is_robots_txt_managed: zone.robotsManaged, ai_bots_protection: "disabled" })],
    [
      "PUT",
      /^\/zones\/z+\/bot_management$/,
      () => (zone.refuseBots ? new Response(JSON.stringify({ success: false, errors: [{ code: 1000, message: "plan" }] }), { status: 400 }) : {}),
    ],
  ];
}

const RIGHT: Zone = { https: "on", fightMode: false, robotsManaged: false };

async function start(env: WorkflowEnv) {
  const plan = await planWorkflow(ZONE_PUBLIC_IMPL, env);
  return { plan, outcome: await runWorkflow(ZONE_PUBLIC_IMPL, env, { planHash: plan.planHash }) };
}

test("the plan only reads and names the settings that will change", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ https: "off", fightMode: true, robotsManaged: false }), { site: true });
  const plan = await planWorkflow(ZONE_PUBLIC_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "will_create", "will_create"]);
  assert.equal(plan.steps[1].detail, "Θα αλλάξουν: Always Use HTTPS, Bot Fight Mode.");
  assert.deepEqual(writesOf(calls), []);
});

test("a good run writes only what differs, and Crawler Hints points at the zone overview", async (t) => {
  const { db, env, calls, auditText } = workflowSetup(t, routes({ https: "off", fightMode: true, robotsManaged: false }), { site: true });
  const { outcome } = await start(env);
  assert.equal(outcome.state, "done");
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.body]), [
    ["PATCH", { value: "on" }],
    ["PUT", { fight_mode: false }],
  ]);
  assert.equal(outcome.steps[0].detail, "Always Use HTTPS: κλειστό · Bot Fight Mode: ενεργό · Managed robots.txt: κλειστό · Προστασία από AI bots: disabled");
  assert.equal(outcome.steps[1].detail, "Always Use HTTPS: έγινε ενεργό. Bot Fight Mode: έγινε κλειστό.");
  assert.ok(outcome.steps[2].detail?.endsWith(`: https://dash.cloudflare.com/${ACCOUNT}/${SITE_DOMAIN}`));

  assert.ok(!JSON.stringify(latestWorkflowRun(db, "zone-public", `site:${SLUG}`)).includes(TOKEN), "the run's row holds no key");
  assert.ok(!auditText().includes(TOKEN), "the audit log holds no key");
});

test("settings that are already right cost no write", async (t) => {
  const { env, calls } = workflowSetup(t, routes(RIGHT), { site: true });
  const { plan, outcome } = await start(env);
  assert.equal(plan.steps[1].state, "exists");
  assert.equal(outcome.state, "done");
  assert.equal(outcome.steps[1].state, "skipped");
  assert.deepEqual(writesOf(calls), []);
});

test("a bot setting Cloudflare refuses is not a failed run: the step's line says it was not changed", async (t) => {
  const { env } = workflowSetup(t, routes({ ...RIGHT, fightMode: true, refuseBots: true }), { site: true });
  const { outcome } = await start(env);
  assert.equal(outcome.state, "done");
  assert.match(outcome.steps[1].detail ?? "", /^Bot Fight Mode: δεν άλλαξε\. Cloudflare δεν δέχτηκε την αλλαγή των ρυθμίσεων bot/);
});
