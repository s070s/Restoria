import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { updateSiteDeploy } from "../lib/sites";
import { appendAudit, readAudit } from "./audit";
import { auditAction } from "./audit-actions";
import {
  ACCOUNT,
  deps,
  fakeFetch,
  fakeGit,
  operationsWorkspace,
  provisionedSite,
  SHA_NEW,
  SHA_PUBLISHED,
  SLUG,
  TAG,
  TOKEN,
  VERSION_NEW,
  VERSION_OLD,
  WORKER,
  type FakeRoute,
} from "./operations-fixture";
import { requireProvisioned } from "./operation-base";
import { buildWillDeploy, listRollbackVersions, parseRollbackRequest, ROLLBACK_BUILD_RUNNING_SENTENCE, ROLLBACK_WARNING, rollbackSite } from "./site-rollback";
import type { OperationPlan, OperationResponse } from "./types";
import { servedVersionId, versionSha } from "./workers-api";

/** «Επαναφορά έκδοσης…» (plan 35 WP4) against a fake Cloudflare: a deployment switch, no build, no local change. */

const OLD_SHA = "abcdef1234567890abcdef1234567890abcdef12";

function routes(served = VERSION_NEW, buildStatus = "stopped"): FakeRoute[] {
  const build = { build_uuid: "build-1", status: buildStatus, build_outcome: buildStatus === "stopped" ? "success" : null, created_on: "2026-10-03T10:00:00Z" };
  return [
    ["GET", /\/workers\/scripts$/, () => [{ id: WORKER, tag: TAG }]],
    ["GET", new RegExp(`/builds/workers/${TAG}/builds$`), () => [build]],
    [
      "GET",
      /\/workers\/scripts\/[^/]+\/versions$/,
      () => ({
        items: [
          { id: VERSION_OLD, number: 1, metadata: { created_on: "2026-10-01T10:00:00Z" }, annotations: { "workers/message": OLD_SHA } },
          { id: VERSION_NEW, number: 2, metadata: { created_on: "2026-10-03T10:00:00Z" }, annotations: { "workers/message": SHA_PUBLISHED } },
        ],
      }),
    ],
    ["GET", /\/workers\/scripts\/[^/]+\/deployments$/, () => ({ deployments: [{ id: "d-2", created_on: "2026-10-03T10:01:00Z", versions: [{ version_id: served, percentage: 100 }] }] })],
    ["POST", /\/workers\/scripts\/[^/]+\/deployments$/, () => ({ id: "d-3" })],
  ];
}

function rollbackDeps(served?: string, buildStatus?: string) {
  const http = fakeFetch(routes(served, buildStatus));
  return { deps: deps(http.fetch, fakeGit().run), calls: http.calls };
}

test("a rollback while a build runs is refused (busy): that build would deploy its newer version over it", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const running = rollbackDeps(VERSION_NEW, "running");
  await assert.rejects(
    rollbackSite(SLUG, { versionId: VERSION_OLD }, running.deps),
    (err: unknown) => err instanceof SiteError && err.code === "busy" && err.message === ROLLBACK_BUILD_RUNNING_SENTENCE,
  );
  assert.ok(running.calls.every((call) => call.method === "GET"), "nothing changed");
  assert.equal((await rollbackSite(SLUG, { versionId: VERSION_OLD }, rollbackDeps().deps)).kind, "plan");
});

test("a rollback right after a publish whose build is not listed yet is refused too, until that build is in", async (t) => {
  const workspace = operationsWorkspace(t);
  // Pushed two minutes ago (the fixed clock is 12:00): no version and no listed build of that commit yet.
  provisionedSite(workspace, { github: { lastPublishedSha: SHA_NEW, lastPublishedAt: "2026-10-03T11:58:00.000Z" } });
  const early = rollbackDeps();
  await assert.rejects(
    rollbackSite(SLUG, { versionId: VERSION_OLD }, early.deps),
    (err: unknown) => err instanceof SiteError && err.code === "busy" && err.message === ROLLBACK_BUILD_RUNNING_SENTENCE,
  );
  assert.ok(early.calls.every((call) => call.method === "GET"), "nothing changed");

  // Long after the push, a build that never came is no reason to wait; nor is a publish without a push time.
  updateSiteDeploy(SLUG, { github: { lastPublishedAt: "2026-10-03T11:00:00.000Z" } });
  assert.equal((await rollbackSite(SLUG, { versionId: VERSION_OLD }, rollbackDeps().deps)).kind, "plan");
  updateSiteDeploy(SLUG, { github: { lastPublishedAt: null } });
  assert.equal((await rollbackSite(SLUG, { versionId: VERSION_OLD }, rollbackDeps().deps)).kind, "plan");
});

