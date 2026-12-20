import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registry } from "@/components/sections";
import { resolveLocale } from "@/lib/content-resolve";
import { PART_ICON_NAMES } from "@/lib/part-icon-names";
import { DOCTOR_HERO_LAYOUTS, heroEditorFields, resolveHeroLayout } from "@/lib/doctor-hero";
import type { FieldSpec, SectionSpec, SpecMap } from "@/lib/field-spec";
import {
  capitalizeFirst,
  defaultPropsFor,
  focusAfterMove,
  inlineTextFields,
  isFieldless,
  isFieldShown,
  listAdd,
  listAddMany,
  listMove,
  listRemove,
  listRoom,
  listRowKeys,
  listUpdate,
  mediaFields,
  missingAltRows,
  missingAltSummary,
  missingAltWarning,
  PHOTO_WITHOUT_ALT,
  pickerCards,
  resolveChoice,
  resolveNumber,
  storedNumber,
  stringList,
  toggleChoice,
  pickFit,
  togglePick,
  variantOf,
  visibleFields,
  walkFields,
  withoutKey,
  withVariant,
} from "@/lib/field-spec-helpers";
import { FIELD_SPECS } from "@/lib/field-specs";
import { PAGE_FIELD_SPECS } from "@/lib/field-specs/page";
import { PART_SPECS } from "@/lib/field-specs/parts";
import { EXCLUDED_PICKERS } from "@/lib/test-fixtures/image-frame-pickers";
import { createReaders } from "@/lib/readers";
import { partsPropsIssues } from "@/lib/parts/checks";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import { parseContent } from "@/lib/schema";
import { SECTION_TYPES, sectionTypesFor, type SectionVertical } from "@/lib/section-types";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/*
 * The field specs (plan 34, DESIGN §3.4): the pure helpers behind the spec editor, then a walk over every
 * spec of `FIELD_SPECS` — labels, well-formedness, picker cards — and a render of
 * every picker card's props through the registry.
 */

/** A test-local spec with one field of each shape the helpers care about. */
const DEMO: SectionSpec = {
  type: "demo",
  variant: {
    name: "layout",
    label: "Διάταξη",
    description: "Πώς εμφανίζεται.",
    default: "grid",
    options: [
      { value: "grid", label: "Πλέγμα", schematic: [[0, 0, 50, 50, "image"]] },
      { value: "list", label: "Λίστα", schematic: [[0, 0, 100, 10, "line"]] },
      { value: "stage", label: "Σκηνή", schematic: [], props: { stageHeight: 3 } },
    ],
  },
  fields: [
    { name: "title", kind: "text", localized: true },
    { name: "body", kind: "text", localized: true, multiline: true },
    { name: "note", kind: "text", localized: true, inline: false },
    { name: "columns", kind: "number", min: 1, max: 4, default: 3, group: "style", showIf: { variants: ["grid"] } },
    { name: "heading", kind: "text", localized: true, showIf: { stored: true } },
    { name: "cover", kind: "media" },
    {
      name: "photos",
      kind: "list",
      itemLabel: "φωτογραφία",
      newItem: { photo: null, alt: { el: "", en: "" } },
      bulkMedia: "photo",
      max: 3,
      fields: [
        { name: "photo", kind: "media" },
        { name: "alt", kind: "text", localized: true },
      ],
    },
    { name: "cta", kind: "object", fields: [{ name: "href", kind: "text", localized: false, input: "url" }] },
  ],
  defaults: { title: { el: "Τίτλος", en: "Title" }, photos: [] },
};

const PLAIN: SectionSpec = { type: "plain", fields: [{ name: "title", kind: "text", localized: true }], defaults: {} };

const names = (fields: readonly FieldSpec[]) => fields.map((field) => field.name);

// --- the helpers ----------------------------------------------------------------------------------

test("variantOf reads the variant the way the renderer does: a stored option, else the default; no variant ⇒ undefined", () => {
  assert.equal(variantOf(DEMO, {}), "grid");
  assert.equal(variantOf(DEMO, { layout: "list" }), "list");
  for (const stray of ["LIST", "", null, 1, { el: "list" }]) assert.equal(variantOf(DEMO, { layout: stray }), "grid", String(stray));
  assert.equal(variantOf(PLAIN, { layout: "list" }), undefined);
});

