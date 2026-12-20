import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, isValidElement, type ReactNode } from "react";
import {
  ChoiceField,
  LocalizedField,
  LocalizedListField,
  MediaPathField,
  MediaPicker,
  OptionalNumberField,
  StringListField,
  ToggleField,
} from "@/app/admin/field-kit";
import {
  ChoiceListField,
  FormIdField,
  listFullSentence,
  ObjectField,
  ObjectListField,
  pickIntro,
  PlainTextField,
  VariantField,
} from "@/app/admin/field-kit-lists";
import { AnimationField } from "@/app/admin/animation-control";
import { SectionPropsEditor } from "@/app/admin/section-editors";
import { SECTION_EDITORS } from "@/lib/test-fixtures/section-editor-table";
import { FieldsEditor, SpecEditor, writeMedia } from "@/app/admin/spec-editor";
import { YoutubeThumbButton } from "@/app/admin/youtube-thumb-button";
import { ENTER_EFFECTS } from "@/lib/animation/vocabulary";
import type { FieldSpec, SectionSpec } from "@/lib/field-spec";
import { isFieldless } from "@/lib/field-spec-helpers";
import { FIELD_SPECS } from "@/lib/field-specs";
import { EXPECTED_WIDGETS } from "@/lib/test-fixtures/section-editors";
import { editorHtml as html, widgetAt, widgetPaths, type Element } from "@/lib/test-fixtures/spec-harness";

/*
 * The spec editor (plan 34, DESIGN §3.4): `FieldsEditor` and `SpecEditor` are hook-free, so these tests call
 * them as plain functions and walk the element trees they return, exactly as `section-editors.test.ts` does
 * with the typed editors; the widgets that hold hooks are rendered on the server.
 */

/** Every element of a tree matching `match`, in document order. */
function elements(node: ReactNode, match: (element: Element) => boolean, found: Element[] = []): Element[] {
  if (Array.isArray(node)) {
    node.forEach((child) => elements(child, match, found));
    return found;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return found;
  if (match(node)) found.push(node);
  elements(node.props.children as ReactNode, match, found);
  return found;
}

const noop = () => {};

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
      { value: "stage", label: "Σκηνή", schematic: [[10, 10, 80, 60, "block"]], props: { stageHeight: 3 } },
    ],
  },
  fields: [
    { name: "title", kind: "text", localized: true },
    { name: "body", kind: "text", localized: true, multiline: true },
    { name: "columns", kind: "number", min: 1, max: 4, default: 3, group: "style", showIf: { variants: ["grid"] } },
    { name: "tone", kind: "choice", group: "style", default: "plain", options: [{ value: "plain", label: "Απλό" }, { value: "surface", label: "Με φόντο" }] },
    { name: "heading", kind: "text", localized: true, showIf: { stored: true } },
    { name: "link", kind: "text", localized: false, input: "url", nullable: true },
    { name: "date", kind: "text", localized: false, input: "date" },
    { name: "cover", kind: "media" },
    { name: "show", kind: "toggle", default: true },
    { name: "items", kind: "choice-list", options: [{ value: "call", label: "Κλήση" }, { value: "book", label: "Κράτηση" }] },
    { name: "tags", kind: "string-list", localized: false, itemLabel: "ετικέτα" },
    { name: "notes", kind: "string-list", localized: true, itemLabel: "σημείωση" },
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
    { name: "formId", kind: "form-id" },
  ],
  defaults: {},
};

const P = "sections.demo.";

