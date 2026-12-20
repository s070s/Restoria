import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { appliedNotice, changedSentence, choiceAfter, SiteStylePicker } from "@/app/admin/site-style-picker";
import TabStyle from "@/app/admin/tab-style";
import type { SiteStyle } from "@/lib/site-style";
import { DOCTOR_EXAMPLE, editorHtml, loadContent, sourceText } from "@/lib/test-fixtures/spec-harness";

const content = loadContent(DOCTOR_EXAMPLE);
const context = (readOnly: boolean) => ({ readOnly, announce: () => undefined, setContent: () => undefined, commit: () => undefined });
const picker = (initial?: SiteStyle, disabled = false) => editorHtml(createElement(SiteStylePicker, { content, disabled, onApply: () => undefined, initial }));

test("«Στυλ» shows the one list above the colors, its four names in order, on the site's own style", () => {
  const html = editorHtml(createElement(TabStyle, { content }), context(false));
  const list = html.match(/<label class="field-label" for="([^"]+)">Ύφος ιστότοπου<\/label>[\s\S]*?<select id="\1"[^>]*>[\s\S]*?<\/select>/)?.[0] ?? "";
  assert.deepEqual([...list.matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)].map((match) => [match[1], match[2]]), [
    ["classic", "Κλασικό"],
    ["strong", "Έντονο χρώμα"],
    ["soft", "Απαλή απόχρωση"],
    ["photo", "Φωτογραφία"],
  ]);
  assert.match(html, /γυρίζει μόνο με «Αναίρεση»\./);
  assert.match(list, /<option value="classic" selected="">/);
  assert.match(list, /Κείμενα, φωτογραφίες, χρώματα και γραμματοσειρές μένουν ίδια\./);
  assert.ok(html.indexOf("Ύφος ιστότοπου") < html.indexOf("<h"), "before the colors and fonts");
});

test("the site's own style offers nothing to apply; another one says how many sections change and offers «Εφαρμογή»", () => {
  assert.doesNotMatch(picker(), /Εφαρμογή|Θα αλλάξει|Δεν αλλάζει/);
  const other = picker("photo");
  assert.match(other, /<p class="field-desc" role="status">Θα αλλάξει η εμφάνιση 1 ενότητας\.<\/p>/);
  assert.match(other, /<button type="button" class="button-primary">Εφαρμογή<\/button>/);
  assert.doesNotMatch(other, /accesskey|<u>/i);
});

test("a read-only site locks the list", () => {
  assert.match(picker(undefined, true), /<select[^>]* disabled=""/);
});

test("the count and the notice sentences", () => {
  assert.equal(changedSentence(0), "Δεν αλλάζει καμία ενότητα.");
  assert.equal(changedSentence(1), "Θα αλλάξει η εμφάνιση 1 ενότητας.");
  assert.equal(changedSentence(7), "Θα αλλάξει η εμφάνιση 7 ενοτήτων.");
  assert.equal(appliedNotice("soft"), "Εφαρμόστηκε το ύφος «Απαλή απόχρωση». Με «Αναίρεση» γυρίζετε όπως ήταν.");
});

test("the list follows the site's style when it changes, and keeps the choice when it does not", () => {
  assert.equal(choiceAfter("soft", "classic", "soft"), "classic");
  assert.equal(choiceAfter("classic", "classic", "photo"), "photo");
});

// What no server render can press: nothing is written before «Εφαρμογή», which commits once as its own undo step.
test("only «Εφαρμογή» writes, as one step with «Αναίρεση»", () => {
  const source = sourceText("src/app/admin/site-style-picker.tsx");
  assert.equal(source.match(/onApply\(/g)?.length, 1);
  assert.match(source, /onClick=\{\(\) => onApply\(preview\.content, appliedNotice\(chosen\)\)\}/);
  assert.match(sourceText("src/app/admin/tab-style.tsx"), /\(next: Content, text: string\) => commit\(next, text, \{ focusUndo: true \}\)/);
});
