import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { createSite, readSite, saveSiteContent, updateSiteDeploy } from "../lib/sites";
import { readAudit } from "./audit";
import type { HttpFetch } from "./http";
import {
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
  URL_OF_SITE,
  VERSION_NEW,
  VERSION_OLD,
  WORKER,
  type FakeRoute,
} from "./operations-fixture";
import {
  BUILD_FAILED_SENTENCE,
  BUILD_NOT_STARTED_SENTENCE,
  DIRECT_UPLOAD_FAILED_SENTENCE,
  BUILD_STOPPED_SENTENCE,
  parseStatusRequest,
  readPublishStatus,
  REPORT_AFTER_NEXT_PUBLISH_SENTENCE,
  STILL_REACHABLE_SENTENCE,
  type StatusDeps,
} from "./site-status";
import { PUBLISH_BADGE_LABELS } from "./types";

/**
 * «Κατάσταση δημοσίευσης…» (plan 35 WP4): the badge merged from fake Workers Builds builds, versions, deployments,
 * the workers.dev state and the live `/build-info.json` — read-only, no real network call.
 */

interface Scenario {
  builds?: Array<{ status: string; outcome: string | null; sha: string; at: string }>;
  served?: string;
  workersDev?: boolean;
  /** The custom domains attached to the Worker (none by default). */
  domains?: string[];
  liveSha?: string | null;
  /** The lines of a failed build's log (`[time, text]` each); the log is read only for a failed build. */
  logLines?: string[];
}

function routes(scenario: Scenario): FakeRoute[] {
  const builds = (scenario.builds ?? [{ status: "stopped", outcome: "success", sha: SHA_PUBLISHED, at: "2026-10-03T10:00:00Z" }]).map((build, index) => ({
    build_uuid: `build-${index}`,
    status: build.status,
    build_outcome: build.outcome,
    created_on: build.at,
    build_trigger_metadata: { commit_hash: build.sha, branch: "main" },
  }));
  return [
    ["GET", /\/workers\/scripts$/, () => [{ id: "other", tag: "x" }, { id: WORKER, tag: TAG }]],
    ["GET", new RegExp(`/builds/workers/${TAG}/builds$`), () => builds],
    [
      "GET",
      /\/workers\/scripts\/[^/]+\/versions$/,
      () => ({
        items: [
          { id: VERSION_OLD, number: 1, metadata: { created_on: "2026-10-01T10:00:00Z" }, annotations: { "workers/message": "0000000" } },
          { id: VERSION_NEW, number: 2, metadata: { created_on: "2026-10-03T10:00:00Z" }, annotations: { "workers/message": SHA_PUBLISHED } },
        ],
      }),
    ],
    [
      "GET",
      /\/workers\/scripts\/[^/]+\/deployments$/,
      () => ({ deployments: [{ id: "d-1", created_on: "2026-10-03T10:01:00Z", versions: [{ version_id: scenario.served ?? VERSION_NEW, percentage: 100 }] }] }),
    ],
    ["GET", /\/workers\/scripts\/[^/]+\/subdomain$/, () => ({ enabled: scenario.workersDev ?? true, previews_enabled: false })],
    ["GET", /\/builds\/builds\/[^/]+\/logs$/, () => ({ lines: (scenario.logLines ?? []).map((line) => ["2026-10-03T11:00:01Z", line]) })],
    ["GET", /\/workers\/domains$/, () => (scenario.domains ?? []).map((hostname, index) => ({ id: `dom-${index}`, hostname, service: WORKER }))],
  ];
}

function statusDeps(scenario: Scenario, extra: Partial<StatusDeps> = {}) {
  const liveSha = scenario.liveSha === undefined ? SHA_PUBLISHED : scenario.liveSha;
  const http = fakeFetch(routes(scenario), liveSha);
  return { deps: { ...deps(http.fetch, fakeGit().run), ...extra } as StatusDeps, calls: http.calls };
}

