import assert from "node:assert/strict";
import { test } from "node:test";
import { partsTreeIssues } from "@/lib/parts/checks";
import {
  detachInstance,
  editorComponents,
  instanceParts,
  setOverrideValue,
  standAloneProblem,
  suggestComponentName,
} from "@/lib/parts/component-edits";
import { withOverridesApplied } from "@/lib/parts/overrides";
import { resolvePartTree } from "@/lib/parts/resolve";
import { treeSchematic, treeTextLines } from "@/lib/parts/schematic";
import { Part, type UsePart } from "@/lib/parts/schema";
import { emptyStarter, presetStarter, READY_PRESETS } from "@/lib/parts/starters";
import { findPart, treeRows } from "@/lib/parts/tree-edit";
import type { Content } from "@/lib/schema";

/*
 * The zod-free side of saved components (plan 42 phase 4, DESIGN-PHASES-2-5 §4.2–4.3) that the editor calls: the
 * suggested name, an instance's changes (D12 a), «Αποσύνδεση», the «Στοιχεία» picture and «Από πρότυπο».
 */

const text = (el: string, en = el) => ({ el, en });

/** A card: a box with a title, a picture and a button. */
const CARD = Part.parse({
  id: "card",
  kind: "box",
  style: { padding: "m" },
  children: [
    { id: "title", kind: "text", props: { role: "subtitle", text: text("Κάρτα γιατρού, ειδικού!", "Doctor card") } },
    { id: "photo", kind: "image", props: { src: "content/media/uploads/photo.png", alt: text("Φωτό", "Photo") } },
    { id: "go", kind: "button", props: { label: text("Πάμε", "Go"), target: { type: "link", href: "/contact" } } },
  ],
});

/** A section tree that places the card as an instance, next to a text whose id the card also uses. */
function hostTree(use: UsePart): Part {
  return Part.parse({
    id: "root",
    kind: "box",
    props: { layout: "free" },
    children: [{ id: "title", kind: "text", props: { role: "title", text: text("Αρχή") } }, use],
  });
}

const PLACE = { desktop: { x: 0, y: 1, w: 6, h: 2 } };
const USE: UsePart = { id: "card-1", kind: "use", props: { component: "card" }, place: PLACE, style: { hidden: true } };

test("the suggested name is the first two words of the box's title, without punctuation", () => {
  assert.equal(suggestComponentName(CARD), "Κάρτα γιατρού");
  assert.equal(suggestComponentName(Part.parse({ id: "b", kind: "box", children: [{ id: "d", kind: "divider" }] })), null);
});

test("an override is set and removed", () => {
  const changed = setOverrideValue(USE, "title", "text", text("Νέο"));
  assert.deepEqual(changed.props.overrides, { title: { text: text("Νέο") } });
  assert.deepEqual(setOverrideValue(changed, "title", "text", undefined).props, { component: "card" });
});

test("an instance offers only the texts, pictures and links of its component, as it draws them", () => {
  const use = setOverrideValue(USE, "go", "label", text("Ελάτε", "Come"));
  const parts = instanceParts(use, CARD);
  assert.deepEqual(
    parts.map((entry) => [entry.part.id, entry.fields, entry.changed]),
    [
      ["card", ["target"], false],
      ["title", ["text"], false],
      ["photo", ["src", "alt"], false],
      ["go", ["label", "target"], true],
    ],
  );
  const button = parts[3].part;
  assert.ok(button.kind === "button");
  assert.deepEqual(button.props.label, text("Ελάτε", "Come"));
});

test("«Αποσύνδεση» puts an independent copy with the instance's changes where the instance was", () => {
  const use = setOverrideValue(USE, "title", "text", text("Δική μου", "Mine"));
  const detached = detachInstance(hostTree(use), "card-1", CARD);
  assert.ok(typeof detached !== "string");
  assert.equal(treeRows(detached).some((row) => row.part.kind === "use"), false);
  const copy = detached.kind === "box" ? detached.children?.[1] : undefined;
  assert.ok(copy && copy.kind === "box");
  // Its place and hiding stay; the card's own id is free, the title's is taken, so the title gets a fresh one.
  assert.equal(copy.id, "card");
  assert.deepEqual(copy.place, PLACE);
  assert.equal(copy.style?.hidden, true);
  const title = copy.children?.[0];
  assert.ok(title && title.kind === "text" && title.id !== "title");
  assert.deepEqual(title.props.text, text("Δική μου", "Mine"));
  assert.deepEqual(partsTreeIssues(detached), []);
  assert.ok(Part.safeParse(detached).success);
});

test("«Αποσύνδεση» refuses a part that is no instance", () => {
  assert.equal(detachInstance(hostTree(USE), "title", CARD), "not-an-instance");
  assert.equal(detachInstance(hostTree(USE), "missing", CARD), "not-an-instance");
});

test("withOverridesApplied changes a box's link through `link` and leaves the rest as it was", () => {
  const drawn = withOverridesApplied(CARD, { card: { target: { type: "link", href: "/about" } } });
  assert.ok(drawn.kind === "box");
  assert.deepEqual(drawn.props?.link, { type: "link", href: "/about" });
  assert.deepEqual(drawn.children, CARD.kind === "box" ? CARD.children : undefined);
});

