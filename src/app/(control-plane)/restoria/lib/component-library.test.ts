import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { LibraryComponentId } from "@/lib/parts/schema";
import type { Content } from "@/lib/schema";
import {
  applySiteComponentUpdate,
  insertFromLibrary,
  libraryRoot,
  listLibrary,
  listStyleLooks,
  planSitesFromLibrary,
  publishComponent,
  readLibraryVersion,
  saveStyleLook,
  siteComponentUpdates,
  updateSitesFromLibrary,
} from "./component-library";
import { SiteError } from "./site-error";
import { createSite, readSite, saveSiteContent, writeSiteMedia } from "./sites";
import { tempWorkspace } from "./test-kit";

/*
 * The Owner's component library on disk (plan 42 phase 4, DESIGN-PHASES-2-5 §4.3): publish a site component as
 * versions, insert a copy (pictures included) into another site, and the «Ενημέρωση» / batch flows that never
 * change a site by themselves. Every folder is a temp one (`RESTORIA_DATA_DIR`, `RESTORIA_SITES_DIR`, …); nothing
 * here reaches GitHub (the backup is `publish/library-backup.test.ts`).
 */

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const OTHER_PNG = Buffer.concat([PNG, Buffer.from([0x01])]);
const pngDataUrl = (bytes: Buffer) => `data:image/png;base64,${bytes.toString("base64")}`;
const PHOTO = "content/media/uploads/photo.png";
const text = (el: string, en = el) => ({ el, en });

const workspace = (t: TestContext): string => tempWorkspace(t, "restoria-library-");

function card(children?: unknown[]) {
  return {
    id: "card",
    kind: "box",
    children: children ?? [
      { id: "title", kind: "text", props: { role: "subtitle", text: text("Τίτλος", "Title") } },
      { id: "photo", kind: "image", props: { src: PHOTO, alt: text("Φωτό", "Photo") } },
    ],
  };
}

const ifMatchOf = (slug: string) => {
  const { meta } = readSite(slug);
  return { siteId: meta.siteId, revision: meta.revision };
};

/** Save `change(content)` as the site's document. */
function edit(slug: string, change: (content: Content) => Content): void {
  saveSiteContent(slug, change(readSite(slug).content), { ifMatch: ifMatchOf(slug), reason: "manual" });
}

/** A blank site holding component `card` (with its picture) placed on its first page. */
function siteWithCard(slug: string): void {
  createSite({ slug, displayName: slug, source: { kind: "blank", vertical: "doctor" } });
  writeSiteMedia(slug, [{ path: PHOTO, dataUrl: pngDataUrl(PNG) }]);
  edit(slug, (content) => ({
    ...content,
    blocks: { ...content.blocks, card: { type: "parts", props: { partsVersion: 1, root: card(), component: { name: "Κάρτα", category: "card", version: 1 } }, hidden: false } },
    pages: content.pages.map((page, index) => (index === 0 ? { ...page, sections: [...page.sections, { $ref: "card", mode: "synced", props: null }] } : page)),
  }));
}

function rejects(run: () => unknown, code: string, status: number): SiteError {
  try {
    run();
  } catch (err) {
    assert.ok(err instanceof SiteError, String(err));
    assert.equal(err.code, code);
    assert.equal(err.status, status);
    return err;
  }
  assert.fail("expected a refusal");
}

test("library: publish stores a version with its picture and links the site's block", (t) => {
  workspace(t);
  siteWithCard("alpha");
  const published = publishComponent({ slug: "alpha", blockId: "card", note: "Πρώτη έκδοση", ifMatch: ifMatchOf("alpha") });
  assert.deepEqual({ id: published.id, version: published.version }, { id: "karta", version: 1 });
  const folder = join(libraryRoot(), "components", "karta");
  assert.ok(existsSync(join(folder, "v1.json")));
  assert.deepEqual(readFileSync(join(folder, "v1-media", "uploads", "photo.png")), PNG);
  const entry = readLibraryVersion("karta");
  assert.equal(entry.note, "Πρώτη έκδοση");
  assert.equal(entry.source, "alpha");
  assert.deepEqual(entry.media, [PHOTO]);
  assert.deepEqual(readSite("alpha").content.blocks.card.props.component, { name: "Κάρτα", category: "card", version: 1, from: { id: "karta", version: 1 } });
  assert.equal(readSite("alpha").meta.revision, published.revision);

  // A stale document, an empty or two-line note, a missing block: refused, nothing written.
  rejects(() => publishComponent({ slug: "alpha", blockId: "card", note: "x", ifMatch: { ...ifMatchOf("alpha"), revision: 0 } }), "stale", 409);
  rejects(() => publishComponent({ slug: "alpha", blockId: "card", note: " ", ifMatch: ifMatchOf("alpha") }), "invalid_request", 400);
  rejects(() => publishComponent({ slug: "alpha", blockId: "card", note: "a\nb", ifMatch: ifMatchOf("alpha") }), "invalid_request", 400);
  rejects(() => publishComponent({ slug: "alpha", blockId: "nope", note: "x", ifMatch: ifMatchOf("alpha") }), "not_found", 404);
  assert.deepEqual(listLibrary().map((component) => component.latest), [1]);
  rejects(() => readLibraryVersion("../x"), "invalid_request", 400);
  rejects(() => readLibraryVersion("karta", 9), "not_found", 404);
});

