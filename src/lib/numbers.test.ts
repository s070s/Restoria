import assert from "node:assert/strict";
import { test } from "node:test";
import { NUMBERS_LAYOUTS, NUMBERS_MAX, numberEntries, resolveNumbersLayout } from "@/lib/numbers";
import { numbersFlipCards, numbersPreset, type NumbersInput } from "@/lib/parts/presets/numbers";
import {
  NUMBERS_CAPTION_CLASS,
  NUMBERS_GRID_CLASS,
  NUMBERS_INNER_CLASS,
  NUMBERS_ITEM_CLASS,
  NUMBERS_LIST_SPACE_CLASS,
  NUMBERS_VALUE_CLASS,
  type PresetTree,
} from "@/lib/parts/recipes";
import { toneClass } from "@/lib/tone";

test("resolveNumbersLayout: the band or the flip cards, and anything else is the band", () => {
  assert.deepEqual([...NUMBERS_LAYOUTS], ["band", "flip"]);
  for (const value of [undefined, null, "", "band", "grid", 4]) assert.equal(resolveNumbersLayout(value), "band", JSON.stringify(value));
  assert.equal(resolveNumbersLayout("flip"), "flip");
});

test("numberEntries: trimmed figures with their captions, a row without a figure left out, at most four", () => {
  assert.equal(NUMBERS_MAX, 4);
  const rows = [
    { value: " 25 ", caption: " χρόνια " },
    { value: "", caption: "x" },
    { value: "1.200", caption: "" },
    { value: "98 %" },
    { value: "3", caption: "γ" },
    { value: "7", caption: "ε" },
  ];
  assert.deepEqual(numberEntries(rows), [
    { value: "25", caption: "χρόνια" },
    { value: "1.200", caption: "" },
    { value: "98 %", caption: "" },
    { value: "3", caption: "γ" },
  ]);
});

test("numberEntries: a typed source comes through trimmed", () => {
  assert.deepEqual(numberEntries([{ value: "2.500", caption: "επεμβάσεις", source: " Αρχείο ιατρείου 2025 " }]), [
    { value: "2.500", caption: "επεμβάσεις", source: "Αρχείο ιατρείου 2025" },
  ]);
});

test("numberEntries: no source, a blank one or one that is no text gives no `source` key", () => {
  for (const source of [undefined, "", "  ", 5, { el: "x" }]) {
    assert.deepStrictEqual(numberEntries([{ value: "20", caption: "χρόνια", source }]), [{ value: "20", caption: "χρόνια" }], JSON.stringify(source));
  }
});

test("numberEntries: anything that is not a list is no figures", () => {
  for (const value of [undefined, null, "", "25", 25, {}, { value: "25" }]) assert.deepEqual(numberEntries(value), [], JSON.stringify(value));
  assert.deepEqual(numberEntries([null, 4, "x", { value: 5 }]), []);
});

// --- the preset -------------------------------------------------------------------------------------------------------

type Node = { id: string; kind: string; children?: Node[] };
type NodeRecipe = { className: string; tag?: string };

const ENTRIES = [
  { value: "25+", caption: "χρόνια" },
  { value: "1.200", caption: "" },
  { value: "98 %", caption: "γ" },
  { value: "3", caption: "δ" },
];
const build = (over: Partial<NumbersInput> = {}) => {
  const preset = numbersPreset({ entries: ENTRIES, layout: "band", tone: "plain", ...over });
  assert.ok(preset);
  return preset;
};
const recipeOf = (preset: PresetTree, id: string): NodeRecipe => {
  const recipe = preset.recipes[id];
  return typeof recipe === "string" ? { className: recipe } : (recipe as NodeRecipe);
};
const findNode = (node: Node, id: string): Node | undefined => (node.id === id ? node : node.children?.map((child) => findNode(child, id)).find(Boolean));
const childIdsOf = (preset: PresetTree, id: string) => (findNode(preset.tree as Node, id)?.children ?? []).map((child) => child.id);