test("buildWillDeploy: a recent push whose commit is already a version, or already built, is no reason to wait", (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { github: { lastPublishedSha: SHA_NEW, lastPublishedAt: "2026-10-03T11:58:00.000Z" } });
  const site = requireProvisioned(SLUG);
  const now = new Date("2026-10-03T12:00:00.000Z");
  const version = { id: VERSION_NEW, annotations: { "workers/message": SHA_NEW } };
  const built = { uuid: "b", state: "failed" as const, commitSha: SHA_NEW, branch: "main", createdOn: "2026-10-03T11:59:00Z", stoppedOn: null };
  assert.equal(buildWillDeploy(site, [], [], now), true);
  assert.equal(buildWillDeploy(site, [version], [], now), false);
  assert.equal(buildWillDeploy(site, [], [built], now), false);
});

test("a direct-deploy site: no build is ever to come, so a rollback right after its publish is planned and reads no builds (RS-SCALE-10)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, {
    directDeploy: true,
    cloudflare: { buildTriggerId: null },
    github: { lastPublishedSha: SHA_NEW, lastPublishedAt: "2026-10-03T11:58:00.000Z" },
  });
  const site = requireProvisioned(SLUG);
  assert.equal(buildWillDeploy(site, [], [], new Date("2026-10-03T12:00:00.000Z")), false);
  const fake = rollbackDeps();
  const answer = await rollbackSite(SLUG, { versionId: VERSION_OLD }, fake.deps);
  assert.equal(answer.kind, "plan");
  assert.ok(fake.calls.every((call) => !call.path.includes("/builds/")), "no Workers Builds call");
  const plan = (answer as { plan: OperationPlan }).plan;
  const done = await rollbackSite(SLUG, { versionId: VERSION_OLD, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.equal(done.kind, "done");
  assert.ok(fake.calls.some((call) => call.method === "POST" && call.path.endsWith("/deployments")), "the chosen version is deployed as today");
});

function planOf(answer: OperationResponse): OperationPlan {
  assert.equal(answer.kind, "plan");
  return (answer as { plan: OperationPlan }).plan;
}

test("the dialog lists the versions newest first, with their commit and the one served now", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const versions = await listRollbackVersions(SLUG, rollbackDeps().deps);
  assert.deepEqual(
    versions.map((version) => [version.id, version.number, version.sha, version.current]),
    [
      [VERSION_NEW, 2, SHA_PUBLISHED, true],
      [VERSION_OLD, 1, OLD_SHA, false],
    ],
  );
});

test("each version carries who published it and what changed, from the publish's own audit line (UXF-23, R-079)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const changed = { groups: ["pages", "theme"], fields: 4 };
  appendAudit(SLUG, { operation: "publish", action: auditAction.published(SHA_PUBLISHED), ok: true, sha: SHA_PUBLISHED, by: "s070s", changed });
  const versions = await listRollbackVersions(SLUG, rollbackDeps().deps);
  const current = versions.find((version) => version.id === VERSION_NEW);
  const old = versions.find((version) => version.id === VERSION_OLD);
  assert.deepEqual([current?.current, current?.publishedBy, current?.changed], [true, "s070s", changed]);
  assert.deepEqual([old?.current, old?.publishedBy, old?.changed], [false, null, null], "a version this editor did not publish has no summary");
});

test("the plan names the version and its commit; confirmed, the Worker serves it to everyone, the local content untouched", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const before = readFileSync(join(workspace.sites, SLUG, "content", "content.json"), "utf8");
  const dry = rollbackDeps();
  const plan = planOf(await rollbackSite(SLUG, { versionId: VERSION_OLD }, dry.deps));
  assert.equal(plan.steps[0].state, "will_create");
  assert.match(plan.steps[0].detail ?? "", /^Έκδοση 1 της .+, commit abcdef1\.$/);
  assert.deepEqual(plan.warnings, [ROLLBACK_WARNING]);
  assert.ok(dry.calls.every((call) => call.method === "GET"));

  const run = rollbackDeps();
  const done = await rollbackSite(SLUG, { versionId: VERSION_OLD, confirm: true, planHash: plan.planHash }, run.deps);
  assert.equal(done.kind, "done");
  const post = run.calls.find((call) => call.method === "POST");
  assert.equal(post?.path, `/accounts/${ACCOUNT}/workers/scripts/${WORKER}/deployments`);
  assert.deepEqual(post?.body, {
    strategy: "percentage",
    versions: [{ version_id: VERSION_OLD, percentage: 100 }],
    annotations: { "workers/message": "restoria rollback to abcdef1" },
  });
  assert.equal(readFileSync(join(workspace.sites, SLUG, "content", "content.json"), "utf8"), before);
  const audit = readAudit(SLUG);
  assert.ok(audit.some((line) => line.operation === "rollback" && line.action === "confirmed by the operator"));
  assert.ok(!JSON.stringify(audit).includes(TOKEN));
});