test("a site never published is «Μόνο στον υπολογιστή» without any network call", async (t) => {
  operationsWorkspace(t);
  createSite({ slug: SLUG, displayName: "Δρ Δοκιμή", source: { kind: "blank", vertical: "doctor" } });
  const fake = statusDeps({});
  const status = await readPublishStatus(SLUG, {}, fake.deps);
  assert.equal(status.badge, "local_only");
  assert.equal(PUBLISH_BADGE_LABELS[status.badge], "Μόνο στον υπολογιστή");
  assert.equal(status.checkedAt, "2026-10-03T12:00:00.000Z");
  assert.equal(fake.calls.length, 0);
});

test("an offline site is «Κρυφός από το κοινό» once Cloudflare confirms nobody can reach it (two GETs)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { offline: true });
  const fake = statusDeps({ workersDev: false });
  assert.equal((await readPublishStatus(SLUG, {}, fake.deps)).badge, "offline");
  assert.deepEqual(
    fake.calls.map((call) => `${call.method} ${call.path.split("/").pop()}`),
    ["GET subdomain", "GET domains"],
  );
});

test("an offline site that answers again (a build deployed after it went offline) is a failure saying so", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { offline: true });
  const reachable = await readPublishStatus(SLUG, {}, statusDeps({ workersDev: true }).deps);
  assert.equal(reachable.badge, "failed");
  assert.equal(reachable.failure, STILL_REACHABLE_SENTENCE);
  const domain = await readPublishStatus(SLUG, {}, statusDeps({ workersDev: false, domains: ["dr-dokimi.gr"] }).deps);
  assert.equal(domain.failure, STILL_REACHABLE_SENTENCE, "an attached domain answers too");
});

test("the published commit live, its build done and the newest version served is «Online»; every call is a GET", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = statusDeps({});
  const status = await readPublishStatus(SLUG, {}, fake.deps);
  assert.equal(status.badge, "online");
  assert.equal(status.liveSha, SHA_PUBLISHED);
  assert.equal(status.publishedSha, SHA_PUBLISHED);
  assert.equal(status.building, false);
  assert.equal(status.failure, null);
  assert.ok(fake.calls.every((call) => call.method === "GET"));
  assert.ok(fake.calls.filter((call) => call.authorization !== null).every((call) => call.authorization === `Bearer ${TOKEN}`));
  // The live site is asked without the Cloudflare key.
  assert.equal(fake.calls.find((call) => call.url.endsWith("/build-info.json"))?.authorization, null);
  const audit = readAudit(SLUG);
  assert.ok(audit.some((line) => line.action === "site GET /build-info.json" && line.ok));
  assert.ok(!JSON.stringify(audit).includes(TOKEN));
});

const DIRECT_SITE = { directDeploy: true, cloudflare: { buildTriggerId: null } } as const;

test("a direct-deploy site: the status reads versions and the active deployment, never Workers Builds (RS-SCALE-10)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, DIRECT_SITE);
  const served = statusDeps({});
  const online = await readPublishStatus(SLUG, {}, served.deps);
  assert.equal(online.badge, "online", "the version of the published commit is the one served");
  assert.equal(online.building, false);
  assert.equal(online.build, null);
  assert.ok(served.calls.every((call) => call.method === "GET" && !call.path.includes("/builds/")), "no Workers Builds call");

  // The published commit has no version yet (the upload did not finish): not live yet.
  updateSiteDeploy(SLUG, { github: { lastPublishedSha: SHA_NEW } });
  const missing = statusDeps({ liveSha: SHA_PUBLISHED });
  const waiting = await readPublishStatus(SLUG, {}, missing.deps);
  assert.equal(waiting.badge, "building");
  assert.ok(missing.calls.every((call) => !call.path.includes("/builds/")));

  // A version of the published commit exists but an older one is served (after «Επαναφορά έκδοσης…»).
  updateSiteDeploy(SLUG, { github: { lastPublishedSha: SHA_PUBLISHED } });
  const older = await readPublishStatus(SLUG, {}, statusDeps({ served: VERSION_OLD }).deps);
  assert.equal(older.badge, "older_version_online");
});