test("numbersPreset: no entry is no section", () => {
  assert.equal(numbersPreset({ entries: [], layout: "band", tone: "plain", title: "Τίτλος" }), null);
});

test("numbersPreset: the root in its tone, the inner box, and a heading only with words", () => {
  assert.equal(recipeOf(build(), "numbers").className, toneClass("plain"));
  assert.equal(recipeOf(build({ tone: "surface" }), "numbers").className, toneClass("surface"));
  assert.equal(recipeOf(build(), "numbers-inner").className, NUMBERS_INNER_CLASS);
  assert.deepEqual(childIdsOf(build(), "numbers-inner"), ["numbers-list"]);
  assert.deepEqual(childIdsOf(build({ kicker: " ", title: "  " }), "numbers-inner"), ["numbers-list"], "blank words draw no heading");
  for (const words of [{ kicker: "Σε αριθμούς" }, { title: "Η εμπειρία μας" }]) {
    assert.deepEqual(childIdsOf(build(words), "numbers-inner"), ["numbers-heading", "numbers-list"], JSON.stringify(words));
  }
});

test("numbersPreset: a list of figures, each a large paragraph over its caption when it has one", () => {
  const preset = build();
  assert.equal(recipeOf(preset, "numbers-list").tag, "ul");
  assert.deepEqual(childIdsOf(preset, "numbers-list"), ["numbers-item-0", "numbers-item-1", "numbers-item-2", "numbers-item-3"]);
  assert.deepEqual(recipeOf(preset, "numbers-item-0"), { className: NUMBERS_ITEM_CLASS, tag: "li" });
  assert.deepEqual(childIdsOf(preset, "numbers-item-0"), ["numbers-value-0", "numbers-caption-0"]);
  assert.deepEqual(childIdsOf(preset, "numbers-item-1"), ["numbers-value-1"]);
  assert.equal(recipeOf(preset, "numbers-value-0").className, NUMBERS_VALUE_CLASS);
  assert.equal(recipeOf(preset, "numbers-caption-0").className, NUMBERS_CAPTION_CLASS);
});

test("numbersPreset: the flip layout draws the flip cards in a plain box with the band's heading and grid", () => {
  const preset = build({ layout: "flip", title: "Τίτλος", sourceHint: "Δείτε την πηγή" });
  assert.deepEqual(childIdsOf(preset, "numbers-inner"), ["numbers-heading", "numbers-list"]);
  assert.equal(recipeOf(preset, "numbers-list").tag, "div", "a list may hold only list items");
  assert.equal(recipeOf(preset, "numbers-list").className, `${NUMBERS_LIST_SPACE_CLASS} ${NUMBERS_GRID_CLASS[4]}`);
  const cards = numbersFlipCards("numbers-card", ENTRIES, "Δείτε την πηγή", {});
  assert.deepEqual(findNode(preset.tree as Node, "numbers-list")?.children, cards);
});

test("numbersPreset: the grid follows the count, and under a heading the list keeps its distance", () => {
  assert.deepEqual(NUMBERS_GRID_CLASS, {
    1: "grid grid-cols-1 gap-y-8",
    2: "grid grid-cols-2 gap-x-6 gap-y-8",
    3: "grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3",
    4: "grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4",
  });
  assert.equal(NUMBERS_LIST_SPACE_CLASS, "mt-10");
  for (const count of [1, 2, 3, 4] as const) {
    const entries = ENTRIES.slice(0, count);
    assert.equal(recipeOf(build({ entries }), "numbers-list").className, NUMBERS_GRID_CLASS[count]);
    assert.equal(recipeOf(build({ entries, title: "Τίτλος" }), "numbers-list").className, `${NUMBERS_LIST_SPACE_CLASS} ${NUMBERS_GRID_CLASS[count]}`);
  }
});