test("every section with «Φόντο» has «Υφή» right after it, off by default and drawn over a flat color background only (RS-UI-GRAIN)", () => {
  let checked = 0;
  for (const [type, spec] of Object.entries(FIELD_SPECS)) {
    const at = spec.fields.findIndex((field) => field.name === "tone");
    if (at === -1) continue;
    checked += 1;
    const grain = spec.fields[at + 1];
    assert.deepEqual(
      [grain.name, grain.label, grain.kind, grain.group, grain.kind === "toggle" && grain.default],
      ["grain", "Υφή", "toggle", "style", false],
      type,
    );
    assert.deepEqual(grain.showIf, { prop: "tone", values: ["surface", "tint"], unset: spec.fields[at].kind === "choice" ? spec.fields[at].default : "" }, type);
  }
  assert.ok(checked >= 13, String(checked));
});

test("only the first screen's photo field takes a video, stored in the sibling portraitVideo, which has no field of its own (RS-UI-HERO-VIDEO)", () => {
  const fields = FIELD_SPECS["doctor-hero"].fields;
  const takers = Object.entries(FIELD_SPECS).flatMap(([type, spec]) =>
    spec.fields.flatMap((field) => (field.kind === "media" && field.video ? [[type, field.name, field.video.field]] : [])),
  );
  assert.deepEqual(takers, [["doctor-hero", "portrait", "portraitVideo"]]);
  assert.ok(!fields.some((field) => field.name === "portraitVideo"));
});

test("showIf prop: the field shows only while the sibling prop, or its default when absent, is one of the values", () => {
  const field = { name: "grain", kind: "toggle", default: false, showIf: { prop: "tone", values: ["surface", "tint"], unset: "surface" } } as const;
  assert.equal(isFieldShown(field, { tone: "tint" }, "grid"), true);
  assert.equal(isFieldShown(field, {}), true, "absent means the section's own default");
  assert.equal(isFieldShown(field, { tone: "" }), true, "an empty string too");
  for (const tone of ["plain", "fade"]) assert.equal(isFieldShown(field, { tone }), false, tone);
  assert.equal(isFieldShown({ ...field, showIf: { ...field.showIf, unset: "plain" } }, {}), false);
});

test("showIf: a variant field shows only for its variants, a stored-only field only while stored, the rest always", () => {
  assert.deepEqual(names(visibleFields(DEMO.fields, {}, "grid")), ["title", "body", "note", "columns", "cover", "photos", "cta"]);
  assert.deepEqual(names(visibleFields(DEMO.fields, {}, "list")), ["title", "body", "note", "cover", "photos", "cta"]);
  const heading = DEMO.fields.find((field) => field.name === "heading")!;
  assert.equal(isFieldShown(heading, {}, "grid"), false);
  assert.equal(isFieldShown(heading, { heading: undefined }, "grid"), false, "an undefined value is not stored");
  assert.equal(isFieldShown(heading, { heading: { el: "Παλιός", en: "Old" } }, "grid"), true);
  assert.equal(isFieldShown(heading, { heading: "" }, "grid"), true, "an empty string is still stored");
  // A form without a variant (a site group, a sub-field outside a section) shows a variant field.
  const columns = DEMO.fields.find((field) => field.name === "columns")!;
  assert.equal(isFieldShown(columns, {}, undefined), true);
});

test("choosing a variant writes the keyword, adds only the option props the bag lacks, and keeps every hidden value", () => {
  const bag = { layout: "grid", columns: 2, title: { el: "Τ", en: "T" } };
  assert.deepEqual(withVariant(DEMO, bag, "list"), { ...bag, layout: "list" });
  assert.deepEqual(withVariant(DEMO, bag, "stage"), { stageHeight: 3, ...bag, layout: "stage" });
  assert.deepEqual(withVariant(DEMO, { ...bag, stageHeight: 5 }, "stage").stageHeight, 5, "never over what the owner wrote");
  assert.equal(withVariant(PLAIN, bag, "list"), bag, "no variant, nothing to write");
});

test("defaultPropsFor: a copy of the defaults; a non-default variant adds its keyword and its option props", () => {
  const plain = defaultPropsFor(DEMO);
  assert.deepEqual(plain, DEMO.defaults);
  (plain.title as { el: string }).el = "άλλαξε";
  (plain.photos as unknown[]).push({});
  assert.deepEqual(DEMO.defaults, { title: { el: "Τίτλος", en: "Title" }, photos: [] }, "the spec's defaults are never shared");
  assert.deepEqual(defaultPropsFor(DEMO, "grid"), DEMO.defaults, "the default variant is not written");
  assert.deepEqual(defaultPropsFor(DEMO, "list"), { ...DEMO.defaults, layout: "list" });
  assert.deepEqual(defaultPropsFor(DEMO, "stage"), { ...DEMO.defaults, layout: "stage", stageHeight: 3 });
  assert.deepEqual(defaultPropsFor(DEMO, "nope"), DEMO.defaults, "an unknown option is ignored");
  assert.deepEqual(defaultPropsFor(PLAIN, "list"), {});
});