test("library: a component that cannot stand alone in another site is refused", (t) => {
  workspace(t);
  siteWithCard("alpha");
  edit("alpha", (content) => ({
    ...content,
    blocks: { ...content.blocks, outer: { type: "parts", props: { partsVersion: 1, root: { id: "o", kind: "box", children: [{ id: "u", kind: "use", props: { component: "card" } }] } }, hidden: false } },
  }));
  const refused = rejects(() => publishComponent({ slug: "alpha", blockId: "outer", note: "x", ifMatch: ifMatchOf("alpha") }), "invalid_request", 400);
  assert.equal(refused.details.reason, "uses-component");
  assert.equal(existsSync(libraryRoot()), false);
});

/** Every file under `folder` with its size, sorted; `[]` when the folder does not exist. */
function listing(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .map((name) => `${name}:${statSync(join(folder, name)).isDirectory() ? "dir" : statSync(join(folder, name)).size}`)
    .sort();
}

/** The library folder, and each site's history and media folder listing: what a plan must leave as it was. */
function footprint(slugs: string[]): Record<string, string[]> {
  const result: Record<string, string[]> = { library: listing(libraryRoot()) };
  for (const slug of slugs) {
    const { mediaDir } = readSite(slug);
    result[`${slug} media`] = listing(mediaDir);
    result[`${slug} history`] = listing(join(mediaDir, "..", "..", ".history"));
  }
  return result;
}

test("library: two same-named pictures that both clash with the site's files keep their own bytes", (t) => {
  workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  const pathA = "content/media/a/photo.png";
  const pathB = "content/media/b/photo.png";
  writeSiteMedia("alpha", [
    { path: pathA, dataUrl: pngDataUrl(PNG) },
    { path: pathB, dataUrl: pngDataUrl(OTHER_PNG) },
  ]);
  const twoPictures = card([
    { id: "first", kind: "image", props: { src: pathA, alt: text("Α", "A") } },
    { id: "second", kind: "image", props: { src: pathB, alt: text("Β", "B") } },
  ]);
  edit("alpha", (content) => ({ ...content, blocks: { ...content.blocks, card: { type: "parts", props: { partsVersion: 1, root: twoPictures, component: { name: "Κάρτα", category: "card", version: 1 } }, hidden: false } } }));
  publishComponent({ slug: "alpha", blockId: "card", note: "v1", ifMatch: ifMatchOf("alpha") });

  createSite({ slug: "beta", displayName: "beta", source: { kind: "blank", vertical: "doctor" } });
  const thirdPng = Buffer.concat([PNG, Buffer.from([0x02])]);
  const fourthPng = Buffer.concat([PNG, Buffer.from([0x03])]);
  writeSiteMedia("beta", [
    { path: pathA, dataUrl: pngDataUrl(thirdPng) },
    { path: pathB, dataUrl: pngDataUrl(fourthPng) },
  ]);
  const { blockId } = insertFromLibrary({ slug: "beta", id: "karta", ifMatch: ifMatchOf("beta") });
  const root = readSite("beta").content.blocks[blockId].props.root as { children: { props: { src: string } }[] };
  const [first, second] = root.children.map((child) => child.props.src);
  assert.notEqual(first, second, "each picture has its own place");
  const { mediaDir } = readSite("beta");
  const bytesAt = (path: string) => readFileSync(join(mediaDir, ...path.slice("content/media/".length).split("/")));
  assert.deepEqual(bytesAt(first), PNG);
  assert.deepEqual(bytesAt(second), OTHER_PNG);
  assert.deepEqual(bytesAt(pathA), thirdPng, "the site's own files are untouched");
  assert.deepEqual(bytesAt(pathB), fourthPng);
});