test("FieldsEditor is a plain function: one keyed wrapper per shown field, marked with its name, holding the kind's widget", () => {
  const nodes = FieldsEditor({ fields: DEMO.fields, value: {}, onChange: noop, pathPrefix: "sections.demo", variant: "grid" });
  const wrappers = nodes as Element[];
  assert.deepEqual(
    wrappers.map((wrapper) => [wrapper.key, wrapper.props["data-field-path"]]),
    ["title", "body", "columns", "tone", "link", "date", "cover", "show", "items", "tags", "notes", "photos", "cta", "formId"].map((n) => [n, n]),
    "heading is stored-only, so it is not drawn for an empty bag",
  );
  const widget = (name: string) => (wrappers.find((w) => w.key === name)?.props.children as Element).type;
  const expected: Record<string, unknown> = {
    title: LocalizedField,
    body: LocalizedField,
    columns: OptionalNumberField,
    tone: ChoiceField,
    link: PlainTextField,
    date: PlainTextField,
    cover: MediaPathField,
    show: ToggleField,
    items: ChoiceListField,
    tags: StringListField,
    notes: LocalizedListField,
    photos: ObjectListField,
    cta: ObjectField,
    formId: FormIdField,
  };
  for (const [name, type] of Object.entries(expected)) assert.equal(widget(name), type, name);
  assert.deepEqual(widgetPaths(nodes), Object.keys(expected).map((name) => P + name));
  // A paragraph is multiline; everything else is one line — `false`, never `undefined`.
  assert.deepEqual([widgetAt(nodes, P + "title")?.props.multiline, widgetAt(nodes, P + "body")?.props.multiline], [false, true]);
});

test("SpecEditor: the variant first, then «Περιεχόμενο», then «Εμφάνιση», each in spec order", () => {
  const tree = SpecEditor({ spec: DEMO, props: {}, onChange: noop });
  assert.deepEqual(widgetPaths(tree), [
    P + "layout",
    ...["title", "body", "link", "date", "cover", "show", "items", "tags", "notes", "photos", "cta", "formId"].map((n) => P + n),
    ...["columns", "tone"].map((n) => P + n),
  ]);
  const legends = elements(tree, (e) => e.type === "legend").map((e) => e.props.children);
  assert.deepEqual(legends, ["Περιεχόμενο", "Εμφάνιση"]);
  assert.equal(widgetAt(tree, P + "layout")?.type, VariantField);
  assert.deepEqual(widgetAt(tree, P + "layout")?.props.options, DEMO.variant?.options);
});

test("SpecEditor (plan 54): a look field kept among «Περιεχόμενο» is drawn", () => {
  const paths = (type: string, props: Record<string, unknown>) => {
    const editor = SectionPropsEditor({ type, props, onChange: noop }) as Element;
    return widgetPaths(SpecEditor(editor.props as Parameters<typeof SpecEditor>[0]));
  };
  const locked: [string, Record<string, unknown>, string[]][] = [
    ["doctor-hero", { layout: "centered" }, ["backgroundVeil", "backgroundPosition"]],
    ["map-embed", {}, ["requireConsent"]],
    ["intro-video", {}, ["width", "height"]],
  ];
  for (const [type, props, names] of locked) {
    const lockedPaths = names.map((name) => `sections.${type}.${name}`);
    const drawn = paths(type, props);
    assert.ok(lockedPaths.every((path) => drawn.includes(path)), `${type}: ${drawn.join(", ")}`);
  }
});

test("SpecEditor: a variant field shows only for its variants, a stored-only field only while stored", () => {
  const paths = (props: Record<string, unknown>) => widgetPaths(SpecEditor({ spec: DEMO, props, onChange: noop }));
  assert.ok(paths({}).includes(P + "columns"), "grid, the default, has columns");
  assert.ok(!paths({ layout: "list" }).includes(P + "columns"), "a list has none");
  assert.ok(paths({ layout: "bogus" }).includes(P + "columns"), "an unknown layout is the default one");
  assert.ok(!paths({}).includes(P + "heading"));
  const stored = paths({ heading: { el: "Παλιός τίτλος", en: "Old title" } });
  assert.deepEqual(stored.slice(1, 4), [P + "title", P + "body", P + "heading"], "shown where the spec puts it");
  // With only the list layout's style field hidden and nothing else in «Εμφάνιση», the group still has the tone.
  const legends = elements(SpecEditor({ spec: DEMO, props: { layout: "list" }, onChange: noop }), (e) => e.type === "legend");
  assert.equal(legends.length, 2);
  const contentOnly: SectionSpec = { ...DEMO, fields: DEMO.fields.filter((field) => field.group !== "style") };
  assert.deepEqual(
    elements(SpecEditor({ spec: contentOnly, props: {}, onChange: noop }), (e) => e.type === "legend").map((e) => e.props.children),
    ["Περιεχόμενο"],
    "no «Εμφάνιση» without a style field",
  );
});