test("pickerCards: one card per variant option with its label and schematic, one plain card for a spec without variants", () => {
  const cards = pickerCards(DEMO);
  assert.deepEqual(
    cards.map((card) => [card.type, card.variant?.value, card.variant?.label, card.schematic.length]),
    [
      ["demo", "grid", "Πλέγμα", 1],
      ["demo", "list", "Λίστα", 1],
      ["demo", "stage", "Σκηνή", 0],
    ],
  );
  for (const card of cards) assert.equal(variantOf(DEMO, defaultPropsFor(DEMO, card.variant?.value)), card.variant?.value);
  assert.deepEqual(pickerCards(PLAIN), [{ type: "plain", variant: null, schematic: [] }]);
});

test("walkFields: every field and sub-field with its dotted path, depth first", () => {
  assert.deepEqual(
    walkFields(DEMO.fields).map(({ path, depth }) => `${depth}:${path}`),
    ["0:title", "0:body", "0:note", "0:columns", "0:heading", "0:cover", "0:photos", "1:photos.photo", "1:photos.alt", "0:cta", "1:cta.href"],
  );
});

test("inlineTextFields: top-level bilingual one-liners that do not opt out; mediaFields: images, list images as list.sub", () => {
  assert.deepEqual(inlineTextFields(DEMO), ["title", "heading"]);
  assert.deepEqual(mediaFields(DEMO), ["cover", "photos.photo"]);
  assert.equal(isFieldless(DEMO), false);
  assert.equal(isFieldless({ type: "none", fields: [], defaults: {} }), true);
  assert.equal(isFieldless({ ...DEMO, fields: [] }), false, "a variant alone is something to draw");
});

test("stored values as the widgets show them: numbers, keywords, choice lists", () => {
  const veil = { min: 50, max: 95, default: 70 };
  assert.deepEqual([undefined, "60", null, Number.NaN, Infinity].map(storedNumber), [undefined, undefined, undefined, undefined, undefined]);
  assert.equal(storedNumber(62), 62);
  assert.deepEqual([undefined, "60", 0, 62, 62.5, 1000].map((v) => resolveNumber(veil, v)), [70, 70, 50, 62, 63, 95]);
  const choice = { options: [{ value: "a", label: "Α" }, { value: "b", label: "Β" }], default: "b" };
  assert.deepEqual(["a", "b", "c", undefined, null].map((v) => resolveChoice(choice, v)), ["a", "b", "b", "b", "b"]);
  assert.deepEqual(stringList(["a", 1, null, "b"]), ["a", "b"]);
  assert.deepEqual(stringList("a"), []);
  const options = [{ value: "call", label: "Κλήση" }, { value: "book", label: "Κράτηση" }, { value: "directions", label: "Οδηγίες πρόσβασης" }];
  assert.deepEqual(toggleChoice(options, ["directions"], "call", true), ["call", "directions"], "options order, not click order");
  assert.deepEqual(toggleChoice(options, ["call", "book"], "call", false), ["book"]);
  assert.deepEqual(toggleChoice(options, ["book"], "book", true), ["book"], "no duplicate");
  assert.deepEqual(withoutKey({ a: 1, b: 2 }, "a"), { b: 2 });
});

test("list rows: add (up to max), add many (cut at max), remove, move — always a new array", () => {
  const rows = [{ q: "1" }, { q: "2" }];
  const added = listAdd(rows, { q: "3" }, 3);
  assert.deepEqual(added, [{ q: "1" }, { q: "2" }, { q: "3" }]);
  assert.notEqual(added, rows);
  assert.deepEqual(listAdd(added, { q: "4" }, 3), added, "full: nothing added");
  assert.deepEqual(listAdd(rows, { q: "3" }), [...rows, { q: "3" }], "no max: no limit");
  assert.deepEqual(listAddMany(rows, [{ q: "a" }, { q: "b" }, { q: "c" }], 3), [...rows, { q: "a" }]);
  assert.deepEqual(listAddMany(rows, [{ q: "a" }]), [...rows, { q: "a" }]);
  assert.deepEqual(listRemove(added, 1), [{ q: "1" }, { q: "3" }]);
  assert.deepEqual(listMove(added, 2, 0), [{ q: "3" }, { q: "1" }, { q: "2" }]);
  assert.deepEqual(listMove(added, 0, 5), added, "out of range: unchanged copy");
});

