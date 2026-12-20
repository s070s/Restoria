import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { PartsEditor } from "@/app/admin/parts-editor";
import { editorLabels } from "@/lib/editor-labels.el";
import { PART_SPECS, PARTS_SPECS } from "@/lib/field-specs/parts";
import { partsPropsIssues } from "@/lib/parts/checks";
import { partProblem, unfinishedPart } from "@/lib/parts/editor-checks";
import { PARTS_LIMITS } from "@/lib/parts/limits";
import { newPart, PART_NEEDS } from "@/lib/parts/new-part";
import { partTargets } from "@/lib/parts/preview-targets";
import { refusedPartLabel } from "@/lib/parts/part-at-path";
import { backgroundShortfall, textColorShortfall, treeContrastProblems } from "@/lib/parts/role-contrast";
import { describeDraftSaveFailure } from "@/lib/publish-status";
import type { Part } from "@/lib/parts/schema";
import { PART_KINDS } from "@/lib/parts/tokens";
import { editorHtml, sourceText } from "./test-fixtures/spec-harness";
import {
  childrenOf,
  deviceValue,
  duplicatePart,
  findPart,
  insertPart,
  moveIntoPreviousBox,
  moveOutOfBox,
  movePart,
  propsWithRoot,
  removePart,
  resetDeviceValue,
  setBoxLayout,
  setDeviceValue,
  stepPart,
  tidyTree,
  treeRows,
} from "@/lib/parts/tree-edit";

/*
 * The «Σύνθεση» tree editor's pure half (plan 42 phase 2): the tree operations and their limits, the per-device
 * style values (D2), the contrast-gated colour roles (§2.5), the preview's part marks and the parts' labels.
 */

const starter = () => structuredClone(PARTS_SPECS.parts.defaults.root) as Part;
const ids = (root: Part) => treeRows(root).map((row) => row.part.id);
const valid = (root: Part) => partsPropsIssues(propsWithRoot({}, root));
const asTree = (result: Part | string): Part => {
  assert.equal(typeof result, "object", `refused: ${String(result)}`);
  return result as Part;
};

/** A choice that satisfies each kind's need, as the editor asks for it. */
const CHOICES: Record<string, string> = {
  media: "content/media/photo.webp",
  video: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  form: "contact",
  component: "card",
};

test("every new part of the 13 kinds keeps the starter tree one the schema accepts", () => {
  for (const kind of PART_KINDS) {
    const root = starter();
    const need = PART_NEEDS[kind];
    const part = newPart(kind, new Set(ids(root)), { value: need ? CHOICES[need] : undefined });
    const next = asTree(insertPart(root, root.id, 1, part));
    // A `use` part names a saved component the document checks look for; the tree itself is valid.
    assert.deepEqual(valid(next), [], kind);
    assert.equal(childrenOf(next)[1].id, part.id, kind);
  }
});

test("new ids never repeat one of the tree", () => {
  const root = starter();
  const taken = new Set(ids(root));
  const first = newPart("text", taken);
  const second = newPart("text", taken);
  assert.notEqual(first.id, second.id);
  assert.ok(!["title", "text", "book"].includes(first.id));
});

test("the limits refuse a part too many, a level too deep, a list too many and a second part in a list", () => {
  let root = starter();
  const taken = new Set(ids(root));
  while (treeRows(root).length < PARTS_LIMITS.maxPartsPerTree) root = asTree(insertPart(root, root.id, 0, newPart("divider", taken)));
  assert.equal(insertPart(root, root.id, 0, newPart("divider", taken)), "too-many-parts");

  let deep = starter();
  let parentId = deep.id;
  for (let level = 2; level <= PARTS_LIMITS.maxDepth; level += 1) {
    const box = newPart("box", taken);
    deep = asTree(insertPart(deep, parentId, 0, box));
    parentId = box.id;
  }
  assert.equal(insertPart(deep, parentId, 0, newPart("text", taken)), "too-deep");

  let lists = starter();
  for (let count = 0; count < PARTS_LIMITS.maxListsPerTree; count += 1) lists = asTree(insertPart(lists, lists.id, 0, newPart("list", taken)));
  assert.equal(insertPart(lists, lists.id, 0, newPart("list", taken)), "too-many-lists");
  const list = childrenOf(lists)[0];
  assert.equal(insertPart(lists, list.id, 0, newPart("text", taken)), "list-full");
  assert.equal(insertPart(lists, "title", 0, newPart("text", taken)), "not-a-container");
});

