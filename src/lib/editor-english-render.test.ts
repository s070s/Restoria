import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ComponentsPicker } from "@/app/admin/components-picker";
import { EditorContext, type EditorContextValue } from "@/app/admin/editor-context";
import EditorShell from "@/app/admin/editor-shell";
import { hostUrls, type EditorHost } from "@/app/admin/host";
import { LocaleProvider } from "@/app/admin/locale-context";
import SectionCatalogue from "@/app/admin/panels/section-catalogue";
import { PartsPalette } from "@/app/admin/parts-palette";
import { SpecEditor } from "@/app/admin/spec-editor";
import TabStyle from "@/app/admin/tab-style";
import VariationDialog from "@/app/admin/variation-dialog";
import { defaultPropsFor } from "@/lib/field-spec-helpers";
import { FIELD_SPECS } from "@/lib/field-specs";
import { pickerCatalog } from "@/lib/picker-search";
import { parseContent, type Content } from "@/lib/schema";
import { SECTION_CATEGORIES, SECTION_TYPES } from "@/lib/section-types";
import { setUiLanguage } from "@/lib/ui-text";
import { editorHtml } from "./test-fixtures/spec-harness";
import { siteSheetHtml } from "./test-fixtures/site-sheet";

/**
 * The English interface audit (RS-EDITOR-EN): the editor's own words — section and category names, variant names,
 * dialog titles, tiles, style kits — must come out in English when the interface is English. `ui-text-scan.mjs`
 * proves each Greek literal has an entry; it cannot prove the entry is *used* where the word is shown (a registry
 * label drawn without `ui()` kept the section picker Greek). This renders the editor's surfaces in English and fails
 * on any Greek that is not the Doctor's site content.
 */

afterEach(async () => {
  await setUiLanguage("el");
});

const DOCTOR: Content = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
const HOST: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: "Site" };
const CONTEXT = { readOnly: false, setContent: () => undefined, host: HOST, announce: () => undefined, library: null } as unknown as EditorContextValue;
const GREEK = /[Ͱ-Ͽἀ-῿]/;

/** Every string of a JSON value: the site content a surface may show as a field's value. */
function stringsOf(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value === "string") found.add(value);
  else if (Array.isArray(value)) value.forEach((item) => stringsOf(item, found));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => stringsOf(item, found));
  return found;
}

/** The Greek text runs of rendered markup (styles and scripts left out; attribute values are not text runs). */
function greekRuns(html: string): string[] {
  const text = html.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<script[\s\S]*?<\/script>/g, " ");
  const runs = [...text.matchAll(/[^<>"=]*[Ͱ-Ͽἀ-῿][^<>"=]*/g)].map((match) => match[0].trim());
  return [...new Set(runs)];
}

const decode = (text: string) => text.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"');

/** A language tab's text («ΕΛ», «ΕΛ — Greek (Title)») and an `ΕΛ` marker are the tab's own letters, never a name. */
const LANGUAGE_TAB = /^(ΕΛ|Page actions: )/;

/** Greek left in `html` that is neither the tab letters nor one of `content`'s own strings (the Doctor's texts). */
function leftovers(html: string, content: ReadonlySet<string> = new Set()): string[] {
  return greekRuns(html)
    .map(decode)
    .filter((run) => !LANGUAGE_TAB.test(run))
    .filter((run) => ![...content].some((own) => own.includes(run) || run.includes(own)));
}

const inEditor = (element: ReactElement) => createElement(LocaleProvider, null, createElement(EditorContext.Provider, { value: CONTEXT }, element));

test("the section picker, its groups, section names, variant names and preview card are English", async () => {
  await setUiLanguage("en");
  // In the editor's context: the preview card draws the section in a frame of the editor's own.
  const html = renderToStaticMarkup(inEditor(createElement(SectionCatalogue, { content: DOCTOR, at: 0, pageSlug: "home", onInsert: () => undefined, onClose: () => undefined })));
  assert.deepEqual(leftovers(html), []);
  for (const heading of ["From scratch", "Main image", "Presentation"]) assert.ok(html.includes(`>${heading}<`), heading);
  for (const name of ["Composition", "Free layout", "Intro video", "With portrait", "Centered", "Full photo", "Text only"]) assert.ok(html.includes(name), name);
});

test("the picker's data is English: every category, every section type and every variant of every vertical", async () => {
  await setUiLanguage("en");
  for (const calcom of [false, true]) {
    const content = { vertical: DOCTOR.vertical, blocks: DOCTOR.blocks, integrations: { ...DOCTOR.integrations, calcom: calcom ? { username: "u", eventType: "e" } : DOCTOR.integrations.calcom } };
    const groups = pickerCatalog(content);
    const strings = groups.flatMap((group) => [group.label, ...group.items.flatMap((item) => [item.title, item.detail ?? "", item.description ?? ""])]);
    assert.deepEqual(strings.filter((text) => GREEK.test(text)), []);
  }
  assert.ok(SECTION_CATEGORIES.length > 0 && SECTION_TYPES.length > 0);
});

test("the editor frame, the tiles, the style kits, the variation and component pickers are English", async () => {
  await setUiLanguage("en");
  const content = stringsOf(DOCTOR);
  const shell = renderToStaticMarkup(
    createElement(EditorShell, { initial: { base: DOCTOR, revision: 4, siteId: "s" }, title: "Title", media: [], host: HOST, urls: hostUrls(HOST) }),
  );
  assert.deepEqual(leftovers(shell, content), [], "the editor frame");
  const surfaces: Record<string, ReactElement> = {
    "the part tiles": createElement(PartsPalette, { hasChoice: () => true, onAdd: () => undefined, onMissing: () => undefined, armed: null, onArm: () => undefined }),
    "the style kits": inEditor(createElement(TabStyle, { content: DOCTOR })),
    "the variation dialog": createElement(VariationDialog, { content: DOCTOR, onApply: () => undefined, onClose: () => undefined }),
    "the components picker": inEditor(createElement(ComponentsPicker, { content: DOCTOR, at: 0, pageSlug: "home", query: "", category: null, onCategoryChange: () => undefined, chosenKey: null, onChoose: () => undefined, onInsert: () => undefined, onClose: () => undefined })),
  };
  for (const [name, element] of Object.entries(surfaces)) assert.deepEqual(leftovers(renderToStaticMarkup(element)), [], name);
  const site = siteSheetHtml(DOCTOR);
  assert.deepEqual(leftovers(site, content), [], "the site settings");
});

// A help may quote the Greek default title the Greek page shows, written as “(“…” on the Greek page)” (UXF3-C5-B), and the
// Golden Guide link text. Only those parts are let through: any other Greek in the same text is still a leftover.
const GREEK_ON_PURPOSE = /Χρυσός Οδηγός|\(“[^”]*”(?: and “[^”]*”)? on the Greek page\)/g;

test("every section's settings (both tabs, every variant) are English apart from the site's own texts", async () => {
  await setUiLanguage("en");
  for (const [type, spec] of Object.entries(FIELD_SPECS)) {
    const own = stringsOf(defaultPropsFor(spec));
    for (const option of spec.variant?.options ?? [{ value: undefined }]) {
      const props = defaultPropsFor(spec, option.value);
      stringsOf(props, own);
      for (const pane of ["content", "look"] as const) {
        const html = editorHtml(SpecEditor({ spec, props, onChange: () => undefined, pane }));
        assert.deepEqual(leftovers(html, own).filter((run) => GREEK.test(run.replace(GREEK_ON_PURPOSE, ""))), [], `${type} ${option.value ?? ""} ${pane}`);
      }
    }
  }
});