test("list row keys stay with their row through moves, edits, removals and undo", () => {
  const rows = [{ q: "1" }, { q: "2" }, { q: "3" }];
  const keys = listRowKeys(rows);
  assert.equal(new Set(keys).size, 3);
  assert.deepEqual(listRowKeys(listMove(rows, 0, 2)), [keys[1], keys[2], keys[0]]);
  const edited = listUpdate(rows, 1, { ...rows[1], q: "δύο" });
  assert.deepEqual(listRowKeys(edited), keys, "an edited row keeps its key, so its input keeps focus");
  assert.deepEqual(listRowKeys(listRemove(edited, 0)), [keys[1], keys[2]]);
  assert.deepEqual(listRowKeys(rows), keys, "undo brings the old objects, and their keys, back");
  const added = listAdd(rows, { q: "4" });
  assert.deepEqual(listRowKeys(added).slice(0, 3), keys);
  assert.ok(!keys.includes(listRowKeys(added)[3]), "a new row gets a new key");
  // Not objects, or the same object twice (hand-written JSON): still unique keys.
  const odd = ["x", rows[0], rows[0], null];
  const oddKeys = listRowKeys(odd);
  assert.equal(new Set(oddKeys).size, 4, oddKeys.join());
});

test("the multi-picker never chooses more images than the list still holds, instead of dropping the extras on «Προσθήκη»", () => {
  assert.equal(listRoom([{}, {}], 3), 1);
  assert.equal(listRoom([{}, {}, {}, {}], 3), 0, "never negative");
  assert.equal(listRoom([{}], undefined), undefined, "no max: no limit");
  assert.deepEqual(togglePick([], "a.jpg", 2), ["a.jpg"]);
  assert.deepEqual(togglePick(["a.jpg", "b.jpg"], "c.jpg", 2), ["a.jpg", "b.jpg"], "full: the extra tile adds nothing");
  assert.deepEqual(togglePick(["a.jpg", "b.jpg"], "a.jpg", 2), ["b.jpg"], "a chosen tile still comes out");
  assert.deepEqual(togglePick(["a.jpg", "b.jpg"], "c.jpg"), ["a.jpg", "b.jpg", "c.jpg"], "no room given: no limit");
});

test("the multi-picker's choice shrinks with the list's room when the list fills up while the picker is open", () => {
  assert.deepEqual(pickFit(["a.jpg", "b.jpg", "c.jpg"], 1), ["a.jpg"], "the first ones picked stay");
  assert.deepEqual(pickFit(["a.jpg", "b.jpg"], 0), [], "a full list takes none");
  assert.deepEqual(pickFit(["a.jpg", "b.jpg"], undefined), ["a.jpg", "b.jpg"]);
  // A tile pressed after the room shrank acts on what still fits, never on the images that no longer do.
  assert.deepEqual(togglePick(["a.jpg", "b.jpg", "c.jpg"], "c.jpg", 1), ["a.jpg"], "c no longer fits: pressing it adds nothing");
  assert.deepEqual(togglePick(["a.jpg", "b.jpg", "c.jpg"], "a.jpg", 1), [], "a fitting one comes out");
  assert.deepEqual(togglePick(["a.jpg"], "b.jpg", 0), [], "no room at all");
});

test("focusAfterMove: every move puts the keyboard back on the same arrow, or on the row's title once that arrow is disabled", () => {
  // Three rows: ↓ from the first lands in the middle (↓ still enabled), ↓ from the middle lands last (↓ disabled).
  assert.equal(focusAfterMove(0, 1, 3), "down", "a move down that does not reach the end keeps ↓ — the case a re-inserted row loses");
  assert.equal(focusAfterMove(1, 2, 3), "title");
  assert.equal(focusAfterMove(2, 1, 3), "up");
  assert.equal(focusAfterMove(1, 0, 3), "title");
  assert.equal(focusAfterMove(0, 1, 2), "title", "two rows: every move reaches an end");
});

