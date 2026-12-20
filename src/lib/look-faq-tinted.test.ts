import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { registry } from "@/components/sections";
import { resolveLocale } from "@/lib/content-resolve";
import { faqEntries, type FaqEntry } from "@/lib/faq";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import { tintedQuestion } from "@/lib/parts/presets/faq";
import type { RecipeMap } from "@/lib/parts/presets/shared";
import { FAQ_ANSWER_SUBHEADING_CLASS, FAQ_TINTED_FRAME_CLASS, FAQ_TINTED_PANEL_CLASS, FAQ_TINTED_SUMMARY_CLASS } from "@/lib/parts/recipes";
import type { RowPhotoReaders } from "@/lib/row-photo";
import { softTintClass } from "@/lib/soft-tints";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, parseMarkup, siteHtml } from "@/lib/test-fixtures/spec-harness";

/*
 * «Χρωματιστές γραμμές» (RS-UI-V12), a look of the FAQ: each question a row on its own soft tint that opens with no script to
 * its answer and an optional small picture.
 */

const READERS: RowPhotoReaders = {
  mediaUrl: (path) => (path === "content/media/a.jpg" ? "/media/a.jpg" : null),
  mediaDimensions: () => ({ width: 400, height: 300 }),
};
const PHOTO = { src: "content/media/a.jpg", url: "/media/a.jpg", width: 400, height: 300 };
const ROW = { q: "Χρειάζεται παραπεμπτικό;", a: "Όχι." };
const PLAIN = { q: ROW.q, paragraphs: [ROW.a], group: null };

/** One question's row, drawn alone inside a plain box. */
function drawQuestion(entry: FaqEntry, index = 0) {
  const recipes: RecipeMap = {};
  const tree = { id: "root", kind: "box" as const, children: [tintedQuestion("row", entry, index, "h4", recipes)] };
  const markup = parseMarkup(siteHtml(drawPreset({ tree, recipes }, "h2", NO_SITE_DATA) as ReactNode, "el"));
  const [row] = markup.querySelectorAll("details");
  const [summary, panel] = row.children;
  return { markup, row, summary, panel };
}

const hasTint = (className: string, index: number) => className.split(" ").includes(softTintClass(index));

test("tinted question: a details on the first tint, the question and chevron in its summary, the answer in its panel", () => {
  const { row, summary, panel } = drawQuestion({ ...PLAIN, paragraphs: ["Όχι.", "Αλλά βοηθά."] });
  assert.ok(hasTint(row.attrs.class, 0), row.attrs.class);
  assert.equal(row.attrs.name, undefined, "the rows open independently");
  assert.equal(summary.tag, "summary");
  assert.equal(summary.attrs.class, FAQ_TINTED_SUMMARY_CLASS);
  assert.deepEqual(
    summary.children.map((child) => child.tag),
    ["span", "svg"],
  );
  assert.equal(summary.text, ROW.q);
  assert.equal(panel.attrs.class, FAQ_TINTED_PANEL_CLASS);
  assert.deepEqual(
    panel.querySelectorAll("p").map((paragraph) => paragraph.text),
    ["Όχι.", "Αλλά βοηθά."],
  );
});

test("tinted question: the tints are taken in turn and start again after the third", () => {
  for (const [index, tint] of [[1, 1], [2, 2], [3, 0]]) assert.ok(hasTint(drawQuestion(PLAIN, index).row.attrs.class, tint), String(index));
});

test("tinted question: a picture follows the answer as a decoration, and there is no frame without one", () => {
  const { panel } = drawQuestion({ ...PLAIN, photo: PHOTO });
  const frame = panel.children[1];
  assert.equal(frame.attrs.class, FAQ_TINTED_FRAME_CLASS);
  assert.equal(frame.querySelector("img")?.attrs.alt, "");
  const bare = drawQuestion(PLAIN);
  assert.equal(bare.panel.children.length, 1);
  assert.equal(bare.markup.querySelectorAll("img").length, 0);
});

test("tinted question: a sub-heading in the answer sits at the level the section gives it", () => {
  const { panel } = drawQuestion({ ...PLAIN, paragraphs: ["### Μετά"] });
  const subheading = panel.querySelector("h4");
  assert.equal(subheading?.text, "Μετά");
  assert.ok(subheading?.attrs.class.includes(FAQ_ANSWER_SUBHEADING_CLASS), subheading?.attrs.class);
});

const question = (number: number) => ({ q: { el: `Ερώτηση ${number};`, en: `Question ${number}?` }, a: { el: "Ναι.", en: "Yes." } });
/** Four questions as the editor stores them, the second with one of the doctor example's own pictures. */
const STORED = { items: [question(1), { ...question(2), image: "content/media/portrait.svg" }, question(3), question(4)] };

test("«Χρωματιστές γραμμές»: the editor offers it after the present looks, the preview follows, and switching back is identical", () => {
  const { chosen } = assertLookSwitch({ type: "faq", look: "tinted", variant: "layout", bag: STORED });
  const markup = parseMarkup(chosen);
  const rows = markup.querySelectorAll("details");
  assert.equal(rows.length, 4);
  rows.forEach((row, index) => assert.ok(hasTint(row.attrs.class, index), `row ${index}: ${row.attrs.class}`));
  assert.equal(rows[3].attrs.class, rows[0].attrs.class, "the fourth row starts the tints again");
  assert.deepEqual(
    markup.querySelectorAll("img").map((image) => image.attrs.alt),
    [""],
  );
  assert.ok(!chosen.includes("<script"), chosen);
});

test("«Χρωματιστές γραμμές»: a picture stored under one column changes nothing there", () => {
  const readers = fixedReaders(loadContent(DOCTOR_EXAMPLE));
  const draw = (items: unknown) => {
    const node = registry.faq({ props: resolveLocale({ items, layout: "single" }, "el"), locale: "el", as: "h2", readers });
    return siteHtml(node as ReactNode, "el");
  };
  assert.equal(draw(STORED.items), draw([question(1), question(2), question(3), question(4)]));
});

test("faqEntries: without readers a row's picture changes nothing", () => {
  assert.deepEqual(faqEntries([{ ...ROW, image: PHOTO.src }]), [PLAIN]);
  assert.deepEqual(faqEntries([ROW]), [PLAIN]);
});

test("faqEntries: with readers a row carries the picture the site has, and no key without one", () => {
  assert.deepEqual(faqEntries([{ ...ROW, image: PHOTO.src }], READERS), [{ ...PLAIN, photo: PHOTO }]);
  for (const image of [undefined, null, "", "  ", "content/media/gone.jpg", 3]) {
    assert.deepEqual(faqEntries([{ ...ROW, image }], READERS), [PLAIN], String(image));
  }
});

test("faqEntries: a picture does not keep a row with no question or no answer", () => {
  const rows = [
    { q: " ", a: ROW.a, image: PHOTO.src },
    { q: ROW.q, a: "", image: PHOTO.src },
  ];
  assert.deepEqual(faqEntries(rows, READERS), []);
});