test("a direct-deploy commit no version holds is «Κατασκευάζεται…» only while the build and upload can still run (RS-SCALE-10)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, DIRECT_SITE);
  // Now is 12:00; the local build (20 min) and the upload (10 min) both time out within 30 minutes.
  updateSiteDeploy(SLUG, { github: { lastPublishedSha: SHA_NEW, lastPublishedAt: "2026-10-03T11:40:00.000Z" } });
  const recent = await readPublishStatus(SLUG, {}, statusDeps({ liveSha: SHA_PUBLISHED }).deps);
  assert.equal(recent.badge, "building");

  updateSiteDeploy(SLUG, { github: { lastPublishedAt: "2026-10-03T11:20:00.000Z" } });
  const stuck = await readPublishStatus(SLUG, {}, statusDeps({ liveSha: SHA_PUBLISHED }).deps);
  assert.equal(stuck.building, false);
  assert.equal(stuck.failure, DIRECT_UPLOAD_FAILED_SENTENCE);
  assert.deepEqual(stuck.build, { id: null, state: "not_started", startedAt: null });
});

test("AUD-07-a-002: a direct-deploy upload that failed here is «failed» at once, with the direct sentence", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, DIRECT_SITE);
  // Now is 12:00, one minute after the push; the record names the published commit.
  updateSiteDeploy(SLUG, { github: { lastPublishedSha: SHA_NEW, lastPublishedAt: "2026-10-03T11:59:00.000Z", directUploadFailedSha: SHA_NEW } });
  const failed = await readPublishStatus(SLUG, {}, statusDeps({ liveSha: SHA_PUBLISHED }).deps);
  assert.equal(failed.badge, "failed");
  assert.equal(failed.building, false);
  assert.deepEqual(failed.build, { id: null, state: "not_started", startedAt: null });
  assert.equal(failed.failure, DIRECT_UPLOAD_FAILED_SENTENCE);

  // Without the record the upload may still be running.
  updateSiteDeploy(SLUG, { github: { directUploadFailedSha: null } });
  const waiting = await readPublishStatus(SLUG, {}, statusDeps({ liveSha: SHA_PUBLISHED }).deps);
  assert.equal(waiting.badge, "building");

  // With no record, 31 minutes on, the time window decides, and the sentence is the direct road's.
  updateSiteDeploy(SLUG, { github: { lastPublishedAt: "2026-10-03T11:29:00.000Z" } });
  const late = await readPublishStatus(SLUG, {}, statusDeps({ liveSha: SHA_PUBLISHED }).deps);
  assert.equal(late.build?.state, "not_started");
  assert.equal(late.failure, DIRECT_UPLOAD_FAILED_SENTENCE);
});

test("a running build is «Κατασκευάζεται…», and so is a push whose build is not listed yet", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { github: { lastPublishedSha: SHA_NEW } });
  const running = statusDeps({ builds: [{ status: "running", outcome: null, sha: SHA_NEW, at: "2026-10-03T11:59:00Z" }] });
  const first = await readPublishStatus(SLUG, {}, running.deps);
  assert.equal(first.badge, "building");
  assert.equal(first.building, true);
  // The status dialog counts «Κατασκευάζεται… 0:42» from the build's own start (plan 62 H1).
  assert.deepEqual(first.build, { id: "build-0", state: "building", startedAt: "2026-10-03T11:59:00Z" });

  const notListed = statusDeps({});
  const second = await readPublishStatus(SLUG, {}, notListed.deps);
  assert.equal(second.badge, "building");
  assert.equal(second.liveSha, SHA_PUBLISHED);
});

/** Ten finished builds of the owner's own /admin publishes, newest last; the newest is `last`'s outcome. */
function ownerBuilds(last: "success" | "fail" = "success"): NonNullable<Scenario["builds"]> {
  return Array.from({ length: 10 }, (_, index) => ({
    status: "stopped",
    outcome: index === 9 ? last : "success",
    sha: `${"b".repeat(39)}${index}`,
    at: `2026-10-03T11:${String(10 + index).padStart(2, "0")}:00Z`,
  }));
}

