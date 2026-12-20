import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { renamedMediaPath } from "@/lib/media-usage";
import { guardMediaDelete } from "./media-delete";
import { SiteError } from "./site-error";
import { createSite, deleteSiteMedia, moveBackExclusive, readSite, renameSiteMedia, restoreSiteMedia, saveSiteContent, writeSiteMedia } from "./sites";
import { tempWorkspace } from "./test-kit";

// UXF-05: the guard the media route runs before it deletes or renames a photo of the site.
const LOGO = "content/media/uploads/logo.png";
const SPARE = "content/media/uploads/spare.png";

const CONTENT = {
  identity: { logo: LOGO },
  pages: [
    { slug: "home", nav: null, sections: [{ type: "hero", props: { photo: LOGO } }] },
    { slug: "about", nav: { label: { el: "Ο γιατρός" } }, sections: [{ type: "hero", props: { photo: LOGO } }] },
  ],
  blocks: { intro: { type: "hero", props: { photo: LOGO } } },
};

test("deleting a used file is refused, and the answer lists the pages, blocks and settings that hold it", () => {
  const verdict = guardMediaDelete(CONTENT, LOGO);
  assert.equal(verdict.ok, false);
  if (verdict.ok) return;
  assert.match(verdict.message, /Χρησιμοποιείται σε: /);
  assert.match(verdict.message, /Αρχική/);
  assert.match(verdict.message, /Ο γιατρός/);
  assert.match(verdict.message, /Κοινή ενότητα «intro»/);
  assert.match(verdict.message, /Ρυθμίσεις ιστότοπου/);
  assert.match(verdict.message, /Αλλάξτε πρώτα αυτά τα σημεία\.$/);
});

test("deleting a file nothing uses is allowed", () => {
  assert.deepEqual(guardMediaDelete(CONTENT, SPARE), { ok: true });
});

// The editor moves the references itself (`media-rename.ts`, tested in media-rename-flow.test.ts); this is the name it asks for.
test("renaming keeps the folder and the extension", () => {
  const renamed = renamedMediaPath(LOGO, "New Brand", new Set([LOGO, SPARE]));
  assert.equal(renamed.ok, true);
  if (!renamed.ok) return;
  assert.equal(renamed.newPath, "content/media/uploads/new-brand.png");
});

test("renaming to a name another file has, or to nothing usable, is refused with a sentence", () => {
  const taken = new Set([LOGO, SPARE]);
  const sameAsOther = renamedMediaPath(LOGO, "spare", taken);
  assert.equal(sameAsOther.ok, false);
  const nothingUsable = renamedMediaPath(LOGO, "!!!", taken);
  assert.equal(nothingUsable.ok, false);
  if (nothingUsable.ok || sameAsOther.ok) return;
  assert.match(sameAsOther.message, /υπάρχει ήδη/i);
  assert.ok(nothingUsable.message.length > 0);
});

// The same guard on a site on disk (temp folders only): the route's delete and rename.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const pngDataUrl = `data:image/png;base64,${PNG.toString("base64")}`;

const workspace = (t: TestContext): string => tempWorkspace(t, "restoria-media-delete-");