test("a box inside a list cannot stand alone; one beside it can", () => {
  const root = Part.parse({
    id: "root",
    kind: "box",
    children: [
      { id: "list", kind: "list", props: { source: "services" }, children: [{ id: "item", kind: "box", children: [{ id: "name", kind: "text", props: { text: { bind: "title" } } }] }] },
      { id: "side", kind: "box", children: [] },
    ],
  });
  assert.equal(standAloneProblem(root, "item"), "in-list");
  assert.equal(standAloneProblem(root, "side"), null);
});

test("the editor lists the site's components without zod: a parts block with a box tree, its details when sound", () => {
  const blocks = {
    card: { type: "parts", hidden: false, props: { partsVersion: 1, root: CARD, component: { name: "Κάρτα", category: "card", version: 2 } } },
    odd: { type: "parts", hidden: false, props: { partsVersion: 1, root: CARD, component: { name: "Χ", category: "nope", version: 1 } } },
    empty: { type: "parts", hidden: false, props: {} },
    prose: { type: "prose", hidden: false, props: {} },
  } as unknown as Content["blocks"];
  assert.deepEqual(
    editorComponents(blocks).map((entry) => [entry.blockId, entry.info?.name ?? null]),
    [
      ["card", "Κάρτα"],
      ["odd", null],
    ],
  );
});

test("the picture stacks one box per shown part, pictures twice as tall, inside the frame", () => {
  const boxes = treeSchematic(CARD);
  assert.deepEqual(
    boxes.map((box) => box[4]),
    ["text", "image", "block"],
  );
  for (const [x, y, w, h] of boxes) assert.ok(x >= 0 && y >= 0 && x + w <= 100 && y + h <= 100);
  assert.ok(boxes[1][3] > boxes[0][3] * 1.5);
  assert.deepEqual(treeSchematic(emptyStarter()), []);
});

test("every ready preset starts a tree the schema and the tree checks accept, in both languages", () => {
  for (const type of READY_PRESETS) {
    const root = presetStarter(type);
    assert.ok(root, type);
    assert.ok(Part.safeParse(root).success, type);
    assert.deepEqual(partsTreeIssues(root), [], type);
  }
  const title = findPart(presetStarter("cta-band") as Part, "cta-title");
  assert.ok(title?.kind === "text");
  assert.deepEqual(title.props.text, text("Κλείστε το ραντεβού σας", "Book your appointment"));
  assert.equal(presetStarter("faq"), null);
  assert.ok(Part.safeParse(emptyStarter()).success);
});

test("a preset starts inside a section's frame; «Λωρίδα κλήσης» keeps its band look (Owner 2026-11-30)", () => {
  const frame = emptyStarter();
  for (const type of READY_PRESETS) {
    const root = presetStarter(type) as Part;
    assert.ok(root.kind === "box", type);
    assert.deepEqual({ ...root, children: [] }, frame, `${type}: the empty starter's box, width and room`);
    assert.equal(root.children?.length, 1, type);
  }
  const band = presetStarter("cta-band") as Part;
  const look = (id: string) => {
    const part = findPart(band, id);
    return part?.kind === "box" ? { props: part.props, phone: part.phone, style: part.style } : null;
  };
  assert.deepEqual(look("cta")?.style, { background: "surface", padding: "l" });
  assert.deepEqual(look("cta-inner")?.style, { width: "text", align: "center", gap: "s" });
  assert.deepEqual(look("cta-actions"), { props: { layout: "stack-h" }, phone: { layout: "stack-v" }, style: { justify: "center", gap: "s" } }, "one under the other on a phone");
});

test("the update view lists the words a version shows, Greek first, without tags", () => {
  assert.deepEqual(treeTextLines(CARD), ["Κάρτα γιατρού, ειδικού!", "Πάμε"]);
});

test("a placed component keeps the instance's tablet and phone «Απόκρυψη», drawn and detached (plan 53 CODE-005)", () => {
  const sources = { component: (id: string) => (id === "card" ? CARD : null), listItems: () => [], siteValue: () => undefined };
  const phoneOnly: UsePart = { id: "card-1", kind: "use", props: { component: "card" }, phone: { hidden: true } };
  const drawn = resolvePartTree(hostTree(phoneOnly), sources);
  const placed = drawn?.kind === "box" ? drawn.children?.[1] : undefined;
  assert.deepEqual(placed?.phone, { hidden: true });
  assert.equal(placed?.tablet, undefined);

  const desktopOnly: UsePart = { ...USE, tablet: { hidden: false } };
  const detached = detachInstance(hostTree(desktopOnly), "card-1", CARD);
  assert.ok(typeof detached !== "string");
  const copy = detached.kind === "box" ? detached.children?.[1] : undefined;
  assert.equal(copy?.style?.hidden, true);
  assert.deepEqual(copy?.tablet, { hidden: false });
  assert.ok(Part.safeParse(detached).success);
});