test("moving: up and down, into the box before, out of the box, never into itself", () => {
  const taken = new Set(ids(starter()));
  const box = newPart("box", taken);
  let root = asTree(insertPart(starter(), "root", 1, box));
  assert.deepEqual(childrenOf(root).map((child) => child.id), ["title", box.id, "text", "book"]);
  root = stepPart(root, "text", "up");
  assert.deepEqual(childrenOf(root).map((child) => child.id), ["title", "text", box.id, "book"]);
  assert.equal(stepPart(root, "title", "up"), root, "the first part stays where it is");
  root = asTree(moveIntoPreviousBox(root, "book"));
  assert.deepEqual(childrenOf(findPart(root, box.id) as Part).map((child) => child.id), ["book"]);
  assert.equal(movePart(root, box.id, box.id, 0), "into-itself");
  root = asTree(moveOutOfBox(root, "book"));
  assert.deepEqual(childrenOf(root).map((child) => child.id), ["title", "text", box.id, "book"]);
  assert.equal(moveOutOfBox(root, "title"), "not-a-container", "a child of the root has no box to leave");
  assert.deepEqual(valid(root), []);
});

test("a copy comes right after its part with new ids; deleting takes the part and its children", () => {
  const taken = new Set(ids(starter()));
  const box = newPart("box", taken);
  let root = asTree(insertPart(starter(), "root", 0, box));
  root = asTree(insertPart(root, box.id, 0, newPart("text", taken)));
  const copied = duplicatePart(root, box.id);
  assert.ok(typeof copied === "object");
  const allIds = ids(copied.root);
  assert.equal(new Set(allIds).size, allIds.length, "every id stays unique");
  assert.equal(childrenOf(copied.root)[1].id, copied.id);
  assert.deepEqual(valid(copied.root), []);
  const removed = removePart(copied.root, box.id);
  assert.equal(findPart(removed, box.id), null);
  assert.equal(treeRows(removed).length, treeRows(copied.root).length - 2);
  assert.equal(removePart(root, "root"), root, "the root box stays");
});

test("D2: the desktop writes the base, tablet and phone keep only what differs, «Επαναφορά» removes it", () => {
  let box = starter();
  box = setDeviceValue(box, "gap", "style", "phone", "s");
  assert.deepEqual(box.phone, { gap: "s" });
  assert.deepEqual(deviceValue(box, "gap", "style", "phone"), { value: "s", own: true });
  assert.deepEqual(deviceValue(box, "gap", "style", "tablet"), { value: "m", own: false });
  // The same value as the larger screen is no override.
  box = setDeviceValue(box, "padding", "style", "tablet", "l");
  assert.equal(box.tablet, undefined);
  box = resetDeviceValue(box, "gap", "phone");
  assert.equal(box.phone, undefined);
  assert.deepEqual(deviceValue(box, "gap", "style", "phone"), { value: "m", own: false });
  assert.deepEqual(valid(box), []);
});

test("a box's layout: per device, except the free grid, which drops the per-device layouts and, once left, its parts' places", () => {
  let root = setBoxLayout(starter(), "phone", "stack-h");
  assert.equal(root.kind === "box" && root.phone?.layout, "stack-h");
  root = setBoxLayout(root, "phone", "free");
  assert.ok(root.kind === "box" && root.props?.layout === "free" && root.phone === undefined);
  root = { ...root, children: childrenOf(root).map((child) => ({ ...child, place: { desktop: { x: 0, y: 0, w: 6, h: 1 } } })) } as Part;
  assert.deepEqual(valid(root), []);
  root = setBoxLayout(root, "desktop", "grid");
  assert.ok(childrenOf(root).every((child) => child.place === undefined));
  assert.deepEqual(valid(root), []);
});

test("«reverse on the phone» goes when the box no longer holds two parts", () => {
  const two = { ...starter(), children: childrenOf(starter()).slice(0, 2), phone: { reverse: true } } as Part;
  assert.equal(tidyTree(two).kind === "box" && (tidyTree(two) as { phone?: { reverse?: boolean } }).phone?.reverse, true);
  const three = { ...starter(), phone: { reverse: true } } as Part;
  assert.equal((tidyTree(three) as { phone?: unknown }).phone, undefined);
});

test("§2.5: the base palette's roles read in both themes; a theme where they do not is refused with the ratio", () => {
  for (const background of ["page", "surface", "subtle", "accent"] as const) assert.equal(backgroundShortfall({}, background), null, background);
  const unreadable = { "--gold": { light: "#777777", dark: "#777777" }, "--primary-foreground": { light: "#7a7a7a", dark: "#7a7a7a" } };
  const shortfall = backgroundShortfall(unreadable, "accent");
  assert.ok(shortfall && shortfall.ratio < 4.5 && shortfall.needed === 4.5);
  assert.equal(textColorShortfall({}, "auto", "accent", false), null);
  assert.equal(textColorShortfall({}, "muted", "accent", false), "on-accent");
  assert.equal(textColorShortfall({}, "muted", "page", false), null);
  // A large text needs 3:1 only.
  const dim = { "--muted-foreground": { light: "#6e685e", dark: "#6e685e" } };
  assert.ok(textColorShortfall(dim, "muted", "page", false) !== null);
  assert.equal(textColorShortfall(dim, "muted", "page", true), null);
});