test("the variant chooser shows the variant the renderer draws and writes the keyword, keeping every hidden value", () => {
  const written: Array<Record<string, unknown>> = [];
  const props = { layout: "grid", columns: 2, title: { el: "Τ", en: "T" } };
  const tree = SpecEditor({ spec: DEMO, props, onChange: (next) => written.push(next) });
  const chooser = widgetAt(tree, P + "layout")!;
  assert.equal(chooser.props.value, "grid");
  (chooser.props.onChange as (next: string) => void)("list");
  (chooser.props.onChange as (next: string) => void)("stage");
  assert.deepEqual(written, [
    { ...props, layout: "list" },
    { stageHeight: 3, ...props, layout: "stage" },
  ]);
  assert.equal(widgetAt(SpecEditor({ spec: DEMO, props: { layout: "nope" }, onChange: noop }), P + "layout")?.props.value, "grid");
});

test("a list and an object leave only their own path to the walk: the sub-fields are drawn in their own body", () => {
  const tree = SpecEditor({ spec: DEMO, props: {}, onChange: noop });
  const paths = widgetPaths(tree);
  assert.ok(paths.includes(P + "photos") && paths.includes(P + "cta"));
  assert.deepEqual(paths.filter((path) => path.startsWith(P + "photos.") || path.startsWith(P + "cta.")), []);
  for (const name of ["photos", "cta"]) {
    const widget = widgetAt(tree, P + name)!;
    assert.equal(widget.props.children, undefined, `${name} takes no children`);
    assert.equal(widget.props.renderFields, FieldsEditor, `${name} draws its sub-fields with the same field loop`);
    assert.equal(widget.props.field, DEMO.fields.find((field) => field.name === name));
  }
});

test("a number shows what is stored, writes a number, and clearing it deletes the key instead of storing 0", () => {
  const written: Array<Record<string, unknown>> = [];
  const bag = { layout: "grid", columns: 2, title: { el: "Τ", en: "T" } };
  const widget = widgetAt(SpecEditor({ spec: DEMO, props: bag, onChange: (next) => written.push(next) }), P + "columns")!;
  assert.deepEqual([widget.props.value, widget.props.min, widget.props.max], [2, 1, 4]);
  const write = widget.props.onChange as (next: number | undefined) => void;
  write(4);
  write(undefined);
  assert.deepEqual(written[0], { ...bag, columns: 4 });
  assert.ok(!Object.hasOwn(written[1], "columns"), "the key is deleted");
  assert.deepEqual(written[1], { layout: "grid", title: { el: "Τ", en: "T" } });
  const resolve = widget.props.resolve as (value: number | undefined) => number;
  assert.deepEqual([resolve(undefined), resolve(0), resolve(2.6), resolve(99)], [3, 1, 3, 4]);
  for (const stray of ["2", null, Number.NaN]) {
    assert.equal(widgetAt(SpecEditor({ spec: DEMO, props: { columns: stray }, onChange: noop }), P + "columns")?.props.value, undefined);
  }
});