test("ten /admin publishes after the editor's push: its build is no longer listed, and that is not «Κατασκευάζεται…»", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { mode: "owner-editing", github: { lastPublishedAt: "2026-10-03T09:00:00.000Z" } });
  const liveSha = `${"b".repeat(39)}9`;
  const settled = await readPublishStatus(SLUG, {}, statusDeps({ builds: ownerBuilds(), liveSha }).deps);
  assert.equal(settled.building, false);
  assert.equal(settled.badge, "online");
  // The owner's newest build failing is shown, not hidden behind «Κατασκευάζεται…».
  const failed = await readPublishStatus(SLUG, {}, statusDeps({ builds: ownerBuilds("fail"), liveSha: `${"b".repeat(39)}8` }).deps);
  assert.equal(failed.badge, "failed");
  assert.equal(failed.failure, BUILD_FAILED_SENTENCE);
  // A record from before push times were kept: a full page without the commit's build means it is older.
  updateSiteDeploy(SLUG, { github: { lastPublishedAt: null } });
  assert.equal((await readPublishStatus(SLUG, {}, statusDeps({ builds: ownerBuilds(), liveSha }).deps)).building, false);
});

test("a push two minutes old whose build is not listed yet is «Κατασκευάζεται…», even behind a full page of older builds", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { github: { lastPublishedSha: SHA_NEW, lastPublishedAt: "2026-10-03T11:58:00.000Z" } });
  const status = await readPublishStatus(SLUG, {}, statusDeps({ builds: ownerBuilds(), liveSha: SHA_PUBLISHED }).deps);
  assert.equal(status.building, true);
  assert.equal(status.badge, "building");
});

test("a failed or stopped build is «Αποτυχία δημοσίευσης» with its Greek sentence", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { github: { lastPublishedSha: SHA_NEW } });
  const failed = await readPublishStatus(SLUG, {}, statusDeps({ builds: [{ status: "stopped", outcome: "fail", sha: SHA_NEW, at: "2026-10-03T11:00:00Z" }] }).deps);
  assert.equal(failed.badge, "failed");
  assert.equal(failed.failure, BUILD_FAILED_SENTENCE);
  const stopped = await readPublishStatus(SLUG, {}, statusDeps({ builds: [{ status: "stopped", outcome: "cancelled", sha: SHA_NEW, at: "2026-10-03T11:00:00Z" }] }).deps);
  assert.equal(stopped.failure, BUILD_STOPPED_SENTENCE);
  assert.deepEqual(stopped.build, { id: "build-0", state: "cancelled", startedAt: "2026-10-03T11:00:00Z" });
  // «Νέα κατασκευή» sits beside «Ανανέωση» in this dialog (plan 62 item 20): both sentences name it.
  for (const sentence of [BUILD_FAILED_SENTENCE, BUILD_STOPPED_SENTENCE]) assert.match(sentence, /«Νέα κατασκευή»/);
});

test("a push older than three minutes whose build Cloudflare never listed is «Αποτυχία δημοσίευσης»: not started (plan 62 item 20)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { github: { lastPublishedSha: SHA_NEW, lastPublishedAt: "2026-10-03T11:56:00.000Z" } });
  const status = await readPublishStatus(SLUG, {}, statusDeps({ liveSha: SHA_PUBLISHED }).deps);
  assert.equal(status.building, false);
  assert.equal(status.badge, "failed");
  assert.equal(status.failure, BUILD_NOT_STARTED_SENTENCE);
  assert.deepEqual(status.build, { id: null, state: "not_started", startedAt: null });
  assert.match(BUILD_NOT_STARTED_SENTENCE, /^Το Cloudflare δεν ξεκίνησε κατασκευή/);
  // Within the three minutes it is still on its way.
  updateSiteDeploy(SLUG, { github: { lastPublishedAt: "2026-10-03T11:58:00.000Z" } });
  const early = await readPublishStatus(SLUG, {}, statusDeps({ liveSha: SHA_PUBLISHED }).deps);
  assert.equal(early.badge, "building");
  // Live already (built some other way): nothing is missing.
  updateSiteDeploy(SLUG, { github: { lastPublishedAt: "2026-10-03T11:00:00.000Z" } });
  assert.equal((await readPublishStatus(SLUG, {}, statusDeps({ liveSha: SHA_NEW }).deps)).failure, null);
});

