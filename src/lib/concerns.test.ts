import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactElement } from "react";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { CONCERNS_DEFAULT_ICON, CONCERNS_MAX, concernEntries } from "@/lib/concerns";
import { concernsPreset, type ConcernsInput } from "@/lib/parts/presets/concerns";
import {
  CONCERNS_INNER_CLASS,
  CONCERNS_LIST_CLASS,
  CONCERNS_PHOTO_FRAME_CLASS,
  CONCERNS_SIDE_CLASS,
  CONCERNS_SPLIT_CLASS,
  CONCERNS_ROW_CLASS,
  CONCERNS_ROW_LINK_CLASS,
  SECTION_HEADING_LEFT_CLASS,
  type PresetTree,
} from "@/lib/parts/recipes";
import { toneClass } from "@/lib/tone";

test("concernEntries: trimmed words, a safe link, a known icon; a row without words is left out", () => {
  assert.deepEqual(
    concernEntries([{ text: " Πόνος στο στήθος ", href: "/services/echo", icon: "lucide:heart" }, { text: "" }, { text: "Ζάλη", href: "javascript:x", icon: "nope" }]),
    [
      { text: "Πόνος στο στήθος", href: "/services/echo", icon: "lucide:heart" },
      { text: "Ζάλη", href: null, icon: "lucide:activity" },
    ],
  );
});

test("concernEntries: at most ten rows, and anything that is not a list is no rows", () => {
  assert.equal(CONCERNS_MAX, 10);
  assert.equal(CONCERNS_DEFAULT_ICON, "lucide:activity");
  const rows = Array.from({ length: 12 }, (_, index) => ({ text: `Σύμπτωμα ${index}` }));
  assert.equal(concernEntries(rows).length, 10);
  assert.equal(concernEntries([{ text: "" }, ...rows]).length, 10, "a blank row takes no place");
  for (const value of [undefined, null, "", "A", 1, {}, { text: "A" }]) assert.deepEqual(concernEntries(value), [], JSON.stringify(value));
  assert.deepEqual(concernEntries([null, 4, "x", { text: 5 }]), []);
});

// --- the preset -------------------------------------------------------------------------------------------------------

type Node = { id: string; kind: string; props?: { icon?: string; text?: string; link?: { href: string } }; children?: Node[] };
type NodeRecipe = { className: string; tag?: string; role?: string; pageLink?: boolean };

const ENTRIES = [
  { text: "Πόνος στο στήθος", href: "/services/echo", icon: "lucide:heart" as const },
  { text: "Ζάλη", href: null, icon: "lucide:activity" as const },
];
const build = (over: Partial<ConcernsInput> = {}) => {
  const preset = concernsPreset({ entries: ENTRIES, tone: "plain", as: "h2", ...over });
  assert.ok(preset);
  return preset;
};
const recipeOf = (preset: PresetTree, id: string): NodeRecipe => {
  const recipe = preset.recipes[id];
  return typeof recipe === "string" ? { className: recipe } : (recipe as NodeRecipe);
};
const findNode = (node: Node, id: string): Node | undefined => (node.id === id ? node : node.children?.map((child) => findNode(child, id)).find(Boolean));
const childIdsOf = (preset: PresetTree, id: string) => (findNode(preset.tree as Node, id)?.children ?? []).map((child) => child.id);
const allNodes = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(allNodes)];

test("concernsPreset: no entry is no section", () => {
  assert.equal(concernsPreset({ entries: [], tone: "plain", title: "Τίτλος", as: "h2" }), null);
});

