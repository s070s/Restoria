import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import sharp from "sharp";
import { POST as updateSitesRoute } from "../api/library/[id]/update-sites/route";
import { POST as componentsRoute } from "../api/sites/[slug]/components/route";
import type { Content } from "@/lib/schema";
import { insertFromLibrary, publishComponent } from "./component-library";
import { MAX_UPDATE_SLUGS } from "./library-requests";
import { createSite, readSite, saveSiteContent, writeSiteMedia } from "./sites";

/*
 * `POST /restoria/api/library/<id>/update-sites` (the dialog's «Ενημέρωση όλων», plan 42 phase 4): the plan, the
 * refused bodies, an empty site list and a library that changed since the plan. Temp folders only. A successful
 * update is not driven here: it would queue a real GitHub backup (`scheduleBackup`); `component-library.test.ts`
 * covers it.
 */

const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };
const text = (el: string) => ({ el, en: el });
const params = { params: Promise.resolve({ id: "karta" }) };

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-library-routes-"));
  const names = { RESTORIA_SITES_DIR: "sites", RESTORIA_DATA_DIR: "data", RESTORIA_REPOS_DIR: "repos", RESTORIA_AUDIT_DIR: "audit", RESTORIA_SECRETS_FILE: "secrets.json" };
  const previous = new Map<string, string | undefined>();
  for (const [name, folder] of Object.entries(names)) {
    previous.set(name, process.env[name]);
    process.env[name] = join(base, folder);
  }
  t.after(() => {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(base, { recursive: true, force: true });
  });
}

const ifMatchOf = (slug: string) => {
  const { meta } = readSite(slug);
  return { siteId: meta.siteId, revision: meta.revision };
};

/** Alpha's block `card` (created on first use) with `letter` as its title text, saved as the site's document. */
function setTitle(letter: string): void {
  const content: Content = readSite("alpha").content;
  const root = { id: "card", kind: "box", children: [{ id: "title", kind: "text", props: { role: "subtitle", text: text(letter) } }] };
  const existing = content.blocks.card;
  // Only the root changes once the block is linked to the library, so the next publish is a new version.
  const block = existing
    ? { ...existing, props: { ...existing.props, root } }
    : { type: "parts", props: { partsVersion: 1, root, component: { name: "Κάρτα", category: "card", version: 1 } }, hidden: false };
  const pages = existing
    ? content.pages
    : content.pages.map((page, index) => (index === 0 ? { ...page, sections: [...page.sections, { $ref: "card", mode: "synced", props: null }] } : page));
  saveSiteContent("alpha", { ...content, blocks: { ...content.blocks, card: block }, pages } as Content, { ifMatch: ifMatchOf("alpha"), reason: "manual" });
}

/** The library holds `karta` at version 2; beta uses version 1 of it. Returns beta's revision. */
function libraryWithOlderCopy(): number {
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  setTitle("Α");
  publishComponent({ slug: "alpha", blockId: "card", note: "v1", ifMatch: ifMatchOf("alpha") });
  createSite({ slug: "beta", displayName: "beta", source: { kind: "blank", vertical: "doctor" } });
  insertFromLibrary({ slug: "beta", id: "karta" });
  setTitle("Β");
  publishComponent({ slug: "alpha", blockId: "card", note: "v2", ifMatch: ifMatchOf("alpha") });
  return readSite("beta").meta.revision;
}

function post(body: unknown): Promise<Response> {
  const request = new Request("http://127.0.0.1:3200/restoria/api/library/karta/update-sites", { method: "POST", headers: LOCAL, body: JSON.stringify(body) });
  return updateSitesRoute(request, params as never);
}

test("update-sites route: {dryRun: true} answers the plan and writes nothing", async (t) => {
  workspace(t);
  const revision = libraryWithOlderCopy();
  const response = await post({ dryRun: true });
  assert.equal(response.status, 200);
  const answer = (await response.json()) as { ok: boolean; plan: { slug: string; fromVersion: number; toVersion: number }[] };
  assert.equal(answer.ok, true);
  assert.deepEqual(answer.plan.map((entry) => [entry.slug, entry.fromVersion, entry.toVersion]), [["beta", 1, 2]]);
  assert.equal(readSite("beta").meta.revision, revision);
});

test("update-sites route: a dryRun that is not a boolean is refused with 400 and does not update", async (t) => {
  workspace(t);
  const revision = libraryWithOlderCopy();
  for (const dryRun of ["true", 1, null, {}]) {
    const response = await post({ dryRun });
    assert.equal(response.status, 400, `dryRun ${JSON.stringify(dryRun)}`);
    assert.equal(((await response.json()) as { error: string }).error, "invalid_request");
  }
  assert.equal(readSite("beta").meta.revision, revision, "nothing was updated");
});

test("update-sites route: slugs that are not a list of site names are refused with 400", async (t) => {
  workspace(t);
  const revision = libraryWithOlderCopy();
  const tooMany = Array.from({ length: MAX_UPDATE_SLUGS + 1 }, (_, index) => `site-${index}`);
  for (const slugs of ["beta", { beta: true }, [5], ["../beta"], ["Beta"], ["beta", ""], tooMany]) {
    const response = await post({ slugs });
    assert.equal(response.status, 400, JSON.stringify(slugs).slice(0, 60));
  }
  assert.equal((await post({ slugs: ["beta"], version: "two" })).status, 400, "a version that is not a number");
  assert.equal(readSite("beta").meta.revision, revision);
});

test("update-sites route: {slugs: []} updates nothing", async (t) => {
  workspace(t);
  const revision = libraryWithOlderCopy();
  const response = await post({ slugs: [], version: 2 });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, outcomes: [] });
  assert.equal(readSite("beta").meta.revision, revision);
});

test("update-sites route: a stale version answers 409 and writes nothing", async (t) => {
  workspace(t);
  const revision = libraryWithOlderCopy();
  // The dialog planned version 2; the Owner then saves version 3.
  setTitle("Γ");
  publishComponent({ slug: "alpha", blockId: "card", note: "v3", ifMatch: ifMatchOf("alpha") });
  const response = await post({ slugs: ["beta"], version: 2 });
  assert.equal(response.status, 409);
  const answer = (await response.json()) as { error: string; reason: string; message: string };
  assert.equal(answer.error, "stale");
  assert.equal(answer.reason, "library_changed");
  assert.ok(answer.message.length > 0, "the refusal carries its sentence");
  assert.equal(readSite("beta").meta.revision, revision, "the site was not touched");
});

test("components route: the answer's media list carries each photo's width and height, so the preview keeps its sizes", async (t) => {
  workspace(t);
  libraryWithOlderCopy();
  const photo = await sharp({ create: { width: 240, height: 300, channels: 4, background: "#c4553a" } }).png().toBuffer();
  writeSiteMedia("beta", [{ path: "content/media/portrait.png", dataUrl: `data:image/png;base64,${photo.toString("base64")}` }]);
  // The id the library insert gives the block (component-library.test.ts pins it).
  const blockId = "karta";
  assert.ok(blockId in readSite("beta").content.blocks);
  const request = new Request("http://127.0.0.1:3200/restoria/api/sites/beta/components", { method: "POST", headers: LOCAL, body: JSON.stringify({ action: "update", blockId }) });
  const response = await componentsRoute(request, { params: Promise.resolve({ slug: "beta" }) } as never);
  assert.equal(response.status, 200);
  const answer = (await response.json()) as { media: { path: string; width: number | null; height: number | null }[] };
  const entry = answer.media.find((item) => item.path === "content/media/portrait.png");
  assert.deepEqual([entry?.width, entry?.height], [240, 300]);
});
