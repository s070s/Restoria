import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { inspectorTabsFor, LOOK_FIELDS_IN_CONTENT, specFieldTab, tabOfField } from "@/app/admin/panels/inspector-tabs";
import { SectionPropsEditor } from "@/app/admin/section-editors";
import { FIELD_SPECS, specFor } from "@/lib/field-specs";
import { DOCTOR_EXAMPLE, editorHtml, loadContent } from "@/lib/test-fixtures/spec-harness";

/**
 * The inspector's tabs (plan 62 Phase 5, PHASE5 §1.2): the hand map of look fields against the field specs, which
 * tabs each kind of section gets, the tab a picked field opens, and the spec editor's two halves.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

test("the hand map names content fields of real specs, which then show under «Εμφάνιση»", () => {
  for (const [type, names] of Object.entries(LOOK_FIELDS_IN_CONTENT)) {
    const spec = FIELD_SPECS[type];
    assert.ok(spec, `${type} is a section type`);
    for (const name of names) {
      const field = spec.fields.find((candidate) => candidate.name === name);
      assert.ok(field, `${type}.${name} is a field of its spec`);
      assert.notEqual(field.group, "style", `${type}.${name} is a content field (a style field needs no entry)`);
      assert.equal(specFieldTab(type, field), "look");
    }
  }
  // Every style field of every spec is a look field; a plain content field stays under «Περιεχόμενο».
  for (const spec of Object.values(FIELD_SPECS)) {
    for (const field of spec.fields.filter((candidate) => candidate.group === "style")) assert.equal(specFieldTab(spec.type, field), "look", `${spec.type}.${field.name}`);
  }
  assert.equal(specFieldTab("doctor-hero", { name: "doctorName" }), "content");
});

test("a picked field opens its own tab: the variant and look fields «Εμφάνιση», the rest «Περιεχόμενο»", () => {
  const services = specFor("services");
  assert.equal(tabOfField(services, "layout"), "look", "the variant");
  assert.equal(tabOfField(services, "size"), "look");
  assert.equal(tabOfField(services, "title"), "content");
  assert.equal(tabOfField(services, undefined), "content");
  assert.equal(tabOfField(specFor("photo-gallery"), "photos.2.src"), "content", "a list row");
  assert.equal(tabOfField(specFor("doctor-hero"), "backgroundVeil"), "look");
  assert.equal(tabOfField(specFor("parts"), "part:abc"), "content", "a «Σύνθεση» part");
});

test("which tabs each section gets: three for the builders, «Εμφάνιση» for an inline section (its animation) or where a spec has a look", () => {
  const inline = (type: string) => ({ type, props: structuredClone(specFor(type)?.defaults ?? {}) });
  assert.deepEqual(inspectorTabsFor(DOCTOR, inline("parts")), ["content", "look", "layout"]);
  assert.deepEqual(inspectorTabsFor(DOCTOR, inline("freeform")), ["content", "look", "layout"]);
  assert.deepEqual(inspectorTabsFor(DOCTOR, inline("services")), ["content", "look"]);
  // UXF2-B4-J: every inline section has «Εμφάνιση» now, because its animation is drawn there.
  assert.deepEqual(inspectorTabsFor(DOCTOR, inline("contact-form")), ["content", "look"], "no variant, no look field, but an animation");
  assert.deepEqual(inspectorTabsFor(DOCTOR, inline("cal-booking")), ["content", "look"], "a field-less spec, but an animation");
  assert.deepEqual(inspectorTabsFor(DOCTOR, { $ref: "gone", mode: "synced", props: null }), ["content"], "a block that is gone");
});

test("UXF2-B4-J review: the animation's request opens «Εμφάνιση»; an unknown section type says it cannot be edited only under «Περιεχόμενο»", () => {
  assert.equal(tabOfField(specFor("contact-form"), "animation"), "look");
  assert.equal(tabOfField(undefined, "animation"), "look", "a type with no spec");
  const unknown = { type: "no-such-section", props: {} };
  assert.deepEqual(inspectorTabsFor(DOCTOR, unknown), ["content", "look"], "an inline section of an unknown type still has its animation");
  const draw = (pane?: "content" | "look") => editorHtml(createElement(SectionPropsEditor, { type: unknown.type, props: {}, onChange: () => undefined, pane }));
  const notice = "Αυτός ο τύπος ενότητας δεν επεξεργάζεται από εδώ.";
  assert.ok(draw("content").includes(notice));
  assert.ok(draw().includes(notice), "the old sidebar is unchanged");
  assert.ok(!draw("look").includes(notice), "not above the editable «Κίνηση ενότητας»");
});

test("the spec editor's halves: «Περιεχόμενο» has the texts and the data note, «Εμφάνιση» the variant and the sizes", () => {
  const spec = specFor("services")!;
  const draw = (pane?: "content" | "look") =>
    editorHtml(createElement(SectionPropsEditor, { type: "services", props: structuredClone(spec.defaults), onChange: () => undefined, pane }));
  const content = draw("content");
  const look = draw("look");
  const whole = draw();
  assert.ok(content.includes('data-field-path="title"') && !content.includes('data-field-path="size"'));
  assert.ok(content.includes("spec-note"), "the data note");
  assert.ok(look.includes('data-field-path="size"') && !look.includes('data-field-path="title"'));
  assert.ok(look.includes(">Διάταξη<") || look.includes("variant"), "the variant chooser");
  assert.ok(!content.includes("<legend>") && !look.includes("<legend>Εμφάνιση</legend>"), "the tab names the half: no legend");
  assert.ok(whole.includes("<legend>Περιεχόμενο</legend>") && whole.includes("<legend>Εμφάνιση</legend>"), "the old sidebar is unchanged");
});
