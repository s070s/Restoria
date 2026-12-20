/**
 * «Καταχωρίσεις του ιατρείου» (RS-AUTO-12-c) through the runner: the plan only reads, the office details come from the
 * site's document into the run's values (and so into every card's copy values), each listing is one human step, and the
 * ticks are read back from a database file opened again, so they survive a restart.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { cardLink } from "../lib/deep-links";
import { readSite, saveSiteContent } from "../lib/sites";
import { CLINIC_LISTINGS } from "../lib/workflow-listings";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { SLUG } from "./operations-fixture";
import { CLINIC_LISTINGS_IMPL } from "./workflow-listings-impl";
import { planWorkflow, runWorkflow, submitHumanStep } from "./workflow-runner";
import { workflowSetup } from "./workflow-test-kit";

const LISTING_STEPS = ["google-business", "bing-places", "apple-business"];

function writeOffice(): void {
  const { meta, content } = readSite(SLUG);
  const contact = {
    ...content.contact,
    phone: "210 1234567",
    address: { ...content.contact.address, full: "Ερμού 10, 105 63 Αθήνα" },
    hours: [
      { day: "monday" as const, open: true, ranges: [{ open: "09:00", close: "13:00" }, { open: "17:00", close: "20:00" }] },
      { day: "tuesday" as const, open: false, ranges: [] },
    ],
  };
  const identity = { ...content.identity, name: { el: "Ιατρείο Δοκιμή", en: "" } };
  saveSiteContent(SLUG, { ...content, identity, contact }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
}

test("the plan only reads: it shows the details and calls nothing; the three listings wait for a person", async (t) => {
  const { env, calls } = workflowSetup(t, [], { site: true });
  writeOffice();
  const plan = await planWorkflow(CLINIC_LISTINGS_IMPL, env);
  assert.match(plan.steps[0].detail ?? "", /Ιατρείο Δοκιμή/);
  assert.deepEqual(plan.steps.slice(1).map((step) => step.state), ["needs_you", "needs_you", "needs_you"]);
  assert.deepEqual(calls, []);
});

test("the details reach the run's values: name, address, phone and hours as written in the site", async (t) => {
  const { db, env } = workflowSetup(t, [], { site: true });
  writeOffice();
  const plan = await planWorkflow(CLINIC_LISTINGS_IMPL, env);
  const started = await runWorkflow(CLINIC_LISTINGS_IMPL, env, { planHash: plan.planHash });
  assert.equal(started.steps[1].state, "waiting_for_you");
  const inputs = latestWorkflowRun(db, CLINIC_LISTINGS.id, `site:${SLUG}`)?.inputs ?? {};
  assert.equal(inputs.officeName, "Ιατρείο Δοκιμή");
  assert.equal(inputs.officeAddress, "Ερμού 10, 105 63 Αθήνα");
  assert.equal(inputs.officePhone, "210 1234567");
  assert.equal(inputs.officeHours, "Δευτέρα 09:00-13:00, 17:00-20:00 · Τρίτη Κλειστά");
  for (const stepId of LISTING_STEPS) {
    const card = CLINIC_LISTINGS.steps.find((step) => step.id === stepId)?.human;
    assert.ok(card?.linkId, stepId);
    assert.ok(cardLink(card, inputs)?.startsWith("https://"), stepId);
    const placeholders = card.copyValues.flatMap((copy) => [...copy.value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]));
    assert.deepEqual(placeholders.filter((name) => !(name in inputs)), [], stepId);
  }
});

test("a site that stores only the address parts (a new client) lists the line the parts make, never «—»", async (t) => {
  const { db, env } = workflowSetup(t, [], { site: true });
  const { meta, content } = readSite(SLUG);
  const address = { ...content.contact.address, street: "Οδός Δοκιμής 1", area: "", zip: "10000", city: "Αθήνα", full: "" };
  saveSiteContent(SLUG, { ...content, contact: { ...content.contact, address } }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  const plan = await planWorkflow(CLINIC_LISTINGS_IMPL, env);
  await runWorkflow(CLINIC_LISTINGS_IMPL, env, { planHash: plan.planHash });
  assert.equal(latestWorkflowRun(db, CLINIC_LISTINGS.id, `site:${SLUG}`)?.inputs?.officeAddress, "Οδός Δοκιμής 1, 10000 Αθήνα");
});

test("ticks survive a restart: the run is read back from the database file opened again", async (t) => {
  const { env } = workflowSetup(t, [], { site: true });
  writeOffice();
  const folder = mkdtempSync(join(tmpdir(), "restoria-listings-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "control-plane.db");
  const first = new DatabaseSync(file);
  migrateControlPlaneDb(first);
  const fileEnv = { ...env, db: first };
  const plan = await planWorkflow(CLINIC_LISTINGS_IMPL, fileEnv);
  await runWorkflow(CLINIC_LISTINGS_IMPL, fileEnv, { planHash: plan.planHash });
  const runId = latestWorkflowRun(first, CLINIC_LISTINGS.id, `site:${SLUG}`)?.id ?? 0;
  await submitHumanStep(CLINIC_LISTINGS_IMPL, fileEnv, runId, "google-business");
  await submitHumanStep(CLINIC_LISTINGS_IMPL, fileEnv, runId, "bing-places");
  first.close();

  const reopened = new DatabaseSync(file);
  const run = latestWorkflowRun(reopened, CLINIC_LISTINGS.id, `site:${SLUG}`);
  assert.deepEqual(run?.steps.map((step) => step.state), ["done", "done", "done", "waiting_for_you"]);
  const finished = await submitHumanStep(CLINIC_LISTINGS_IMPL, { ...env, db: reopened }, runId, "apple-business");
  assert.equal(finished.state, "done");
  reopened.close();
});

test("a site with no phone or hours still runs: the card shows a dash for what is missing", async (t) => {
  const { db, env } = workflowSetup(t, [], { site: true });
  const plan = await planWorkflow(CLINIC_LISTINGS_IMPL, env);
  await runWorkflow(CLINIC_LISTINGS_IMPL, env, { planHash: plan.planHash });
  const inputs = latestWorkflowRun(db, CLINIC_LISTINGS.id, `site:${SLUG}`)?.inputs ?? {};
  assert.equal(inputs.officeHours, "—");
});

test("an account that is not a site is refused, and no card has a paste box", async (t) => {
  const { env } = workflowSetup(t, [], { accountKey: "business" });
  await assert.rejects(planWorkflow(CLINIC_LISTINGS_IMPL, env), /ιστότοπο/);
  for (const step of CLINIC_LISTINGS.steps.filter((entry) => entry.kind === "human")) assert.equal(step.human?.paste, undefined, step.id);
});