test("missingAltRows: a row with an image and no description, for a list that has both sub-fields", () => {
  const photos = DEMO.fields.find((field) => field.name === "photos")!;
  const rows = [
    { photo: "content/media/a.jpg", alt: { el: "", en: "A" } },
    { photo: "content/media/b.jpg", alt: { el: "Αίθουσα αναμονής", en: "" } },
    { photo: "content/media/c.jpg", alt: "Ιατρείο" },
    { photo: "content/media/d.jpg" },
    { photo: null, alt: { el: "", en: "" } },
    { photo: "content/media/e.jpg", alt: { el: "   ", en: "" } },
    "junk",
  ];
  assert.deepEqual(missingAltRows(photos, rows), [0, 3, 5]);
  const noAltField: FieldSpec = { name: "logos", kind: "list", itemLabel: "λογότυπο", newItem: {}, fields: [{ name: "logo", kind: "media" }] };
  assert.deepEqual(missingAltRows(noAltField, [{ logo: "content/media/x.png" }]), []);
  assert.deepEqual(missingAltRows(DEMO.fields[0], rows), [], "not a list");
  assert.equal(missingAltWarning(photos as Extract<FieldSpec, { kind: "list" }>), PHOTO_WITHOUT_ALT);
});

test("missingAltSummary counts the photos without a description in one Greek sentence (DESIGN §4.7)", () => {
  assert.equal(missingAltSummary(0), null);
  assert.equal(missingAltSummary(1), "1 φωτογραφία δεν έχει περιγραφή για άτομα με προβλήματα όρασης.");
  assert.equal(missingAltSummary(3), "3 φωτογραφίες δεν έχουν περιγραφή για άτομα με προβλήματα όρασης.");
});

test("capitalizeFirst gives a row title its capital, accent kept", () => {
  assert.equal(capitalizeFirst("ερώτηση"), "Ερώτηση");
  assert.equal(capitalizeFirst("ώρα"), "Ώρα");
  assert.equal(capitalizeFirst(""), "");
});

// --- every spec -----------------------------------------------------------------------------------

const GREEK = /\p{Script=Greek}/u;
const SPEC_MAPS: ReadonlyArray<[string, SpecMap]> = [["FIELD_SPECS", FIELD_SPECS]];
const ALL_SPECS = SPEC_MAPS.flatMap(([map, specs]) => Object.entries(specs).map(([type, spec]) => ({ map, type, spec })));

function greek(text: string | undefined, where: string) {
  assert.ok(text !== undefined && text.trim() !== "", `${where}: missing`);
  assert.match(text, GREEK, `${where}: not Greek`);
}

test("spec walk: every field, sub-field and variant has a Greek label and description", () => {
  assert.ok(ALL_SPECS.length > 0, "no specs to walk");
  for (const { map, type, spec } of ALL_SPECS) {
    if (spec.variant) {
      greek(spec.variant.label, `${map}.${type} variant label`);
      greek(spec.variant.description, `${map}.${type} variant description`);
      for (const option of spec.variant.options) greek(option.label, `${map}.${type} variant option ${option.value}`);
    }
    for (const { field, path } of walkFields(spec.fields)) {
      greek(field.label, `${map}.${type}.${path} label`);
      greek(field.description, `${map}.${type}.${path} description`);
      if (field.kind === "choice" || field.kind === "choice-list") {
        // «Email» is the editor's own word for the mail icon in the parts picker (`PART_ICON_NAMES`), offered here too.
        for (const option of field.options.filter((candidate) => candidate.label !== PART_ICON_NAMES["lucide:mail"])) greek(option.label, `${map}.${type}.${path} option ${option.value}`);
      }
      if (field.kind === "list") greek(field.itemLabel, `${map}.${type}.${path} itemLabel`);
      if (field.kind === "string-list") greek(field.itemLabel, `${map}.${type}.${path} itemLabel`);
    }
    if (spec.data) greek(spec.data.note, `${map}.${type} data note`);
  }
});

test("spec walk: the spec map is keyed by its own types, and every one is a registry type", () => {
  for (const { map, type, spec } of ALL_SPECS) assert.equal(spec.type, type, `${map}: ${type} holds the spec of ${spec.type}`);
  for (const type of Object.keys(FIELD_SPECS)) assert.ok(type in registry, `${type} has a spec but no registry entry`);
});

