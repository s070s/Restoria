import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { EditorContextValue } from "@/app/admin/editor-context";
import { StyleEditor } from "@/app/admin/style-editor";
import TabForms from "@/app/admin/tab-forms";
import { SubgroupLevelProvider, SubgroupTitle } from "@/app/admin/ui-kit/subgroup-title";
import type { Content } from "@/lib/schema";
import { DOCTOR_EXAMPLE, editorHtml, loadContent } from "@/lib/test-fixtures/spec-harness";

const DOCTOR = loadContent(DOCTOR_EXAMPLE);
const CONTEXT: Partial<EditorContextValue> = {
  host: { mode: "local", base: "/restoria/sites/a", readOnly: false, siteName: "Ιατρείο Α" },
  readOnly: false,
  setContent: () => undefined,
  commit: () => undefined,
  announce: () => undefined,
  dialogs: { confirm: async () => false, prompt: async () => null, typeToConfirm: async () => false } as unknown as EditorContextValue["dialogs"],
};

/** UXF2-B4-L: a form's group title is an h3 in the inspector and an h4 inside a settings card (whose title is an h3). */

const inCard = (node: ReactNode) => createElement(SubgroupLevelProvider, { level: "h4" }, node);
const title = (props: Record<string, unknown> = {}) => createElement(SubgroupTitle, props, "Ωράριο");

test("outside a settings card a group title is an h3", () => {
  assert.equal(renderToStaticMarkup(title()), '<h3 class="field-subgroup-title">Ωράριο</h3>');
});

test("inside a settings card a group title is an h4", () => {
  const html = renderToStaticMarkup(inCard(title()));
  assert.equal(html, '<h4 class="field-subgroup-title">Ωράριο</h4>');
});

test("a nested title is one level below, and never deeper than h6", () => {
  const inInspector = renderToStaticMarkup(title({ nested: true }));
  const inCardHtml = renderToStaticMarkup(inCard(title({ nested: true })));
  const deepest = renderToStaticMarkup(createElement(SubgroupLevelProvider, { level: "h6" }, title({ nested: true })));
  assert.match(inInspector, /^<h4 /);
  assert.match(inCardHtml, /^<h5 /);
  assert.match(deepest, /^<h6 /);
});

/** The text of every heading of `html` at its level: `h5 Κίνηση`. */
const headings = (html: string) => [...html.matchAll(/<(h[1-6])[^>]*>([^<]*)</g)].map((match) => `${match[1]} ${match[2]}`);

test("in a card, a group drawn inside another group is one level below it, never beside it (review R2, R3)", () => {
  const kit = { name: "Δική μου", theme: DOCTOR.theme };
  const stored = new Map([["restoria-admin-style-kits", JSON.stringify([kit])]]);
  Object.assign(globalThis, { window: { localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: () => undefined } } });
  try {
    const style = headings(editorHtml(inCard(createElement(StyleEditor, { value: DOCTOR.theme, onChange: () => undefined })), CONTEXT));
    assert.ok(style.includes("h4 Έτοιμες εμφανίσεις") && style.includes("h5 Αποθηκευμένες εμφανίσεις"), style.join(" | "));
    assert.ok(style.includes("h4 Κίνηση") && style.includes("h5 Κίνηση ανά είδος στοιχείου"), style.join(" | "));
    // Both folds start closed (AUD-09-e-001): no `open` on a details element.
    const styleHtml = editorHtml(inCard(createElement(StyleEditor, { value: DOCTOR.theme, onChange: () => undefined })), CONTEXT);
    assert.match(styleHtml, /<details class="admin-details"><summary><h5 class="field-subgroup-title">Κίνηση ανά είδος στοιχείου<\/h5>/);
    assert.doesNotMatch(styleHtml, /<details[^>]*open/);
  } finally {
    Reflect.deleteProperty(globalThis, "window");
  }

  const dropdown = { id: "topic", type: "dropdown", label: { el: "Θέμα", en: "" }, required: false, options: [{ id: "a", label: { el: "Α", en: "" } }] };
  const withDropdown = { ...DOCTOR, forms: [{ ...DOCTOR.forms[0], fields: [...DOCTOR.forms[0].fields, dropdown] }] } as Content;
  const forms = headings(editorHtml(inCard(createElement(TabForms, { content: withDropdown })), CONTEXT));
  for (const expected of ["h4 Ρυθμίσεις φόρμας", "h5 Πεδία φόρμας", "h6 Επιλογές αναπτυσσόμενης λίστας"]) assert.ok(forms.includes(expected), `${expected}: ${forms.join(" | ")}`);
});

test("a level the caller fixes wins, and other attributes pass through", () => {
  const html = renderToStaticMarkup(inCard(title({ level: "h3", id: "x", tabIndex: -1 })));
  assert.equal(html, '<h3 class="field-subgroup-title" id="x" tabindex="-1">Ωράριο</h3>');
});
