import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { collectMediaRefs, findMediaUsage, findMissingMediaRefs, renameMediaRefs } from "./media-refs";
import { parseContent } from "./schema";

test("collectMediaRefs walks nested objects and arrays, dedupes, and sorts", () => {
  const doc = {
    identity: { logo: "content/media/logo.png" },
    pages: [
      { sections: [{ type: "hero", props: { photo: "content/media/hero.jpg" } }] },
      { sections: [{ type: "gallery", props: { photos: [{ photo: "content/media/a.jpg" }, { photo: "content/media/hero.jpg" }] } }] },
    ],
    blocks: { intro: { props: { photo: "content/media/a.jpg", caption: { el: "x", en: "y" } } } },
  };
  assert.deepEqual(collectMediaRefs(doc), ["content/media/a.jpg", "content/media/hero.jpg", "content/media/logo.png"]);
});

test("collectMediaRefs ignores strings that are not media paths, and the bare prefix itself", () => {
  const doc = {
    text: "see content/media/x.jpg in the gallery",
    url: "/media/x.jpg",
    empty: "content/media/",
    n: 3,
    nothing: null,
    flag: true,
  };
  assert.deepEqual(collectMediaRefs(doc), []);
});

test("findMissingMediaRefs returns only the referenced paths absent from the available set, accepting any iterable", () => {
  const doc = { a: "content/media/present.jpg", b: "content/media/gone.jpg", c: ["content/media/also-gone.png"] };
  assert.deepEqual(findMissingMediaRefs(doc, ["content/media/present.jpg"]), [
    "content/media/also-gone.png",
    "content/media/gone.jpg",
  ]);
  assert.deepEqual(findMissingMediaRefs(doc, new Set(["content/media/present.jpg", "content/media/gone.jpg", "content/media/also-gone.png"])), []);
});

// `identity.icons` (engine-doctor-parity §3.9) is not special-cased anywhere:
// its three `content/media/` paths are found by the same whole-document walk as
// every other reference, so `audit-content` (missing-file report) and
// `optimize-media` (mirroring, placeholders) cover the icon files with no extra
// code — and `scripts/materialize-icons.mjs` copies them at prebuild. These pin it.
const ICON_PATHS = {
  icon: "content/media/icons/icon.svg",
  appleIcon: "content/media/icons/apple-icon.png",
  favicon: "content/media/icons/favicon.ico",
};

test("collectMediaRefs lists a document's identity.icons paths", () => {
  const doc = { identity: { logo: "content/media/logo.png", icons: ICON_PATHS } };
  assert.deepEqual(collectMediaRefs(doc), [
    "content/media/icons/apple-icon.png",
    "content/media/icons/favicon.ico",
    "content/media/icons/icon.svg",
    "content/media/logo.png",
  ]);
  assert.deepEqual(collectMediaRefs({ identity: { icons: null } }), []);
  assert.deepEqual(collectMediaRefs({ identity: { icons: { icon: null, appleIcon: null, favicon: null } } }), []);
});

test("identity.icons survives parseContent, so the build's missing-media report covers the icon files", () => {
  const raw = JSON.parse(readFileSync(resolve(process.cwd(), "content/content.json"), "utf8"));
  raw.identity.icons = ICON_PATHS;
  const parsed = parseContent(raw);
  assert.deepEqual(parsed.identity.icons, ICON_PATHS);

  const refs = collectMediaRefs(parsed);
  for (const path of Object.values(ICON_PATHS)) assert.ok(refs.includes(path), path);
  // No file behind them (e.g. a restore of an older version): reported missing, so the
  // build ships a placeholder rather than an unhandled broken image.
  const missing = findMissingMediaRefs(parsed, []);
  for (const path of Object.values(ICON_PATHS)) assert.ok(missing.includes(path), path);
});

// Deliberately NO test asserting the checked-in content.json has zero
// missing references: a missing reference is an *accepted* state (plan 15
// §3.9 — a sanctioned restore can legitimately publish one, and the build
// ships a placeholder for it), so such a test would turn CI red on `main`
// after a correct restore. The whole-document report lives in
// `scripts/audit-content.mjs` (CI's non-blocking content-quality step).

// UXF-05: where one file is used (the delete guard and the delete dialog) and a rename that follows every reference.
const USAGE_DOC = {
  identity: { logo: "content/media/uploads/logo.png" },
  theme: { ogImage: "content/media/uploads/logo.png" },
  pages: [
    { slug: "home", nav: null, sections: [{ type: "hero", props: { photo: "content/media/uploads/logo.png" } }] },
    { slug: "about", nav: { label: { el: "Ο γιατρός" } }, sections: [{ type: "gallery", props: { photos: [{ photo: "content/media/uploads/logo.png" }] } }] },
    { slug: "contact", nav: null, sections: [{ type: "hero", props: { photo: "content/media/uploads/other.png" } }] },
  ],
  blocks: { intro: { type: "hero", props: { photo: "content/media/uploads/logo.png" } }, other: { type: "hero", props: {} } },
};

test("findMediaUsage names each page, block and the settings that hold the file, once", () => {
  assert.deepEqual(findMediaUsage(USAGE_DOC, "content/media/uploads/logo.png"), [
    { kind: "page", slug: "home", navLabel: null },
    { kind: "page", slug: "about", navLabel: "Ο γιατρός" },
    { kind: "block", id: "intro" },
    { kind: "settings" },
  ]);
  assert.deepEqual(findMediaUsage(USAGE_DOC, "content/media/uploads/other.png"), [{ kind: "page", slug: "contact", navLabel: null }]);
  assert.deepEqual(findMediaUsage(USAGE_DOC, "content/media/uploads/unused.png"), []);
});

test("renameMediaRefs rewrites every exact reference and leaves the rest (and the input) alone", () => {
  const renamed = renameMediaRefs(USAGE_DOC, "content/media/uploads/logo.png", "content/media/uploads/brand.png");
  assert.deepEqual(findMediaUsage(renamed, "content/media/uploads/logo.png"), []);
  assert.equal(findMediaUsage(renamed, "content/media/uploads/brand.png").length, 4);
  assert.deepEqual(renamed.pages[2].sections[0].props, { photo: "content/media/uploads/other.png" });
  assert.equal(USAGE_DOC.identity.logo, "content/media/uploads/logo.png");
});
