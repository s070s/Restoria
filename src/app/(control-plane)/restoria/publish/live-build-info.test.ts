import assert from "node:assert/strict";
import { test } from "node:test";
import type { HttpFetch } from "./http";
import { auditedLiveCommitFrom, liveAddresses } from "./live-build-info";
import { operationsWorkspace, provisionedSite, SHA_NEW, SHA_PUBLISHED, SLUG } from "./operations-fixture";
import { readAudit } from "./audit";

/**
 * Where the live site's state is read (plan 40, F6, RUNBOOK A8): the connected domain first, then workers.dev. Fake
 * `fetch` only — no request leaves the machine.
 */

const WORKERS_DEV = "https://dr-a.example.workers.dev";

test("the domain comes first, then workers.dev; an address is never listed twice", () => {
  assert.deepEqual(liveAddresses({ url: WORKERS_DEV, domain: "dr-a.gr" }), ["https://dr-a.gr", WORKERS_DEV]);
  assert.deepEqual(liveAddresses({ url: WORKERS_DEV, domain: null }), [WORKERS_DEV], "before a domain is attached");
  assert.deepEqual(liveAddresses({ url: null, domain: "dr-a.gr" }), ["https://dr-a.gr"]);
  assert.deepEqual(liveAddresses({ url: null, domain: null }), []);
  // An attached site's address is often its domain already, with or without a closing slash.
  assert.deepEqual(liveAddresses({ url: "https://dr-a.gr", domain: "dr-a.gr" }), ["https://dr-a.gr"]);
  assert.deepEqual(liveAddresses({ url: "https://dr-a.gr/", domain: "dr-a.gr" }), ["https://dr-a.gr"]);
  assert.deepEqual(liveAddresses({ url: `${WORKERS_DEV}/`, domain: null }), [WORKERS_DEV], "a closing slash is dropped");
});

/** A fake site that answers `/build-info.json` with the commit named for its address, else with a 404. */
function fakeSite(answers: Readonly<Record<string, string>>): { fetch: HttpFetch; asked: string[] } {
  const asked: string[] = [];
  const fetch: HttpFetch = async (url) => {
    asked.push(url);
    const commitSha = answers[url.replace("/build-info.json", "")];
    if (!commitSha) return new Response("not found", { status: 404 });
    return new Response(JSON.stringify({ commitSha, builtAt: "2026-10-03T10:00:00.000Z" }), { status: 200, headers: { "content-type": "application/json" } });
  };
  return { fetch, asked };
}

test("each address is asked in turn until one names a commit, and the answer says which", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const addresses = ["https://dr-a.gr", WORKERS_DEV];

  const both = fakeSite({ "https://dr-a.gr": SHA_NEW, [WORKERS_DEV]: SHA_PUBLISHED });
  assert.deepEqual(await auditedLiveCommitFrom(SLUG, "status", both.fetch, addresses), { sha: SHA_NEW, hidden: false, address: "https://dr-a.gr" });
  assert.deepEqual(both.asked, ["https://dr-a.gr/build-info.json"], "the first answer is enough");

  const domainNotReady = fakeSite({ [WORKERS_DEV]: SHA_PUBLISHED });
  assert.deepEqual(await auditedLiveCommitFrom(SLUG, "status", domainNotReady.fetch, addresses), { sha: SHA_PUBLISHED, hidden: false, address: WORKERS_DEV });
  assert.equal(domainNotReady.asked.length, 2);

  const nobody = fakeSite({});
  assert.deepEqual(await auditedLiveCommitFrom(SLUG, "status", nobody.fetch, addresses), { sha: null, hidden: null, address: null });
  assert.deepEqual(await auditedLiveCommitFrom(SLUG, "status", nobody.fetch, []), { sha: null, hidden: null, address: null }, "no address, no request");
  assert.equal(nobody.asked.length, 2);
  assert.ok(readAudit(SLUG).every((line) => line.action === "site GET /build-info.json"), "each GET is in the site's audit log");
});

test("the X-Robots-Tag header of the answer says whether the live site is hidden (AUD-07-d-001)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const answerWith = (headers: Record<string, string>): HttpFetch => async () =>
    new Response(JSON.stringify({ commitSha: SHA_NEW, builtAt: "2026-10-03T10:00:00.000Z" }), { status: 200, headers });
  const hidden = await auditedLiveCommitFrom(SLUG, "status", answerWith({ "x-robots-tag": "noindex, nofollow" }), [WORKERS_DEV]);
  assert.equal(hidden.hidden, true);
  const open = await auditedLiveCommitFrom(SLUG, "status", answerWith({}), [WORKERS_DEV]);
  assert.equal(open.hidden, false, "no header: nothing proves it hidden");
});
