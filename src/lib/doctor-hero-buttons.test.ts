import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ReactNode } from "react";
import { DerivedTextsProvider } from "@/app/admin/derived-texts-context";
import { HeroButtonFields } from "@/app/admin/hero-button-fields";
import { FieldsEditor } from "@/app/admin/spec-editor";
import { visibleHeroButtonLabels } from "@/lib/doctor-hero";
import { specFor } from "@/lib/field-specs";
import type { Content } from "@/lib/schema";
import { DOCTOR_EXAMPLE, editorHtml, elementsOf, loadContent, widgetPaths } from "@/lib/test-fixtures/spec-harness";

/** UXF-33 (A4-14): the hero's form asks for the text of the button that is drawn; the other buttons' texts wait in «Άλλα κουμπιά». */

const PREFIX = "sections.doctor-hero";
const LABELS = ["bookOnlineLabel", "bookDoctorAnytimeLabel", "bookDoctorAnytimeSecondaryLabel", "callLabel"];

test("the visible buttons' texts: Cal.com, DoctorAnytime alone or beside Cal.com, and the call button with a phone", () => {
  const facts = (hasCalcom: boolean, hasDoctorAnytime: boolean, hasPhone: boolean) => ({ hasCalcom, hasDoctorAnytime, hasPhone });
  assert.deepEqual(visibleHeroButtonLabels(facts(false, true, false)), ["bookDoctorAnytimeLabel"]);
  assert.deepEqual(visibleHeroButtonLabels(facts(true, false, false)), ["bookOnlineLabel"]);
  assert.deepEqual(visibleHeroButtonLabels(facts(true, true, false)), ["bookOnlineLabel", "bookDoctorAnytimeSecondaryLabel"]);
  assert.deepEqual(visibleHeroButtonLabels(facts(false, true, true)), ["bookDoctorAnytimeLabel", "callLabel"]);
  assert.deepEqual(visibleHeroButtonLabels(facts(false, false, false)), []);
});

function heroForm(): ReactNode[] {
  const spec = specFor("doctor-hero");
  assert.ok(spec, "the doctor hero has a spec");
  return FieldsEditor({ fields: spec.fields, value: {}, onChange: () => {}, pathPrefix: PREFIX, variant: "split" });
}

test("the hero's form puts the four button texts in one group, and each is still a field of the form", () => {
  const form = heroForm();
  const group = elementsOf(form).find((element) => element.type === HeroButtonFields);
  assert.ok(group, "the button texts are drawn by HeroButtonFields");
  const groupPaths = widgetPaths(group.props.children as ReactNode);
  assert.deepEqual(groupPaths, LABELS.map((name) => `${PREFIX}.${name}`));
});

/** The doctor example with DoctorAnytime, a phone and no Cal.com: the case of most sites. */
function exampleWith(change: (content: Content) => void = () => {}): Content {
  const content = loadContent(DOCTOR_EXAMPLE);
  content.presence.doctoranytime = "https://www.doctoranytime.gr/example";
  content.contact.phone = "+302101234567";
  content.integrations.calcom = { username: null, eventType: null } as Content["integrations"]["calcom"];
  change(content);
  return content;
}

const labelOf = (name: string) => `data-field-path="${name}"`;

test("only the drawn buttons' fields show; the others sit inside a closed «Άλλα κουμπιά» group", () => {
  const form = createElement("div", null, heroForm());
  const html = editorHtml(createElement(DerivedTextsProvider, { content: exampleWith() }, form));
  const detailsAt = html.indexOf("data-other-buttons");
  assert.ok(detailsAt > 0, "a group for the other buttons");
  assert.ok(!html.includes("<details open"), "closed");
  assert.match(html, /<summary>Άλλα κουμπιά<\/summary>/);
  // DoctorAnytime alone and the call button are drawn: their fields are above the group.
  for (const name of ["bookDoctorAnytimeLabel", "callLabel"]) {
    const at = html.indexOf(labelOf(name));
    assert.ok(at >= 0 && at < detailsAt, `${name} is shown`);
  }
  // Cal.com is not set up, so its two texts are in the group.
  for (const name of ["bookOnlineLabel", "bookDoctorAnytimeSecondaryLabel"]) {
    assert.ok(html.indexOf(labelOf(name)) > detailsAt, `${name} is under «Άλλα κουμπιά»`);
  }
});

test("with no editor frame the form is as it was: the four texts, no group", () => {
  const plain = editorHtml(createElement("div", null, heroForm()));
  assert.ok(!plain.includes("Άλλα κουμπιά"), "no frame, no group");
  for (const name of LABELS) assert.ok(plain.includes(labelOf(name)), name);
});
