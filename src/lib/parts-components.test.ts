import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { partsDocumentIssues } from "@/lib/parts/checks";
import {
  applyComponentUpdate,
  diffPartTrees,
  droppedOverrides,
  insertLibraryComponent,
  libraryProblem,
  mediaFilesIn,
  previewComponentUpdate,
  savedComponents,
  withMediaRenamed,
  type LibraryTree,
} from "@/lib/parts/components";
import { PARTS_LIMITS } from "@/lib/parts/limits";
import { applyBuilderEdit } from "@/lib/parts/builder-edits";
import { componentNameProblem, componentNames, placedLevels, suggestComponentName } from "@/lib/parts/component-edits";
import { drawnHeight, tooDeepWithComponents } from "@/lib/parts/tree-edit";
import { editorSectionLabel } from "@/lib/section-ops";
import { overrideProblems } from "@/lib/parts/overrides";
import { Part, PartsProps, type UsePart } from "@/lib/parts/schema";
import { parseContent, type Content } from "@/lib/schema";

/*
 * Saved components and the library's pure side (plan 42 phase 4, DESIGN-PHASES-2-5 §4.3): save a box as a
 * component, instance overrides limited to texts, images and links (D12 a), inserting a library copy, and the
 * «Ενημέρωση» that keeps overrides and drops a gone part's only on confirm.
 */

const EXAMPLE = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
const text = (el: string, en = el) => ({ el, en });

/** A card: a box with a title, a picture and a button. */
function card(id = "card") {
  return {
    id,
    kind: "box",
    style: { padding: "m" },
    children: [
      { id: "title", kind: "text", props: { role: "subtitle", text: text("Τίτλος", "Title") } },
      { id: "photo", kind: "image", props: { src: "content/media/uploads/photo.png", alt: text("Φωτό", "Photo") } },
      { id: "go", kind: "button", props: { label: text("Πάμε", "Go"), target: { type: "link", href: "/contact" } } },
    ],
  };
}

/** The example document with one «Σύνθεση» section on the first page holding `root`, and `blocks` added. */
function documentWith(root: unknown, blocks: Record<string, unknown> = {}): Content {
  const raw = structuredClone(EXAMPLE);
  raw.blocks = { ...raw.blocks, ...blocks };
  raw.pages[0].sections.push({ type: "parts", props: { partsVersion: 1, root } });
  return parseContent(raw);
}

const lastSection = (content: Content) => content.pages[0].sections.length - 1;

function partsOf(content: Content, sectionIndex: number): Part {
  const section = content.pages[0].sections[sectionIndex];
  return PartsProps.parse(section.props).root as Part;
}



test("component details: a known category, a name of at most the limit, a version from 1", () => {
  const raw = structuredClone(EXAMPLE);
  raw.blocks = { c: { type: "parts", props: { partsVersion: 1, root: { id: "r", kind: "box" }, component: { name: "C", category: "hero", version: 0 } } } };
  assert.throws(() => parseContent(raw), /category|version/);
  raw.blocks.c.props.component = { name: "C", category: "band", version: 2, from: { id: "c", version: 2 } };
  assert.doesNotThrow(() => parseContent(raw));
});

/** A document with the card saved as block `card` and one instance of it in another section. */
function withInstance(overrides?: UsePart["props"]["overrides"]): Content {
  const block = { type: "parts", props: { partsVersion: 1, root: card(), component: { name: "Card", category: "card", version: 1, from: { id: "card", version: 1 } } } };
  return documentWith({ id: "host", kind: "box", children: [{ id: "u1", kind: "use", props: { component: "card", ...(overrides ? { overrides } : {}) } }] }, { card: block });
}

test("overrides: the schema has no field for structure or style", () => {
  const use: UsePart = { id: "u1", kind: "use", props: { component: "card" } };

  assert.equal(Part.safeParse({ ...use, props: { component: "card", overrides: { title: { style: { textColor: "muted" } } } } }).success, false);
});