test("concernsPreset: the root in its tone, the inner box, and a heading only with words, left-aligned", () => {
  const plain = build();
  assert.equal(recipeOf(plain, "concerns").className, toneClass("plain"));
  assert.equal(recipeOf(build({ tone: "surface" }), "concerns").className, toneClass("surface"));
  assert.equal(recipeOf(plain, "concerns-inner").className, CONCERNS_INNER_CLASS);
  assert.deepEqual(childIdsOf(plain, "concerns-inner"), ["concerns-list"]);
  assert.deepEqual(childIdsOf(build({ title: "  " }), "concerns-inner"), ["concerns-list"], "blank words draw no heading");
  for (const words of [{ kicker: "Συμπτώματα" }, { title: "Τι σας απασχολεί;" }, { intro: "Διαλέξτε." }]) {
    const preset = build(words);
    assert.deepEqual(childIdsOf(preset, "concerns-inner"), ["concerns-heading", "concerns-list"], JSON.stringify(words));
    assert.equal(recipeOf(preset, "concerns-heading").className, SECTION_HEADING_LEFT_CLASS);
  }
});

test("concernsPreset: a list of rows; a linked row has its icon, words and arrow, a plain one its icon and words", () => {
  const preset = build();
  assert.deepEqual(recipeOf(preset, "concerns-list"), { className: CONCERNS_LIST_CLASS, tag: "ul", role: "list" });
  assert.deepEqual(childIdsOf(preset, "concerns-list"), ["concerns-item-0", "concerns-item-1"]);
  assert.equal(recipeOf(preset, "concerns-item-0").tag, "li");
  assert.deepEqual(childIdsOf(preset, "concerns-item-0"), ["concerns-row-0"]);
  const linked = recipeOf(preset, "concerns-row-0");
  assert.equal(linked.className, CONCERNS_ROW_LINK_CLASS);
  assert.equal(linked.tag, "a");
  assert.equal(linked.pageLink, true);
  assert.equal(findNode(preset.tree as Node, "concerns-row-0")?.props?.link?.href, "/services/echo");
  assert.deepEqual(childIdsOf(preset, "concerns-row-0"), ["concerns-row-0-icon", "concerns-row-0-words", "concerns-row-0-arrow"]);
  assert.equal(findNode(preset.tree as Node, "concerns-row-0-icon")?.props?.icon, "lucide:heart");
  assert.equal(findNode(preset.tree as Node, "concerns-row-0-arrow")?.props?.icon, "lucide:arrow-right");
  const plainRow = recipeOf(preset, "concerns-row-1");
  assert.equal(plainRow.className, CONCERNS_ROW_CLASS);
  assert.equal(plainRow.tag, "span");
  assert.deepEqual(childIdsOf(preset, "concerns-row-1"), ["concerns-row-1-icon", "concerns-row-1-words"]);
  for (const rowClass of [CONCERNS_ROW_LINK_CLASS, CONCERNS_ROW_CLASS]) assert.ok(rowClass.includes("min-h-14"), "a row is at least 56 px high");
});

test("concernsPreset: links only, no button and no script part", () => {
  const kinds = new Set(allNodes(build({ title: "Τίτλος" }).tree as Node).map((node) => node.kind));
  assert.deepEqual([...kinds].sort(), ["box", "icon", "text"]);
});

// --- the side column --------------------------------------------------------------------------------------------------

const PHOTO = { src: "content/media/portrait.png", url: "/media/portrait.png", width: 800, height: 1000, alt: "Ο ιατρός" };
const CARD = { cardTitle: "Δεν είστε σίγουροι;", cardText: "Κλείστε μια επίσκεψη.", cardButtonLabel: "Κλείστε ραντεβού", cardButtonHref: "/el/contact" };