/** The routes of `routes()` with a Cloudflare answer of 500 for `method` on `path` put first. */
function refusedRollbackDeps(method: string, path: RegExp) {
  const refusal: FakeRoute = [method, path, () => new Response(JSON.stringify({ success: false, errors: [{ code: 1000, message: "boom" }] }), { status: 500, headers: { "content-type": "application/json" } })];
  const http = fakeFetch([refusal, ...routes()]);
  return { deps: deps(http.fetch, fakeGit().run), calls: http.calls };
}

test("AUD-07-b-006: a deployVersion Cloudflare refuses (500) is provider_error with R1 failed, and the local content stays", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const before = readFileSync(join(workspace.sites, SLUG, "content", "content.json"), "utf8");
  const plan = planOf(await rollbackSite(SLUG, { versionId: VERSION_OLD }, rollbackDeps().deps));
  const refused = refusedRollbackDeps("POST", /\/workers\/scripts\/[^/]+\/deployments$/);
  const err = await rollbackSite(SLUG, { versionId: VERSION_OLD, confirm: true, planHash: plan.planHash }, refused.deps).catch((caught: unknown) => caught);
  assert.ok(err instanceof SiteError, String(err));
  assert.equal(err.code, "provider_error");
  assert.deepEqual((err.details.steps as OperationPlan["steps"]).map((step) => [step.id, step.state]), [["R1", "failed"]]);
  assert.equal(refused.calls.filter((call) => call.method === "POST").length, 1, "the switch was asked for once");
  assert.equal(readFileSync(join(workspace.sites, SLUG, "content", "content.json"), "utf8"), before);
});

test("AUD-07-b-006: a versions list Cloudflare refuses (500) is provider_error and nothing is posted", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await rollbackSite(SLUG, { versionId: VERSION_OLD }, rollbackDeps().deps));
  const refused = refusedRollbackDeps("GET", /\/workers\/scripts\/[^/]+\/versions$/);
  await assert.rejects(rollbackSite(SLUG, { versionId: VERSION_OLD }, refused.deps), (err: unknown) => err instanceof SiteError && err.code === "provider_error");
  await assert.rejects(
    rollbackSite(SLUG, { versionId: VERSION_OLD, confirm: true, planHash: plan.planHash }, refused.deps),
    (err: unknown) => err instanceof SiteError && err.code === "provider_error",
  );
  assert.ok(refused.calls.every((call) => call.method === "GET"), "nothing is posted");
});

test("AUD-07-b-006: a rollback without publishing settings is not_configured and calls nothing", async (t) => {
  const workspace = operationsWorkspace(t, false);
  provisionedSite(workspace);
  const fake = rollbackDeps();
  await assert.rejects(rollbackSite(SLUG, { versionId: VERSION_OLD }, fake.deps), (err: unknown) => err instanceof SiteError && err.code === "not_configured");
  assert.equal(fake.calls.length, 0);
});

test("the version already served is «υπάρχει ήδη» and nothing is sent", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await rollbackSite(SLUG, { versionId: VERSION_NEW }, rollbackDeps().deps));
  assert.equal(plan.steps[0].state, "exists");
  const run = rollbackDeps();
  await rollbackSite(SLUG, { versionId: VERSION_NEW, confirm: true, planHash: plan.planHash }, run.deps);
  assert.ok(run.calls.every((call) => call.method === "GET"));
});

test("an unknown version, a malformed id and an offline site are refused", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const unknown = "bbbbbbbb-0000-4000-8000-000000000009";
  await assert.rejects(rollbackSite(SLUG, { versionId: unknown }, rollbackDeps().deps), (err: unknown) => err instanceof SiteError && err.code === "invalid_request");
  assert.throws(() => parseRollbackRequest({ versionId: "../../x" }), (err: unknown) => err instanceof SiteError && err.details.field === "versionId");
  assert.equal(parseRollbackRequest({ versionId: VERSION_OLD.toUpperCase() }).versionId, VERSION_OLD);

  updateSiteDeploy(SLUG, { offline: true });
  const fake = rollbackDeps();
  await assert.rejects(rollbackSite(SLUG, { versionId: VERSION_OLD }, fake.deps), (err: unknown) => err instanceof SiteError && err.code === "offline");
  assert.equal(fake.calls.length, 0);
});

test("versionSha reads a commit from the message only; servedVersionId picks the version most visitors get", () => {
  assert.equal(versionSha({ id: "v", annotations: { "workers/message": SHA_PUBLISHED } }), SHA_PUBLISHED);
  assert.equal(versionSha({ id: "v", annotations: { "workers/message": "Abc1234" } }), "abc1234");
  assert.equal(versionSha({ id: "v", annotations: { "workers/message": "Automatic deployment" } }), null);
  assert.equal(versionSha({ id: "v" }), null);
  assert.equal(servedVersionId(null), null);
  assert.equal(
    servedVersionId({
      id: "d",
      versions: [
        { version_id: "a", percentage: 10 },
        { version_id: "b", percentage: 90 },
      ],
    }),
    "b",
  );
});
