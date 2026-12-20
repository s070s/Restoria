import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { NO_CLOUDFLARE_ACCESS_SENTENCE } from "../lib/deploy-settings";
import { publishInfoOf, readSitePublishInfo } from "../lib/publish-overview";
import { createSite, readSiteDeploy, readSiteDeployAndHandoff, readSiteHandoff, trashSite, updateSiteDeploy } from "../lib/sites";
import {
  ACCOUNT,
  deps,
  envelope,
  fakeFetch,
  fakeGit,
  operationsWorkspace,
  SHA_NEW,
  SHA_PUBLISHED,
  SLUG,
  TAG,
  TRIGGER,
  URL_OF_SITE,
  type FakeRoute,
} from "./operations-fixture";
import { siteRepoDir } from "./publish-checkout";
import { ATTACHED_NO_ANSWER_SENTENCE, attachedNotLiveSentence, readPublishStatus, STILL_REACHABLE_SENTENCE } from "./site-status";

/**
 * «Κατάσταση δημοσίευσης…» of an attached site (plan 36): from its live `/build-info.json` against the pushed commit
 * only — no Cloudflare API call but the read-only look for access (`GET /accounts`) — with a fake `fetch`.
 */

const NOW = Date.parse("2026-10-03T12:00:00.000Z");

function listEnvelope(items: readonly unknown[]): Response {
  const info = { page: 1, per_page: 50, count: items.length, total_count: items.length, total_pages: 1 };
  return new Response(JSON.stringify(envelope(items, info)), { status: 200, headers: { "content-type": "application/json" } });
}

const NO_ACCOUNTS: FakeRoute[] = [["GET", /^\/accounts$/, () => listEnvelope([])]];

/** An attached site published at `SHA_PUBLISHED` (revision 0), pushed `pushedMinutesAgo` minutes ago (`null`: unknown). */
function attachedSite(t: TestContext, pushedMinutesAgo: number | null): void {
  operationsWorkspace(t);
  createSite({ slug: SLUG, displayName: "Δρ Δοκιμή", source: { kind: "blank", vertical: "doctor" } });
  const lastPublishedAt = pushedMinutesAgo === null ? null : new Date(NOW - pushedMinutesAgo * 60_000).toISOString();
  updateSiteDeploy(SLUG, {
    mode: "attached",
    github: { repo: `s070s/${SLUG}`, lastPublishedSha: SHA_PUBLISHED, publishedRevision: 0, lastPublishedAt },
    url: URL_OF_SITE,
  });
}

async function status(liveSha: string | null, routes: readonly FakeRoute[] = NO_ACCOUNTS) {
  const http = fakeFetch(routes, liveSha);
  const answer = await readPublishStatus(SLUG, {}, deps(http.fetch, fakeGit().run));
  return { answer, paths: http.calls.map((call) => call.path) };
}

test("the pushed commit live: «Online», and Cloudflare is asked nothing but whether the key reaches it", async (t) => {
  attachedSite(t, 30);
  const { answer, paths } = await status(SHA_PUBLISHED);
  assert.equal(answer.badge, "online");
  assert.equal(answer.liveSha, SHA_PUBLISHED);
  assert.equal(answer.failure, null);
  assert.deepEqual(paths, ["/accounts", "/build-info.json"]);
});

test("another commit live: building while the push is recent, then failed with both commits named", async (t) => {
  attachedSite(t, 2);
  const recent = await status(SHA_NEW);
  assert.equal(recent.answer.badge, "building");
  assert.equal(recent.answer.building, true);

  updateSiteDeploy(SLUG, { github: { lastPublishedAt: new Date(NOW - 30 * 60_000).toISOString() } });
  const late = await status(SHA_NEW);
  assert.equal(late.answer.badge, "failed");
  assert.equal(late.answer.failure, attachedNotLiveSentence(SHA_NEW, SHA_PUBLISHED));
  assert.match(late.answer.failure ?? "", /2222222.*1111111/);
});

test("no /build-info.json answer: failed, saying so", async (t) => {
  attachedSite(t, null);
  const { answer } = await status(null);
  assert.equal(answer.badge, "failed");
  assert.equal(answer.failure, ATTACHED_NO_ANSWER_SENTENCE);
});

test("an attached site marked offline is «Κρυφός από το κοινό» only while Cloudflare says nothing answers", async (t) => {
  attachedSite(t, 30);
  updateSiteDeploy(SLUG, { offline: true, cloudflare: { accountId: ACCOUNT, workerName: SLUG, buildTriggerId: TRIGGER } });
  const worker = (workersDev: boolean): FakeRoute[] => [
    ["GET", /\/workers\/scripts\/[^/]+\/subdomain$/, () => ({ enabled: workersDev, previews_enabled: false })],
    ["GET", /\/workers\/domains$/, () => []],
  ];
  const closed = await status(SHA_PUBLISHED, worker(false));
  assert.equal(closed.answer.badge, "offline");
  // Its own build deployed since (a push to main): workers.dev answers again, and the status says so.
  const reopened = await status(SHA_PUBLISHED, worker(true));
  assert.equal(reopened.answer.badge, "failed");
  assert.equal(reopened.answer.failure, STILL_REACHABLE_SENTENCE);
});

