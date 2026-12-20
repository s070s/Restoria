import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { LEGAL_PAGES_TASK } from "./client-rules";
import { createClient, readSiteClientRecord } from "./clients";
import { getControlPlaneDb } from "./db";
import { applyGoPublic, planGoPublic, undoGoPublic } from "./go-public-site";
import { SiteError } from "./site-error";
import { createSite, readSite, saveSiteContent, updateSiteDeploy } from "./sites";

/**
 * «Δημοσίευση στο Google…» on a real site folder (RS-ONBOARD-05): a site with no connected domain is refused, by the
 * dry run and by the press, and the press writes nothing (the same revision, noindex still on).
 */

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-go-public-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
}

test("a new site: the dry run names the domain, the press refuses with the same sentence and saves nothing", (t) => {
  workspace(t);
  createSite({ slug: "dr-a", displayName: "Δρ. Α", source: { kind: "blank", vertical: "doctor" } });
  const before = readSite("dr-a");
  assert.equal(before.content.identity.noindex, true);

  const plan = planGoPublic("dr-a");
  assert.equal(plan.refused?.missing, "domain");
  assert.deepEqual(plan.changes, []);
  assert.equal(plan.searchConsole, null);

  assert.throws(
    () => applyGoPublic("dr-a"),
    (error) => error instanceof SiteError && error.status === 409 && error.code === "invalid_request" && error.message === plan.refused?.sentence,
  );
  const after = readSite("dr-a");
  assert.equal(after.content.identity.noindex, true);
  assert.equal(after.meta.revision, before.meta.revision);
});

/** A site that meets the three preconditions: a domain, the business details and the ticked «Νομικές σελίδες». */
function readySite(slug: string): void {
  createSite({ slug, displayName: "Δρ. Α", source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy(slug, { domain: "dr-a.gr" });
  const { content, meta } = readSite(slug);
  const legal = { legalName: { el: "Δρ. Α", en: "Dr A" }, vatNumber: "123456789", doy: "Α΄ Αθηνών", registeredAddress: "Οδός 1, Αθήνα" };
  saveSiteContent(slug, { ...content, identity: { ...content.identity, legal } }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  const client = createClient({ name: "Δρ. Α", status: "client", specialtyId: "", city: "", email: "a@example.gr", phone: "", notes: "", siteSlug: slug });
  const task = client.tasks.find((candidate) => candidate.kind === "handoff" && candidate.title === LEGAL_PAGES_TASK);
  assert.ok(task, "the new client has the «Νομικές σελίδες» step");
  getControlPlaneDb().prepare(`UPDATE client_tasks SET done = 1 WHERE id = ?`).run(task.id);
}

test("UXF3-M review (C3-10): unticked «Νομικές σελίδες» names the site's client, so «Άνοιγμα στους «Πελάτες»» opens that record", (t) => {
  workspace(t);
  readySite("dr-a");
  getControlPlaneDb().prepare(`UPDATE client_tasks SET done = 0`).run();
  const plan = planGoPublic("dr-a");
  assert.equal(plan.refused?.missing, "legalPages");
  assert.equal(plan.refused?.clientId, readSiteClientRecord("dr-a")?.id);
  assert.equal(typeof plan.refused?.clientId, "number");
});

test("AUD-24-d-001: a site whose document lacks a legal page is refused with «pages», by the dry run and the press, and nothing is saved", (t) => {
  workspace(t);
  readySite("dr-a");
  const { content, meta } = readSite("dr-a");
  const withoutCookies = { ...content, pages: content.pages.filter((page) => page.slug !== "cookies") };
  saveSiteContent("dr-a", withoutCookies, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  const before = readSite("dr-a");

  const plan = planGoPublic("dr-a");
  assert.equal(plan.refused?.missing, "pages");
  assert.match(plan.refused?.sentence ?? "", /cookies/);
  assert.throws(
    () => applyGoPublic("dr-a"),
    (error) => error instanceof SiteError && error.status === 409 && error.message === plan.refused?.sentence,
  );
  const after = readSite("dr-a");
  assert.equal(after.meta.revision, before.meta.revision);
  assert.equal(after.content.identity.noindex, true);
});

/** The press on a site that is hidden: it saves, so it answers the revision of that save. */
function pressed(slug: string): { revision: number } {
  const answer = applyGoPublic(slug);
  assert.ok(answer.revision !== null, "the press saved");
  return { revision: answer.revision };
}

test("the press answers the revision it saved, and the undo puts «Εκτός μηχανών αναζήτησης» back on", (t) => {
  workspace(t);
  readySite("dr-a");
  const before = readSite("dr-a");
  assert.equal(before.content.identity.noindex, true);

  const answer = pressed("dr-a");
  assert.equal(readSite("dr-a").content.identity.noindex, false);
  assert.equal(readSite("dr-a").meta.revision, answer.revision);
  assert.ok(answer.revision > before.meta.revision);

  undoGoPublic("dr-a", answer.revision);
  const after = readSite("dr-a");
  assert.equal(after.content.identity.noindex, true);
  assert.equal(after.meta.revision, answer.revision + 1, "a normal save, kept in the history");
});

test("the undo after another save does nothing: that save and its revision stay", (t) => {
  workspace(t);
  readySite("dr-a");
  const { revision } = pressed("dr-a");
  const { content, meta } = readSite("dr-a");
  const legal = { ...content.identity.legal, doy: "Β΄ Αθηνών" };
  saveSiteContent("dr-a", { ...content, identity: { ...content.identity, legal } }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  const afterSave = readSite("dr-a");

  undoGoPublic("dr-a", revision);
  const after = readSite("dr-a");
  assert.equal(after.meta.revision, afterSave.meta.revision);
  assert.equal(after.content.identity.noindex, false, "the site stays as the later save left it");

  // A revision that never existed changes nothing either.
  undoGoPublic("dr-a", 999);
  assert.equal(readSite("dr-a").meta.revision, afterSave.meta.revision);
});

test("a site already open to search engines: the press saves nothing and answers no revision, so no undo can hide it", (t) => {
  workspace(t);
  readySite("dr-a");
  const { content, meta } = readSite("dr-a");
  saveSiteContent("dr-a", { ...content, identity: { ...content.identity, noindex: false } }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  const before = readSite("dr-a");

  const answer = applyGoPublic("dr-a");
  assert.equal(answer.revision, null);
  assert.deepEqual(answer.changes, []);
  assert.equal(readSite("dr-a").meta.revision, before.meta.revision);
  assert.equal(readSite("dr-a").content.identity.noindex, false);
});