test("library: a second insert after a site file changed still gives every picture its own bytes", (t) => {
  workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  const pathA = "content/media/a/photo.png";
  const pathB = "content/media/b/photo.png";
  writeSiteMedia("alpha", [
    { path: pathA, dataUrl: pngDataUrl(PNG) },
    { path: pathB, dataUrl: pngDataUrl(OTHER_PNG) },
  ]);
  const twoPictures = card([
    { id: "first", kind: "image", props: { src: pathA, alt: text("Α", "A") } },
    { id: "second", kind: "image", props: { src: pathB, alt: text("Β", "B") } },
  ]);
  edit("alpha", (content) => ({ ...content, blocks: { ...content.blocks, card: { type: "parts", props: { partsVersion: 1, root: twoPictures, component: { name: "Κάρτα", category: "card", version: 1 } }, hidden: false } } }));
  publishComponent({ slug: "alpha", blockId: "card", note: "v1", ifMatch: ifMatchOf("alpha") });

  createSite({ slug: "beta", displayName: "beta", source: { kind: "blank", vertical: "doctor" } });
  writeSiteMedia("beta", [
    { path: pathA, dataUrl: pngDataUrl(Buffer.concat([PNG, Buffer.from([0x02])])) },
    { path: pathB, dataUrl: pngDataUrl(Buffer.concat([PNG, Buffer.from([0x03])])) },
  ]);
  insertFromLibrary({ slug: "beta", id: "karta" });
  // The Owner replaces the site's first file by the library's own picture, so the second insert keeps that path.
  const { mediaDir } = readSite("beta");
  const fileAt = (path: string) => join(mediaDir, ...path.slice("content/media/".length).split("/"));
  writeFileSync(fileAt(pathA), PNG);
  const again = insertFromLibrary({ slug: "beta", id: "karta" });

  const root = readSite("beta").content.blocks[again.blockId].props.root as { children: { props: { src: string } }[] };
  const [first, second] = root.children.map((child) => child.props.src);
  assert.notEqual(first, second, "each picture has its own place");
  assert.deepEqual(readFileSync(fileAt(first)), PNG);
  assert.deepEqual(readFileSync(fileAt(second)), OTHER_PNG, "the second picture is not shown the first one's bytes");
});

test("library: insert copies the version and its picture; a taken picture path goes aside", (t) => {
  workspace(t);
  siteWithCard("alpha");
  publishComponent({ slug: "alpha", blockId: "card", note: "v1", ifMatch: ifMatchOf("alpha") });
  createSite({ slug: "beta", displayName: "beta", source: { kind: "blank", vertical: "doctor" } });
  writeSiteMedia("beta", [{ path: PHOTO, dataUrl: pngDataUrl(OTHER_PNG) }]);

  const inserted = insertFromLibrary({ slug: "beta", id: "karta", ifMatch: ifMatchOf("beta") });
  const block = readSite("beta").content.blocks[inserted.blockId];
  assert.equal(inserted.blockId, "karta");
  assert.deepEqual(block.props.component, { name: "Κάρτα", category: "card", version: 1, from: { id: "karta", version: 1 } });
  const aside = "content/media/library/karta/v1/photo.png";
  assert.equal(JSON.stringify(block.props.root).includes(aside), true);
  const { mediaDir } = readSite("beta");
  assert.deepEqual(readFileSync(join(mediaDir, "library", "karta", "v1", "photo.png")), PNG);
  assert.deepEqual(readFileSync(join(mediaDir, "uploads", "photo.png")), OTHER_PNG, "the site's own file is untouched");

  // A site that already has the same picture at the same path keeps that path.
  createSite({ slug: "gamma", displayName: "gamma", source: { kind: "blank", vertical: "doctor" } });
  writeSiteMedia("gamma", [{ path: PHOTO, dataUrl: pngDataUrl(PNG) }]);
  const same = insertFromLibrary({ slug: "gamma", id: "karta" });
  assert.equal(JSON.stringify(readSite("gamma").content.blocks[same.blockId].props.root).includes(PHOTO), true);
  rejects(() => insertFromLibrary({ slug: "gamma", id: "karta", ifMatch: { ...ifMatchOf("gamma"), revision: 999 } }), "stale", 409);
});

