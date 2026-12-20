import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ReactNode } from "react";
import type { EditorContextValue } from "@/app/admin/editor-context";
import { addButtonName, localeTabFieldName, localizedInputName, reconcileRowKeys } from "@/app/admin/field-kit";
import { FIRST_WITHOUT_ALT } from "@/app/admin/field-kit-lists";
import { KIT_NAME_PROMPT, newTextStyle, rowControlName, StyleEditor, TEXT_STYLE_SIZE_NOTE } from "@/app/admin/style-editor";
import TabForms from "@/app/admin/tab-forms";
import { ADMIN_STYLES } from "@/app/admin/admin-styles";
import type { Content } from "./schema";
import { livePanels } from "./test-fixtures/live-panels";
import { siteSheetHtml } from "./test-fixtures/site-sheet";
import { DOCTOR_EXAMPLE, editorHtml, loadContent, parseMarkup, sourceText, type MarkupNode } from "./test-fixtures/spec-harness";

/**
 * Accessible names across the editor's panels (plan 34, DESIGN §6 #13, package E2): every button, input,
 * select and textarea of a server-rendered panel has a name, and no two controls share a name inside the same
 * named group (the «+ Προσθήκη» ×8 and ΕΛ/EN ×17 of p33-38). A list's rows repeat the same fields — two
 * services each have «Όνομα υπηρεσίας» — so there the row's own group (`role="group"`, named after the row,
 * which a screen reader announces on entering it) is what tells them apart. Interaction needs a browser (the E2E).
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

/** The editor context a panel needs to render; every command is a no-op (nothing runs in a static render). */
const CONTEXT = {
  host: { mode: "local", base: "/restoria/sites/a", readOnly: false, siteName: "Ιατρείο Α" },
  readOnly: false,
  setContent: () => undefined,
  select: () => undefined,
  announce: () => undefined,
  commit: () => undefined,
  dialogs: { confirm: async () => false, prompt: async () => null, typeToConfirm: async () => false },
  sectionCommand: () => undefined,
  openInsert: () => undefined,
  unassignedCommand: () => undefined,
  openSiteGroup: () => undefined,
} as unknown as EditorContextValue;

const render = (node: ReactNode): MarkupNode => parseMarkup(editorHtml(node, CONTEXT));

function walk(node: MarkupNode): MarkupNode[] {
  return node.children.flatMap((child) => [child, ...walk(child)]);
}

/** An element's text without the parts hidden from assistive technology. */
function visibleText(node: MarkupNode): string {
  let text = node.text;
  for (const hidden of walk(node).filter((n) => n.attrs["aria-hidden"] === "true")) text = text.replace(hidden.text, " ");
  return text.replace(/\s+/g, " ").trim();
}

const CONTROLS = new Set(["button", "input", "select", "textarea"]);

/** The panel's elements by `id`, and its `<label for>`s by the id they name. */
interface Lookup {
  byId: Map<string, MarkupNode>;
  labelFor: Map<string, MarkupNode>;
}

/** The accessible name (the parts of accname that the editor uses). */
function accessibleName(node: MarkupNode, lookup: Lookup): string {
  const labelledBy = node.attrs["aria-labelledby"];
  if (labelledBy) return labelledBy.split(" ").map((id) => visibleText(lookup.byId.get(id) ?? node)).join(" ").trim();
  if (node.attrs["aria-label"]) return node.attrs["aria-label"].trim();
  if (node.tag === "button") return visibleText(node) || (node.attrs.title ?? "");
  const label = node.attrs.id ? lookup.labelFor.get(node.attrs.id) : undefined;
  if (label) return visibleText(label);
  for (let at = node.parent; at; at = at.parent) if (at.tag === "label") return visibleText(at);
  return node.attrs.title ?? "";
}

/** The names of the named groups around `node`, outermost first (a list, its row, a radiogroup, a fieldset with a legend). */
function groupName(node: MarkupNode, lookup: Lookup): string {
  const names: string[] = [];
  for (let at = node.parent; at; at = at.parent) {
    const role = at.attrs.role;
    if ((role === "group" || role === "radiogroup") && (at.attrs["aria-labelledby"] || at.attrs["aria-label"])) {
      names.unshift(accessibleName(at, lookup));
    }
    const legend = at.tag === "fieldset" ? at.children.find((child) => child.tag === "legend") : undefined;
    if (legend) names.unshift(visibleText(legend));
  }
  return names.join(" › ");
}

