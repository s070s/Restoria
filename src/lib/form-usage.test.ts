import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_FORM_ID, formIdValue, formRemovalMessage, formUsages, formUsageSentence, type FormUsageSource } from "@/lib/form-usage";
import { DOCTOR_EXAMPLE, loadContent } from "./test-fixtures/spec-harness";

/** Audit 37 B-15: where a form is shown, so the Φόρμες tab can say it and keep its identifier. */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

const formSection = (formId?: string) => ({ type: "contact-form", props: formId === undefined ? {} : { formId } });

function source(parts: Partial<FormUsageSource>): FormUsageSource {
  return { pages: [], blocks: {}, unassigned: [], ...parts } as FormUsageSource;
}

test("a missing or blank formId is the default form, as the section reads it", () => {
  assert.equal(formIdValue(undefined), DEFAULT_FORM_ID);
  assert.equal(formIdValue(""), DEFAULT_FORM_ID);
  assert.equal(formIdValue("booking"), "booking");
});

test("the example's form is used by its contact page, and an unknown id by nothing", () => {
  const formId = DOCTOR.forms[0].id;
  const places = formUsages(DOCTOR, formId);
  assert.ok(places.length > 0, "the example shows its form somewhere");
  assert.ok(places.every((place) => place.startsWith("σελίδα «") || place.startsWith("κοινή ενότητα «")), places.join(" | "));
  assert.deepEqual(formUsages(DOCTOR, "no-such-form"), []);
});

test("pages, shared blocks (placed or not), copies and «Χωρίς θέση» are each named once", () => {
  const nav = (el: string) => ({ label: { el, en: "" } });
  const content = source({
    pages: [
      { slug: "contact", nav: nav("Επικοινωνία"), sections: [formSection("booking"), formSection("booking")] },
      { slug: "clinic", nav: nav("Ιατρείο"), sections: [{ $ref: "shared-form" }] },
      { slug: "visit", nav: nav("Επίσκεψη"), sections: [{ $ref: "shared-form", mode: "copy", props: { formId: "else" } }, formSection()] },
    ],
    blocks: { "shared-form": formSection("booking"), unrelated: { type: "faq", props: { formId: "booking" } } },
    unassigned: [formSection("booking")],
  } as unknown as Partial<FormUsageSource>);
  assert.deepEqual(formUsages(content, "booking"), ["σελίδα «Επικοινωνία»", "σελίδα «Ιατρείο»", "κοινή ενότητα «shared-form»", "ενότητα χωρίς θέση"]);
  assert.deepEqual(formUsages(content, "else"), ["σελίδα «Επίσκεψη»"], "a copy reads its own props");
  assert.deepEqual(formUsages(content, DEFAULT_FORM_ID), ["σελίδα «Επίσκεψη»"], "a section with no formId shows the default form");
});

test("the sentence says where the form is used, or that nothing uses it yet", () => {
  assert.match(formUsageSentence([]), /δεν εμφανίζεται ακόμη/);
  const sentence = formUsageSentence(["σελίδα «Επικοινωνία»", "κοινή ενότητα «x»"]);
  assert.ok(sentence.includes("σελίδα «Επικοινωνία», κοινή ενότητα «x»"));
  assert.ok(sentence.includes("δεν αλλάζει όσο χρησιμοποιείται"));
});

test("B-6: «Αφαίρεση φόρμας» asks first, naming the places that will show no form", () => {
  const unused = formRemovalMessage("Ραντεβού", []);
  assert.ok(unused.startsWith("Η φόρμα «Ραντεβού» αφαιρείται μαζί με τα πεδία της."));
  assert.ok(!unused.includes("Εμφανίζεται σε"));
  assert.ok(unused.includes("«Αναίρεση»"));
  const used = formRemovalMessage("Ραντεβού", ["σελίδα «Επικοινωνία»"]);
  assert.ok(used.includes("Εμφανίζεται σε: σελίδα «Επικοινωνία»· εκεί δεν θα εμφανίζεται πια καμία φόρμα."));
});

test("a «Φόρμα» part counts, on a page, in a block and through a placed component (plan 53 CODE-004)", () => {
  const nav = (el: string) => ({ label: { el, en: "" } });
  const tree = (child: Record<string, unknown>) => ({ type: "parts", props: { partsVersion: 1, root: { id: "root", kind: "box", children: [child] } } });
  const formPart = { id: "form", kind: "form", props: { formId: "booking" } };
  const content = source({
    pages: [
      { slug: "contact", nav: nav("Επικοινωνία"), sections: [tree(formPart)] },
      { slug: "clinic", nav: nav("Ιατρείο"), sections: [tree({ id: "card", kind: "use", props: { component: "form-card" } })] },
      { slug: "visit", nav: nav("Επίσκεψη"), sections: [tree({ id: "loop", kind: "use", props: { component: "loop" } })] },
    ],
    blocks: { "form-card": tree(formPart), loop: tree({ id: "self", kind: "use", props: { component: "loop" } }) },
  } as unknown as Partial<FormUsageSource>);
  assert.deepEqual(formUsages(content, "booking"), ["σελίδα «Επικοινωνία»", "σελίδα «Ιατρείο»", "κοινή ενότητα «form-card»"]);
  assert.deepEqual(formUsages(content, "other"), [], "a component that places itself stops there");
});
