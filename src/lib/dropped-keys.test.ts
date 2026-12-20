import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { findDroppedKeys } from "./dropped-keys";
import { parseContent } from "./schema";

// --- findDroppedKeys ----------------------------------------------------------------

test("findDroppedKeys: an extra key in raw is reported as exactly that path", () => {
  assert.deepEqual(findDroppedKeys({ a: 1, b: 2 }, { a: 1 }), ["b"]);
  assert.deepEqual(findDroppedKeys({ x: { y: 1, z: 2 } }, { x: { y: 1 } }), ["x.z"]);
});

test("findDroppedKeys: identical objects report nothing, and so does a parsed value that only gained keys (defaults)", () => {
  const doc = { a: 1, list: [{ k: 1 }], nested: { b: null } };
  assert.deepEqual(findDroppedKeys(doc, structuredClone(doc)), []);
  assert.deepEqual(findDroppedKeys({ a: 1 }, { a: 1, added: { by: "a schema default" } }), []);
});

test("findDroppedKeys: array indices collapse — a key dropped from every element is one path", () => {
  const raw = { pages: [{ slug: "a", tag: 1 }, { slug: "b", tag: 2 }, { slug: "c" }] };
  const parsed = { pages: [{ slug: "a" }, { slug: "b" }, { slug: "c" }] };
  assert.deepEqual(findDroppedKeys(raw, parsed), ["pages[].tag"]);
});

test("findDroppedKeys: a key dropped from just one element is still reported, though another element keeps it", () => {
  // The shape a union branch produces: an entry that matches the wrong branch
  // loses the other branch's keys, while genuine entries keep theirs.
  const raw = { sections: [{ $ref: "a", mode: "synced" }, { $ref: "b", mode: "synced", type: "faq" }] };
  const parsed = { sections: [{ $ref: "a", mode: "synced" }, { type: "faq" }] };
  assert.deepEqual(findDroppedKeys(raw, parsed), ["sections[].$ref", "sections[].mode"]);
});

test("findDroppedKeys: a dropped subtree is reported once, at its top", () => {
  const raw = { keep: 1, site: { header: { cta: { href: "/x" } }, footer: { blurb: { el: "α" } } } };
  assert.deepEqual(findDroppedKeys(raw, { keep: 1 }), ["site"]);
});

test("findDroppedKeys: a value that changes shape, or an element that vanishes, loses its keys", () => {
  assert.deepEqual(findDroppedKeys({ x: { y: 1 } }, { x: 5 }), ["x.y"]);
  assert.deepEqual(findDroppedKeys({ list: [{ y: 1 }] }, { list: {} }), ["list[].y"]);
  assert.deepEqual(findDroppedKeys({ list: [{ y: 1 }, { y: 2 }] }, { list: [{ y: 1 }] }), ["list[].y"]);
});

test("findDroppedKeys: a raw undefined value is not content and is not reported", () => {
  assert.deepEqual(findDroppedKeys({ a: 1, ghost: undefined, o: { ghost: undefined } }, { a: 1, o: {} }), []);
});

test("findDroppedKeys: a parsed undefined counts as absent, while null is a kept value", () => {
  assert.deepEqual(findDroppedKeys({ a: 1, b: 2 }, { a: 1, b: undefined }), ["b"]);
  assert.deepEqual(findDroppedKeys({ a: null }, { a: null }), []);
  assert.deepEqual(findDroppedKeys({ a: null }, {}), ["a"]);
});

test("findDroppedKeys: ignore removes a listed path and everything beneath it, but not a sibling that merely shares the prefix", () => {
  const raw = {
    contact: { hours: [{ day: "monday", times: "9-5" }] },
    identity: { locales: ["el"], localesExtra: 1 },
    theme: { preset: { name: "x", id: 1 } },
  };
  const parsed = { contact: { hours: [{ day: "monday" }] }, identity: {}, theme: {} };
  assert.deepEqual(findDroppedKeys(raw, parsed), [
    "contact.hours[].times",
    "identity.locales",
    "identity.localesExtra",
    "theme.preset",
  ]);
  assert.deepEqual(
    findDroppedKeys(raw, parsed, { ignore: ["contact.hours[].times", "identity.locales", "theme.preset"] }),
    ["identity.localesExtra"],
  );

  // Beneath an ignored path: through an object key and through an array.
  assert.deepEqual(
    findDroppedKeys({ theme: { preset: { name: "x" } }, list: [{ b: 1 }] }, { theme: { preset: {} }, list: [{}] }, {
      ignore: ["theme.preset", "list"],
    }),
    [],
  );
});

// --- the image frame keys (IMAGE-FRAME-DESIGN §3.3) ------------------------------------

test("a document holding every frame key reports no dropped key", () => {
  const raw = JSON.parse(readFileSync(new URL("../../content/examples/doctor.content.json", import.meta.url), "utf8"));
  assert.deepEqual(findDroppedKeys(raw, parseContent(raw)), [], "the example alone reports none");
  // The typed keys (practice.services[]) and the untyped section props the pickers write.
  for (const service of raw.practice.services) Object.assign(service, { imageFrame: "free", iconFrame: "free" });
  const sections = raw.pages.flatMap((page: { sections: Array<{ type: string; props?: Record<string, unknown> }> }) => page.sections);
  for (const section of sections) {
    const frames: Record<string, Record<string, string>> = {
      "doctor-hero": { portraitFrame: "free" },
      "about-doctor": { portraitFrame: "free" },
      services: { defaultIconFrame: "free" },
    };
    if (frames[section.type]) section.props = { ...section.props, ...frames[section.type] };
  }
  // The parts image, the bound list image, a gallery row, a cover and the freeform picture and gallery row.
  const media = "content/media/a.png";
  raw.pages[0].sections.push(
    {
      type: "parts",
      props: {
        partsVersion: 1,
        root: {
          id: "root",
          kind: "box",
          children: [
            { id: "pic", kind: "image", props: { src: media, decorative: true, srcFrame: "free" } },
            {
              id: "list",
              kind: "list",
              props: { source: "own", items: [{ image: media }] },
              children: [{ id: "bound", kind: "image", props: { src: { bind: "image" }, srcFrame: "free" } }],
            },
          ],
        },
      },
    },
    { type: "photo-gallery", props: { photos: [{ photo: media, photoFrame: "free" }] } },
    { type: "audiobook", props: { cover: media, coverFrame: "free" } },
    {
      type: "freeform",
      props: {
        elements: [
          { id: "e", type: "image", props: { src: media, srcFrame: "free" } },
          { id: "g", type: "gallery", props: { images: [{ src: media, srcFrame: "free" }] } },
        ],
      },
    },
  );
  assert.deepEqual(findDroppedKeys(raw, parseContent(raw)), [], "every frame key is kept by the schema");
});

test("a document holding «Χωρίς φόντο» (\"plain\") on the typed and the strict keys reports no dropped key", () => {
  const raw = JSON.parse(readFileSync(new URL("../../content/examples/doctor.content.json", import.meta.url), "utf8"));
  for (const service of raw.practice.services) Object.assign(service, { imageFrame: "plain", iconFrame: "plain" });
  const media = "content/media/a.png";
  raw.pages[0].sections.push({
    type: "parts",
    props: { partsVersion: 1, root: { id: "root", kind: "box", children: [{ id: "pic", kind: "image", props: { src: media, decorative: true, srcFrame: "plain" } }] } },
  });
  assert.deepEqual(findDroppedKeys(raw, parseContent(raw)), []);
});