test("every widget writes its own key into the whole bag, and reads a stored value the way the renderer does", () => {
  const written: Array<Record<string, unknown>> = [];
  const bag = { rhythm: "compact", tone: "loud", show: "yes", items: ["book", 7, "call"], date: "2026-08-01T00:30:00+03:00" };
  const tree = SpecEditor({ spec: DEMO, props: bag, onChange: (next) => written.push(next), formIds: ["contact"] });
  const at = (name: string) => widgetAt(tree, P + name)!.props;
  assert.equal(at("tone").value, "plain", "an unknown keyword shows the default");
  assert.equal(at("show").value, true, "a non-boolean shows the default");
  assert.deepEqual(at("items").value, ["book", "call"]);
  assert.equal(at("date").value, bag.date, "the date field gets the stored stamp; it shows the calendar date itself");
  assert.equal(at("formId").value, "contact", "no formId reads as the default form");
  assert.deepEqual(at("formId").formIds, ["contact"]);
  assert.deepEqual(at("title").value, { el: "", en: "" });
  assert.equal(at("cover").value, null);
  (at("tone").onChange as (next: string) => void)("surface");
  (at("link").onChange as (next: string | null) => void)(null);
  (at("title").onChange as (next: unknown) => void)({ el: "Γεια", en: "Hi" });
  assert.deepEqual(written, [
    { ...bag, tone: "surface" },
    { ...bag, link: null },
    { ...bag, title: { el: "Γεια", en: "Hi" } },
  ]);
});

test("a bilingual field of a site or page form takes its label from the schema's .el leaf; a section field keeps its own path", () => {
  const fields: FieldSpec[] = [{ name: "message", kind: "text", localized: true }, { name: "link", kind: "text", localized: false }];
  assert.deepEqual(widgetPaths(FieldsEditor({ fields, value: {}, onChange: noop, pathPrefix: "announcement" })), [
    "announcement.message.el",
    "announcement.link",
  ]);
  assert.deepEqual(widgetPaths(FieldsEditor({ fields: fields.slice(0, 1), value: {}, onChange: noop, pathPrefix: "sections.prose" })), [
    "sections.prose.message",
  ]);
});

