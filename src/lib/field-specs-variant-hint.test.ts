import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SpecEditor } from "@/app/admin/spec-editor";
import { FIELD_SPECS } from "@/lib/field-specs";
import { variantOf } from "@/lib/field-spec-helpers";
import { PAGE_GROUP_LEGENDS } from "@/lib/field-specs/page";
import { editorLabels } from "@/lib/editor-labels.el";
import { ENGLISH } from "@/lib/ui-text/english";

/** The always-visible line of a variant's description (V3-9, B3-24): longer explanation sits behind «Περισσότερα». */
const VARIANT_SHORT_MAX_CHARACTERS = 120;

test("every variant's always-visible line is short; the rest of a long description is kept in `more`", () => {
  for (const [type, spec] of Object.entries(FIELD_SPECS)) {
    if (!spec.variant) continue;
    const { description, more } = spec.variant;
    assert.ok(description.length <= VARIANT_SHORT_MAX_CHARACTERS, `${type}: short line is ${description.length} characters`);
    if (more === undefined) continue;
    assert.ok(more.trim().length > 0, `${type}: an empty rest`);
    assert.match(more, /\p{Script=Greek}/u, `${type}: the rest is Greek`);
    assert.ok(Object.hasOwn(ENGLISH, more), `${type}: the rest has an English entry`);
  }
});

test("every section's layout list names its present look first, each look once (RS-UI-STYLE)", () => {
  let checked = 0;
  for (const [type, spec] of Object.entries(FIELD_SPECS)) {
    if (!spec.variant) continue;
    checked += 1;
    const values = spec.variant.options.map((option) => option.value);
    assert.equal(values[0], spec.variant.default, `${type}: the present look is first`);
    assert.deepEqual(values, [...new Set(values)], type);
  }
  assert.ok(checked > 10, String(checked));
});

test("no section has a second list of looks: no field beside the layout one is labelled «Εμφάνιση» (RS-UI-STYLE)", () => {
  const second = Object.entries(FIELD_SPECS).flatMap(([type, spec]) =>
    spec.fields.filter((field) => field.name !== spec.variant?.name && field.label === "Εμφάνιση").map((field) => `${type}.${field.name}`),
  );
  assert.deepEqual(second, []);
});

test("the reviews layout keeps its ethics warning in the always-visible line", () => {
  const description = FIELD_SPECS["reviews-strip"]?.variant?.description ?? "";
  assert.match(description, /«Μόνο βαθμολογία»/);
  assert.match(description, /δεοντολογίας/);
});

test("the hero and services layouts keep their detail behind «Περισσότερα», drawn by the real editor", () => {
  for (const type of ["doctor-hero", "services"]) {
    const spec = FIELD_SPECS[type];
    assert.ok(spec?.variant?.more, `${type} has a rest`);
    const markup = renderToStaticMarkup(
      createElement(SpecEditor, { spec, props: {}, onChange: () => undefined, pane: "look" }),
    );
    assert.ok(markup.includes(">Περισσότερα<"), `${type}: the button is drawn`);
    const rest = spec.variant.more ?? "";
    assert.ok(markup.includes(`hidden=""> ${rest}</span>`), `${type}: the rest starts hidden, after the button`);
    // The radiogroup is described by the short line alone, not also by the button's name (V3-9 review).
    const describedBy = /role="radiogroup"[^>]*aria-describedby="([^"]+)"/.exec(markup)?.[1];
    assert.ok(describedBy, `${type}: the group has a description`);
    assert.ok(markup.includes(`<span id="${describedBy}">${spec.variant.description}</span>`), `${type}: described by the short line`);
    assert.equal(variantOf(spec, {}) !== undefined, true);
  }
});

test("the editor's label for the layout choice is the short line only", () => {
  const spec = FIELD_SPECS["doctor-hero"];
  assert.equal(editorLabels["sections.doctor-hero.layout"]?.description, spec.variant?.description);
});

test("the outline hint says where the «+» adds, and that it shows on hover with a mouse", () => {
  const outline = readFileSync(join(process.cwd(), "src/app/admin/outline.tsx"), "utf8");
  assert.ok(outline.includes("Το «+» ανάμεσα σε δύο ενότητες προσθέτει εκεί (με το ποντίκι εμφανίζεται όταν περάσετε από πάνω)"));
  assert.ok(outline.includes("το «+ Προσθήκη ενότητας» προσθέτει στο τέλος."));
  assert.ok(!outline.includes("Με το «+» προσθέτετε ενότητα σε εκείνη τη θέση."));
});

test("page settings use plain words: Google, not SEO or the browser", () => {
  assert.equal(PAGE_GROUP_LEGENDS.seo, "Google και κοινοποίηση");
  assert.equal(editorLabels["pages.seo.title.el"]?.label, "Τίτλος στο Google");
  assert.equal(editorLabels["pages.seo.description.el"]?.label, "Περιγραφή στο Google");
  assert.ok(!editorLabels["pages.seo.title.el"]?.description.includes("browser"));
});