test("deleteSiteMedia refuses a used file (409 with the places), and moves an unused one to the site's history", (t) => {
  const base = workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  writeSiteMedia("alpha", [
    { path: LOGO, dataUrl: pngDataUrl },
    { path: SPARE, dataUrl: pngDataUrl },
  ]);
  const { meta, content } = readSite("alpha");
  const withLogo = { ...content, identity: { ...content.identity, logo: LOGO } };
  saveSiteContent("alpha", withLogo, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  const used = (() => {
    try {
      deleteSiteMedia("alpha", LOGO);
    } catch (err) {
      return err;
    }
    return null;
  })();
  assert.ok(used instanceof SiteError);
  assert.equal(used.status, 409);
  assert.match(used.message, /Χρησιμοποιείται σε: /);
  assert.ok(existsSync(join(base, "sites", "alpha", ...LOGO.split("/"))));

  const media = deleteSiteMedia("alpha", SPARE);
  assert.equal(media.some((entry) => entry.path === SPARE), false);
  assert.equal(existsSync(join(base, "sites", "alpha", ...SPARE.split("/"))), false);
  const kept = readdirSync(join(base, "sites", "alpha", ".history", "media"), { recursive: true });
  assert.ok(kept.some((name) => String(name).endsWith("spare.png")));
});

test("UXF3-E (C2-09): restoreSiteMedia brings a deleted photo back to its path with its index entry; a taken path or nothing kept is refused", (t) => {
  const base = workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  writeSiteMedia("alpha", [{ path: SPARE, dataUrl: pngDataUrl }]);
  const indexFile = join(base, "sites", "alpha", "content", "media", "_index.json");
  const index = JSON.parse(existsSync(indexFile) ? readFileSync(indexFile, "utf8") : "{}") as Record<string, unknown>;
  writeFileSync(indexFile, `${JSON.stringify({ ...index, [SPARE]: { alt: { el: "Ρεζέρβα" } } }, null, 2)}\n`);
  const file = join(base, "sites", "alpha", ...SPARE.split("/"));

  deleteSiteMedia("alpha", SPARE);
  assert.equal(existsSync(file), false);
  const media = restoreSiteMedia("alpha", SPARE);
  assert.ok(existsSync(file), "the file is back at its path");
  assert.ok(media.some((entry) => entry.path === SPARE), "and in the media list");
  const restoredIndex = JSON.parse(readFileSync(indexFile, "utf8")) as Record<string, unknown>;
  assert.deepEqual(restoredIndex[SPARE], { alt: { el: "Ρεζέρβα" } }, "its alt text came back with it");

  const refused = (run: () => unknown) => {
    try {
      run();
    } catch (err) {
      return err instanceof SiteError ? err.status : "other";
    }
    return null;
  };
  assert.equal(refused(() => restoreSiteMedia("alpha", SPARE)), 409, "the path is taken: by the file itself now");
  deleteSiteMedia("alpha", SPARE);
  writeSiteMedia("alpha", [{ path: SPARE, dataUrl: pngDataUrl }]);
  assert.equal(refused(() => restoreSiteMedia("alpha", SPARE)), 409, "a new photo of that name is never overwritten");
  assert.equal(refused(() => restoreSiteMedia("alpha", "content/media/uploads/never.png")), 404, "nothing kept, nothing to bring back");
  // UXF3-E2 review F9: a path out of the media folder is refused before the disk is read.
  assert.equal(refused(() => restoreSiteMedia("alpha", "content/media/../site.json")), 400, "a path that climbs out is refused");
});

test("UXF3-E2 review F1: the way back never overwrites a file that took the name meanwhile, and a copy already taken back is 404", (t) => {
  const base = workspace(t);
  const kept = join(base, "kept.png");
  const target = join(base, "target.png");
  writeFileSync(kept, "old photo");
  writeFileSync(target, "new upload");
  const status = (run: () => unknown) => {
    try {
      run();
    } catch (err) {
      return err instanceof SiteError ? err.status : "other";
    }
    return null;
  };
  assert.equal(status(() => moveBackExclusive(kept, target)), 409, "a taken name is refused");
  assert.equal(readFileSync(target, "utf8"), "new upload", "the new upload is untouched");
  assert.equal(readFileSync(kept, "utf8"), "old photo", "and the kept copy stays for a later try");

  rmSync(target);
  assert.equal(status(() => moveBackExclusive(kept, target)), null);
  assert.equal(readFileSync(target, "utf8"), "old photo", "the copy is back");
  assert.equal(existsSync(kept), false, "and no longer in the history folder");
  assert.equal(status(() => moveBackExclusive(kept, join(base, "other.png"))), 404, "a second restore at the same time finds nothing");
});

test("renameSiteMedia moves the file, and refuses a name another file has", (t) => {
  const base = workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  writeSiteMedia("alpha", [
    { path: LOGO, dataUrl: pngDataUrl },
    { path: SPARE, dataUrl: pngDataUrl },
  ]);
  const media = renameSiteMedia("alpha", LOGO, "content/media/uploads/brand.png");
  assert.ok(media.some((entry) => entry.path === "content/media/uploads/brand.png"));
  assert.equal(existsSync(join(base, "sites", "alpha", ...LOGO.split("/"))), false);
  assert.throws(() => renameSiteMedia("alpha", SPARE, "content/media/uploads/brand.png"), (err) => err instanceof SiteError && err.status === 409);
});

// UXF-05 review m2: the file's bytes decide its type, so a rename never changes the extension (a crafted request could).
test("renameSiteMedia refuses a new extension: the file keeps the type its bytes have", (t) => {
  const base = workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  writeSiteMedia("alpha", [{ path: LOGO, dataUrl: pngDataUrl }]);
  assert.throws(() => renameSiteMedia("alpha", LOGO, "content/media/uploads/logo.jpg"), (err) => err instanceof SiteError && err.status === 400);
  assert.ok(existsSync(join(base, "sites", "alpha", ...LOGO.split("/"))), "the file stayed");
  assert.ok(renameSiteMedia("alpha", LOGO, "content/media/uploads/logo2.png").some((entry) => entry.path.endsWith("logo2.png")), "the same extension is fine");
});