test("on the server: the variant cards with their schematics, the groups, the list rows, the object and the checkboxes", () => {
  const rows = [
    { photo: "content/media/a.jpg", alt: { el: "", en: "" } },
    { photo: "content/media/b.jpg", alt: { el: "Αίθουσα αναμονής", en: "Waiting room" } },
  ];
  const out = html(createElement(SpecEditor, { spec: DEMO, props: { photos: rows, items: ["book"] }, onChange: noop }));
  const radios = [...out.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((m) => [/value="([^"]*)"/.exec(m[0])?.[1], m[0].includes('checked=""')]);
  assert.deepEqual(radios.slice(0, 3), [["grid", true], ["list", false], ["stage", false]]);
  assert.equal([...out.matchAll(/<svg class="variant-schematic"[^>]*aria-hidden="true"/g)].length, 3, "one decorative schematic per option");
  assert.ok(out.includes("<legend>Περιεχόμενο</legend>") && out.includes("<legend>Εμφάνιση</legend>"));
  // The list: a titled card per row, with its position, its sub-fields, the missing description marked.
  assert.equal([...out.matchAll(/data-item-index="(\d)"/g)].map((m) => m[1]).join(), "0,1");
  assert.ok(out.includes(">Φωτογραφία 1<") && out.includes(">Φωτογραφία 2<"), "row titles start with a capital");
  assert.equal([...out.matchAll(/data-missing-alt="true"/g)].length, 1);
  assert.ok(out.includes("Η φωτογραφία δεν έχει περιγραφή για άτομα με προβλήματα όρασης."));
  assert.ok(out.includes("Προσθήκη: φωτογραφία") && out.includes("Πολλές εικόνες…"));
  assert.ok(out.includes('aria-label="Μετακίνηση πάνω: Φωτογραφία 2"'), "the row actions are named after the row");
  // The arrows the list puts the keyboard back on after a move (`focusAfterMove`) are marked for it.
  assert.equal([...out.matchAll(/data-row-action="up"/g)].length, 2);
  assert.equal([...out.matchAll(/data-row-action="down"/g)].length, 2);
  assert.ok(out.includes('aria-label="Αλλαγή φωτογραφίας: sections.demo.photos.photo (Φωτογραφία 2)"'), "so are its image controls (a filled field's picker is spoken «Αλλαγή», as its button reads)");
  const group = /<div class="element-row" role="group" aria-labelledby="([^"]+)" data-item-index="0"/.exec(out);
  assert.ok(group && out.includes(`id="${group[1]}" class="field-label list-row-title" tabindex="-1">Φωτογραφία 1<`), "each row is a group named by its title");
  // The object draws its sub-field inside its own fieldset; the checkboxes show the stored choice.
  assert.match(out, /<fieldset class="field object-field"[^>]*><legend class="field-label">sections\.demo\.cta<\/legend>/);
  assert.match(out, /<input type="checkbox" checked=""\/><span>Κράτηση<\/span>/);
  assert.match(out, /<input type="checkbox"\/><span>Κλήση<\/span>/);
  assert.equal([...out.matchAll(/<style[^>]*restoria-field-kit-lists/g)].length, 1, "the widgets' stylesheet is emitted once");
  assert.ok(!/<textarea[^>]*>\s*[[{]/.test(out), "no raw JSON anywhere");
});

test("a full list disables its add buttons; an empty one says so", () => {
  const full = html(createElement(SpecEditor, { spec: DEMO, props: { photos: [{}, {}, {}] }, onChange: noop }));
  assert.match(full, /<button type="button" class="button-ghost" disabled="">Προσθήκη: φωτογραφία<\/button>/);
  assert.match(full, /disabled=""[^>]*>Πολλές εικόνες…<\/button>/);
  assert.ok(full.includes(listFullSentence(3)), "and says why, as visible text");
  assert.ok(!html(createElement(SpecEditor, { spec: DEMO, props: { photos: [{}, {}] }, onChange: noop })).includes(listFullSentence(3)));
  const empty = html(createElement(SpecEditor, { spec: DEMO, props: {}, onChange: noop }));
  assert.ok(empty.includes("Καμία εγγραφή ακόμη."));
  assert.doesNotMatch(empty, /disabled=""[^>]*>Προσθήκη: φωτογραφία/);
});

test("the multi-picker's intro never asks for «έως 0 εικόνες»: a list that filled up while it was open says so", () => {
  assert.match(pickIntro(0), /^Η λίστα γέμισε/);
  assert.doesNotMatch(pickIntro(0), /\d/);
  assert.match(pickIntro(1), /^Επιλέξτε 1 εικόνα· /);
  assert.match(pickIntro(3), /^Επιλέξτε έως 3 εικόνες· /);
  assert.match(pickIntro(undefined), /^Επιλέξτε μία ή περισσότερες εικόνες· /);
});

test("a spec with a data source says where its data is edited, before its fields", () => {
  const spec = FIELD_SPECS["contact-details"];
  assert.ok(spec.data);
  const out = html(createElement(SpecEditor, { spec, props: {}, onChange: noop }));
  const note = out.indexOf(spec.data.note);
  assert.ok(note > 0 && note < out.indexOf("<legend>Περιεχόμενο</legend>"), out);
});

test("SECTION_EDITORS: a spec editor for every registry spec that draws something, and the replaced typed editors' widget lists unchanged", () => {
  const drawn = Object.entries(FIELD_SPECS)
    .filter(([type, spec]) => type !== "freeform" && !isFieldless(spec))
    .map(([type]) => type)
    .sort();
  assert.deepEqual(Object.keys(SECTION_EDITORS).sort(), drawn);
  for (const [type, expected] of Object.entries(EXPECTED_WIDGETS)) {
    assert.deepEqual(widgetPaths(SECTION_EDITORS[type]({ props: {}, onChange: noop })), expected, type);
  }
  // The paragraph fields of the replaced editors are still paragraphs.
  for (const path of ["sections.about-doctor.body", "sections.contact-details.parkingBody", "sections.prose.body"]) {
    const type = path.split(".")[1];
    assert.equal(widgetAt(SECTION_EDITORS[type]({ props: {}, onChange: noop }), path)?.props.multiline, true, path);
  }
});

test("SectionPropsEditor draws a spec'd type with its spec and leaves a type without one to the generic form", () => {
  const prose = html(createElement(SectionPropsEditor, { type: "prose", props: {}, onChange: noop }));
  assert.ok(prose.includes('class="field-group spec-editor"') && prose.includes(">Κείμενο<"), prose);
  const unknown = html(createElement(SectionPropsEditor, { type: "no-such-section", props: {}, onChange: noop }));
  assert.ok(!unknown.includes("spec-editor"), unknown);
});

test("the variant chooser is ChoiceField's one radiogroup dressed as cards; ChoiceField alone keeps its plain markup", () => {
  const options = [
    { value: "split", label: "Δίπλα", schematic: [[0, 0, 50, 100, "image"]] as const },
    { value: "stacked", label: "Στοίβα", schematic: [[0, 0, 100, 50, "image"]] as const },
  ];
  const cards = html(createElement(VariantField, { path: "x.layout", value: "stacked", options, onChange: noop }));
  assert.equal([...cards.matchAll(/role="radiogroup"/g)].length, 1);
  assert.match(
    cards,
    /<\/style><div class="field variant-field" role="radiogroup" aria-labelledby="([^"]+)-label"><span id="\1-label" class="field-label">x\.layout<\/span><div class="variant-options">/,
  );
  assert.equal([...cards.matchAll(/<label class="variant-option"><input type="radio" name="[^"]+"(?: checked="")? value="\w+"\/><svg/g)].length, 2);
  assert.equal([...cards.matchAll(/checked=""/g)].length, 1);
  assert.match(cards, /checked="" value="stacked"/);

  const plain = html(createElement(ChoiceField, { path: "x.tone", value: "a", options: [{ value: "a", label: "Α" }, { value: "b", label: "Β" }], onChange: noop }));
  assert.match(plain, /^<div class="field" role="radiogroup" aria-labelledby="([^"]+)-label"><span id="\1-label" class="field-label">x\.tone<\/span><label class="field-toggle"><input type="radio"/);
  assert.ok(!plain.includes("<svg") && !plain.includes("variant-options") && !plain.includes("<style"), plain);
});