/** The well-formedness rules of one level of fields (top level, or a list's / object's sub-fields). */
function checkFields(where: string, fields: readonly FieldSpec[], spec: SectionSpec, topLevel: boolean) {
  const seen = new Set<string>();
  const options = new Set(spec.variant?.options.map((option) => option.value) ?? []);
  for (const field of fields) {
    const at = `${where}.${field.name}`;
    assert.match(field.name, /^[A-Za-z][A-Za-z0-9]*$/, `${at}: a prop name, not a path`);
    assert.ok(!seen.has(field.name), `${at}: twice at one level`);
    seen.add(field.name);
    if (!topLevel) assert.equal(field.group, undefined, `${at}: only top-level fields have a group`);
    if (field.showIf && "variants" in field.showIf) {
      assert.ok(spec.variant, `${at}: shown by variant in a spec without one`);
      assert.ok(field.showIf.variants.length > 0, `${at}: shown for no variant`);
      for (const variant of field.showIf.variants) assert.ok(options.has(variant), `${at}: unknown variant ${variant}`);
    }
    switch (field.kind) {
      case "number":
        assert.ok(field.min < field.max && field.min <= field.default && field.default <= field.max, `${at}: bounds and default`);
        break;
      case "choice":
      case "choice-list": {
        const values = field.options.map((option) => option.value);
        assert.equal(new Set(values).size, values.length, `${at}: repeated option`);
        if (field.kind === "choice") assert.ok(values.includes(field.default), `${at}: default is no option`);
        break;
      }
      case "list": {
        const subs = new Map(field.fields.map((sub) => [sub.name, sub]));
        for (const key of Object.keys(field.newItem)) assert.ok(subs.has(key), `${at}: newItem.${key} is no sub-field`);
        if (field.bulkMedia !== undefined) assert.equal(subs.get(field.bulkMedia)?.kind, "media", `${at}: bulkMedia names no image sub-field`);
        if (field.max !== undefined) assert.ok(field.max >= 1, `${at}: max`);
        checkFields(at, field.fields, spec, false);
        break;
      }
      case "object":
        checkFields(at, field.fields, spec, false);
        break;
      default:
        break;
    }
  }
}

test("spec walk: well-formed — unique names, known variants, defaults inside their options and bounds, lists that can grow", () => {
  for (const { map, type, spec } of ALL_SPECS) {
    const where = `${map}.${type}`;
    if (spec.variant) {
      const values = spec.variant.options.map((option) => option.value);
      assert.ok(values.length >= 2, `${where}: a variant with one option is no choice`);
      assert.equal(new Set(values).size, values.length, `${where}: repeated variant option`);
      assert.ok(values.includes(spec.variant.default), `${where}: the variant default is no option`);
      assert.ok(!spec.fields.some((field) => field.name === spec.variant?.name), `${where}: the variant prop is also a field`);
      assert.ok(!(spec.variant.name in spec.defaults), `${where}: the default variant is not written into new sections`);
    }
    checkFields(where, spec.fields, spec, true);
    const fieldNames = new Set(spec.fields.map((field) => field.name));
    // A «Σύνθεση» stores one part tree, edited part by part rather than through fields (plan 42): its schema checks it.
    if (type === PARTS_SECTION_TYPE) {
      assert.deepEqual(partsPropsIssues(spec.defaults), [], `${where}: the starter tree is a valid tree`);
      continue;
    }
    for (const key of Object.keys(spec.defaults)) assert.ok(fieldNames.has(key), `${where}: defaults.${key} is no field`);
  }
});

test("unchanged-sites rule (RS-UPG-GUARD): each variant's present look is its default, offered first, and shown for a section that stores none", () => {
  // Only variants: the style choice fields (size, tone) are ordered scales whose default is not the first option, so they are left out.
  let walked = 0;
  for (const { map, type, spec } of ALL_SPECS) {
    const variant = spec.variant;
    if (!variant) continue;
    walked += 1;
    const where = `${map}.${type}`;
    assert.equal(variant.options[0].value, variant.default, `${where}: the present look (${variant.default}) must be the first option; append a new look after it`);
    assert.equal(variantOf(spec, {}), variant.default, `${where}: a section that stores no variant must show the present look (${variant.default})`);
  }
  assert.ok(walked > 0, "no variants to walk");
});

test("every spec's picker cards: one per variant option, and each card's props show that variant", () => {
  for (const { type, spec } of ALL_SPECS) {
    const cards = pickerCards(spec);
    assert.equal(cards.length, spec.variant ? spec.variant.options.length : 1, type);
    for (const card of cards) {
      const props = defaultPropsFor(spec, card.variant?.value);
      assert.equal(variantOf(spec, props), card.variant?.value, `${type}: the ${card.variant?.value} card`);
      assert.deepEqual(
        withoutKey(props, spec.variant?.name ?? ""),
        { ...spec.defaults, ...(spec.variant?.options.find((o) => o.value === card.variant?.value)?.props ?? {}) },
        `${type}: the ${card.variant?.value} card starts from the spec's defaults`,
      );
    }
  }
});

// --- the picker cards render ---------------------------------------------------------------------

