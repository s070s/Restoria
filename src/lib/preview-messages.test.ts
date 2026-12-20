import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PREVIEW_ACTION,
  PREVIEW_CONTENT,
  PREVIEW_INLINE_COMMIT,
  PREVIEW_KEY,
  PREVIEW_LAYOUT,
  PREVIEW_LOCALE,
  PREVIEW_NAVIGATE,
  PREVIEW_PICK,
  PREVIEW_HEIGHT,
  PREVIEW_READY,
  PREVIEW_REPLAY,
  PREVIEW_SELECT,
  type PreviewEditorState,
} from "@/app/admin/preview/protocol";
import { EDITOR_SHORTCUTS } from "@/lib/editor-shortcuts";
import { FrameNotice, INLINE_TOO_LONG_NOTICE } from "@/app/admin/preview/preview-overlay";
import { inlineTextFits, MAX_INLINE_TEXT, readChildMessage, readEditorState, readParentMessage, SECTION_ACTIONS } from "@/lib/preview-messages";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * The runtime shape checks both sides of the preview protocol run on every `postMessage` (plan 34, DESIGN
 * §3.5): the right messages pass with only their known fields, anything else — a foreign tag, a wrong type,
 * an unknown action or key command, another origin smuggled in as a media base — is ignored.
 */

const EDITOR: PreviewEditorState = {
  editable: true,
  showOutlines: false,
  scale: 0.5,
  keys: ["s1", "s2"],
  inlineFields: { "doctor-hero": ["doctorName", "specialty"] },
  mediaFields: { "photo-gallery": ["photos.src"] },
  emptyHints: { services: "Προσθέστε υπηρεσίες από «Ρυθμίσεις ιστότοπου → Ιατρείο»." },
};

const SIZES = { "content/media/a.jpg": { width: 240, height: 300 } };

const CONTENT = {
  source: PREVIEW_CONTENT,
  content: { pages: [{ slug: "home", sections: [] }] },
  activePageSlug: "home",
  locale: "el",
  stagedMedia: { "content/media/a.jpg": "blob:http://127.0.0.1:3200/1" },
  mediaBase: "/restoria/sites/dr-a/media/",
  publicBase: "/restoria/sites/dr-a/public/",
  liveFonts: true,
  editor: EDITOR,
};

test("a content message passes with exactly its known fields", () => {
  const read = readParentMessage({ ...CONTENT, mediaSizes: SIZES, extra: "dropped", editor: { ...EDITOR, extra: 1 } });
  assert.ok(read && read.source === PREVIEW_CONTENT);
  assert.deepEqual(Object.keys(read).sort(), [
    "activePageSlug",
    "content",
    "editor",
    "liveFonts",
    "locale",
    "mediaBase",
    "mediaSizes",
    "publicBase",
    "source",
    "stagedMedia",
  ]);
  assert.deepEqual(read.editor, EDITOR);
  assert.equal(read.content, CONTENT.content, "the document itself is passed through by reference");
  assert.ok(readParentMessage({ ...CONTENT, mediaBase: null, publicBase: null, liveFonts: false, activePageSlug: undefined }));
  // D2: the service whose own page is shown rides along when there is one.
  const service = readParentMessage({ ...CONTENT, servicePage: "consultation" });
  assert.equal(service?.source === PREVIEW_CONTENT ? service.servicePage : null, "consultation");
  assert.equal(readParentMessage({ ...CONTENT, servicePage: "" }), null, "an empty service name is refused");
});

test("EDITOR2-03: the editor's «controls at the top» reaches the frame; a wrong type is refused", () => {
  const top = readParentMessage({ ...CONTENT, editor: { ...EDITOR, controlsAtTop: true } });
  assert.equal(top?.source === PREVIEW_CONTENT ? top.editor?.controlsAtTop : null, true, "the field survives the shape check");
  const bottom = readParentMessage({ ...CONTENT, editor: { ...EDITOR, controlsAtTop: false } });
  assert.equal(bottom?.source === PREVIEW_CONTENT ? bottom.editor?.controlsAtTop : null, false);
  assert.equal(readParentMessage({ ...CONTENT, editor: { ...EDITOR, controlsAtTop: "yes" } }), null);
});

