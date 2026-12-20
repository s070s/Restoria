import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PREVIEW_LAYOUT, PREVIEW_PARTS } from "@/app/admin/preview/protocol";
import { PartsSection } from "@/components/parts/parts-section";
import {
  applyBuilderEdit,
  builderKey,
  dropRefusal,
  editableWords,
  isSamePlace,
  withPartPlace,
  withPartWords,
  type BuilderContext,
  type BuilderResult,
} from "@/lib/parts/builder-edits";
import { PARTS_LIMITS } from "@/lib/parts/limits";
import { partOrigins } from "@/lib/parts/part-origins";
import type { PartsData } from "@/lib/parts/parts-data";
import { resolvePartTree, type PartsSources } from "@/lib/parts/resolve";
import { Part } from "@/lib/parts/schema";
import { childrenOf, findPart, findRow } from "@/lib/parts/tree-edit";
import { readChildMessage } from "@/lib/preview-messages";
import en from "@/messages/en.json";

/*
 * The «Σύνθεση» builder in the preview (plan 42 phase 4): its drop rules and limits, the everyday keys, the free grid's
 * cells and the words typed in place (`builder-edits.ts`), the preview's part marks (`part-origins.ts` and the
 * renderer, which the site never draws), and the builder's messages (`preview-messages.ts`).
 */

const text = (id: string, words = "Words") => ({ id, kind: "text", props: { role: "paragraph", text: { el: words, en: words } } });

/** root › [title, inner box › [a, b], button] */
function tree(): Part {
  return Part.parse({
    id: "root",
    kind: "box",
    children: [
      text("title"),
      { id: "inner", kind: "box", props: { layout: "stack-v" }, children: [text("a"), text("b")] },
      { id: "cta", kind: "button", props: { label: { el: "Κλείστε", en: "Book" }, target: { type: "action", action: "book" } } },
    ],
  });
}

const CONTEXT: BuilderContext = { choice: () => ({}), clipboard: null };

function changed(result: ReturnType<typeof applyBuilderEdit>): BuilderResult {
  assert.ok(result !== null && typeof result !== "string", `expected a change, got ${String(result)}`);
  return result;
}

const childIds = (root: Part, id: string) => childrenOf(findPart(root, id) as Part).map((child) => child.id);

test("a tile dropped as the last part of a nested box goes there, and becomes the chosen part", () => {
  const result = changed(applyBuilderEdit(tree(), { op: "insert", kind: "text", parent: "inner", at: 2 }, CONTEXT));
  assert.deepEqual(childIds(result.root, "inner"), ["a", "b", result.selected]);
  assert.equal(result.done, "added");
  assert.equal(result.kind, "text");
});

test("a part dragged into a nested box as its last part leaves its old box", () => {
  const result = changed(applyBuilderEdit(tree(), { op: "move", part: "cta", parent: "inner", at: 2 }, CONTEXT));
  assert.deepEqual(childIds(result.root, "root"), ["title", "inner"]);
  assert.deepEqual(childIds(result.root, "inner"), ["a", "b", "cta"]);
  assert.equal(result.selected, "cta");
});

test("a drop place counts the moving part: later in the same box, it lands exactly at the line", () => {
  const result = changed(applyBuilderEdit(tree(), { op: "move", part: "title", parent: "root", at: 3 }, CONTEXT));
  assert.deepEqual(childIds(result.root, "root"), ["inner", "cta", "title"]);
  // Dropped on its own place, or the gap right after it: no change, no undo step.
  assert.equal(isSamePlace(tree(), "title", "root", 0), true);
  assert.equal(isSamePlace(tree(), "title", "root", 1), true);
  assert.equal(applyBuilderEdit(tree(), { op: "move", part: "title", parent: "root", at: 1 }, CONTEXT), null);
});

test("a box that would break a limit refuses the drop with its reason", () => {
  assert.equal(dropRefusal(tree(), "inner", { id: "inner" }), "into-itself");
  assert.equal(dropRefusal(tree(), "a", { id: "cta" }), "not-a-container");
  assert.equal(applyBuilderEdit(tree(), { op: "move", part: "inner", parent: "inner", at: 0 }, CONTEXT), "into-itself");
  // A list holds one part only.
  const withList = Part.parse({
    id: "root",
    kind: "box",
    children: [{ id: "list", kind: "list", props: { source: "own", items: [{ title: { el: "Α", en: "A" } }] }, children: [text("t")] }, text("loose")],
  });
  assert.equal(dropRefusal(withList, "list", { id: "loose" }), "list-full");
  // Too deep: the root is level 1, and a box at the last level takes no part.
  let deep: unknown = text("leaf");
  for (let level = PARTS_LIMITS.maxDepth - 1; level >= 1; level -= 1) deep = { id: `box${level}`, kind: "box", children: [deep] };
  const deepRoot = Part.parse({ id: "root", kind: "box", children: [deep] });
  assert.equal(dropRefusal(deepRoot, `box${PARTS_LIMITS.maxDepth - 1}`, { part: Part.parse({ id: "x", kind: "box", children: [] }) }), "too-deep");
});