const HERE = fileURLToPath(new URL(".", import.meta.url));
const CATALOGUES = { el, en } as const;
/** Frozen documents (never the working-tree `content.json`): the doctor example plus Cal.com and a block. */
const DOCUMENTS: Record<SectionVertical, string> = {
  doctor: join(HERE, "test-fixtures", "golden", "coverage.content.json"),
};

function render(node: ReactNode, locale: Locale, errors: string[]): string {
  // NextIntlClientProvider types `children` as required; react/no-children-prop forbids it in a props literal.
  const intl = {
    locale,
    messages: CATALOGUES[locale],
    timeZone: "Europe/Athens",
    onError: (error: Error) => errors.push(error.message),
  } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
}

test("every picker card's props render through the registry on each vertical it serves, in both languages, without a missing message", () => {
  for (const vertical of ["doctor"] as const) {
    const readers = createReaders(parseContent(JSON.parse(readFileSync(DOCUMENTS[vertical], "utf8"))), {
      assertSample: false,
      generatedMediaDimensions: {},
      mediaIndex: {},
    });
    const offered = new Set(sectionTypesFor(vertical).map((info) => info.type));
    for (const [type, spec] of Object.entries(FIELD_SPECS)) {
      if (!offered.has(type)) continue;
      for (const card of pickerCards(spec)) {
        const props = defaultPropsFor(spec, card.variant?.value);
        for (const locale of ["el", "en"] as const) {
          const errors: string[] = [];
          const where = `${vertical} ${type} ${card.variant?.value ?? ""} ${locale}`;
          assert.doesNotThrow(() => render(registry[type]({ props: resolveLocale(props, locale), locale, as: "h2", readers }), locale, errors), where);
          assert.deepEqual(errors, [], where);
        }
      }
    }
  }
});

test("every spec'd registry type is one the picker lists", () => {
  const listed = new Set(SECTION_TYPES.map((info) => info.type));
  for (const type of Object.keys(FIELD_SPECS)) assert.ok(listed.has(type), type);
});

// --- the migrated typed editors --------------------------------------------------------------------

test("doctor-hero: the spec offers the renderer's layouts, defaults to its default, and each layout's form is heroEditorFields(layout)", () => {
  const spec = FIELD_SPECS["doctor-hero"];
  assert.ok(spec?.variant);
  assert.deepEqual(spec.variant.options.map((option) => option.value), [...DOCTOR_HERO_LAYOUTS]);
  assert.equal(spec.variant.default, resolveHeroLayout(undefined));
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    const props = { layout };
    const shown = visibleFields(spec.fields, props, variantOf(spec, props));
    assert.deepEqual(names(shown), [...heroEditorFields(layout)], layout);
    // The colour look's «Χρώμα φόντου» (RS-UI-S24) and «Υφή» (RS-UI-GRAIN) and the two newest looks' photo card (RS-UI-HERO-CARD) are in «Εμφάνιση».
    assert.ok(shown.every((field) => ["colorFill", "grain", "photoCorners", "photoCard"].includes(field.name) || (field.group ?? "content") === "content"), `${layout}: every hero field is content`);
  }
});

test("RS-UI-S25: the hero's «Σημεία με τικ» is an optional list of at most five one-line points, shown in every layout, with no default", () => {
  const spec = FIELD_SPECS["doctor-hero"];
  const promises = spec.fields.find((field) => field.name === "promises");
  assert.ok(promises && promises.kind === "list");
  assert.equal(promises.label, "Σημεία με τικ");
  assert.equal(promises.itemLabel, "σημείο");
  assert.equal(promises.max, 5);
  assert.deepEqual(promises.fields.map((field) => field.name), ["text"]);
  assert.equal(promises.showIf, undefined, "no showIf: all six layouts show it");
  assert.ok(!("default" in promises), "a new hero stores nothing");
  assert.equal(spec.defaults?.promises, undefined);
});

test("plan 36: the services count and the intro video's captions and button are optional — a new section stores none of them", () => {
  const field = (type: string, name: string) => {
    const found = FIELD_SPECS[type].fields.find((candidate) => candidate.name === name);
    assert.ok(found, `${type}.${name}`);
    return found;
  };
  const limit = field("services", "limit");
  // Empty = every service: the form shows an empty input, the suggested 6 only as its placeholder.
  assert.ok(limit.kind === "number" && limit.required === true && limit.min === 1 && limit.default === 6);
  const captions = field("intro-video", "captions");
  assert.ok(captions.kind === "list");
  const locale = captions.fields.find((sub) => sub.name === "locale");
  assert.ok(locale?.kind === "choice");
  assert.deepEqual(locale.options.map((option) => option.value), ["el", "en"]);
  assert.deepEqual(captions.newItem, { locale: "el", src: "" });
  assert.equal(field("intro-video", "linkHref").kind, "text");
  const linkLabel = field("intro-video", "linkLabel");
  assert.ok(linkLabel.kind === "text" && linkLabel.localized && linkLabel.inline !== false, "the section draws it, so the canvas edits it");
  for (const [type, names] of [["services", ["limit"]], ["intro-video", ["captions", "linkLabel", "linkHref"]]] as const) {
    for (const name of names) assert.ok(!(name in defaultPropsFor(FIELD_SPECS[type])), `${type}.${name}: no default written`);
  }
});