test("a Worker of the same name in an account that does not serve the site's address gives no access", async (t) => {
  attachedSite(t, 30);
  await status(SHA_PUBLISHED, [
    ["GET", /^\/accounts$/, () => listEnvelope([{ id: ACCOUNT }])],
    ["GET", /\/workers\/scripts$/, () => [{ id: SLUG, tag: TAG }]],
    ["GET", /^\/accounts\/[^/]+\/workers\/subdomain$/, () => ({ subdomain: "another-client" })],
  ]);
  assert.equal(readSiteDeploy(SLUG)?.cloudflare ?? null, null, "rollback, offline and upgrade stay off");
});

test("the overview reads deploy and handoff from one site.json read, as the two readers alone would", (t) => {
  attachedSite(t, 30);
  const once = readSiteDeployAndHandoff(SLUG);
  assert.deepEqual(once, { deploy: readSiteDeploy(SLUG), handoff: readSiteHandoff(SLUG) });
  assert.deepEqual(readSitePublishInfo(SLUG), { ...publishInfoOf(once.deploy), backupProblem: null });
});

test("the remembered deploy facts follow every change of site.json, and a caller's copy never reaches the memory (audit 37 L-3)", (t) => {
  attachedSite(t, 30);
  const first = readSiteDeployAndHandoff(SLUG);
  assert.equal(first.deploy?.offline, false);
  if (first.deploy) (first.deploy as { offline: boolean }).offline = true;
  assert.equal(readSiteDeployAndHandoff(SLUG).deploy?.offline, false, "a changed copy is not what the next caller gets");
  updateSiteDeploy(SLUG, { offline: true });
  assert.equal(readSiteDeployAndHandoff(SLUG).deploy?.offline, true, "the write is seen at once");
});

test("a later status finds the site's Worker once the key reaches its account, and the operations come on", async (t) => {
  attachedSite(t, 30);
  assert.equal(publishInfoOf(readSiteDeploy(SLUG)).cloudflareProblem, NO_CLOUDFLARE_ACCESS_SENTENCE);
  const { answer } = await status(SHA_PUBLISHED, [
    ["GET", /^\/accounts$/, () => listEnvelope([{ id: ACCOUNT }])],
    ["GET", /\/workers\/scripts$/, () => [{ id: SLUG, tag: TAG }]],
    ["GET", /^\/accounts\/[^/]+\/workers\/subdomain$/, () => ({ subdomain: "dr-dokimi" })],
    ["GET", /\/builds\/workers\/[^/]+\/triggers$/, () => [{ trigger_uuid: TRIGGER, trigger_name: SLUG, branch_includes: ["main"], branch_excludes: [] }]],
  ]);
  assert.equal(answer.badge, "online");
  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.cloudflare?.accountId, ACCOUNT);
  assert.equal(deploy?.cloudflare?.buildTriggerId, TRIGGER);
  assert.equal(publishInfoOf(deploy).cloudflareProblem, null);
});

const OWN_WORKER = "another-worker";
const OWN_WORKER_ROUTES: FakeRoute[] = [
  ["GET", /^\/accounts$/, () => listEnvelope([{ id: ACCOUNT }])],
  ["GET", /\/workers\/scripts$/, () => [{ id: OWN_WORKER, tag: TAG }]],
  ["GET", /^\/accounts\/[^/]+\/workers\/subdomain$/, () => ({ subdomain: "dr-dokimi" })],
  ["GET", /\/builds\/workers\/[^/]+\/triggers$/, () => [{ trigger_uuid: TRIGGER, trigger_name: OWN_WORKER, branch_includes: ["main"], branch_excludes: [] }]],
];

test("RS-SCALE-06: a Worker named differently from the repository is found by the name noted at attach, with no working copy", async (t) => {
  attachedSite(t, 30);
  updateSiteDeploy(SLUG, { github: { wranglerWorkerName: OWN_WORKER }, url: `https://${OWN_WORKER}.dr-dokimi.workers.dev` });
  await status(SHA_PUBLISHED, OWN_WORKER_ROUTES);
  assert.equal(readSiteDeploy(SLUG)?.cloudflare?.workerName, OWN_WORKER);
});

test("RS-SCALE-06: a working copy whose wrangler.jsonc cannot be read never fails the status (the repository's name stands in)", async (t) => {
  attachedSite(t, 30);
  const unreadable = join(siteRepoDir(SLUG), "wrangler.jsonc");
  mkdirSync(unreadable, { recursive: true });
  const { answer } = await status(SHA_PUBLISHED, OWN_WORKER_ROUTES);
  assert.equal(answer.badge, "online");
  assert.equal(readSiteDeploy(SLUG)?.cloudflare ?? null, null, "no Worker of the repository's name: nothing recorded");
});

test("a site trashed and made again under its name while the status looks for its Worker never gets the old one's (L6)", async (t) => {
  attachedSite(t, 30);
  const remade = () => {
    trashSite(SLUG);
    createSite({ slug: SLUG, displayName: "Νέος", source: { kind: "blank", vertical: "doctor" } });
    return [{ id: SLUG, tag: TAG }];
  };
  await status(SHA_PUBLISHED, [
    ["GET", /^\/accounts$/, () => listEnvelope([{ id: ACCOUNT }])],
    ["GET", /\/workers\/scripts$/, remade],
    ["GET", /^\/accounts\/[^/]+\/workers\/subdomain$/, () => ({ subdomain: "dr-dokimi" })],
    ["GET", /\/builds\/workers\/[^/]+\/triggers$/, () => [{ trigger_uuid: TRIGGER, trigger_name: SLUG, branch_includes: ["main"], branch_excludes: [] }]],
  ]).catch(() => null);
  assert.equal(readSiteDeploy(SLUG)?.cloudflare?.accountId ?? null, null, "the new site got nothing");
});