interface Named {
  tag: string;
  name: string;
  context: string;
}

function namedControls(root: MarkupNode): Named[] {
  const nodes = walk(root);
  const lookup: Lookup = {
    byId: new Map(nodes.filter((n) => n.attrs.id).map((n) => [n.attrs.id, n] as const)),
    labelFor: new Map(nodes.filter((n) => n.tag === "label" && n.attrs.for).map((n) => [n.attrs.for, n] as const)),
  };
  return nodes
    .filter((n) => CONTROLS.has(n.tag) && n.attrs.type !== "hidden" && !hiddenInMarkup(n))
    .map((n) => ({ tag: n.tag, name: accessibleName(n, lookup), context: groupName(n, lookup) }));
}

/** Inside a `hidden` element or an `aria-hidden` one: not in the accessibility tree. */
function hiddenInMarkup(node: MarkupNode): boolean {
  for (let at: MarkupNode | null = node; at; at = at.parent) if ("hidden" in at.attrs || at.attrs["aria-hidden"] === "true") return true;
  return false;
}

const repeated = (names: string[]) => [...new Set(names.filter((name, index) => names.indexOf(name) !== index))];

function assertNamesUnique(surface: string, root: MarkupNode, minimum: number) {
  const named = namedControls(root);
  assert.ok(named.length >= minimum, `${surface}: ${named.length} controls rendered`);
  for (const control of named) assert.ok(control.name.length > 0, `${surface}: a <${control.tag}> without a name (in «${control.context}»)`);
  assert.deepEqual(repeated(named.map((control) => `${control.context} › ${control.name}`)), [], `${surface}: controls that share a name inside one group`);
  // The p33-38 cases by name: no bare «+ Προσθήκη», no bare ΕΛ/EN.
  for (const control of named) assert.ok(!/^(\+ Προσθήκη|ΕΛ|EN)$/.test(control.name), `${surface}: «${control.name}» names nothing`);
}

const pagesTab = (content: Content, slug: string, selectedIndex: number): ReactNode => livePanels({ content, slug, selectedIndex });

test("the Ιστότοπος tab: every control is named, no two buttons alike, no two fields alike within a group", () => {
  // The site groups' cards of «Ρυθμίσεις ιστότοπου» (the sheet's other cards are the Στυλ, Πολυμέσα, Φόρμες and «Κοινές ενότητες» tabs').
  const cards = walk(parseMarkup(siteSheetHtml(DOCTOR, { advanced: true }))).filter((node) => node.attrs["data-site-group"] !== undefined);
  assert.equal(cards.length, 9, "every site group has its card");
  for (const card of cards) assertNamesUnique(`Ιστότοπος › ${card.attrs["data-site-group"]}`, card, 1);
  // Across the nine cards too, as the old single tab was checked: no two controls share a group and a name (the two
  // «Να εμφανίζεται» switches end their names with their card's name, UXF2-B4-I review).
  const all = cards.flatMap((card) => namedControls(card));
  assert.ok(all.length >= 60, "the site settings render their controls");
  assert.deepEqual(repeated(all.map((control) => `${control.context} › ${control.name}`)), [], "Ιστότοπος: controls that share a name across the cards");
});

test("UXF2-B4-I review: the two «Να εμφανίζεται» switches are told apart by their card's name, after the shown words", () => {
  const cards = walk(parseMarkup(siteSheetHtml(DOCTOR, { advanced: true }))).filter((node) => node.attrs["data-site-group"] !== undefined);
  const names = cards.flatMap((card) => namedControls(card)).map((control) => control.name).filter((name) => name.startsWith("Να εμφανίζεται"));
  assert.deepEqual(names.sort(), ["Να εμφανίζεται, Ανακοίνωση", "Να εμφανίζεται, Μπάρα κινητού"]);
});

test("the Σελίδες tab — the outline and every selected section's settings of every page", () => {
  for (const page of DOCTOR.pages) {
    assertNamesUnique(`Σελίδες /${page.slug}`, render(pagesTab(DOCTOR, page.slug, -1)), 3);
    page.sections.forEach((section, index) => {
      const type = "type" in section ? section.type : section.$ref;
      assertNamesUnique(`Σελίδες /${page.slug} #${index + 1} ${type}`, render(pagesTab(DOCTOR, page.slug, index)), 3);
    });
  }
});

