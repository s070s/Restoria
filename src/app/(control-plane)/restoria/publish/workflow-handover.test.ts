/**
 * «Παράδοση ιστότοπου» (RS-AUTO-13-a): the parts in the handover sequence's order (HHS B: accounts, move, build key,
 * domain with DKIM before the nameservers, newsletter, form check, email, go public, Google, listings, alert), a plan that reads
 * even before the domain exists (the domain parts are checked when their turn comes), the attached-site step skipped for
 * a site made here, and «Σύνδεση τομέα» accepted only once the domain is a zone on Cloudflare.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { SITE_HANDOVER } from "../lib/workflow-handover";
import { createSite } from "../lib/sites";
import { ACCOUNT, deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, type FakeRoute } from "./operations-fixture";
import { SITE_HANDOVER_IMPL } from "./workflow-handover-impl";
import { planWorkflow, type WorkflowEnv, type WorkflowStepContext } from "./workflow-runner";

const DOMAIN = "iatreio-dokimi.gr";

function setup(t: TestContext, zones: unknown[]) {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const routes: FakeRoute[] = [["GET", /^\/zones$/, () => zones]];
  const fake = fakeFetch(routes);
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey: `site:${SLUG}` };
  const ctx: WorkflowStepContext = { deps: env.deps, accountKey: env.accountKey, inputs: {}, readOnly: false, audit: () => undefined };
  return { env, ctx, calls: fake.calls };
}

test("the parts come in the handover sequence's order", () => {
  const parts = SITE_HANDOVER.steps.map((step) => step.id.split("-")[0]).filter((part, index, all) => all.indexOf(part) === index);
  assert.deepEqual(parts, ["doctor", "attached", "build", "connect", "dkim", "ns", "brevo", "turnstile", "email", "public", "google", "listings", "alert"]);
  assert.equal(SITE_HANDOVER.scope, "site");
  assert.equal(SITE_HANDOVER.steps.filter((step) => step.destructive).length, 0, "nothing in the handover needs the typed word");
});

test("before the domain is on Cloudflare the plan still reads: the domain parts wait for their turn, and nothing is written", async (t) => {
  const { env, calls } = setup(t, []);
  const plan = await planWorkflow(SITE_HANDOVER_IMPL, env);
  const dkimZone = plan.steps.find((step) => step.id === "dkim-zone");
  assert.equal(dkimZone?.state, "will_create");
  assert.match(dkimZone?.detail ?? "", /^Ελέγχεται όταν έρθει η σειρά του: Ο τομέας iatreio-dokimi\.gr δεν είναι ακόμη στο Cloudflare/);
  assert.equal(plan.steps.find((step) => step.id === "attached-site")?.state, "skipped");
  assert.deepEqual(calls.filter((call) => call.method !== "GET"), []);
});

test("the Doctor's-account step is passed over once the site has its Cloudflare account, and waits before that", async (t) => {
  const { ctx } = setup(t, []);
  const handler = SITE_HANDOVER_IMPL.handlers["doctor-account"];
  assert.deepEqual(await handler.plan(ctx), { state: "exists", detail: `Ο ιστότοπος είναι ήδη στον λογαριασμό Cloudflare του γιατρού (${ACCOUNT}).` });
  createSite({ slug: "neos", displayName: "Νέος", source: { kind: "blank", vertical: "doctor" } });
  assert.deepEqual(await handler.plan({ ...ctx, accountKey: "site:neos" }), { state: "needs_you" });
});

test("«Σύνδεση τομέα» waits until the domain is a zone on Cloudflare", async (t) => {
  const missing = setup(t, []);
  const handler = SITE_HANDOVER_IMPL.handlers["connect-domain"];
  const waiting = await handler.check?.(missing.ctx);
  assert.equal(waiting?.ok, false);
  assert.match(waiting?.detail ?? "", /δεν είναι ακόμη στο Cloudflare/);
});

test("«Σύνδεση τομέα» is accepted once the zone exists", async (t) => {
  const present = setup(t, [{ id: "zone-0001", name: DOMAIN, status: "pending", name_servers: ["ada.ns.cloudflare.com"] }]);
  assert.deepEqual(await SITE_HANDOVER_IMPL.handlers["connect-domain"].check?.(present.ctx), { ok: true, detail: `Ο τομέας ${DOMAIN} είναι στο Cloudflare.` });
});