test("concerns side column: with a photo or card words the inner box splits into the rows and a column hidden below lg", () => {
  const preset = build({ photo: PHOTO, title: "Τίτλος", ...CARD });
  assert.equal(recipeOf(preset, "concerns-inner").className, CONCERNS_SPLIT_CLASS);
  assert.deepEqual(childIdsOf(preset, "concerns-inner"), ["concerns-main", "concerns-side"]);
  assert.deepEqual(childIdsOf(preset, "concerns-main"), ["concerns-heading", "concerns-list"]);
  assert.equal(recipeOf(preset, "concerns-side").className, CONCERNS_SIDE_CLASS);
  assert.ok(CONCERNS_SIDE_CLASS.startsWith("hidden lg:flex"), "no column on a phone");
  assert.deepEqual(childIdsOf(preset, "concerns-side"), ["concerns-photo-frame", "concerns-card"]);
  assert.equal(recipeOf(preset, "concerns-photo-frame").className, CONCERNS_PHOTO_FRAME_CLASS);
  assert.deepEqual((preset.recipes["concerns-photo"] as { picture?: unknown }).picture, { url: PHOTO.url, width: 800, height: 1000, fill: true });
  assert.deepEqual(childIdsOf(preset, "concerns-card"), ["concerns-card-title", "concerns-card-text", "concerns-card-button"]);
  const button = findNode(preset.tree as Node, "concerns-card-button") as unknown as { kind: string; props: { look: string; target: { href: string } } };
  assert.equal(button.kind, "button");
  assert.equal(button.props.look, "primary");
  assert.equal(button.props.target.href, "/contact", "a typed language goes: the link opens in the page's own");
});

test("concerns side column: the card title is one level under the section's, and the button needs a label and a link", () => {
  assert.equal((build({ ...CARD, as: "h2" }).recipes["concerns-card-title"] as { level?: string }).level, "h3");
  assert.equal((build({ ...CARD, as: "h1" }).recipes["concerns-card-title"] as { level?: string }).level, "h2");
  assert.deepEqual(childIdsOf(build({ ...CARD, cardButtonHref: undefined }), "concerns-card"), ["concerns-card-title", "concerns-card-text"]);
  assert.deepEqual(childIdsOf(build({ ...CARD, cardButtonLabel: " " }), "concerns-card"), ["concerns-card-title", "concerns-card-text"]);
  assert.deepEqual(childIdsOf(build({ photo: PHOTO }), "concerns-side"), ["concerns-photo-frame"]);
  assert.deepEqual(childIdsOf(build({ cardText: "Λίγα λόγια." }), "concerns-side"), ["concerns-card"]);
});

test("concerns side column: with none of them (a lone button label or link included) the tree is the rows alone", () => {
  const rowsAlone = build({ title: "Τίτλος" });
  for (const nothing of [{ photo: null }, { cardTitle: "", cardText: " " }, { cardButtonLabel: "Κλείστε" }, { cardButtonHref: "/contact" }]) {
    assert.deepEqual(build({ title: "Τίτλος", ...nothing }), rowsAlone, JSON.stringify(nothing));
  }
  assert.ok(!JSON.stringify(rowsAlone).includes("concerns-side"));
});

test("concerns registry: the side column's props are handed on only with a value, and the button's link is made safe", () => {
  const readers = createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const handed = (props: Record<string, unknown>) =>
    (registry.concerns({ props, locale: "el", as: "h2", readers }) as ReactElement<Record<string, unknown>>).props;
  const empty = handed({ photo: "", photoAlt: "", cardTitle: "", cardText: "", cardButtonLabel: "", cardButtonHref: "" });
  for (const key of ["photo", "cardTitle", "cardText", "cardButtonLabel", "cardButtonHref"]) assert.equal(key in empty, false, key);
  const full = handed({ photo: "content/media/portrait.svg", photoAlt: "Ο ιατρός", cardTitle: "Τ", cardText: "Κ", cardButtonLabel: "Β", cardButtonHref: "/contact" });
  assert.equal((full.photo as { src: string; alt: string }).src, "content/media/portrait.svg");
  assert.equal((full.photo as { alt: string }).alt, "Ο ιατρός");
  assert.equal(full.cardTitle, "Τ");
  assert.equal(full.cardText, "Κ");
  assert.equal(full.cardButtonLabel, "Β");
  assert.equal(full.cardButtonHref, "/contact");
  assert.equal("cardButtonHref" in handed({ cardButtonHref: "javascript:alert(1)" }), false);
});