test("a media field with `frame` writes «Ελεύθερη» as \"free\", «Με πλαίσιο» by deleting the key, and clearing the image deletes both in one write; a field without `frame` draws no control", () => {
  const fields: FieldSpec[] = [
    { name: "portrait", kind: "media", frame: "photo" },
    { name: "cover", kind: "media" },
  ];
  const written: Array<Record<string, unknown>> = [];
  const draw = (value: Record<string, unknown>) => {
    const nodes = FieldsEditor({ fields, value, onChange: (next) => written.push(next), pathPrefix: "sections.demo" });
    return { portrait: widgetAt(nodes, "sections.demo.portrait")!.props, cover: widgetAt(nodes, "sections.demo.cover")!.props };
  };
  const frameOf = (props: Record<string, unknown>) => props.frame as { noun: string; value: unknown; onChange: (next: "free" | "plain" | null) => void };

  const framed = draw({ portrait: "content/media/a.png", cover: "content/media/b.png", other: 1 });
  assert.equal(framed.cover.frame, undefined, "a field without `frame` draws no control");
  assert.equal(frameOf(framed.portrait).noun, "photo");
  assert.equal(frameOf(framed.portrait).value, undefined);

  frameOf(framed.portrait).onChange("free");
  assert.deepEqual(written.pop(), { portrait: "content/media/a.png", cover: "content/media/b.png", other: 1, portraitFrame: "free" });
  frameOf(framed.portrait).onChange("plain");
  assert.deepEqual(written.pop(), { portrait: "content/media/a.png", cover: "content/media/b.png", other: 1, portraitFrame: "plain" }, "«Χωρίς φόντο» writes \"plain\"");

  const free = draw({ portrait: "content/media/a.png", portraitFrame: "free", other: 1 });
  assert.equal(frameOf(free.portrait).value, "free");
  frameOf(free.portrait).onChange(null);
  assert.deepEqual(written.pop(), { portrait: "content/media/a.png", other: 1 }, "«Με πλαίσιο» deletes the key, it never writes \"framed\"");

  (free.portrait.onChange as (next: string | null) => void)("content/media/c.png");
  assert.deepEqual(written.pop(), { portrait: "content/media/c.png", portraitFrame: "free", other: 1 }, "picking another image keeps the choice");
  for (const cleared of [null, ""]) {
    (free.portrait.onChange as (next: string | null) => void)(cleared);
    assert.deepEqual(written.pop(), { portrait: cleared, other: 1 }, `clearing (${JSON.stringify(cleared)}) deletes the image's frame key in the same write`);
  }
  // A media field without `frame` keeps any stored sibling key it does not own.
  (framed.cover.onChange as (next: string | null) => void)(null);
  assert.deepEqual(written.pop(), { portrait: "content/media/a.png", cover: null, other: 1 });
  assert.equal(written.length, 0, "one write per action");
});