test("overrides: the document refuses a field the part's kind cannot take, and tolerates a gone part", () => {
  assert.throws(() => withInstance({ title: { src: "content/media/uploads/a.png" } }), /part \\"title\\" cannot take an instance's src/);
  const gonePart = withInstance({ gone: { text: text("x") } });
  assert.deepEqual(partsDocumentIssues(gonePart), []);
  assert.deepEqual(overrideProblems({ gone: { text: text("x") } }, Part.parse(card())), [{ partId: "gone", field: null, reason: "missing" }]);
});

test("savedComponents and the media a tree draws", () => {
  const content = withInstance();
  assert.deepEqual(savedComponents(content).map((entry) => entry.blockId), ["card"]);
  const root = Part.parse(card());
  assert.deepEqual(mediaFilesIn(root), ["content/media/uploads/photo.png"]);
  const moved = withMediaRenamed(root, new Map([["content/media/uploads/photo.png", "content/media/library/card/v1/photo.png"]]));
  assert.deepEqual(mediaFilesIn(moved), ["content/media/library/card/v1/photo.png"]);
  // A link to a site page is never taken for a file.
  assert.equal(JSON.stringify(moved).includes('"href":"/contact"'), true);
});

test("library: what cannot go there, and an insert copies with `from`", () => {
  assert.equal(libraryProblem(Part.parse(card())), null);
  assert.equal(libraryProblem(Part.parse({ id: "r", kind: "box", children: [{ id: "u", kind: "use", props: { component: "x" } }] })), "uses-component");
  assert.equal(libraryProblem(Part.parse({ id: "r", kind: "box", children: [{ id: "b", kind: "button", props: { label: text("A"), target: { type: "popup", block: "p" } } }] })), "popup");
  assert.equal(libraryProblem(Part.parse({ id: "r", kind: "box", children: [{ id: "i", kind: "image", props: { src: "/images/a.png", decorative: true } }] })), "site-file");

  const entry: LibraryTree = { id: "card", version: 3, name: "Card", category: "card", root: Part.parse(card()) };
  const content = documentWith(card("other"));
  const inserted = insertLibraryComponent(content, entry);
  assert.ok(inserted.ok);
  assert.deepEqual(inserted.content.blocks[inserted.blockId].props.component, { name: "Card", category: "card", version: 3, from: { id: "card", version: 3 } });
  const twice = insertLibraryComponent(inserted.content, entry);
  assert.ok(twice.ok && twice.blockId === "card-2");
  assert.doesNotThrow(() => parseContent(twice.content));
});

test("diff: parts added, removed and changed, by id", () => {
  const before = Part.parse(card());
  const after = Part.parse({ ...card(), children: [{ id: "title", kind: "text", props: { role: "title", text: text("Τίτλος", "Title") } }, card().children[2], { id: "more", kind: "divider" }] });
  assert.deepEqual(diffPartTrees(before, after), { added: ["more"], removed: ["photo"], changed: ["title"] });
});

test("update: overrides survive, a gone part's are listed and dropped only on confirm", () => {
  const content = withInstance({ title: { text: text("Δικός μου", "Mine") }, photo: { alt: text("Άλλη", "Other") } });
  const nextRoot = Part.parse({ ...card(), children: [card().children[0], { id: "extra", kind: "text", props: { text: text("Νέο", "New") } }] });
  const next: LibraryTree = { id: "card", version: 2, name: "Card v2", category: "band", root: nextRoot };

  const preview = previewComponentUpdate(content, "card", next, Part.parse(card()));
  assert.ok(preview);
  assert.equal(preview.fromVersion, 1);
  assert.equal(preview.toVersion, 2);
  assert.equal(preview.changedHere, false);
  assert.deepEqual(preview.added, ["extra"]);
  assert.deepEqual(preview.removed, ["photo", "go"]);
  assert.deepEqual(preview.dropped.map((drop) => drop.partId), ["photo"]);
  assert.deepEqual(droppedOverrides(content, "card", nextRoot)[0].path.slice(0, 2), ["pages", 0]);

  const refused = applyComponentUpdate(content, "card", next, false);
  assert.ok(!refused.ok);
  assert.equal(refused.dropped.length, 1);

  const applied = applyComponentUpdate(content, "card", next, true);
  assert.ok(applied.ok);
  const block = applied.content.blocks.card;
  // The site keeps its own name and category; the version and `from` move on.
  assert.deepEqual(block.props.component, { name: "Card", category: "card", version: 2, from: { id: "card", version: 2 } });
  assert.deepEqual(block.props.root, nextRoot);
  const host = partsOf(applied.content, lastSection(applied.content));
  assert.ok(host.kind === "box");
  assert.deepEqual(host.children?.[0], { id: "u1", kind: "use", props: { component: "card", overrides: { title: { text: text("Δικός μου", "Mine") } } } });
  assert.doesNotThrow(() => parseContent(applied.content));

  // A change made here is told, and a component from another library entry is refused.
  const changedHere = previewComponentUpdate(content, "card", next, Part.parse(card("elsewhere")));
  assert.equal(changedHere?.changedHere, true);
  assert.ok(!applyComponentUpdate(content, "card", { ...next, id: "other" }, true).ok);
});

test("a component is called by its Greek name, of 2–3 words, never by the starter's text (D8)", () => {
  assert.equal(componentNameProblem("Κάρτα γιατρού"), null);
  assert.equal(componentNameProblem("Λωρίδα κλήσης τώρα"), null);
  assert.equal(componentNameProblem("Κάρτα ραντεβού δοκιμής πολύ μεγάλη"), "too-many-words");
  const starter = {
    id: "b",
    kind: "box",
    children: [
      { id: "t", kind: "text", props: { role: "title", text: text("Γράψτε εδώ τον τίτλο", "Write the title here") } },
      { id: "r", kind: "rich", props: { text: text("Ραντεβού σήμερα το πρωί") } },
    ],
  } as Part;
  assert.equal(suggestComponentName(starter), "Ραντεβού σήμερα");
  const blocks = { card: { type: "parts", props: { partsVersion: 1, root: card(), component: { name: "Κάρτα γιατρού", category: "card", version: 1 } } } };
  assert.deepEqual(componentNames(blocks), { card: "Κάρτα γιατρού" });
  assert.match(editorSectionLabel({ $ref: "card", mode: "synced" }, blocks), /«Κάρτα γιατρού»/);
  assert.match(editorSectionLabel({ $ref: "card", mode: "synced" }), /«card»/, "without the blocks, the id");
});

test("placing a component counts its own levels, refused with the same «too-deep» (D9)", () => {
  // A component 7 levels deep (b1 … b6, then a divider).
  let deep: Part = { id: "d7", kind: "divider" };
  for (let level = 6; level >= 1; level -= 1) deep = { id: `b${level}`, kind: "box", children: [deep] } as Part;
  const root = { id: "root", kind: "box", children: [{ id: "p1", kind: "box", children: [] }] } as Part;
  const context = { choice: () => ({ value: "deep" }), clipboard: null, components: { deep } };
  const intoRoot = applyBuilderEdit(root, { op: "insert", kind: "use", parent: "root", at: 0 }, context);
  assert.ok(typeof intoRoot === "object" && intoRoot !== null, "level 2: 1 + 7 levels fit");
  assert.equal(applyBuilderEdit(root, { op: "insert", kind: "use", parent: "p1", at: 0 }, context), "too-deep");
  // Without the components (an older caller) only the tree's own levels count.
  assert.notEqual(applyBuilderEdit(root, { op: "insert", kind: "use", parent: "p1", at: 0 }, { ...context, components: undefined }), "too-deep");
  // Editing the component: the levels above its deepest place count too.
  const placedTwoDown = { blocks: { deep: { type: "parts", props: { root: deep } } }, pages: [{ sections: [{ type: "parts", props: { root: { id: "root", kind: "box", children: [{ id: "p1", kind: "box", children: [{ id: "u", kind: "use", props: { component: "deep" } }] }] } } }] }] } as unknown as Content;
  assert.equal(placedLevels(placedTwoDown, "deep"), 2);
  const shallow = { id: "s", kind: "box", children: [{ id: "x", kind: "divider" }] } as Part;
  assert.equal(drawnHeight(shallow, {}), 2);
  assert.equal(tooDeepWithComponents(shallow, deep, {}, 2), true);
  assert.equal(tooDeepWithComponents(shallow, deep, {}, 1), false);
});
