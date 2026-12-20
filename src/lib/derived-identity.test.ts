import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { derivedTexts, shownDerivedText } from "@/app/admin/derived-texts-context";
import { derivedSeoSiteName, effectiveSiteName, isBlankLocalized, withDerivedIdentity } from "@/lib/derived-identity";
import { createReaders } from "@/lib/readers";
import { narrowToDoctor, parseContent, type DoctorContent } from "@/lib/schema";

/** RS-UX-FIX-02 (audit UX-001): the business name and the search-engine name are derived until overridden. */

const EMPTY = { el: "", en: "" };
const EXAMPLE = narrowToDoctor(parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/content.json"), "utf8"))), "test");

function withIdentity(identity: Partial<DoctorContent["identity"]>, practice: Partial<DoctorContent["practice"]> = {}): DoctorContent {
  return { ...EXAMPLE, identity: { ...EXAMPLE.identity, ...identity }, practice: { ...EXAMPLE.practice, ...practice } };
}

test("the search-engine name is «name – specialty», in a language only when both have text in it", () => {
  const practice = { ...EXAMPLE.practice, doctorName: { el: " Δρ. Μαρία ", en: "Dr. Maria" }, specialty: { el: "Γαστρεντερολόγος", en: "" } };
  assert.deepEqual(derivedSeoSiteName(practice), { el: "Δρ. Μαρία – Γαστρεντερολόγος", en: "" });
  assert.equal(derivedSeoSiteName({ ...practice, doctorName: EMPTY }), null);
  assert.equal(derivedSeoSiteName({ ...practice, specialty: EMPTY }), null);
  assert.ok(isBlankLocalized({ el: " ", en: "\t" }) && isBlankLocalized(null) && !isBlankLocalized({ el: "", en: "x" }));
});

test("an empty business name is the doctor's name; a written one, and a stored «none», are never replaced", () => {
  const doctor = { doctorName: { el: "Δρ. Μαρία", en: "Dr. Maria" } };
  const derived = withDerivedIdentity(withIdentity({ name: EMPTY }, doctor));
  assert.deepEqual(derived.identity.name, doctor.doctorName);
  const own = withIdentity({ name: { el: "Ιατρείο Μαρίας", en: "" } }, doctor);
  assert.equal(withDerivedIdentity(own), own, "a document that derives nothing is the same object");
  const none = withIdentity({ seoSiteName: null }, doctor);
  assert.equal(withDerivedIdentity(none).identity.seoSiteName, null, "null stays «none»: an older site's pages do not change");
  const pair = withDerivedIdentity(withIdentity({ seoSiteName: EMPTY }, { ...doctor, specialty: { el: "Παθολόγος", en: "Internal Medicine" } }));
  assert.deepEqual(pair.identity.seoSiteName, { el: "Δρ. Μαρία – Παθολόγος", en: "Dr. Maria – Internal Medicine" });
  const typed = withIdentity({ seoSiteName: { el: "Δικό μου", en: "" } });
  assert.deepEqual(withDerivedIdentity(typed).identity.seoSiteName, { el: "Δικό μου", en: "" });
});

test("the readers draw the derived names, and the stored document keeps them empty", () => {
  const stored = withIdentity({ name: EMPTY, seoSiteName: EMPTY }, { doctorName: { el: "Δρ. Μαρία", en: "Dr. Maria" }, specialty: { el: "Παθολόγος", en: "Internal Medicine" } });
  const readers = createReaders(stored, { assertSample: false });
  assert.equal(readers.getBrand("el").name, "Δρ. Μαρία");
  assert.equal(readers.getBrand("en").name, "Dr. Maria");
  assert.equal(readers.getSeoSiteName("el"), "Δρ. Μαρία – Παθολόγος");
  assert.deepEqual(stored.identity.name, EMPTY);
  assert.equal(effectiveSiteName(stored), "Δρ. Μαρία");
  assert.equal(effectiveSiteName(withIdentity({ name: EMPTY }, { doctorName: EMPTY })), "");
});

test("the editor hints: the derived value of each empty field, none for a site that stores «none»", () => {
  const stored = withIdentity({ name: EMPTY, seoSiteName: EMPTY }, { doctorName: { el: "Δρ. Μαρία", en: "" }, specialty: { el: "Παθολόγος", en: "" } });
  const texts = derivedTexts(stored);
  assert.equal(texts["identity.name.el"].value.el, "Δρ. Μαρία");
  assert.equal(texts["identity.seoSiteName.el"].from, "doctorNameAndSpecialty");
  assert.equal(texts["sections.doctor-hero.doctorName"].from, "doctorName");
  assert.equal(texts["sections.doctor-hero.specialty"].value.el, "Παθολόγος");
  assert.equal("identity.seoSiteName.el" in derivedTexts({ ...stored, identity: { ...stored.identity, seoSiteName: null } }), false);
});

test("RS-UX-FIX-05: «Πλήρης διεύθυνση» hints the line its parts make while it is stored empty, and no hint once a line is stored", () => {
  const address = { street: "Εγνατίας 100", zip: "54623", area: "Κέντρο", city: "Θεσσαλονίκη", full: "" };
  const hint = derivedTexts({ ...EXAMPLE, contact: { ...EXAMPLE.contact, address } })["contact.address.full"];
  assert.equal(hint.value.el, "Εγνατίας 100, Κέντρο, 54623 Θεσσαλονίκη");
  assert.equal(hint.from, "addressParts");
  assert.equal(shownDerivedText(hint, EMPTY, "el"), "Εγνατίας 100, Κέντρο, 54623 Θεσσαλονίκη");
  assert.equal(shownDerivedText(hint, { el: "Το δικό μου κείμενο", en: "" }, "el"), null, "a stored line is what the site shows");
  const noParts = { street: "", zip: "", area: "", city: "", full: "" };
  assert.equal("contact.address.full" in derivedTexts({ ...EXAMPLE, contact: { ...EXAMPLE.contact, address: noParts } }), false);
});

test("a field draws the derived value only while it is empty in both languages, and only when there is one", () => {
  const derived = { value: { el: "Δρ. Μαρία", en: "" }, from: "doctorName" as const };
  assert.equal(shownDerivedText(derived, EMPTY, "el"), "Δρ. Μαρία");
  assert.equal(shownDerivedText(derived, EMPTY, "en"), "Δρ. Μαρία", "no English: the Greek, as the site shows");
  assert.equal(shownDerivedText(derived, { el: "Ιατρείο Μαρίας", en: "" }, "en"), null, "the Owner's Greek text is what the site shows");
  assert.equal(shownDerivedText({ ...derived, value: EMPTY }, EMPTY, "el"), null, "nothing to derive: no hint");
  assert.equal(shownDerivedText(null, EMPTY, "el"), null);
});

test("RS-UX-FIX-06: «Παραλήπτης φόρμας» hints the contact e-mail while it is empty, and nothing when the site has no contact e-mail", () => {
  const withEmail = derivedTexts({ ...EXAMPLE, contact: { ...EXAMPLE.contact, email: " info@iatreio.gr " } })["integrations.formDelivery.recipient"];
  assert.equal(withEmail.value.el, "info@iatreio.gr");
  assert.equal(withEmail.from, "contactEmail");
  assert.equal(shownDerivedText(withEmail, EMPTY, "el"), "info@iatreio.gr");
  assert.equal("integrations.formDelivery.recipient" in derivedTexts({ ...EXAMPLE, contact: { ...EXAMPLE.contact, email: null } }), false);
});
