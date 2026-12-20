import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isLocPair,
  L,
  mediaUrlWith,
  placesHiddenBlock,
  resolveLocale,
  resolveSectionEntry,
  resolveSections,
  visibleSectionEntries,
} from "@/lib/content-resolve";
import type { Content } from "@/lib/schema";

// --- isLocPair / L / resolveLocale -------------------------------------------

test("isLocPair: exactly {el, en} strings, nothing else", () => {
  assert.equal(isLocPair({ el: "Γεια", en: "Hi" }), true);
  assert.equal(isLocPair({ el: "Γεια", en: "" }), true);
  assert.equal(isLocPair({ el: "Γεια", en: "Hi", extra: 1 }), false);
  assert.equal(isLocPair({ el: "Γεια" }), false);
  assert.equal(isLocPair(["el", "en"]), false);
  assert.equal(isLocPair(null), false);
  assert.equal(isLocPair("Γεια"), false);
});

test("L: picks the locale, falls back to el, undefined for a missing value", () => {
  assert.equal(L({ el: "Γεια", en: "Hi" }, "el"), "Γεια");
  assert.equal(L({ el: "Γεια", en: "Hi" }, "en"), "Hi");
  assert.equal(L({ el: "Γεια", en: "" }, "en"), "Γεια");
  // The fallback only ever runs EN -> ΕΛ: an empty ΕΛ is blank on the Greek site (the owner guide says so).
  assert.equal(L({ el: "", en: "Hi" }, "el"), "");
  assert.equal(L({ el: "", en: "Hi" }, "en"), "Hi");
  assert.equal(L({ el: "", en: "" }, "en"), "");
  assert.equal(L(undefined, "en"), undefined);
  assert.equal(L(null, "el"), undefined);
});

test("resolveLocale: resolves every nested pair, leaves everything else alone", () => {
  const input = {
    title: { el: "Τίτλος", en: "Title" },
    items: [{ q: { el: "Ε;", en: "" }, n: 3 }],
    photo: "content/media/x.jpg",
    nothing: null,
  };
  assert.deepEqual(resolveLocale(input, "en"), {
    title: "Title",
    items: [{ q: "Ε;", n: 3 }],
    photo: "content/media/x.jpg",
    nothing: null,
  });
  assert.equal(resolveLocale(7, "el"), 7);
});

// --- mediaUrlWith ---------------------------------------------------------------

test("mediaUrlWith: an override wins, anything else maps to /media/<path>", () => {
  const overrides = new Map([["content/media/menu/gyros.jpg", "blob:preview/1"]]);
  assert.equal(mediaUrlWith(overrides, "content/media/menu/gyros.jpg"), "blob:preview/1");
  assert.equal(mediaUrlWith(overrides, "content/media/menu/other.jpg"), "/media/menu/other.jpg");
  assert.equal(mediaUrlWith(undefined, "content/media/menu/gyros.jpg"), "/media/menu/gyros.jpg");
});

/** Media paths a browser would load from another site if they passed as site-root paths. */
const CROSS_ORIGIN_TRICKS = [
  "//tracker.example/p.png",
  "/\\tracker.example/p.png",
  "/\t/tracker.example/p.png",
  "/\n/tracker.example/p.png",
  "/\r/tracker.example/p.png",
  "/\r\\tracker.example/p.png",
  "/images/\t/x.png",
  "/images\\..\\x.png",
];

test("mediaUrlWith: no media path leaves the site's origin — a tab, CR, LF or backslash anywhere is no site-root path", () => {
  const page = "https://clinic.example/el/";
  for (const bases of [undefined, { mediaBase: "/restoria/sites/dr-a/media/", publicBase: "/restoria/sites/dr-a/public/" }]) {
    for (const path of CROSS_ORIGIN_TRICKS) {
      const url = mediaUrlWith(undefined, path, bases);
      assert.ok(url, JSON.stringify(path));
      assert.equal(new URL(url, page).origin, "https://clinic.example", `${JSON.stringify(path)} → ${JSON.stringify(url)}`);
      assert.ok(!url.startsWith(path), `${JSON.stringify(path)} is not used as written`);
    }
  }
  // A real site-root path is still used as written, and a space in it is no trick (it stays in the path).
  assert.equal(mediaUrlWith(undefined, "/images/video/intro-720.mp4"), "/images/video/intro-720.mp4");
  assert.equal(mediaUrlWith(undefined, "/images/my photo.jpg"), "/images/my photo.jpg");
});

test("mediaUrlWith: null-safe passthrough for a missing or non-string path", () => {
  assert.equal(mediaUrlWith(undefined, null), null);
  assert.equal(mediaUrlWith(undefined, undefined), null);
  assert.equal(mediaUrlWith(undefined, ""), null);
  assert.equal(mediaUrlWith(new Map(), 42), null);
});

// --- resolveSectionEntry / resolveSections ------------------------------------

/** Only `blocks` is read by these two, so a cast-down stub is an honest fixture. */
const doc = {
  blocks: {
    shared: {
      type: "faq",
      props: { items: [{ q: { el: "Ερώτηση;", en: "Question?" }, a: { el: "Απάντηση.", en: "Answer." } }] },
      hidden: false,
    },
  },
} as unknown as Content;

