import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { frameKey, freeFrameUses, IMAGE_FRAMES, isFreeFrame, plainFrameUses } from "@/lib/image-frame";
import { EXCLUDED_PICKERS } from "@/lib/test-fixtures/image-frame-pickers";
import * as recipes from "@/lib/parts/recipes";

/*
 * The «free» frame's model (IMAGE-FRAME-DESIGN §3.1) and its one build guarantee: a free recipe adds no class the site's
 * CSS does not already hold, so a site that never sets the option builds the same stylesheet.
 */

test("isFreeFrame is true only for the exact string \"free\"; frameKey builds the sibling key", () => {
  assert.equal(isFreeFrame("free"), true);
  for (const value of [undefined, null, "", "framed", "Free", "FREE", " free", true, 1, {}, ["free"]]) {
    assert.equal(isFreeFrame(value), false, JSON.stringify(value));
  }
  assert.equal(frameKey("portrait"), "portraitFrame");
  assert.equal(frameKey("defaultIcon"), "defaultIconFrame");
  assert.deepEqual([...IMAGE_FRAMES], ["framed", "free", "plain"]);
});

test("«plain» is a stored value of its own: isFreeFrame stays false for it", () => {
  assert.equal(isFreeFrame("plain"), false);
});

test("freeFrameUses counts «plain» like «free» for an older engine (parts and other), but never as `free` (the frame stays, so no zoom warning)", () => {
  const partsImage = (srcFrame: unknown) => ({ id: "a", kind: "image", props: { src: "content/media/a.png", srcFrame } });
  const sectionWith = (props: Record<string, unknown>) => ({ pages: [{ sections: [{ type: "x", props }] }] });
  assert.deepEqual(freeFrameUses({ root: partsImage("plain") }), { parts: true, other: false, free: false });
  assert.deepEqual(freeFrameUses(sectionWith({ portraitFrame: "plain" })), { parts: false, other: true, free: false });
  assert.deepEqual(freeFrameUses(sectionWith({ photos: [{ photo: "content/media/a.png", photoFrame: "plain" }] })), { parts: false, other: true, free: false });
  assert.deepEqual(freeFrameUses(sectionWith({ elements: [{ id: "g", type: "gallery", props: { images: [{ src: "content/media/a.png", srcFrame: "plain" }] } }] })), { parts: false, other: true, free: false });
  assert.deepEqual(freeFrameUses({ practice: { services: [{ slug: "a", imageFrame: "plain", iconFrame: "plain" }] } }), { parts: false, other: true, free: false });
  assert.deepEqual(freeFrameUses({ a: sectionWith({ portraitFrame: "plain" }), b: sectionWith({ coverFrame: "free" }) }), { parts: false, other: true, free: true }, "one free among plain ones is still free");
  assert.deepEqual(freeFrameUses(sectionWith({ note: "plain" })), { parts: false, other: false, free: false }, "only a *Frame key counts");
});

test("plainFrameUses tells a parts srcFrame, the typed service keys and every other key apart", () => {
  const partsImage = (srcFrame: unknown) => ({ id: "a", kind: "image", props: { src: "content/media/a.png", srcFrame } });
  const sectionWith = (props: Record<string, unknown>) => ({ pages: [{ sections: [{ type: "x", props }] }] });
  const none = { plainParts: false, plainTyped: false, plainOther: false };
  assert.deepEqual(plainFrameUses({ root: partsImage("plain") }), { ...none, plainParts: true });
  assert.deepEqual(plainFrameUses({ root: partsImage("free") }), none);
  assert.deepEqual(plainFrameUses({ practice: { services: [{ slug: "a", imageFrame: "plain" }] } }), { ...none, plainTyped: true });
  assert.deepEqual(plainFrameUses({ practice: { services: [{ slug: "a", iconFrame: "plain" }] } }), { ...none, plainTyped: true });
  assert.deepEqual(plainFrameUses({ practice: { services: [{ slug: "a", imageFrame: "free" }] } }), none);
  assert.deepEqual(plainFrameUses(sectionWith({ portraitFrame: "plain" })), { ...none, plainOther: true });
  assert.deepEqual(plainFrameUses(sectionWith({ photos: [{ photo: "a.png", photoFrame: "plain" }] })), { ...none, plainOther: true });
  assert.deepEqual(plainFrameUses(sectionWith({ imageFrame: "plain" })), { ...none, plainOther: true }, "outside practice.services the key is untyped");
  assert.deepEqual(plainFrameUses(sectionWith({ defaultIconFrame: "plain" })), { ...none, plainOther: true });
  assert.deepEqual(plainFrameUses(sectionWith({ elements: [{ id: "g", type: "gallery", props: { images: [{ src: "a.png", srcFrame: "plain" }] } }] })), { ...none, plainOther: true });
  assert.deepEqual(plainFrameUses(null), none);
});

/** Every non-test source file under the folders a site's markup comes from. */
function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