test("library: «Ενημέρωση» lists a newer version, asks before dropping overrides, then keeps the rest", (t) => {
  workspace(t);
  siteWithCard("alpha");
  publishComponent({ slug: "alpha", blockId: "card", note: "v1", ifMatch: ifMatchOf("alpha") });
  createSite({ slug: "beta", displayName: "beta", source: { kind: "blank", vertical: "doctor" } });
  const { blockId } = insertFromLibrary({ slug: "beta", id: "karta" });
  const overrides = { title: { text: text("Δικός μου", "Mine") }, photo: { alt: text("Άλλη", "Other") } };
  edit("beta", (content) => ({
    ...content,
    pages: content.pages.map((page, index) =>
      index === 0 ? { ...page, sections: [...page.sections, { type: "parts", props: { partsVersion: 1, root: { id: "host", kind: "box", children: [{ id: "u1", kind: "use", props: { component: blockId, overrides } }] } } }] } : page,
    ),
  }));
  assert.deepEqual(siteComponentUpdates("beta"), []);

  // Version 2: the picture is gone and the title changed.
  edit("alpha", (content) => ({ ...content, blocks: { ...content.blocks, card: { ...content.blocks.card, props: { ...content.blocks.card.props, root: card([{ id: "title", kind: "text", props: { role: "title", text: text("Νέος", "New") } }]) } } } }));
  const second = publishComponent({ slug: "alpha", blockId: "card", note: "Χωρίς φωτογραφία", ifMatch: ifMatchOf("alpha") });
  assert.deepEqual({ id: second.id, version: second.version }, { id: "karta", version: 2 });
  assert.deepEqual(listLibrary()[0].versions.map((version) => version.note), ["v1", "Χωρίς φωτογραφία"]);

  const [update] = siteComponentUpdates("beta");
  assert.equal(update.blockId, blockId);
  assert.equal(update.libraryId, "karta");
  assert.deepEqual([update.fromVersion, update.toVersion], [1, 2]);
  assert.deepEqual(update.removed, ["photo"]);
  assert.deepEqual(update.changed, ["title"]);
  assert.equal(update.changedHere, false);
  assert.deepEqual(update.dropped.map((drop) => drop.partId), ["photo"]);
  assert.deepEqual(update.notes.map((note) => note.version), [2]);

  const revision = readSite("beta").meta.revision;
  const refused = rejects(() => applySiteComponentUpdate({ slug: "beta", blockId, confirmDrop: false }), "invalid_request", 409);
  assert.equal(refused.details.reason, "confirm_drop");
  assert.equal(refused.message, "1 αλλαγή σε τοποθέτηση αυτού του στοιχείου αφορά μέρος που η νέα έκδοση δεν έχει πια. Επιβεβαιώστε για να αφαιρεθεί.", "one dropped override: the singular form");
  assert.deepEqual(updateSitesFromLibrary("karta").map((outcome) => outcome.outcome), ["needs_confirm"]);
  assert.equal(readSite("beta").meta.revision, revision, "nothing changed before the confirmation");

  const applied = applySiteComponentUpdate({ slug: "beta", blockId, confirmDrop: true, ifMatch: ifMatchOf("beta") });
  assert.equal(applied.version, 2);
  const content = readSite("beta").content;
  assert.equal(content.blocks[blockId].props.component && (content.blocks[blockId].props.component as { version: number }).version, 2);
  const host = content.pages[0].sections.at(-1);
  assert.deepEqual((host?.props?.root as { children: { props: unknown }[] }).children[0].props, { component: blockId, overrides: { title: overrides.title } });
  assert.deepEqual(siteComponentUpdates("beta"), []);
  rejects(() => applySiteComponentUpdate({ slug: "beta", blockId, confirmDrop: true }), "invalid_request", 400);
});

test("library: the batch update brings every older copy to the newest version and can run again", (t) => {
  workspace(t);
  siteWithCard("alpha");
  publishComponent({ slug: "alpha", blockId: "card", note: "v1", ifMatch: ifMatchOf("alpha") });
  for (const slug of ["beta", "gamma"]) {
    createSite({ slug, displayName: slug, source: { kind: "blank", vertical: "doctor" } });
    insertFromLibrary({ slug, id: "karta" });
  }
  edit("alpha", (content) => ({ ...content, blocks: { ...content.blocks, card: { ...content.blocks.card, props: { ...content.blocks.card.props, root: card([{ id: "title", kind: "text", props: { text: text("Β", "B") } }]) } } } }));
  publishComponent({ slug: "alpha", blockId: "card", note: "v2", ifMatch: ifMatchOf("alpha") });

  const onlyBeta = updateSitesFromLibrary("karta", ["beta"]);
  assert.deepEqual(onlyBeta, [{ slug: "beta", displayName: "beta", blockId: "karta", outcome: "updated" }]);
  // Run again (as after a stop): beta has nothing left, gamma is done now; alpha published v2 itself.
  assert.deepEqual(updateSitesFromLibrary("karta"), [{ slug: "gamma", displayName: "gamma", blockId: "karta", outcome: "updated" }]);
  assert.deepEqual(updateSitesFromLibrary("karta"), []);
  rejects(() => updateSitesFromLibrary("nothing-here"), "not_found", 404);
});