/** Every image picker the specs declare, by its editor label path, and whether it offers the frame choice. */
function specPickers(): Map<string, boolean> {
  const pickers = new Map<string, boolean>();
  const collect = (prefix: string, fields: readonly FieldSpec[]) => {
    for (const { field, path } of walkFields(fields)) {
      if (field.kind === "media") pickers.set(`${prefix}.${path}`, field.frame !== undefined);
    }
  };
  for (const [type, spec] of Object.entries(FIELD_SPECS)) collect(`sections.${type}`, spec.fields);
  for (const [kind, spec] of Object.entries(PART_SPECS)) collect(`sections.parts.${kind}`, spec.content);
  // `EXCLUDED_PICKERS` names a page field `page.<group>.<name>` (the design's path), the editor labels it `pages.<group>`.
  for (const [group, fields] of Object.entries(PAGE_FIELD_SPECS)) collect(`page.${group}`, fields);
  return pickers;
}

/** Every `<MediaPathField path="…"` and `kind: "media"` literal of the editor's source files, and whether it passes `frame`. */
function sourcePickers(): Map<string, boolean> {
  const pickers = new Map<string, boolean>();
  const folder = join(process.cwd(), "src", "app", "admin");
  for (const name of readdirSync(folder).filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))) {
    const text = readFileSync(join(folder, name), "utf8");
    for (const match of text.matchAll(/<MediaPathField[\t\n\r ]+path="([^"]+)"([\s\S]*?)\/>/g)) {
      pickers.set(match[1], /\bframe=/.test(match[2]));
    }
    for (const match of text.matchAll(/\{[^{}]*\bname: [^{}]*kind: "media"[^{}]*\}/g)) {
      pickers.set(`${name}:${match[0]}`, /\bframe:/.test(match[0]));
    }
  }
  return pickers;
}

test("every image picker either offers the frame or is listed as excluded", () => {
  const excluded = Object.keys(EXCLUDED_PICKERS);
  assert.equal(excluded.length, 15, "the seven pickers the Owner's lead left out, and the fixed-frame photos of concerns, numbered steps, the expertise portrait and the contact opening (RS-UI-S01, S05, S13, S17) and the photos of the steps' cards, the call band and the ticked services (RS-UI-V02, V04, V05) and the tinted FAQ rows (RS-UI-V12)");
  const specs = specPickers();
  for (const [path, framed] of specs) {
    assert.ok(framed || path in EXCLUDED_PICKERS, `${path}: a picker with no frame choice and no reason to go without`);
  }
  const sources = sourcePickers();
  for (const [place, framed] of sources) {
    assert.ok(framed || place in EXCLUDED_PICKERS, `${place}: a picker with no frame choice and no reason to go without`);
  }
  // A listed picker exists, and does not offer the choice (a stale or doubled entry would hide a missing one).
  for (const path of excluded) {
    const found = specs.has(path) ? specs.get(path) : sources.get(path);
    assert.equal(found, false, `${path}: listed as excluded but it is not a picker without a frame`);
  }
  // Ten pickers offer the choice (17 in all): P1, P3, P4, P5, P7, P9, P13, P14, P16, P17.
  const offering = [...specs, ...sources].filter(([, framed]) => framed).map(([path]) => path);
  for (const path of [
    "sections.doctor-hero.portrait",
    "sections.about-doctor.portrait",
    "sections.services.defaultIcon",
    "sections.photo-gallery.photos.photo",
    "sections.audiobook.cover",
    "sections.parts.image.src",
    "practice.services.image",
    "practice.services.icon",
  ]) {
    assert.ok(offering.includes(path), `${path} offers the frame choice`);
  }
  assert.ok(offering.some((place) => place.startsWith("freeform-fields.tsx:")), "the freeform gallery's pictures offer it");
  assert.ok(offering.includes("elements.props.src"), "the freeform picture offers it");
});