test("the preview marks each part's own text and picture as part:<id>, never a value taken from the data", () => {
  const props = {
    root: {
      id: "root",
      kind: "box",
      children: [
        { id: "t1", kind: "text", props: { text: "Γεια σας" } },
        { id: "b1", kind: "button", props: { label: "Ραντεβού" } },
        { id: "i1", kind: "image", props: { src: "content/media/a.webp" } },
        { id: "l1", kind: "list", props: { source: "own" }, children: [{ id: "t2", kind: "text", props: { text: { bind: "title" } } }] },
      ],
    },
  };
  const targets = partTargets(props, (path) => (typeof path === "string" ? `/m/${path}` : null));
  assert.deepEqual(
    targets.text.map((target) => [target.name, target.value, target.inline]),
    [
      ["part:t1", "Γεια σας", false],
      ["part:b1", "Ραντεβού", false],
    ],
  );
  assert.deepEqual(targets.media, [{ name: "part:i1", url: "/m/content/media/a.webp", item: null }]);
});

test("every part field has a Greek label and description the field widgets find at sections.parts.<kind>.<name>", () => {
  for (const kind of PART_KINDS) {
    const spec = PART_SPECS[kind];
    assert.equal(spec.kind, kind);
    for (const field of [...spec.content, ...spec.style]) {
      const label = editorLabels[`sections.parts.${kind}.${field.name}`];
      assert.ok(label, `${kind}.${field.name}`);
      assert.match(label.label, /\p{Script=Greek}/u);
      assert.match(label.description, /\p{Script=Greek}/u);
      assert.ok(label.label.split(" ").length <= 2, `${kind}.${field.name}: a label of 1–2 words`);
    }
  }
});