test("library: the plan lists the sites without writing anything, and the outcomes carry the display name", (t) => {
  workspace(t);
  siteWithCard("alpha");
  publishComponent({ slug: "alpha", blockId: "card", note: "v1", ifMatch: ifMatchOf("alpha") });
  createSite({ slug: "beta", displayName: "Ιατρείο Βήτα", source: { kind: "blank", vertical: "doctor" } });
  insertFromLibrary({ slug: "beta", id: "karta" });
  assert.deepEqual(planSitesFromLibrary("karta"), []);
  edit("alpha", (content) => ({ ...content, blocks: { ...content.blocks, card: { ...content.blocks.card, props: { ...content.blocks.card.props, root: card([{ id: "title", kind: "text", props: { text: text("Β", "B") } }]) } } } }));
  publishComponent({ slug: "alpha", blockId: "card", note: "v2", ifMatch: ifMatchOf("alpha") });

  const revision = readSite("beta").meta.revision;
  const before = footprint(["alpha", "beta"]);
  const alphaRevision = readSite("alpha").meta.revision;
  const plan = planSitesFromLibrary("karta");
  assert.deepEqual(plan.map((entry) => ({ slug: entry.slug, displayName: entry.displayName, blockId: entry.blockId, from: entry.fromVersion, to: entry.toVersion, dropped: entry.droppedCount })), [
    { slug: "beta", displayName: "Ιατρείο Βήτα", blockId: "karta", from: 1, to: 2, dropped: 0 },
  ]);
  assert.equal(readSite("beta").meta.revision, revision, "a plan writes nothing");
  assert.equal(readSite("alpha").meta.revision, alphaRevision, "the plan leaves alpha's revision alone");
  assert.deepEqual(footprint(["alpha", "beta"]), before, "the plan leaves every site's history and media, and the library folder, as they were");
  assert.deepEqual(planSitesFromLibrary("karta", ["alpha"]), []);
  rejects(() => planSitesFromLibrary("nothing-here"), "not_found", 404);
  assert.deepEqual(updateSitesFromLibrary("karta", ["beta"]), [{ slug: "beta", displayName: "Ιατρείο Βήτα", blockId: "karta", outcome: "updated" }]);
});

test("library: a version saved between the plan and the update is refused with 409 and nothing is written", (t) => {
  workspace(t);
  siteWithCard("alpha");
  publishComponent({ slug: "alpha", blockId: "card", note: "v1", ifMatch: ifMatchOf("alpha") });
  createSite({ slug: "beta", displayName: "beta", source: { kind: "blank", vertical: "doctor" } });
  insertFromLibrary({ slug: "beta", id: "karta" });
  const changeCard = (letter: string) =>
    edit("alpha", (content) => ({ ...content, blocks: { ...content.blocks, card: { ...content.blocks.card, props: { ...content.blocks.card.props, root: card([{ id: "title", kind: "text", props: { text: text(letter) } }]) } } } }));
  changeCard("Β");
  publishComponent({ slug: "alpha", blockId: "card", note: "v2", ifMatch: ifMatchOf("alpha") });

  const planned = planSitesFromLibrary("karta");
  assert.deepEqual(planned.map((entry) => entry.toVersion), [2]);
  // The Owner saves version 3 while the dialog shows the plan.
  changeCard("Γ");
  publishComponent({ slug: "alpha", blockId: "card", note: "v3", ifMatch: ifMatchOf("alpha") });

  const revision = readSite("beta").meta.revision;
  const before = footprint(["alpha", "beta"]);
  const refused = rejects(() => updateSitesFromLibrary("karta", ["beta"], planned[0].toVersion), "stale", 409);
  assert.equal(refused.details.reason, "library_changed");
  assert.equal(readSite("beta").meta.revision, revision, "the refused update wrote nothing");
  assert.deepEqual(footprint(["alpha", "beta"]), before);

  // Asking again with the new plan's version updates to version 3.
  const [again] = planSitesFromLibrary("karta");
  assert.equal(again.toVersion, 3);
  assert.deepEqual(updateSitesFromLibrary("karta", ["beta"], again.toVersion), [{ slug: "beta", displayName: "beta", blockId: "karta", outcome: "updated" }]);
});