test("a kind that needs a choice takes the site's first one, and refuses without one", () => {
  assert.equal(applyBuilderEdit(tree(), { op: "insert", kind: "image", parent: "root", at: 0 }, CONTEXT), "needs-choice");
  const withMedia: BuilderContext = { choice: (kind) => (kind === "image" ? { value: "content/media/a.jpg" } : {}), clipboard: null };
  const result = changed(applyBuilderEdit(tree(), { op: "insert", kind: "image", parent: "root", at: 0 }, withMedia));
  assert.deepEqual(findPart(result.root, result.selected)?.props, { src: "content/media/a.jpg", decorative: true });
  // An unknown kind, or a drop with no place, names nothing.
  assert.equal(applyBuilderEdit(tree(), { op: "insert", kind: "table", parent: "root", at: 0 }, CONTEXT), null);
  assert.equal(applyBuilderEdit(tree(), { op: "insert", kind: "text", parent: "root" }, CONTEXT), null);
});

test("Ctrl+D copies after, Del removes and chooses the box, Ctrl+V pastes a fresh copy after the chosen part", () => {
  const copy = changed(applyBuilderEdit(tree(), { op: "duplicate", part: "a" }, CONTEXT));
  assert.deepEqual(childIds(copy.root, "inner"), ["a", copy.selected, "b"]);
  const removed = changed(applyBuilderEdit(tree(), { op: "delete", part: "inner" }, CONTEXT));
  assert.deepEqual(childIds(removed.root, "root"), ["title", "cta"]);
  assert.equal(removed.selected, "root");
  assert.equal(applyBuilderEdit(tree(), { op: "delete", part: "root" }, CONTEXT), null);
  assert.equal(applyBuilderEdit(tree(), { op: "paste", part: "a" }, CONTEXT), "nothing-copied");
  const clipboard = findPart(tree(), "inner");
  const pasted = changed(applyBuilderEdit(tree(), { op: "paste", part: "cta" }, { ...CONTEXT, clipboard }));
  assert.deepEqual(childIds(pasted.root, "root"), ["title", "inner", "cta", pasted.selected]);
  // Every id of the pasted copy is new.
  assert.equal(new Set(childIds(pasted.root, pasted.selected).concat(childIds(pasted.root, "inner"))).size, 4);
  // A chosen box takes the paste at its end.
  const intoBox = changed(applyBuilderEdit(tree(), { op: "paste", part: "inner" }, { ...CONTEXT, clipboard: findPart(tree(), "a") }));
  assert.equal(findRow(intoBox.root, intoBox.selected)?.parentId, "inner");
});

test("the everyday keys: the platform's modifier with D, C and V, and Delete", () => {
  const key = (init: Partial<KeyboardEventInit & { code: string }>) => ({ ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, key: "", code: "", ...init });
  assert.equal(builderKey(key({ ctrlKey: true, key: "d", code: "KeyD" }), false), "duplicate");
  assert.equal(builderKey(key({ key: "Delete", code: "Delete" }), false), "delete");
  assert.equal(builderKey(key({ ctrlKey: true, key: "c", code: "KeyC" }), false), "copy");
  // A Greek keyboard layout still gives the letter by its key's place.
  assert.equal(builderKey(key({ ctrlKey: true, key: "ψ", code: "KeyC" }), false), "copy");
  assert.equal(builderKey(key({ metaKey: true, key: "v", code: "KeyV" }), true), "paste");
  assert.equal(builderKey(key({ ctrlKey: true, key: "v", code: "KeyV" }), true), null);
  assert.equal(builderKey(key({ ctrlKey: true, shiftKey: true, key: "C", code: "KeyC" }), false), null);
  assert.equal(builderKey(key({ ctrlKey: true, key: "z", code: "KeyZ" }), false), null);
});

test("a part's cell in a free grid is stored per device, cleared with a partial patch, and unchanged trees stay", () => {
  const free = Part.parse({ id: "root", kind: "box", props: { layout: "free" }, children: [text("a")] });
  const placed = withPartPlace(free, "a", "phone", { x: 1, y: 2, w: 3, h: 1 });
  assert.deepEqual(findPart(placed, "a")?.place, { phone: { x: 1, y: 2, w: 3, h: 1 } });
  assert.equal(withPartPlace(placed, "a", "phone", { x: 1, y: 2, w: 3, h: 1 }), placed);
  const cleared = withPartPlace(placed, "a", "phone", { x: null, y: null, w: null, h: null });
  assert.equal(findPart(cleared, "a")?.place, undefined);
  assert.equal(withPartPlace(free, "root", "desktop", { x: 0, y: 0, w: 1, h: 1 }), free);
  // What the canvas stores is what the schema accepts.
  assert.doesNotThrow(() => Part.parse(placed));
});