test("an unfinished part is saved, marked by the editor and left off the site, never refused by the schema (D1)", () => {
  const cases: [Part, string | null][] = [
    [{ id: "i", kind: "image", props: { src: "content/media/a.webp", decorative: true } }, null],
    [{ id: "i", kind: "image", props: { src: "content/media/a.webp", alt: { el: "Ιατρείο", en: "" } } }, "image-alt"],
    [{ id: "i", kind: "image", props: { src: "https://example.com/a.webp", decorative: true } }, "image-src"],
    [{ id: "b", kind: "button", props: { label: { el: "", en: "Book" }, target: { type: "action", action: "book" } } }, "button-label"],
    [{ id: "b", kind: "button", props: { label: { el: "Α", en: "A" }, target: { type: "link", href: "javascript:alert(1)" } } }, "link"],
    [{ id: "v", kind: "video", props: { url: "https://example.com/video" } }, "video-url"],
    [{ id: "v", kind: "video", props: { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" } }, null],
  ];
  for (const [part, expected] of cases) {
    assert.equal(partProblem(part), expected, JSON.stringify(part));
    const root = { id: "root", kind: "box", children: [part] } as Part;
    assert.deepEqual(valid(root), [], `the schema saves ${JSON.stringify(part)}`);
    assert.equal(unfinishedPart(root, {}) !== null, expected !== null, `the site leaves out ${JSON.stringify(part)}`);
  }
});

test("a Greek-only site asks for the Greek text alone (D1)", () => {
  const image: Part = { id: "i", kind: "image", props: { src: "content/media/a.webp", alt: { el: "Ιατρείο", en: "" } } };
  const button: Part = { id: "b", kind: "button", props: { label: { el: "Κλείστε", en: "" }, target: { type: "action", action: "book" } } };
  assert.equal(partProblem(image, false), null);
  assert.equal(partProblem(button, false), null);
  assert.equal(partProblem(image, true), "image-alt");
  const emptyGreek: Part = { id: "b", kind: "button", props: { label: { el: "", en: "Book" }, target: { type: "action", action: "book" } } };
  assert.equal(partProblem(emptyGreek, false), "button-label");
});

test("an unfinished part inside a placed component, with this place's own texts, keeps the section off (D1)", () => {
  const component = { id: "c", kind: "box", children: [{ id: "img", kind: "image", props: { src: "content/media/a.webp", alt: { el: "Α", en: "A" } } }] };
  const blocks = { card: { type: "parts", props: { partsVersion: 1, root: component } } };
  const placed = (alt: unknown) => ({ id: "root", kind: "box", children: [{ id: "u", kind: "use", props: { component: "card", overrides: { img: { alt } } } }] }) as Part;
  assert.equal(unfinishedPart(placed({ el: "Β", en: "B" }), blocks), null);
  assert.equal(unfinishedPart(placed({ el: "", en: "" }), blocks)?.problem, "image-alt");
});

test("a stored colour that no longer reads in the theme is found again over the whole tree (D5)", () => {
  const tree = {
    id: "root",
    kind: "box",
    children: [
      { id: "band", kind: "box", style: { background: "accent" }, children: [{ id: "t", kind: "text", props: { text: { el: "Α", en: "A" } } }] },
      { id: "muted", kind: "text", props: { text: { el: "Β", en: "B" } }, style: { textColor: "muted" } },
    ],
  } as Part;
  assert.deepEqual([...treeContrastProblems({}, tree).keys()], [], "the base palette reads");
  const changed = {
    "--gold": { light: "#777777", dark: "#777777" },
    "--primary-foreground": { light: "#7a7a7a", dark: "#7a7a7a" },
    "--muted-foreground": { light: "#6e685e", dark: "#6e685e" },
  };
  assert.deepEqual([...treeContrastProblems(changed, tree).keys()], ["band", "muted"]);
});

test("a refused save inside a «Σύνθεση» names the part, read from the document sent (D1)", () => {
  const doc = { pages: [{ sections: [{ type: "parts", props: { root: { id: "root", kind: "box", children: [{ id: "i", kind: "image", props: {} }] } } }] }] };
  const path = ["pages", 0, "sections", 0, "props", "root", "children", 0, "props", "alt"];
  assert.equal(refusedPartLabel(doc, path), "Σύνθεση → Εικόνα");
  assert.equal(refusedPartLabel(doc, ["pages", 0, "slug"]), null);
  assert.equal(refusedPartLabel(doc, null), null);
  const message = describeDraftSaveFailure(400, { error: "invalid_content", message: JSON.stringify([{ path }]) }, refusedPartLabel(doc, path));
  assert.match(message, /«Σύνθεση → Εικόνα»/);
});

// --- the frame choice of a bound image (IMAGE-FRAME-DESIGN §3.2, §3.4) ----------------------------

/** The «Σύνθεση» content pane as the server draws it, with the bound list image chosen. */
function boundImagePane(srcFrame?: string): string {
  const image = { id: "bound", kind: "image", props: { src: { bind: "image" }, ...(srcFrame ? { srcFrame } : {}) } };
  const list = { id: "list", kind: "list", props: { source: "own", items: [{ image: "content/media/a.png" }] }, children: [image] };
  const root = { id: "root", kind: "box", children: [list] };
  const editor = createElement(PartsEditor, {
    props: { partsVersion: 1, root },
    onProps: () => {},
    onCommit: () => {},
    device: "desktop",
    selectedPart: "bound",
    onSelectPart: () => {},
    themeTokens: {},
    formIds: [],
    popups: [],
    components: [],
    componentRoots: {},
    componentNames: {},
    englishEnabled: false,
    pane: "content",
  } as unknown as Parameters<typeof PartsEditor>[0]);
  return editorHtml(editor, { announce: () => {} });
}

test("a list's bound image shows its frame control, and the free note only while it is «free»", () => {
  const note = "Με «Ελεύθερη» δεν ισχύουν";
  const framed = boundImagePane();
  assert.ok(framed.includes("Πλαίσιο φωτογραφίας"), "the frame choice stands alone for a bound image");
  assert.ok(framed.includes("Ελεύθερη (χωρίς πλαίσιο)"));
  assert.ok(!framed.includes(note));
  assert.ok(!boundImagePane("framed").includes(note), "only the exact «free» is free");
  const free = boundImagePane("free");
  assert.ok(free.includes(note));
  assert.match(free, /checked=""[^>]*\/><span>Ελεύθερη \(χωρίς πλαίσιο\)/, "«Ελεύθερη» is the checked radio");
});

test("choosing «Ελεύθερη» writes srcFrame «free» and «Με πλαίσιο» deletes it, through the part's own write", () => {
  // No DOM to press a radio in: the wiring is pinned in the source.
  const editor = sourceText("src/app/admin/parts-editor.tsx");
  assert.match(editor, /onChange=\{\(next\) => writeField\("srcFrame", next \?\? undefined\)\}/);
  assert.match(editor, /if \(next === undefined\) delete copy\[name\];\n\s+else copy\[name\] = next;/);
});
