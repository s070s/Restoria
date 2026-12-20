import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import EditorShell from "@/app/admin/editor-shell";
import { hostUrls, type EditorHost } from "@/app/admin/host";
import { EnglishEnabledContext, LocaleProvider, TextLocaleScope, useEditorLocale } from "@/app/admin/locale-context";
import { LocalizedField, LocalizedListField } from "@/app/admin/field-kit";
import { editorMenus } from "@/app/admin/shell/editor-menus";
import { TextLanguageTabs } from "@/app/admin/shell/text-language-tabs";
import { UiLanguageSwitch } from "@/app/admin/ui-language-switch";
import { TranslationReviewMark, TranslationReviewProvider } from "@/app/admin/translation-review-mark";
import type { DraftResponse } from "@/app/admin/types";
import type { Content } from "@/lib/schema";
import { editorMenuFacts } from "@/lib/test-fixtures/editor-menu-facts";
import { editorShellSource } from "@/lib/test-fixtures/editor-shell-source";
import { siteSheetHtml } from "@/lib/test-fixtures/site-sheet";
import { DOCTOR_EXAMPLE, loadContent } from "@/lib/test-fixtures/spec-harness";
import { textLanguageShown, textLocaleFor } from "@/lib/text-language-shown";
import { translationReviewProblem } from "@/lib/translation-review";

/**
 * UXF2 V3-5: a Greek-only site (`identity.englishEnabled` off) shows no ΕΛ/EN controls for the site's texts; the stored English stays, and
 * switching English on again brings the controls back. The real components are drawn with the server renderer.
 */

const NAME_PATH = "identity.siteName.el";
const GREEK_AND_ENGLISH = { el: "Ιατρείο", en: "Office" };
const DOCTOR = loadContent(DOCTOR_EXAMPLE);

function draw(englishEnabled: boolean, element: ReactElement): string {
  return renderToStaticMarkup(createElement(LocaleProvider, null, createElement(EnglishEnabledContext, { value: englishEnabled }, element)));
}

test("V3-5: textLanguageShown follows identity.englishEnabled, and a site without the flag counts as English on", () => {
  assert.equal(textLanguageShown({ identity: { englishEnabled: true } }), true);
  assert.equal(textLanguageShown({ identity: { englishEnabled: false } }), false);
  assert.equal(textLanguageShown({ identity: {} }), true);
});

test("V3-5: textLocaleFor forces Greek while English is off and gives the pick back when it is on again", () => {
  assert.equal(textLocaleFor("en", false), "el");
  assert.equal(textLocaleFor("el", false), "el");
  assert.equal(textLocaleFor("en", true), "en");
  assert.equal(textLocaleFor("el", true), "el");
});

test("V3-5: the bar's and the toolbar's «Γλώσσα κειμένων» group is drawn only while English is on", () => {
  for (const place of ["bar", "toolbar"] as const) {
    const props = { locale: "el" as const, setLocale: () => undefined, place };
    assert.match(draw(true, createElement(TextLanguageTabs, props)), /Γλώσσα κειμένων/, place);
    assert.equal(draw(false, createElement(TextLanguageTabs, props)), "", place);
  }
});

test("RS-UI-E07-d: the site-text pair (bar and toolbar) and the editor-language pair hold exactly their two buttons in one kit-track; the word stays outside", () => {
  const withoutStyles = (html: string) => html.replace(/<style[^>]*>[^]*?<\/style>/g, "");
  for (const place of ["bar", "toolbar"] as const) {
    const html = withoutStyles(draw(true, createElement(TextLanguageTabs, { locale: "el", setLocale: () => undefined, place })));
    assert.match(html, /role="group" aria-label="Γλώσσα κειμένων"/);
    assert.match(html, /<span class="ui-language-name editor-texts-name" aria-hidden="true">[^<]*<\/span><span class="kit-track">(<button[^>]*aria-pressed="(?:true|false)"[^>]*>.*?<\/button>){2}<\/span><\/div>$/, place);
    assert.ok(html.includes('class="locale-tab locale-tab-active"'), "the buttons keep their classes");
  }
  const language = withoutStyles(renderToStaticMarkup(createElement(UiLanguageSwitch)));
  assert.match(language, /role="group" aria-label="Γλώσσα επεξεργαστή"/);
  assert.match(language, /<span class="ui-language-name" aria-hidden="true">[^<]*<\/span><span class="kit-track">(<button[^>]*class="ui-language-button"[^>]*aria-pressed="(?:true|false)"[^>]*>.*?<\/button>|<button[^>]*aria-pressed="(?:true|false)"[^>]*class="ui-language-button"[^>]*>.*?<\/button>){2}<\/span><\/div>$/);
});

test("V3-5: a bilingual field draws no ΕΛ/EN pair on a Greek-only site, and the pair is back with English on", () => {
  const field = createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, onChange: () => undefined });
  assert.doesNotMatch(draw(false, field), /locale-tabs|locale-dot/);
  assert.match(draw(true, field), /locale-tabs/);
});

test("V3-5: a list of bilingual rows draws no pair on a Greek-only site", () => {
  const list = createElement(LocalizedListField, { path: "practice.expertise.el", value: [GREEK_AND_ENGLISH], onChange: () => undefined });
  assert.doesNotMatch(draw(false, list), /Γλώσσα πεδίου/);
  assert.match(draw(true, list), /Γλώσσα πεδίου/);
});

