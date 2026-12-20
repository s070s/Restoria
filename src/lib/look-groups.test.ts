import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { SpecEditor } from "@/app/admin/spec-editor";
import { FIELD_SPECS } from "@/lib/field-specs";
import { editorHtml } from "./test-fixtures/spec-harness";

/** UXF-34 R-062: a section's «Εμφάνιση» holds one «Διάταξη» group and one «Μέγεθος» group, with no «Ίδια» / «Ίδιο». */

const lookHtml = (type: string, props: Record<string, unknown> = {}) =>
  editorHtml(createElement(SpecEditor, { spec: FIELD_SPECS[type], props, onChange: () => undefined, pane: "look" }));

/** The text of the fieldset whose legend is `legend`, up to the next fieldset's end. */
function groupOf(html: string, legend: string): string {
  const start = html.indexOf(`<legend>${legend}</legend>`);
  assert.ok(start >= 0, `a «${legend}» group`);
  return html.slice(start, html.indexOf("</fieldset>", start));
}

test("services «Εμφάνιση»: one «Διάταξη» group (layout and phone layout) and one «Μέγεθος» group (size and phone size)", () => {
  const html = lookHtml("services");
  assert.equal((html.match(/<legend>Διάταξη<\/legend>/g) ?? []).length, 1);
  assert.equal((html.match(/<legend>Μέγεθος<\/legend>/g) ?? []).length, 1);
  const layout = groupOf(html, "Διάταξη");
  assert.ok(layout.includes(">Φωτογραφίες<") && layout.includes(">Αναδιπλούμενη λίστα<"), "the layout chooser is inside «Διάταξη»");
  assert.ok(layout.includes('data-field-path="layoutPhone"'), "the phone layout is inside «Διάταξη»");
  const size = groupOf(html, "Μέγεθος");
  assert.ok(size.includes('data-field-path="size"') && size.includes('data-field-path="sizePhone"'), "both sizes are inside «Μέγεθος»");
  assert.ok(!size.includes('data-field-path="layoutPhone"') && !layout.includes('data-field-path="size"'), "the groups do not mix");
});

test("no «Ίδια» or «Ίδιο» option is left; the phone choices say what they do", () => {
  const html = lookHtml("services");
  assert.ok(!/>Ίδια<|>Ίδιο</.test(html), "the duplicated «Ίδια» / «Ίδιο» are gone");
  const size = groupOf(html, "Μέγεθος");
  assert.ok(size.includes(">Όπως παραπάνω<"), "the phone size follows the size above");
  const layout = groupOf(html, "Διάταξη");
  assert.ok(layout.includes(">Κάρτες<") && layout.includes(">Γραμμές<"), "the phone layout is cards or rows");
});

test("every sized section keeps its «Μέγεθος» group, in the same words", () => {
  for (const type of ["reviews-strip", "photo-gallery", "cv", "faq"]) {
    const html = lookHtml(type);
    assert.equal((html.match(/<legend>Μέγεθος<\/legend>/g) ?? []).length, 1, type);
    assert.ok(!/>Ίδια<|>Ίδιο</.test(html), type);
  }
});

/** Every `[legend, group text]` of the fieldsets in `html`. */
function groupsOf(html: string): [string, string][] {
  return [...html.matchAll(/<legend>([^<]+)<\/legend>([\s\S]*?)<\/fieldset>/g)].map((match) => [match[1], match[2]]);
}

const wholeHtml = (type: string, props: Record<string, unknown> = {}) =>
  editorHtml(createElement(SpecEditor, { spec: FIELD_SPECS[type], props, onChange: () => undefined }));

test("M4: no group's title is repeated as the label of a control inside it; the first choice says «Σε υπολογιστή και tablet»", () => {
  for (const html of [lookHtml("services"), wholeHtml("services"), lookHtml("reviews-strip")]) {
    for (const [legend, text] of groupsOf(html)) {
      if (legend !== "Διάταξη" && legend !== "Μέγεθος") continue;
      assert.ok(!text.includes(`class="field-label">${legend}<`), `«${legend}» is also a label inside its own group`);
      assert.ok(text.includes('class="field-label">Σε υπολογιστή και tablet<'), `«${legend}»: the first choice is «Σε υπολογιστή και tablet»`);
      assert.ok(text.includes('class="field-label">Στο κινητό<'), `«${legend}»: the second choice is «Στο κινητό»`);
    }
  }
});

test("M5: the «Κοινές ενότητες» editor (no pane) has one «Διάταξη» too: the variant chooser sits in the group, not above it", () => {
  const html = wholeHtml("services");
  assert.equal((html.match(/>Διάταξη</g) ?? []).length, 1, "one «Διάταξη» name in the whole editor");
  const layout = groupOf(html, "Διάταξη");
  assert.ok(layout.includes(">Φωτογραφίες<") && layout.includes('data-field-path="layoutPhone"'), "the chooser and the phone choice share the group");
  assert.ok(html.indexOf("<legend>Εμφάνιση</legend>") < html.indexOf("<legend>Διάταξη</legend>"), "inside «Εμφάνιση»");
});