test("an older version served (after a rollback) is «Δημοσιευμένη παλαιότερη έκδοση»", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const status = await readPublishStatus(SLUG, {}, statusDeps({ served: VERSION_OLD, liveSha: "0".repeat(40) }).deps);
  assert.equal(status.badge, "older_version_online");
});

/** The local document's switch «Εκτός μηχανών αναζήτησης» saved as `noindex`. */
function saveNoindex(noindex: boolean): void {
  const site = readSite(SLUG);
  saveSiteContent(SLUG, { ...site.content, identity: { ...site.content.identity, noindex } }, { ifMatch: { siteId: site.meta.siteId, revision: site.meta.revision }, reason: "manual" });
}

/** The status' deps with the live site's `/build-info.json` answering with `X-Robots-Tag` set to `robots` (none: no header). */
function statusDepsWithRobots(scenario: Scenario, robots: string | null): StatusDeps {
  const base = statusDeps(scenario).deps;
  const fetch: HttpFetch = async (url, init) => {
    const response = await base.fetch(url, init);
    if (!url.startsWith(URL_OF_SITE) || robots === null) return response;
    const headers = new Headers(response.headers);
    headers.set("x-robots-tag", robots);
    return new Response(await response.text(), { status: response.status, headers });
  };
  return { ...base, fetch };
}

test("an older version that is hidden while the local setting is open sets olderVersionHidden; no header or an online site does not (AUD-07-d-001)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  saveNoindex(false);
  const older: Scenario = { served: VERSION_OLD, liveSha: "0".repeat(40) };
  const hidden = await readPublishStatus(SLUG, {}, statusDepsWithRobots(older, "noindex, nofollow"));
  assert.equal(hidden.badge, "older_version_online");
  assert.equal(hidden.olderVersionHidden, true);
  const noHeader = await readPublishStatus(SLUG, {}, statusDepsWithRobots(older, null));
  assert.equal(noHeader.olderVersionHidden, undefined);
  const online = await readPublishStatus(SLUG, {}, statusDepsWithRobots({ liveSha: SHA_PUBLISHED }, "noindex"));
  assert.equal(online.olderVersionHidden, undefined);
  saveNoindex(true);
  const bothHidden = await readPublishStatus(SLUG, {}, statusDepsWithRobots(older, "noindex"));
  assert.equal(bothHidden.olderVersionHidden, undefined, "the local setting is hidden too: nothing to warn about");
});

test("local saves after the last publish are «Μη δημοσιευμένες αλλαγές»", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { github: { publishedRevision: 5 } });
  const status = await readPublishStatus(SLUG, {}, statusDeps({}).deps);
  assert.equal(status.badge, "unpublished_changes");
  assert.equal(status.revision, 0);
  assert.equal(status.publishedRevision, 5);
});

test("workers.dev switched off with no custom domain means nobody can reach it: «Κρυφός από το κοινό»", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  assert.equal((await readPublishStatus(SLUG, {}, statusDeps({ workersDev: false }).deps)).badge, "offline");
  updateSiteDeploy(SLUG, { domain: "dr-dokimi.gr" });
  assert.equal((await readPublishStatus(SLUG, {}, statusDeps({ workersDev: false }).deps)).badge, "online");
});

const DOMAIN = "dr-dokimi.gr";
const DOMAIN_URL = `https://${DOMAIN}`;

/**
 * `inner` (the fake Cloudflare and workers.dev) with the site's custom domain in front of it: the domain answers
 * `domainSha` (nothing when `null`: its certificate is not ready yet), and workers.dev answers only while `workersDevUp`.
 * `asked` lists every address of the live site that was asked, in order.
 */
