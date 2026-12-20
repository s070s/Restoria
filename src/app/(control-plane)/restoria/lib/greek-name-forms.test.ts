import assert from "node:assert/strict";
import { test } from "node:test";
import { greekNameForms, surnameOf } from "./greek-name-forms";

/** A doctor's name in the three cases a page text uses (finding 14 of the test handover). */

test("a man's given name and surname decline; the title stays", () => {
  const forms = greekNameForms("Δρ. Ιωάννης Παπαδόπουλος");
  assert.equal(forms.female, false);
  assert.equal(forms.title, "Δρ.");
  assert.deepEqual(forms.full, {
    nominative: "Δρ. Ιωάννης Παπαδόπουλος",
    genitive: "Δρ. Ιωάννη Παπαδόπουλου",
    accusative: "Δρ. Ιωάννη Παπαδόπουλο",
  });
  assert.deepEqual(forms.short, { nominative: "Δρ. Παπαδόπουλος", genitive: "Δρ. Παπαδόπουλου", accusative: "Δρ. Παπαδόπουλο" });
  assert.equal(greekNameForms("Κώστας Γεωργίου").full.genitive, "Κώστα Γεωργίου", "-ας → -α; a surname in -ου stays");
});

test("a woman's given name takes «ς» in the genitive; her surname never declines", () => {
  const forms = greekNameForms("Δρ. Ελένη Παπαδάκη");
  assert.equal(forms.female, true);
  assert.deepEqual(forms.full, { nominative: "Δρ. Ελένη Παπαδάκη", genitive: "Δρ. Ελένης Παπαδάκη", accusative: "Δρ. Ελένη Παπαδάκη" });
  assert.deepEqual(forms.short, { nominative: "Δρ. Παπαδάκη", genitive: "Δρ. Παπαδάκη", accusative: "Δρ. Παπαδάκη" });
  assert.equal(greekNameForms("Μαρία Ιωαννίδου").full.genitive, "Μαρίας Ιωαννίδου");
});

test("capitals decline in capitals; a name without a title has the whole name as its short form", () => {
  assert.equal(greekNameForms("ΓΙΩΡΓΟΣ ΝΙΚΟΛΑΟΥ").full.accusative, "ΓΙΩΡΓΟ ΝΙΚΟΛΑΟΥ");
  assert.equal(greekNameForms("Γιώργος Νικολάου").short.genitive, "Γιώργου Νικολάου");
  assert.equal(surnameOf("Dr. Ioannis Papadopoulos"), "Papadopoulos");
});