test("the Στυλ tab: each colour, font and text style row names its controls after the row", () => {
  const pair = { light: "#ffffff", dark: "#111111" };
  const theme: Content["theme"] = {
    ...DOCTOR.theme,
    tokens: { "--background": pair, "--foreground": pair, "--primary": pair },
    fonts: { heading: { family: "Inter", source: "google", url: null, fallback: "sans-serif", weights: [] }, body: { family: "Lora", source: "custom", url: "content/media/fonts/a.woff2", fallback: "serif", weights: [] } },
    textStyles: { heading1: newTextStyle(["heading"]), body: { ...newTextStyle(["body"]), colorToken: "--foreground" } },
  };
  const editor = createElement(StyleEditor, { value: theme, onChange: () => undefined });
  assertNamesUnique("Στυλ", render(editor), 20);
  // The «Μέγεθος» boxes only reach text with no size of its own (theme.ts `@layer base`): the panel says so.
  // The text styles sit in a closed fold, its summary the group title (AUD-09-e-001).
  assert.ok(editorHtml(editor, CONTEXT).includes(`<details class="admin-details"><summary><h3 class="field-subgroup-title">Στυλ κειμένου</h3></summary><div class="field-group"><p class="field-desc">${TEXT_STYLE_SIZE_NOTE}</p>`));
  assert.equal(rowControlName("Μέγεθος (κινητό)", "body"), "Μέγεθος (κινητό): body");
});

test("the Φόρμες tab: two dropdown fields with the same options still read apart", () => {
  const field = (id: string) => ({
    id,
    type: "dropdown" as const,
    label: { el: `Επιλογή ${id}`, en: "" },
    placeholder: null,
    required: false,
    options: [{ id: "a", label: { el: "Α", en: "" } }],
  });
  const content: Content = { ...DOCTOR, forms: [{ ...DOCTOR.forms[0], fields: [...DOCTOR.forms[0].fields, field("one"), field("two")] }] };
  assertNamesUnique("Φόρμες", render(createElement(TabForms, { content })), 20);
});

test("list and locale-tab names: «Προσθήκη: {list}», and ΕΛ/EN keep the visible text first, then the field", () => {
  assert.equal(addButtonName("Γλώσσες"), "Προσθήκη: Γλώσσες");
  assert.equal(localeTabFieldName("el", false, "Τίτλος"), "ΕΛ — Ελληνικά (Τίτλος)");
  assert.equal(localeTabFieldName("en", true, "Τίτλος"), "EN — Αγγλικά — κενό (Τίτλος)");
});

test("a bilingual field's text box is named with the language shown, once, after the visible label", () => {
  assert.equal(localizedInputName("Τίτλος", "el"), "Τίτλος (Ελληνικά)");
  assert.equal(localizedInputName("Τίτλος", "en"), "Τίτλος (Αγγλικά)");
  assert.equal(localizedInputName("Τίτλος (Ελληνικά)", "en"), "Τίτλος (Αγγλικά)");
});

test("plain list rows keep their keys: cut or extended to the list, never reused for another row", () => {
  assert.deepEqual(reconcileRowKeys([], 2), ["fill-0", "fill-1"]);
  assert.deepEqual(reconcileRowKeys(["row-3", "row-1", "row-2"], 2), ["row-3", "row-1"]);
  assert.deepEqual(reconcileRowKeys(["row-1"], 3), ["row-1", "fill-1", "fill-2"]);
  // An undone removal of the first row: the kept fill keys are not handed out again.
  assert.deepEqual(reconcileRowKeys(["fill-1", "fill-2"], 3), ["fill-1", "fill-2", "fill-3"]);
  assert.deepEqual(reconcileRowKeys(["fill-1"], 2), ["fill-1", "fill-2"]);
});

test("a new text style has no colour token (it kept the colour of the page background, invisible)", () => {
  const style = newTextStyle(["heading", "body"]);
  assert.equal("colorToken" in style, false);
  assert.equal(style.fontRef, "heading");
  assert.equal(newTextStyle([]).fontRef, "");
});