/** A class-like word is a run between quotes and spaces; a free constant's own declaration does not count as a user. */
function shippedWords(): Set<string> {
  const root = resolve(process.cwd(), "src");
  const folders = [join(root, "lib", "parts"), join(root, "components"), join(root, "app", "[locale]")];
  const shipped = new Set<string>();
  for (const file of folders.flatMap(sourceFiles)) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    let declaring = false;
    for (const line of lines) {
      // A free constant's own declaration (its value may start on the next line) does not count as a user.
      const declares = /\bexport const \w*FREE\w*\s*=/.test(line);
      const valueFollows = declaring;
      declaring = declares && /=\s*$/.test(line);
      if (declares || valueFollows) continue;
      for (const word of line.split(/["'`\s]+/)) shipped.add(word);
    }
  }
  return shipped;
}

test("free recipes use only tokens the site already ships", () => {
  const free = Object.entries(recipes).filter(([name, value]) => /(?:^|_)FREE_/.test(name) &&/_CLASS$/.test(name) && typeof value === "string");
  assert.ok(free.length === 25, "the free recipe constants are found");
  const shipped = shippedWords();
  for (const [name, value] of free) {
    for (const token of String(value).split(/\s+/).filter(Boolean)) {
      assert.ok(shipped.has(token), `${name}: «${token}» is used nowhere else, so it would add a rule to every client's stylesheet`);
    }
  }
});

test("freeFrameUses tells a parts image's srcFrame from every other free key, anywhere in a document", () => {
  const none = { parts: false, other: false, free: false };
  assert.deepEqual(freeFrameUses({}), none);
  assert.deepEqual(freeFrameUses(null), none);
  assert.deepEqual(freeFrameUses({ pages: [{ sections: [{ type: "doctor-hero", props: { portraitFrame: "framed", note: "free" } }] }] }), none, "only the exact «free» of a *Frame key counts");
  const partsImage = (srcFrame: unknown) => ({ id: "a", kind: "image", props: { src: "content/media/a.png", srcFrame } });
  assert.deepEqual(freeFrameUses({ pages: [{ sections: [{ type: "parts", props: { root: { id: "r", kind: "box", children: [partsImage("free")] } } }] }] }), { parts: true, other: false, free: true });
  assert.deepEqual(freeFrameUses({ blocks: [{ props: { root: partsImage("free") } }] }), { parts: true, other: false, free: true }, "a block's tree too");
  assert.deepEqual(freeFrameUses({ root: partsImage("framed") }), { parts: true, other: false, free: false }, "a parts srcFrame of any string fails an older strict schema");
  assert.deepEqual(freeFrameUses({ root: partsImage(undefined) }), none);
  const sectionWith = (props: Record<string, unknown>) => ({ pages: [{ sections: [{ type: "x", props }] }] });
  assert.deepEqual(freeFrameUses(sectionWith({ portraitFrame: "free" })), { parts: false, other: true, free: true });
  assert.deepEqual(freeFrameUses(sectionWith({ photos: [{ photo: "content/media/a.png", photoFrame: "free" }] })), { parts: false, other: true, free: true }, "a gallery row");
  assert.deepEqual(freeFrameUses(sectionWith({ coverFrame: "free" })), { parts: false, other: true, free: true });
  // A freeform element's `srcFrame` is not a parts image: an older engine ignores it.
  assert.deepEqual(freeFrameUses(sectionWith({ elements: [{ id: "e", type: "image", props: { src: "content/media/a.png", srcFrame: "free" } }] })), { parts: false, other: true, free: true });
  assert.deepEqual(freeFrameUses(sectionWith({ elements: [{ id: "g", type: "gallery", props: { images: [{ src: "content/media/a.png", srcFrame: "free" }] } }] })), { parts: false, other: true, free: true });
  assert.deepEqual(freeFrameUses({ practice: { services: [{ slug: "a", imageFrame: "free", iconFrame: "free" }] } }), { parts: false, other: true, free: true });
  // Both at once.
  assert.deepEqual(freeFrameUses({ a: partsImage("free"), practice: { services: [{ imageFrame: "free" }] } }), { parts: true, other: true, free: true });
});

test("EXCLUDED_PICKERS lists exactly the pickers that go without the choice (the seven, and the fixed-frame photos of concerns, steps, expertise, contact and the FAQ), each with a reason", () => {
  assert.deepEqual(Object.keys(EXCLUDED_PICKERS).sort(), [
    "identity.logo",
    "page.seo.ogImage",
    "sections.concerns.photo",
    "sections.contact-details.photo",
    "sections.cta-band.photo",
    "sections.doctor-hero.background",
    "sections.expertise.portrait",
    "sections.faq.items.image",
    "sections.logo-strip.items.logo",
    "sections.parts.list.items.image",
    "sections.parts.video.poster",
    "sections.services.photo",
    "sections.steps.items.image",
    "sections.steps.photo",
    "sections.video-list.videos.poster",
  ]);
  for (const [path, reason] of Object.entries(EXCLUDED_PICKERS)) assert.ok(reason.length > 20, `${path} has a reason`);
});