test("a content message with a wrong or missing field is ignored", () => {
  const broken: Record<string, unknown>[] = [
    { source: "restoria-admin-preview-contents" },
    { content: null },
    { content: { pages: "home" } },
    { activePageSlug: 3 },
    { locale: "fr" },
    { stagedMedia: { a: 1 } },
    { mediaSizes: "big" },
    { mediaSizes: { "content/media/a.jpg": { width: 0, height: 300 } } },
    { mediaSizes: { "content/media/a.jpg": { width: "240", height: 300 } } },
    { mediaSizes: { "other/a.jpg": { width: 240, height: 300 } } },
    { mediaSizes: { "content/media/a.jpg": { width: Number.POSITIVE_INFINITY, height: 300 } } },
    { mediaBase: "//evil.example/media/" },
    { mediaBase: "/\\evil.example/media/" },
    { publicBase: "https://evil.example/" },
    { liveFonts: "yes" },
    { editor: undefined },
    { editor: { ...EDITOR, scale: 0 } },
    { editor: { ...EDITOR, scale: 1.5 } },
    { editor: { ...EDITOR, scale: Number.NaN } },
    { editor: { ...EDITOR, editable: "true" } },
    { editor: { ...EDITOR, keys: [1, 2] } },
    { editor: { ...EDITOR, inlineFields: { hero: "title" } } },
    { editor: { ...EDITOR, emptyHints: { hero: 1 } } },
  ];
  for (const change of broken) {
    assert.equal(readParentMessage({ ...CONTENT, ...change }), null, JSON.stringify(change));
  }
  for (const value of [null, undefined, "x", 1, [], [CONTENT]]) assert.equal(readParentMessage(value), null);
});

test("a selection passes with an index or null, and its optional field and item", () => {
  assert.deepEqual(readParentMessage({ source: PREVIEW_SELECT, index: null, scroll: false, junk: 1 }), {
    source: PREVIEW_SELECT,
    index: null,
    scroll: false,
  });
  assert.deepEqual(readParentMessage({ source: PREVIEW_SELECT, index: 2, field: "title", item: 0, scroll: true }), {
    source: PREVIEW_SELECT,
    index: 2,
    field: "title",
    item: 0,
    scroll: true,
  });
  for (const change of [
    { index: -1 },
    { index: 1.5 },
    { index: "2" },
    { scroll: undefined },
    { field: "" },
    { field: 3 },
    { item: -1 },
    { item: "0" },
  ]) {
    assert.equal(readParentMessage({ source: PREVIEW_SELECT, index: 1, scroll: true, ...change }), null, JSON.stringify(change));
  }
});

test("a replay passes with a section index and an optional part id, and nothing else (RS-ANIM-03)", () => {
  assert.deepEqual(readParentMessage({ source: PREVIEW_REPLAY, index: 3, junk: 1 }), { source: PREVIEW_REPLAY, index: 3 });
  assert.deepEqual(readParentMessage({ source: PREVIEW_REPLAY, index: 0, part: "p1" }), { source: PREVIEW_REPLAY, index: 0, part: "p1" });
  for (const change of [{ index: -1 }, { index: 1.5 }, { index: "2" }, { index: undefined }, { part: "" }, { part: 3 }]) {
    assert.equal(readParentMessage({ source: PREVIEW_REPLAY, index: 1, ...change }), null, JSON.stringify(change));
  }
});

test("a height message passes only with a sane number", () => {
  assert.deepEqual(readChildMessage({ source: PREVIEW_HEIGHT, height: 120.5, x: 1 }), { source: PREVIEW_HEIGHT, height: 120.5 });
  for (const height of [undefined, "120", -1, Number.NaN, Number.POSITIVE_INFINITY, 1e9]) {
    assert.equal(readChildMessage({ source: PREVIEW_HEIGHT, height }), null, String(height));
  }
});