test("the style kit's name is asked through the editor's dialog, never window.prompt", () => {
  const source = sourceText("src/app/admin/style-editor.tsx");
  assert.doesNotMatch(source, /window\.prompt/);
  assert.match(source, /dialogs\.prompt\(KIT_NAME_PROMPT\)/);
  assert.ok(KIT_NAME_PROMPT.message.endsWith("."), "the dialog's sentence is a full sentence");
});

test("the forms builder drags by its grip with pointer events, never a draggable row", () => {
  const source = sourceText("src/app/admin/forms-builder.tsx");
  assert.doesNotMatch(source, /\bdraggable\b|onDragStart|onDrop=/);
  // A read-only site has no grip to drag either.
  assert.match(source, /usePointerReorder\(\{ listRef, onMove: move, disabled: readOnly \}\)/);
  assert.match(source, /className="form-field-grip" aria-hidden="true"[^>]*\{\.\.\.reorder\.handleProps\(index\)\}/);
});

test("form field and option rows are keyed by row, not by the id typed into them", () => {
  const source = sourceText("src/app/admin/forms-builder.tsx");
  assert.doesNotMatch(source, /key=\{(field|opt|f)\.id \|\|/);
  const html = editorHtml(createElement(TabForms, { content: DOCTOR }), CONTEXT);
  const rowKeys = [...html.matchAll(/data-row-key="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(rowKeys.length, DOCTOR.forms[0].fields.length);
  for (const field of DOCTOR.forms[0].fields) assert.ok(!rowKeys.includes(field.id), `row of «${field.id}» keyed by its id`);
});

test("on a read-only site the form-field grip offers no drag (no grab cursor)", () => {
  const writable = editorHtml(createElement(TabForms, { content: DOCTOR }), CONTEXT);
  const readOnly = editorHtml(createElement(TabForms, { content: DOCTOR }), { ...CONTEXT, readOnly: true });
  assert.match(writable, /class="form-field-grip"[^>]*cursor:grab/);
  assert.doesNotMatch(readOnly, /class="form-field-grip"[^>]*cursor:grab/);
});

test("the count of photos without a description shows only after a bulk add, with a way to the first of them", () => {
  const gallery = DOCTOR.pages.find((page) => page.slug === "gallery");
  assert.ok(gallery);
  const sections = gallery.sections.map((section) => {
    if (!("type" in section) || section.type !== "photo-gallery") return section;
    const photos = (section.props.photos as Record<string, unknown>[]).map((photo) => ({ ...photo, alt: { el: "", en: "" } }));
    return { ...section, props: { ...section.props, photos } };
  });
  const content: Content = { ...DOCTOR, pages: DOCTOR.pages.map((page) => (page === gallery ? { ...gallery, sections } : page)) };
  const html = editorHtml(pagesTab(content, "gallery", 0), CONTEXT);
  // The rows are marked one by one; the standing count line is gone (it nagged about decorative photos).
  assert.match(html, /data-missing-alt="true"/);
  assert.doesNotMatch(html, /φωτογραφίες δεν έχουν περιγραφή/);
  assert.doesNotMatch(html, new RegExp(FIRST_WITHOUT_ALT));
  // The live region is already there (empty), so the count is announced when a bulk add fills it.
  assert.match(html, /<div class="list-alt-status" role="status"><\/div>/);
  // After «Πολλές εικόνες…»: the count, a button to the first such row, and «Κλείσιμο».
  const source = sourceText("src/app/admin/field-kit-lists.tsx");
  assert.match(source, /setBulkAdded\(added\.length > 0\);/);
  assert.match(source, /const noAltSummary = bulkAdded && field\.imageText === undefined \? missingAltSummary\(noAlt\.size\) : null;/);
  assert.match(source, /setFocusRequest\(\{ key: keys\[firstNoAlt\] \?\? null, target: "title" \}\)/);
  assert.equal(FIRST_WITHOUT_ALT, "Μετάβαση στην πρώτη φωτογραφία χωρίς περιγραφή");
});

test("targets: 24 px for a mouse, 44 px for a finger", () => {
  assert.match(ADMIN_STYLES, /\n\.field-toggle \{[^}]*min-height: 24px;/);
  const coarse = ADMIN_STYLES.slice(ADMIN_STYLES.indexOf("@media (pointer: coarse) {"));
  assert.match(coarse, /\.field-toggle, \.button-ghost, \.button-primary, \.locale-tab, \.field-input \{ min-height: 44px; \}/);
});