function withDomain(inner: HttpFetch, options: { domainSha: string | null; workersDevUp: boolean }): { fetch: HttpFetch; asked: string[] } {
  const asked: string[] = [];
  const fetch: HttpFetch = async (url, init) => {
    if (url.startsWith(`${DOMAIN_URL}/`)) {
      asked.push(url);
      if (options.domainSha === null) return new Response("", { status: 525 });
      return new Response(JSON.stringify({ commitSha: options.domainSha, builtAt: "2026-10-03T10:00:00.000Z" }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.startsWith(`${URL_OF_SITE}/`)) {
      asked.push(url);
      if (!options.workersDevUp) return new Response("not found", { status: 404 });
    }
    return inner(url, init);
  };
  return { fetch, asked };
}

function domainDeps(scenario: Scenario, options: { domainSha: string | null; workersDevUp: boolean }, extra: Partial<StatusDeps> = {}) {
  const http = fakeFetch(routes(scenario), scenario.liveSha === undefined ? SHA_PUBLISHED : scenario.liveSha);
  const front = withDomain(http.fetch, options);
  return { deps: { ...deps(front.fetch, fakeGit().run), ...extra } as StatusDeps, asked: front.asked };
}

test("with a domain attached, the live site is read at the domain: it still answers once workers.dev is turned off (A8)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  const off = domainDeps({ workersDev: false }, { domainSha: SHA_PUBLISHED, workersDevUp: false });
  const status = await readPublishStatus(SLUG, {}, off.deps);
  assert.equal(status.liveSha, SHA_PUBLISHED, "the version is read from the domain");
  assert.equal(status.badge, "online");
  assert.equal(status.url, DOMAIN_URL, "the status names the address that is live");
  assert.deepEqual(off.asked, [`${DOMAIN_URL}/build-info.json`], "workers.dev is not asked when the domain answers");
  const audit = readAudit(SLUG);
  assert.equal(audit.filter((line) => line.action === "site GET /build-info.json" && line.ok).length, 1);
});

test("a domain that does not answer yet (its certificate is on its way) falls back to workers.dev while that is on", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  const waiting = domainDeps({}, { domainSha: null, workersDevUp: true });
  const status = await readPublishStatus(SLUG, {}, waiting.deps);
  assert.equal(status.liveSha, SHA_PUBLISHED);
  assert.equal(status.badge, "online");
  assert.deepEqual(waiting.asked, [`${DOMAIN_URL}/build-info.json`, `${URL_OF_SITE}/build-info.json`], "the domain first, then workers.dev");
  // Neither answers: both were asked, and the site names no version.
  const down = domainDeps({}, { domainSha: null, workersDevUp: false });
  const silent = await readPublishStatus(SLUG, {}, down.deps);
  assert.equal(silent.liveSha, null);
  assert.deepEqual(down.asked, [`${DOMAIN_URL}/build-info.json`, `${URL_OF_SITE}/build-info.json`]);
});

test("the post-deploy report reads its pages at the address that answered", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  const reportedAt: string[] = [];
  const postDeployReport = async (_slug: string, url: string) => {
    reportedAt.push(url);
    return [];
  };
  await readPublishStatus(SLUG, { report: true }, domainDeps({ workersDev: false }, { domainSha: SHA_PUBLISHED, workersDevUp: false }, { postDeployReport }).deps);
  await readPublishStatus(SLUG, { report: true }, domainDeps({}, { domainSha: null, workersDevUp: true }, { postDeployReport }).deps);
  assert.deepEqual(reportedAt, [DOMAIN_URL, URL_OF_SITE], "the domain, then workers.dev while the domain's certificate is not ready");
});

test("with unpublished changes the post-deploy report is not run: the answer says it comes after the next publish", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { github: { publishedRevision: 5 } });
  let calls = 0;
  const postDeployReport = async () => {
    calls += 1;
    return [];
  };
  const status = await readPublishStatus(SLUG, { report: true }, statusDeps({}, { postDeployReport }).deps);
  assert.equal(status.badge, "unpublished_changes");
  assert.equal(calls, 0, "the report would read the local pages, not the live ones");
  assert.deepEqual(status.report, [REPORT_AFTER_NEXT_PUBLISH_SENTENCE]);
});

test("an attached site whose address is its domain is asked once, not twice", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { mode: "attached", url: DOMAIN_URL, domain: DOMAIN });
  const answers = domainDeps({}, { domainSha: SHA_PUBLISHED, workersDevUp: false });
  const status = await readPublishStatus(SLUG, {}, answers.deps);
  assert.equal(status.liveSha, SHA_PUBLISHED);
  assert.equal(status.url, DOMAIN_URL);
  assert.deepEqual(answers.asked, [`${DOMAIN_URL}/build-info.json`]);
});

