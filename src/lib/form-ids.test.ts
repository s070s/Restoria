import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { FormIdField } from "@/app/admin/field-kit-lists";
import { formLabels, FormNamesProvider } from "@/app/admin/form-names-context";
import { idAfterRename, idFromName, idProblem, nameText, otherIds, shownIndex } from "./form-ids";
import { editorHtml } from "./test-fixtures/spec-harness";

/** The identifiers of forms, fields and options (audit 38 MEDIA-01, 02, 04, 12, 13). */

test("an id is made from the name: Greek is transliterated, a taken id gets a number, a name without letters gets a plain word", () => {
  assert.equal(idFromName("Κράτηση", "form", []), "kratisi");
  assert.equal(idFromName("Κράτηση", "form", ["kratisi"]), "kratisi-2");
  assert.equal(idFromName("Κράτηση", "form", ["kratisi", "kratisi-2"]), "kratisi-3");
  assert.equal(idFromName("Νέα φόρμα", "form", ["contact"]), "nea-forma");
  assert.equal(idFromName("???", "field", []), "field");
  assert.equal(idFromName("", "option", ["option"]), "option-2");
  assert.equal(nameText({ el: "  ", en: "Booking" }), "Booking");
});

test("a generated id always passes the schema's form id rule and stays short", () => {
  const long = "Μια πολύ μεγάλη φόρμα επικοινωνίας για ραντεβού με τον γιατρό και για ερωτήσεις".repeat(2);
  const id = idFromName(long, "form", []);
  assert.ok(id.length <= 40, id);
  assert.equal(idProblem(id, "form", []), null);
});

test("a typed id is refused when empty, not latin, or shared with a sibling — never when it only starts like one (MEDIA-01)", () => {
  assert.match(idProblem("", "form", []) ?? "", /κενό/);
  assert.match(idProblem("φόρμα 1", "form", []) ?? "", /λατινικά/);
  assert.match(idProblem("contact", "form", ["contact"]) ?? "", /άλλη φόρμα/);
  assert.match(idProblem("email", "field", ["email"]) ?? "", /άλλο πεδίο/);
  assert.match(idProblem("a", "option", ["a"]) ?? "", /άλλη επιλογή/);
  for (const typing of ["c", "co", "contact", "contactu", "contactus"].filter((text) => text !== "contact")) {
    assert.equal(idProblem(typing, "form", ["contact"]), null, `«${typing}» is fine while typing «contactus»`);
  }
  assert.equal(idProblem("contactus", "form", ["contact"]), null);
});

test("the id follows the name only while it is the one the old name made and the form is not in use", () => {
  const before = { el: "Νέα φόρμα", en: "" };
  const after = { el: "Κράτηση", en: "" };
  assert.equal(idAfterRename("nea-forma", before, after, "form", []), "kratisi");
  assert.equal(idAfterRename("nea-forma", before, after, "form", [], true), "nea-forma", "a form a section shows keeps its id");
  assert.equal(idAfterRename("contact", before, after, "form", []), "contact", "an id nobody generated is left alone");
  assert.equal(idAfterRename("nea-forma", before, after, "form", ["kratisi"]), "kratisi-2", "never onto a sibling's id");
  assert.equal(idAfterRename("nea-forma", before, { el: "", en: "" }, "form", []), "form", "an emptied name falls back to the plain word");
});

test("otherIds leaves out the row itself; the shown form stays inside the list after an undo (MEDIA-03)", () => {
  assert.deepEqual(otherIds([{ id: "a" }, { id: "b" }, { id: "c" }], 1), ["a", "c"]);
  assert.equal(shownIndex(2, 2), 1);
  assert.equal(shownIndex(0, 1), 0);
  assert.equal(shownIndex(0, 0), -1, "no form: no position");
});

test("«Ποια φόρμα» shows the form names, the id only where two forms share a name or have none (MEDIA-12)", () => {
  assert.deepEqual(
    formLabels([
      { id: "contact", name: { el: "Επικοινωνία" } },
      { id: "booking", name: { el: "Κράτηση" } },
      { id: "booking-2", name: { el: "Κράτηση" } },
      { id: "bare", name: { el: " " } },
    ]),
    { contact: "Επικοινωνία", booking: "Κράτηση (booking)", "booking-2": "Κράτηση (booking-2)", bare: "bare" },
  );
  const forms = [
    { id: "contact", name: { el: "Επικοινωνία" } },
    { id: "booking", name: { el: "Κράτηση" } },
  ];
  const html = editorHtml(
    createElement(
      FormNamesProvider,
      { forms },
      createElement(FormIdField, { path: "sections.contact-form.formId", value: "booking", formIds: ["contact", "booking"], onChange: () => undefined }),
    ),
    {} as never,
  );
  assert.match(html, /<option value="booking" selected="">Κράτηση<\/option>/);
  assert.match(html, /<option value="contact">Επικοινωνία<\/option>/);
  assert.doesNotMatch(html, />booking</);
});