test("child messages pass with only their known fields", () => {
  assert.deepEqual(readChildMessage({ source: PREVIEW_READY, x: 1 }), { source: PREVIEW_READY });
  assert.deepEqual(readChildMessage({ source: PREVIEW_NAVIGATE, slug: "about" }), { source: PREVIEW_NAVIGATE, slug: "about" });
  assert.deepEqual(readChildMessage({ source: PREVIEW_NAVIGATE, slug: "contact", hash: "#map" }), {
    source: PREVIEW_NAVIGATE,
    slug: "contact",
    hash: "#map",
  });
  assert.deepEqual(readChildMessage({ source: PREVIEW_NAVIGATE, slug: "services", service: "consultation" }), {
    source: PREVIEW_NAVIGATE,
    slug: "services",
    service: "consultation",
  });
  assert.deepEqual(readChildMessage({ source: PREVIEW_LOCALE, locale: "en" }), { source: PREVIEW_LOCALE, locale: "en" });
  assert.deepEqual(readChildMessage({ source: PREVIEW_PICK, index: 3, field: "photos.src", item: 2, extra: true }), {
    source: PREVIEW_PICK,
    index: 3,
    field: "photos.src",
    item: 2,
  });
  assert.deepEqual(readChildMessage({ source: PREVIEW_PICK, index: 0 }), { source: PREVIEW_PICK, index: 0 });
  // UXF-15: a pick that started an in-place edit says so; any other `mode` is dropped.
  assert.deepEqual(readChildMessage({ source: PREVIEW_PICK, index: 1, field: "title", mode: "edit" }), { source: PREVIEW_PICK, index: 1, field: "title", mode: "edit" });
  assert.deepEqual(readChildMessage({ source: PREVIEW_PICK, index: 1, mode: "bogus" }), { source: PREVIEW_PICK, index: 1 });
  assert.deepEqual(
    readChildMessage({ source: PREVIEW_INLINE_COMMIT, index: 1, field: "title", locale: "el", value: "Νέος τίτλος" }),
    { source: PREVIEW_INLINE_COMMIT, index: 1, field: "title", locale: "el", value: "Νέος τίτλος" },
  );
  assert.deepEqual(readChildMessage({ source: PREVIEW_INLINE_COMMIT, index: 1, field: "title", locale: "en", value: "" }), {
    source: PREVIEW_INLINE_COMMIT,
    index: 1,
    field: "title",
    locale: "en",
    value: "",
  });
});

test("every toolbar action and every editor shortcut passes; anything else is ignored", () => {
  for (const action of SECTION_ACTIONS) {
    assert.deepEqual(readChildMessage({ source: PREVIEW_ACTION, index: 0, action }), { source: PREVIEW_ACTION, index: 0, action });
  }
  for (const action of EDITOR_SHORTCUTS) {
    assert.deepEqual(readChildMessage({ source: PREVIEW_KEY, action }), { source: PREVIEW_KEY, action });
  }
  for (const action of ["reload", "rm", "Save", "", undefined, 1, ["save"], "__proto__", "toString"]) {
    assert.equal(readChildMessage({ source: PREVIEW_KEY, action }), null, `key ${String(action)}`);
    assert.equal(readChildMessage({ source: PREVIEW_ACTION, index: 0, action }), null, `action ${String(action)}`);
  }
});