/*
 * The Owner's saved looks («Έτοιμες εμφανίσεις», UXF-06): a look the Owner saved in the editor is kept in the library folder
 * (`library/looks.json`), not in one browser, and comes back whole.
 */

test("style-combo round trip: a saved look is listed with its theme, a second save of the name replaces it", (t) => {
  workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  const theme = readSite("alpha").content.theme;
  assert.deepEqual(listStyleLooks(), []);
  const saved = saveStyleLook({ name: "  Καλοκαίρι  ", theme });
  assert.equal(saved.name, "Καλοκαίρι");
  assert.deepEqual(listStyleLooks().map((look) => look.name), ["Καλοκαίρι"]);
  assert.deepEqual(listStyleLooks()[0].theme, theme, "the theme comes back as it went in");
  const warmer = { ...theme, tokens: { ...theme.tokens, "--gold": { light: "#8a5a00", dark: "#e0b050" } } };
  saveStyleLook({ name: "Καλοκαίρι", theme: warmer });
  saveStyleLook({ name: "Χειμώνας", theme });
  assert.deepEqual(listStyleLooks().map((look) => look.name), ["Καλοκαίρι", "Χειμώνας"]);
  assert.equal(listStyleLooks()[0].theme.tokens["--gold"].light, "#8a5a00");
  assert.ok(existsSync(join(libraryRoot(), "looks.json")), "kept inside the library folder, which the backup copies");
  assert.deepEqual(listLibrary(), [], "a look is no component");
});

test("style-combo: a name that is empty or too long, and a theme that is not one, are refused; a broken file is said, not overwritten", (t) => {
  workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  const theme = readSite("alpha").content.theme;
  for (const name of ["", "   ", "x".repeat(81), "a\nb", 7]) {
    assert.throws(() => saveStyleLook({ name, theme }), (error: unknown) => error instanceof SiteError && error.status === 400, String(name));
  }
  assert.throws(() => saveStyleLook({ name: "Ένα", theme: { tokens: "x" } }), (error: unknown) => error instanceof SiteError && error.status === 400);
  assert.deepEqual(listStyleLooks(), []);
  saveStyleLook({ name: "Ένα", theme });
  const file = join(libraryRoot(), "looks.json");
  writeFileSync(file, "{not json");
  assert.throws(() => listStyleLooks(), (error: unknown) => error instanceof SiteError && error.code === "invalid_content");
  assert.throws(() => saveStyleLook({ name: "Δύο", theme }), (error: unknown) => error instanceof SiteError && error.code === "invalid_content");
  assert.equal(readFileSync(file, "utf8"), "{not json", "the broken file is left for the Owner");
});

test("library: a component named like a Windows device never gets that id (AUD-15-e-001)", (t) => {
  workspace(t);
  siteWithCard("alpha");
  // Only `aux-2`, `con-2`, … are ever probed or created, never a folder named like a device.
  for (const [name, expected] of [["Aux", "aux-2"], ["Con", "con-2"], ["Nul", "nul-2"], ["COM1", "com1-2"]]) {
    edit("alpha", (content) => {
      const block = content.blocks.card;
      return { ...content, blocks: { ...content.blocks, card: { ...block, props: { ...block.props, component: { name, category: "card", version: 1 } } } } };
    });
    const published = publishComponent({ slug: "alpha", blockId: "card", note: "v1", ifMatch: ifMatchOf("alpha"), newComponent: true });
    assert.equal(published.id, expected, name);
    assert.ok(existsSync(join(libraryRoot(), "components", expected, "v1.json")), name);
  }
  assert.deepEqual(readdirSync(join(libraryRoot(), "components")).sort(), ["aux-2", "com1-2", "con-2", "nul-2"]);
});

test("library: LibraryComponentId refuses a Windows device name (AUD-15-e-001)", () => {
  for (const id of ["aux", "con", "nul", "prn", "com1", "lpt9"]) assert.equal(LibraryComponentId.safeParse(id).success, false, id);
  for (const id of ["aux-2", "karta", "com10", "console"]) assert.equal(LibraryComponentId.safeParse(id).success, true, id);
  rejects(() => readLibraryVersion("aux"), "invalid_request", 400);
});
