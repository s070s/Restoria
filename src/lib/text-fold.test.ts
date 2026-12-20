import assert from "node:assert/strict";
import { test } from "node:test";
import { foldedEquals, foldText } from "./text-fold";

test("foldText: trimmed, one space, lower-case, no accents or diaeresis, final sigma as sigma", () => {
  assert.equal(foldText("  Συχνές   Ερωτήσεις "), "συχνεσ ερωτησεισ");
  assert.equal(foldText("ΣΥΧΝΕΣ ΕΡΩΤΗΣΕΙΣ"), "συχνεσ ερωτησεισ");
  assert.equal(foldText("Κορωνοϊός"), "κορωνοιοσ");
  assert.equal(foldText("ΐΰ"), "ιυ");
  assert.equal(foldText("Élan Crème"), "elan creme");
  assert.equal(foldText("Dr.\tSmith\n"), "dr. smith", "punctuation is kept; only whitespace is collapsed");
  assert.equal(foldText(""), "");
});

test("foldText treats composed and decomposed input alike", () => {
  const composed = "Παπαδόπουλος";
  const decomposed = composed.normalize("NFD");
  assert.notEqual(composed, decomposed);
  assert.equal(foldText(decomposed), foldText(composed));
});

test("foldedEquals: the type-to-confirm rule — case, accents and spacing never matter, blank never matches", () => {
  assert.equal(foldedEquals("ιατρείο παπαδόπουλου", "Ιατρείο Παπαδοπούλου"), true);
  assert.equal(foldedEquals(" ΙΑΤΡΕΙΟ  ΠΑΠΑΔΟΠΟΥΛΟΥ ", "Ιατρείο Παπαδοπούλου"), true);
  assert.equal(foldedEquals("dr-papadopoulos", "dr-papadopoulos"), true);
  assert.equal(foldedEquals("Ιατρείο", "Ιατρείο Παπαδοπούλου"), false);
  assert.equal(foldedEquals("", ""), false);
  assert.equal(foldedEquals("   ", "   "), false);
});
