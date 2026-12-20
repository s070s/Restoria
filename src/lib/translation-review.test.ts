import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { translationsFromAnswer } from "@/app/admin/machine-translation";
import { TranslationReviewMark, TranslationReviewProvider } from "@/app/admin/translation-review-mark";
import { parseContent, type Content } from "@/lib/schema";
import { DOCTOR_EXAMPLE, loadContent } from "@/lib/test-fixtures/spec-harness";
import {
  applyMachineTranslations,
  markTranslationReviewed,
  pendingReviews,
  TRANSLATION_REVIEW_PROBLEM_ONE,
  translationReviewProblem,
  untranslatedTexts,
} from "@/lib/translation-review";

/**
 * Machine-assisted translation and its review gate (todo p27-04): the empty English halves are filled in one step,
 * each filled text is marked until it is checked or edited, and while one is marked Publish is refused.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

/** The doctor example with a footer line whose English is empty, and a second text with the same Greek. */
function withUntranslated(): Content {
  const doc = structuredClone(DOCTOR);
  doc.site.footer.blurb = { el: "Κλειστά τον Αύγουστο", en: "" };
  doc.site.serviceNote = { el: "Κλειστά τον Αύγουστο", en: "" };
  return doc;
}

test("the untranslated texts are the Greek of every pair with no English, each once", () => {
  const texts = untranslatedTexts(withUntranslated());
  assert.ok(texts.includes("Κλειστά τον Αύγουστο"));
  assert.equal(texts.filter((text) => text === "Κλειστά τον Αύγουστο").length, 1);
  for (const text of texts) assert.notEqual(text.trim(), "");
});

test("a machine translation fills every matching empty English and marks each filled pair for review", () => {
  const before = withUntranslated();
  const { doc, filled } = applyMachineTranslations(before, new Map([["Κλειστά τον Αύγουστο", " Closed in August "]]));
  assert.equal(filled, 2);
  assert.deepEqual(doc.site.footer.blurb, { el: "Κλειστά τον Αύγουστο", en: "Closed in August" });
  assert.deepEqual(doc.site.serviceNote, { el: "Κλειστά τον Αύγουστο", en: "Closed in August" });
  assert.deepEqual(doc.translationReview, [{ el: "Κλειστά τον Αύγουστο", en: "Closed in August" }]);
  assert.equal(before.site.footer.blurb.en, "", "the input is not changed in place");
  // An English text already there is never replaced.
  assert.deepEqual(doc.identity.name, DOCTOR.identity.name);
  parseContent(JSON.parse(JSON.stringify(doc)));
});

test("an empty or missing translation fills nothing and returns the document as it was", () => {
  const before = withUntranslated();
  assert.equal(applyMachineTranslations(before, new Map()).doc, before);
  assert.equal(applyMachineTranslations(before, new Map([["Κλειστά τον Αύγουστο", "  "]])).filled, 0);
});

test("Publish is refused while a translation waits, and allowed once it is checked", () => {
  const { doc } = applyMachineTranslations(withUntranslated(), new Map([["Κλειστά τον Αύγουστο", "Closed in August"]]));
  assert.equal(translationReviewProblem(doc), TRANSLATION_REVIEW_PROBLEM_ONE);
  const checked = markTranslationReviewed(doc, { el: "Κλειστά τον Αύγουστο", en: "Closed in August" });
  assert.equal(translationReviewProblem(checked), null);
  assert.equal("translationReview" in checked, false, "an empty list leaves no key behind");
});

test("editing either half counts as checked: the mark no longer matches any field", () => {
  const { doc } = applyMachineTranslations(withUntranslated(), new Map([["Κλειστά τον Αύγουστο", "Closed in August"]]));
  const edited = structuredClone(doc);
  edited.site.footer.blurb = { el: "Κλειστά τον Αύγουστο", en: "Closed all August" };
  edited.site.serviceNote = null;
  assert.deepEqual(pendingReviews(edited), []);
  assert.equal(translationReviewProblem(edited), null);
});

test("two waiting translations are counted in the sentence", () => {
  const doc = structuredClone(DOCTOR);
  doc.site.footer.blurb = { el: "Α", en: "" };
  doc.site.serviceNote = { el: "Β", en: "" };
  const step = applyMachineTranslations(doc, new Map([["Α", "A"], ["Β", "B"]]));
  assert.match(translationReviewProblem(step.doc) ?? "", /^2 αυτόματες μεταφράσεις/);
});

test("a document without the review list parses and saves without it", () => {
  const parsed = parseContent(JSON.parse(JSON.stringify(DOCTOR)));
  assert.equal("translationReview" in parsed, false);
  assert.equal(translationReviewProblem(parsed), null);
});

test("a field holding a waiting translation shows «Ελέγχθηκε»; a read-only site shows the line without the button", () => {
  const { doc } = applyMachineTranslations(withUntranslated(), new Map([["Κλειστά τον Αύγουστο", "Closed in August"]]));
  const pair = { el: "Κλειστά τον Αύγουστο", en: "Closed in August" };
  const render = (value: { el: string; en: string }, readOnly: boolean) =>
    renderToStaticMarkup(
      createElement(TranslationReviewProvider, { content: doc, commit: () => undefined, readOnly }, createElement(TranslationReviewMark, { value })),
    );
  assert.match(render(pair, false), /data-translation-review="".*Ελέγχθηκε<\/button>/);
  assert.doesNotMatch(render(pair, true), /<button/);
  assert.match(render(pair, true), /data-translation-review/);
  assert.equal(render({ el: "Κλειστά τον Αύγουστο", en: "Closed all August" }, false), "");
  assert.equal(renderToStaticMarkup(createElement(TranslationReviewMark, { value: pair })), "", "outside a provider nothing is drawn");
});

test("the route's answer is used only when it has one English text per Greek text sent", () => {
  assert.deepEqual([...(translationsFromAnswer({ ok: true, translations: ["A", "B"] }, ["Α", "Β"]) ?? [])], [["Α", "A"], ["Β", "B"]]);
  assert.equal(translationsFromAnswer({ translations: ["A"] }, ["Α", "Β"]), null);
  assert.equal(translationsFromAnswer({ translations: [1, 2] }, ["Α", "Β"]), null);
  assert.equal(translationsFromAnswer(null, ["Α"]), null);
});