test("a live site that does not answer leaves liveSha null; the post-deploy report runs only when asked and live", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const silent = await readPublishStatus(SLUG, {}, statusDeps({ liveSha: null, builds: [{ status: "stopped", outcome: "success", sha: SHA_PUBLISHED, at: "2026-10-03T10:00:00Z" }] }).deps);
  assert.equal(silent.liveSha, null);
  assert.equal(silent.badge, "online");

  const asked: string[] = [];
  const postDeployReport = async (slug: string, url: string) => {
    asked.push(`${slug} ${url}`);
    return ["Η σελίδα /el/ δεν έχει περιγραφή."];
  };
  const withReport = await readPublishStatus(SLUG, { report: true }, statusDeps({}, { postDeployReport }).deps);
  assert.deepEqual(withReport.report, ["Η σελίδα /el/ δεν έχει περιγραφή."]);
  assert.equal(asked.length, 1);
  const notAsked = await readPublishStatus(SLUG, {}, statusDeps({}, { postDeployReport }).deps);
  assert.equal(notAsked.report, undefined);
  const notLive = await readPublishStatus(SLUG, { report: true }, statusDeps({ liveSha: null }, { postDeployReport }).deps);
  assert.equal(notLive.report, undefined);
  assert.equal(asked.length, 1);
});

test("without publishing settings a published site's status is not_configured; parseStatusRequest checks its field", async (t) => {
  const workspace = operationsWorkspace(t, false);
  provisionedSite(workspace);
  await assert.rejects(readPublishStatus(SLUG, {}, statusDeps({}).deps), (err: unknown) => err instanceof SiteError && err.code === "not_configured");
  assert.deepEqual(parseStatusRequest({ report: true }), { report: true });
  assert.throws(() => parseStatusRequest({ report: "yes" }), (err: unknown) => err instanceof SiteError && err.code === "invalid_request");
});

// RS-SCALE-08: a build that failed because Cloudflare refused the build key is told apart, so the dashboard can queue the repair.
const FAILED_BUILD = [{ status: "stopped", outcome: "fail", sha: SHA_NEW, at: "2026-10-03T11:00:00Z" }];
const SECRET_LOOKING_VALUE = "k9Zq3Vn8Lp2Xw7Rt5Yb1Hc4Jd6Fg0MsAeUoIiKx";

test("a failed build whose log says the build token was deleted or rolled is marked buildKeyRefused; no key value is kept (AC-003)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { github: { lastPublishedSha: SHA_NEW } });
  const fake = statusDeps({
    builds: FAILED_BUILD,
    logLines: ["Cloning repository…", `Failed: The build token selected for this build has been deleted or rolled. (${SECRET_LOOKING_VALUE})`],
  });
  const status = await readPublishStatus(SLUG, {}, fake.deps);
  assert.equal(status.badge, "failed");
  assert.equal(status.buildKeyRefused, true);
  assert.ok(fake.calls.every((call) => call.method === "GET"), "the log is only read");
  const kept = JSON.stringify([status, readAudit(SLUG)]);
  assert.ok(!kept.includes(SECRET_LOOKING_VALUE), "the status and the audit log hold the verdict, never the log's text");
  assert.ok(!kept.includes(TOKEN));
});

test("a failed build for another reason, a failed build with no log, and a build that did not fail are not buildKeyRefused", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { github: { lastPublishedSha: SHA_NEW } });
  const other = await readPublishStatus(SLUG, {}, statusDeps({ builds: FAILED_BUILD, logLines: ["Failed: npm run build exited with code 1"] }).deps);
  assert.equal(other.buildKeyRefused, false);
  const noLog = await readPublishStatus(SLUG, {}, statusDeps({ builds: FAILED_BUILD }).deps);
  assert.equal(noLog.buildKeyRefused, false);
  const fine = statusDeps({});
  assert.equal((await readPublishStatus(SLUG, {}, fine.deps)).buildKeyRefused, false);
  assert.ok(!fine.calls.some((call) => call.path.endsWith("/logs")), "a build that did not fail is not read about");
});