test("B3-25: a ΕΛ/EN tab with the empty-half dot says so in its title, in the words of its name («κενό»)", () => {
  const html = draw(true, createElement(LocalizedField, { path: NAME_PATH, value: { el: "Ιατρείο", en: "" }, onChange: () => undefined }));
  assert.match(html, /<button[^>]*title="EN — Αγγλικά — κενό"[^>]*>EN<span class="locale-dot"/);
  assert.equal(html.match(/title="[^"]*κενό"/g)?.length, 1, "the filled ΕΛ tab has no such title");
});

// ---------------------------------------------------------------------------------------------------------
// V3-5 review

const NOOP = () => undefined;

/** What `useEditorLocale` hands a reader below the scope. */
function LocaleReader() {
  const [locale] = useEditorLocale();
  return createElement("output", null, `locale=${locale}`);
}

/** The shell's tree: its `TextLocaleScope` over the pick, and `EnglishEnabledContext` from the same site. */
function drawInScope(pick: "el" | "en", englishShown: boolean, element: ReactElement): string {
  const inner = createElement(EnglishEnabledContext, { value: englishShown }, createElement(LocaleReader), element);
  return renderToStaticMarkup(createElement(TextLocaleScope, { pick, setPick: NOOP, englishShown }, inner));
}

test("V3-5 R4: an EN pick reads as ΕΛ below the shell while English is off, from the first render, and is back with English on", () => {
  const field = createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, onChange: NOOP });
  const greekOnly = drawInScope("en", false, field);
  assert.match(greekOnly, /locale=el/);
  assert.match(greekOnly, /value="Ιατρείο"/);
  assert.doesNotMatch(greekOnly, /value="Office"/);
  const english = drawInScope("en", true, field);
  assert.match(english, /locale=en/);
  assert.match(english, /value="Office"/);
});

test("V3-5 R4: the shell hands its tree the scope and resets no pick in an effect", () => {
  const source = editorShellSource();
  assert.match(source, /<TextLocaleScope pick=\{chosenLocale\} setPick=\{setLocale\} englishShown=\{englishShown\}>/);
  assert.doesNotMatch(source, /setLocale\(locale\)/);
});

test("V3-5 R4: the whole editor draws no «Γλώσσα κειμένων» for a Greek-only site and draws it with English on", () => {
  const host: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: "Ιατρείο Α" };
  const editor = (englishEnabled: boolean) => {
    const base = structuredClone(DOCTOR);
    base.identity.englishEnabled = englishEnabled;
    const initial: DraftResponse = { base, revision: 4, siteId: "site-1" };
    return renderToStaticMarkup(createElement(EditorShell, { initial, title: "Ιατρείο", media: [], host, urls: hostUrls(host) }));
  };
  assert.match(editor(true), /aria-label="Γλώσσα κειμένων"/);
  assert.doesNotMatch(editor(false), /aria-label="Γλώσσα κειμένων"/);
});

test("V3-5 R1: a row or field given EN of its own shows its Greek on a Greek-only site, and keeps the English stored", () => {
  let written: unknown = null;
  const row = createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, onChange: (next: unknown) => (written = next), locale: "en", rowLabel: "Γραμμή 1" });
  assert.match(draw(false, row), /value="Ιατρείο"/);
  assert.match(draw(true, row), /value="Office"/);
  assert.equal(written, null, "drawing writes nothing");
});

test("V3-5 R5: a Greek-only site still says «Λείπει το ΕΛ» for an empty Greek half beside English, in a field and a list", () => {
  const greekMissing = { el: "", en: "Office" };
  const field = draw(false, createElement(LocalizedField, { path: NAME_PATH, value: greekMissing, onChange: NOOP }));
  assert.match(field, /Λείπει το ΕΛ/);
  assert.doesNotMatch(field, /Γλώσσα πεδίου/);
  const list = draw(false, createElement(LocalizedListField, { path: "practice.expertise.el", value: [greekMissing], onChange: NOOP }));
  assert.match(list, /Λείπει το ΕΛ/);
  assert.doesNotMatch(list, /Γλώσσα πεδίου|Λείπει το EN/);
});

test("V3-5 R2: a Greek-only site shows no machine translation and no «διαβάστε τα αγγλικά» mark, and keeps its review list", () => {
  const pair = { el: "Κλειστά τον Αύγουστο", en: "Closed in August" };
  const site = (englishEnabled: boolean): Content => {
    const doc = structuredClone(DOCTOR);
    doc.identity.englishEnabled = englishEnabled;
    doc.site.footer.blurb = pair;
    doc.translationReview = [pair];
    return doc;
  };
  const mark = (content: Content) =>
    renderToStaticMarkup(createElement(TranslationReviewProvider, { content, commit: NOOP, readOnly: false }, createElement(TranslationReviewMark, { value: pair })));
  assert.match(mark(site(true)), /data-translation-review/);
  assert.equal(mark(site(false)), "");
  assert.notEqual(translationReviewProblem(site(true)), null);
  assert.equal(translationReviewProblem(site(false)), null);
  assert.deepEqual(site(false).translationReview, [pair]);
  assert.match(siteSheetHtml(site(true)), /data-machine-translation/);
  assert.doesNotMatch(siteSheetHtml(site(false)), /data-machine-translation/);
});

test("V3-5: the phone's command search lists the text languages only while English is on", () => {
  const ids = (textLanguage: boolean) =>
    editorMenus(editorMenuFacts({ isPhone: true, textLanguageShown: textLanguage }))
      .flatMap((menu) => menu.items)
      .map((item) => item.id)
      .filter((id) => id?.startsWith("locale-"));
  assert.deepEqual(ids(true), ["locale-el", "locale-en"]);
  assert.deepEqual(ids(false), []);
});