test("words typed in place reach the part's own text in that language, never a value taken from the data", () => {
  const typed = withPartWords(tree(), "title", "en", "Hello");
  assert.deepEqual(findPart(typed, "title")?.props, { role: "paragraph", text: { el: "Words", en: "Hello" } });
  const label = withPartWords(tree(), "cta", "el", "Ραντεβού");
  assert.deepEqual((findPart(label, "cta")?.props as { label: unknown }).label, { el: "Ραντεβού", en: "Book" });
  const bound = Part.parse({ id: "root", kind: "box", children: [{ id: "t", kind: "text", props: { text: { bind: "site.name" } } }] });
  assert.equal(editableWords(bound, "t"), null);
  assert.equal(withPartWords(bound, "t", "el", "x"), bound);
  assert.equal(editableWords(tree(), "inner"), null);
});

const DATA: PartsData = {
  locale: "en",
  mediaUrl: () => null,
  mediaDimensions: () => null,
  actions: { book: { href: "https://book.example/", external: true, label: null }, call: { href: "tel:+302101234567", external: false } },
  formDefinition: () => null,
  turnstileSiteKey: null,
  deliveryEnabled: false,
  siteMapUrl: null,
  calcom: { username: null, eventType: null },
};

/** A tree with a list of two own items and a placed component. */
function listAndComponent(): { stored: Part; sources: PartsSources } {
  const stored = Part.parse({
    id: "root",
    kind: "box",
    children: [
      { id: "list", kind: "list", props: { source: "own", items: [{ title: "One" }, { title: "Two" }] }, children: [{ id: "item", kind: "box", children: [{ id: "t", kind: "text", props: { text: { bind: "title" } } }] }] },
      { id: "use1", kind: "use", props: { component: "card" } },
    ],
  });
  const component = Part.parse({ id: "croot", kind: "box", children: [text("ctext", "Card")] });
  return { stored, sources: { component: (id) => (id === "card" ? component : null), listItems: () => [], siteValue: () => undefined } };
}

function draw(tree: Part | null, data: PartsData): string {
  const intl = { locale: "en", messages: en, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(PartsSection, { tree, as: "h2", data })));
}

test("every drawn part names the stored part it comes from: list items their template, a component its use part", () => {
  const { stored, sources } = listAndComponent();
  const drawn = resolvePartTree(stored, sources) as Part;
  const origins = partOrigins(stored, drawn);
  assert.equal(origins.get("list"), "list");
  assert.equal(origins.get("item-1"), "item");
  assert.equal(origins.get("t-2"), "t");
  assert.equal(origins.get("croot-use1"), "use1");
  assert.equal(origins.get("ctext-use1"), "use1");
});

test("the preview marks every part but the root; the site's markup has no mark and is unchanged", () => {
  const { stored, sources } = listAndComponent();
  const drawn = resolvePartTree(stored, sources);
  const site = draw(drawn, DATA);
  assert.doesNotMatch(site, /data-part/);
  const preview = draw(drawn, { ...DATA, origins: partOrigins(stored, drawn as Part) });
  assert.match(preview, /<div data-part="list" style="display:contents">/);
  assert.equal(preview.match(/data-part="item"/g)?.length, 2);
  assert.doesNotMatch(preview, /data-part="root"/);
  // Taking the marks away gives the site's markup back, byte for byte.
  assert.equal(preview.replace(/<div data-part="[^"]*" style="display:contents">/g, "").replace(/<\/div>/g, ""), site.replace(/<\/div>/g, ""));
});

test("the builder's messages pass with a known op and kind, and its canvas cell names the part", () => {
  const insert = { source: PREVIEW_PARTS, index: 2, op: "insert", kind: "text", parent: "root", at: 0, junk: 1 };
  assert.deepEqual(readChildMessage(insert), { source: PREVIEW_PARTS, index: 2, op: "insert", kind: "text", parent: "root", at: 0 });
  assert.deepEqual(readChildMessage({ source: PREVIEW_PARTS, index: 0, op: "delete", part: "a" }), { source: PREVIEW_PARTS, index: 0, op: "delete", part: "a" });
  for (const broken of [{ op: "explode" }, { kind: "table" }, { at: -1 }, { part: "" }, { index: 1.5 }]) {
    assert.equal(readChildMessage({ ...insert, ...broken }), null, JSON.stringify(broken));
  }
  const layout = { source: PREVIEW_LAYOUT, index: 0, element: 1, part: "a", breakpoint: "mobile", gesture: 3, phase: "end", patch: { x: 1, y: 0, w: 2, h: 1 } };
  assert.deepEqual(readChildMessage(layout), layout);
  assert.equal(readChildMessage({ ...layout, part: 7 }), null);
});