test("foreign or malformed child messages are ignored", () => {
  const broken: unknown[] = [
    null,
    "restoria-admin-preview-key",
    { source: "restoria-admin-preview-keys", action: "save" },
    { source: PREVIEW_KEY },
    { source: PREVIEW_NAVIGATE },
    { source: PREVIEW_NAVIGATE, slug: "" },
    { source: PREVIEW_NAVIGATE, slug: "about", hash: "map" },
    { source: PREVIEW_NAVIGATE, slug: "services", service: "" },
    { source: PREVIEW_NAVIGATE, slug: "services", service: 3 },
    { source: PREVIEW_LOCALE, locale: "de" },
    { source: PREVIEW_PICK, index: -1 },
    { source: PREVIEW_PICK, index: 0, item: 1.2 },
    { source: PREVIEW_PICK, index: 0, field: "" },
    { source: PREVIEW_ACTION, index: "1", action: "delete" },
    { source: PREVIEW_INLINE_COMMIT, index: 0, field: "title", locale: "el" },
    { source: PREVIEW_INLINE_COMMIT, index: 0, field: "title", locale: "el", value: 5 },
    { source: PREVIEW_INLINE_COMMIT, index: 0, field: "title", locale: "gr", value: "x" },
    { source: PREVIEW_INLINE_COMMIT, index: 0, field: "title", locale: "el", value: "x".repeat(20_001) },
    CONTENT,
    { source: PREVIEW_SELECT, index: 0, scroll: true },
  ];
  for (const message of broken) assert.equal(readChildMessage(message), null, JSON.stringify(message));
});

test("an in-place edit longer than one message takes is caught by the frame before it is sent (A-12), and said", () => {
  assert.equal(inlineTextFits("x".repeat(MAX_INLINE_TEXT)), true);
  assert.equal(inlineTextFits("x".repeat(MAX_INLINE_TEXT + 1)), false);
  // The editor's validator refuses exactly what the frame no longer sends: the two limits are one.
  assert.equal(readChildMessage({ source: PREVIEW_INLINE_COMMIT, index: 0, field: "title", locale: "el", value: "x".repeat(MAX_INLINE_TEXT + 1) }), null);
  const html = renderToStaticMarkup(createElement(FrameNotice, { text: INLINE_TOO_LONG_NOTICE }));
  assert.match(html, /^<p role="status"/, "said in the frame's live region");
  assert.ok(html.includes("πεδίο της ενότητας"), "and it says where the text can go instead");
});

test("a freeform canvas edit passes with its section, element, screen size, gesture, phase and a valid patch (plan 42)", () => {
  const message = { source: PREVIEW_LAYOUT, index: 2, element: 1, breakpoint: "tablet", gesture: 7, phase: "move", patch: { x: 3, y: 0, w: 4, h: 2 }, extra: 1 };
  assert.deepEqual(readChildMessage(message), {
    source: PREVIEW_LAYOUT,
    index: 2,
    element: 1,
    breakpoint: "tablet",
    gesture: 7,
    phase: "move",
    patch: { x: 3, y: 0, w: 4, h: 2 },
  });
  assert.ok(readChildMessage({ ...message, phase: "cancel", patch: { x: null, order: 5 } }));
  const broken = [
    { ...message, breakpoint: "phone" },
    { ...message, phase: "drop" },
    { ...message, element: -1 },
    { ...message, gesture: 1.5 },
    { ...message, patch: { x: 12 } },
    { ...message, patch: { hidden: true } },
    { ...message, patch: {} },
    { ...message, patch: undefined },
  ];
  for (const candidate of broken) assert.equal(readChildMessage(candidate), null, JSON.stringify(candidate));
});

test("RES-CPE-05: readEditorState returns a full PreviewEditorState as it was sent; a field it does not know is a type error here", () => {
  // `Required<PreviewEditorState>` fails to compile when a field is added to the protocol and not set below.
  const full: Required<PreviewEditorState> = {
    editable: true,
    showOutlines: true,
    scale: 0.5,
    controlsAtTop: true,
    keys: ["a", "b"],
    labels: ["1. Κεντρική εικόνα", "2. Συχνές ερωτήσεις"],
    inlineFields: { hero: ["title"] },
    mediaFields: { hero: ["image"] },
    emptyHints: { faq: "Προσθέστε ερωτήσεις." },
    builder: true,
    partNames: { box: "Κουτί" },
    bare: true,
  };
  assert.deepEqual(readEditorState(structuredClone(full)), full);
  assert.equal(readEditorState({ ...full, labels: [1] }), null, "labels that are not names are refused");
});