test("resolveSectionEntry: an inline entry is returned as-is", () => {
  const entry = { type: "hero", props: { title: { el: "Α", en: "A" } } };
  assert.equal(resolveSectionEntry(doc, entry), entry);
});

test("resolveSectionEntry: a synced $ref takes the block's type and props", () => {
  assert.deepEqual(resolveSectionEntry(doc, { $ref: "shared", mode: "synced", props: null }), {
    type: "faq",
    props: doc.blocks.shared.props,
  });
});

test('resolveSectionEntry: a "copy" $ref with its own props overrides the block\'s', () => {
  const own = { items: [] };
  assert.deepEqual(resolveSectionEntry(doc, { $ref: "shared", mode: "copy", props: own }), {
    type: "faq",
    props: own,
  });
});

test("resolveSectionEntry: a $ref to a missing block is undefined", () => {
  assert.equal(resolveSectionEntry(doc, { $ref: "gone", mode: "synced", props: null }), undefined);
});

test("resolveSections: resolves $refs against the given content, drops missing ones, resolves the locale", () => {
  const sections = resolveSections(
    doc,
    [
      { type: "hero", props: { title: { el: "Τίτλος", en: "Title" } } },
      { $ref: "shared", mode: "synced", props: null },
      { $ref: "gone", mode: "synced", props: null },
    ],
    "en",
  );
  assert.deepEqual(sections, [
    { type: "hero", props: { title: "Title" } },
    { type: "faq", props: { items: [{ q: "Question?", a: "Answer." }] } },
  ]);
});

test("resolveSections: a newsletter keeps its legacy heading in the language whose title is empty (audit 38 GAPS-02)", () => {
  const heading = { el: "Παλιός τίτλος ΠΤ", en: "Old title OT" };
  const newsletter = (props: Record<string, unknown>) => ({ type: "newsletter", props });
  const titleOf = (props: Record<string, unknown>, locale: "el" | "en") => resolveSections(doc, [newsletter(props)], locale)[0].props.title;
  const greekOnly = { title: { el: "Νέος τίτλος ΝΤ", en: "" }, heading };
  assert.equal(titleOf(greekOnly, "el"), "Νέος τίτλος ΝΤ");
  assert.equal(titleOf(greekOnly, "en"), "Old title OT");
  // Both languages written: the new title wins in both. No title stored: the registry still reads the heading.
  assert.equal(titleOf({ title: { el: "Α", en: "A" }, heading }, "en"), "A");
  assert.equal(titleOf({ heading }, "en"), undefined);
  // Not a newsletter, or a plain string: left alone.
  assert.equal(resolveSections(doc, [{ type: "prose", props: { title: { el: "Α", en: "" }, heading } }], "en")[0].props.title, "Α");
  assert.equal(titleOf({ title: "Απλός", heading }, "en"), "Απλός");
});

test("resolveSections: a placement of a hidden (pop-up) block is not drawn, synced or copied (audit 38 FREE-4)", () => {
  const withPopup = {
    blocks: { ...doc.blocks, popup: { type: "prose", props: { body: "Παράθυρο" }, hidden: true } },
  } as unknown as Content;
  const entries = [
    { $ref: "popup", mode: "synced" as const, props: null },
    { $ref: "popup", mode: "copy" as const, props: { body: "Αντίγραφο" } },
    { $ref: "shared", mode: "synced" as const, props: null },
  ];
  assert.equal(placesHiddenBlock(withPopup, entries[0]), true);
  assert.equal(placesHiddenBlock(withPopup, entries[2]), false);
  assert.equal(placesHiddenBlock(withPopup, { type: "prose", props: {} }), false);
  assert.deepEqual(visibleSectionEntries(withPopup, entries).map(({ index }) => index), [2]);
  assert.deepEqual(resolveSections(withPopup, entries, "el").map((section) => section.type), ["faq"]);
});

test("L: an English text that is still the starter's «Write … here» shows the Greek text instead, once the Greek is written (plan 62)", () => {
  const written = { el: "Πάνω από 20 χρόνια εμπειρίας.", en: "Write one short sentence about the office here." };
  assert.equal(L(written, "en"), "Πάνω από 20 χρόνια εμπειρίας.");
  assert.equal(L(written, "el"), "Πάνω από 20 χρόνια εμπειρίας.");
  // Both still the starter's: nothing is hidden, the placeholder check warns about both.
  const starter = { el: "Γράψτε εδώ μια σύντομη πρόταση για το ιατρείο.", en: "Write one short sentence about the office here." };
  assert.equal(L(starter, "en"), starter.en);
  // A real English text, an empty one and ordinary English with «write» in it behave as before.
  assert.equal(L({ el: "Καλημέρα", en: "Good morning" }, "en"), "Good morning");
  assert.equal(L({ el: "Καλημέρα", en: "" }, "en"), "Καλημέρα");
  assert.equal(L({ el: "Γράψτε μας", en: "Find us here. Write to us any time." }, "en"), "Find us here. Write to us any time.");
});