test("RS-ANIM-08: an `animation` field draws the entrance control, writes the animation into the bag and deletes the key when it is emptied", () => {
  const fields: FieldSpec[] = [{ name: "portraitAnimation", kind: "animation" }];
  const written: Array<Record<string, unknown>> = [];
  const draw = (value: Record<string, unknown>) => {
    const nodes = FieldsEditor({ fields, value, onChange: (next) => written.push(next), pathPrefix: "sections.demo" });
    const widget = widgetAt(nodes, "sections.demo.portraitAnimation");
    assert.equal(widget?.type, AnimationField, "the animation field is drawn");
    return widget!.props as { value: unknown; onChange: (next: unknown) => void };
  };
  const entrance = { enter: { effect: ENTER_EFFECTS[2], trigger: "load" } };
  const empty = draw({ kicker: "k" });
  assert.equal(empty.value, undefined, "nothing stored");
  empty.onChange(entrance);
  assert.deepEqual(written.pop(), { kicker: "k", portraitAnimation: entrance }, "writes the key and keeps the rest of the bag");
  const stored = draw({ kicker: "k", portraitAnimation: entrance });
  assert.deepEqual(stored.value, entrance, "is handed what is stored");
  stored.onChange(null);
  assert.deepEqual(written.pop(), { kicker: "k" }, "an emptied animation deletes the key");
  assert.equal(written.length, 0, "one write per action");
});

test("the first screen's photo draws the video lines on «Χρώμα και φωτογραφία» only, and a cleared photo takes its video with it (RS-UI-HERO-VIDEO)", () => {
  const portrait = FIELD_SPECS["doctor-hero"].fields.find((field) => field.name === "portrait");
  assert.ok(portrait?.kind === "media");
  const stored = { portrait: "content/media/doctor/portrait.png", portraitFrame: "free", portraitVideo: ["content/media/video/a.webm"] };
  const drawn = (variant: string) =>
    html(createElement(FieldsEditor, { fields: [portrait], value: stored, onChange: () => undefined, pathPrefix: "sections.doctor-hero", variant }));
  assert.match(drawn("color-photo"), /Βίντεο \(προαιρετικό\)[\s\S]*a\.webm/);
  for (const variant of ["split", "centered", "photo"]) assert.doesNotMatch(drawn(variant), /Βίντεο \(προαιρετικό\)/, variant);
  assert.deepEqual(writeMedia(stored, portrait, null), { portrait: null });
  assert.deepEqual(writeMedia(stored, portrait, "content/media/doctor/other.png"), { ...stored, portrait: "content/media/doctor/other.png" });
});

test("the free hero portrait asks for a wider photo only while «Μεγάλο» and «Ελεύθερη» are both chosen", () => {
  const fields: FieldSpec[] = [{ name: "portrait", kind: "media", frame: "photo" }];
  const noteOf = (pathPrefix: string, value: Record<string, unknown>) => {
    const nodes = FieldsEditor({ fields, value: { portrait: "content/media/a.png", ...value }, onChange: noop, pathPrefix });
    return (widgetAt(nodes, `${pathPrefix}.portrait`)!.props.frame as { note?: string }).note;
  };
  const hero = "sections.doctor-hero";
  assert.match(noteOf(hero, { portraitSize: "large", portraitFrame: "free" }) ?? "", /1024 px/);
  assert.equal(noteOf(hero, { portraitSize: "large" }), undefined);
  assert.equal(noteOf(hero, { portraitFrame: "free" }), undefined);
  assert.equal(noteOf(hero, { portraitSize: "large", portraitFrame: "plain" }), undefined, "«Χωρίς φόντο» keeps the framed box, so no wider photo is needed");
  assert.equal(noteOf("sections.about-doctor", { portraitSize: "large", portraitFrame: "free" }), undefined);
});

test("the picker's actions — the multi-picker's «Προσθήκη N εικόνων» — come after the tiles, never above them", () => {
  const items = ["a", "b", "c"].map((name) => ({ path: `content/media/${name}.jpg`, thumbUrl: `/media/${name}.jpg`, staged: false }));
  const picker = (actions?: ReactNode) =>
    html(createElement(MediaPicker, { id: "p", items, actions, isPicked: () => false, onTile: noop, onClose: noop }));
  const multi = picker(createElement("button", { type: "button" }, "Προσθήκη 2 εικόνων"));
  const add = multi.indexOf("Προσθήκη 2 εικόνων");
  assert.ok(add > multi.lastIndexOf('class="media-pick"'), "after the last tile, where the choosing ends and next in the tab order");
  assert.ok(multi.indexOf("Κλείσιμο") < multi.indexOf('class="media-pick"'), "closing stays by the search box");
  const single = picker();
  assert.equal(single, multi.replace(/<button type="button">Προσθήκη 2 εικόνων<\/button>/, ""), "the single picker is the same without them");
});

test("RS-VIDEO-THUMB: only a video row's YouTube address carries «Εικόνα από το YouTube», aimed at the row's card image", () => {
  const videos = FIELD_SPECS["video-list"]?.fields.find((field) => field.name === "videos");
  assert.ok(videos && videos.kind === "list");
  const row = { url: "https://youtu.be/aqz-KE-bpKQ", poster: null };
  const tree = FieldsEditor({ fields: videos.fields, value: row, onChange: noop, pathPrefix: "sections.video-list.videos" });
  const buttons = elements(tree, (element) => element.type === YoutubeThumbButton);
  assert.equal(buttons.length, 1, "one button, for the address field only");
  assert.deepEqual([buttons[0].props.url, buttons[0].props.posterField, buttons[0].props.bag], [row.url, "poster", row]);
  const others = [...Object.values(FIELD_SPECS)].flatMap((spec) => (spec?.fields ?? []).filter((field) => field.kind === "text" && !field.localized && field.youtubeThumb));
  assert.equal(others.length, 0, "no other top-level field asks for it");
});

test("AUD-09-e-001: the fields of subgroup «details» are drawn together in one closed «Λεπτομέρειες» fold, in the place of the first", () => {
  const fields: FieldSpec[] = [
    { name: "first", kind: "toggle", label: "Πρώτο", description: "Πρώτο πεδίο.", default: false },
    { name: "fine", kind: "toggle", label: "Λεπτό", description: "Λεπτό πεδίο.", default: false, subgroup: "details" },
    { name: "finer", kind: "toggle", label: "Λεπτότερο", description: "Λεπτότερο πεδίο.", default: false, subgroup: "details" },
    { name: "last", kind: "toggle", label: "Τελευταίο", description: "Τελευταίο πεδίο.", default: false },
  ];
  const drawn = html(createElement(FieldsEditor, { fields, value: {}, onChange: noop, pathPrefix: "sections.demo" }));
  assert.equal(drawn.match(/<details/g)?.length, 1, "one fold for both fields");
  assert.match(drawn, /<details class="admin-details"><summary>Λεπτομέρειες<\/summary>/);
  assert.doesNotMatch(drawn, /<details[^>]*open/, "closed");
  const fold = drawn.slice(drawn.indexOf("<details"), drawn.indexOf("</details>"));
  assert.ok(fold.includes('data-field-path="fine"') && fold.includes('data-field-path="finer"'), "both fields inside");
  assert.ok(!fold.includes('data-field-path="first"') && !fold.includes('data-field-path="last"'), "the others stay outside");
});
