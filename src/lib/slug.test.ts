import assert from "node:assert/strict";
import { test } from "node:test";
import { greeklishSlug, SLUG_MAX_LENGTH, SLUG_PATTERN, slugFormatProblem } from "./slug";

test("greeklishSlug: the dialogs' own examples", () => {
  assert.equal(greeklishSlug("Συχνές ερωτήσεις"), "syxnes-erotiseis");
  assert.equal(greeklishSlug("Δρ. Παπαδόπουλος"), "dr-papadopoulos");
  assert.equal(greeklishSlug("Η πρώτη σας επίσκεψη"), "i-proti-sas-episkepsi");
});

test("greeklishSlug: one Latin spelling per letter, capitals and accents included", () => {
  assert.equal(greeklishSlug("ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ"), "avgdezithiklmnksoprstyfxpso");
  assert.equal(greeklishSlug("άέήίόύώ ϊϋΐΰ"), "aeiioyo-iyiy");
  assert.equal(greeklishSlug("Ψυχίατρος"), "psyxiatros");
  assert.equal(greeklishSlug("Θεσσαλονίκη"), "thessaloniki");
  assert.equal(greeklishSlug("ΟΔΟΣ"), "odos", "a capital final sigma");
});

test("greeklishSlug: the digraphs, split by an accent on the first vowel or a diaeresis on the second", () => {
  assert.equal(greeklishSlug("Ουρολόγος"), "ourologos");
  assert.equal(greeklishSlug("Αύγουστος"), "avgoustos");
  assert.equal(greeklishSlug("αύριο"), "avrio");
  assert.equal(greeklishSlug("Ευχαριστούμε"), "efxaristoume");
  assert.equal(greeklishSlug("Ευαγγελία"), "evangelia");
  assert.equal(greeklishSlug("ευ"), "ef", "at the end of a word");
  assert.equal(greeklishSlug("ηύρα"), "ivra");
  assert.equal(greeklishSlug("άυλος"), "aylos");
  assert.equal(greeklishSlug("αϋπνία"), "aypnia");
  assert.equal(greeklishSlug("Κορωνοϊός"), "koronoios");
  assert.equal(greeklishSlug("Άγκυρα"), "agkyra");
  assert.equal(greeklishSlug("σφίγξ"), "sfinks");
  assert.equal(greeklishSlug("συγχαρητήρια"), "synxaritiria");
  assert.equal(greeklishSlug("Μπαλκόνι"), "balkoni");
  assert.equal(greeklishSlug("λάμπα"), "lampa");
  assert.equal(greeklishSlug("Ντομάτα"), "ntomata");
});

test("greeklishSlug: Latin text, digits and punctuation", () => {
  assert.equal(greeklishSlug("Dr. Smith & Co."), "dr-smith-co");
  assert.equal(greeklishSlug("Élan Crème"), "elan-creme");
  assert.equal(greeklishSlug("Ιατρείο 2 — Γλυφάδα"), "iatreio-2-glyfada");
  assert.equal(greeklishSlug("  --Κέντρο--  "), "kentro");
  assert.equal(greeklishSlug("2ο Ιατρείο"), "o-iatreio", "a slug starts with a letter");
  assert.equal(greeklishSlug("!!!"), "");
  assert.equal(greeklishSlug(""), "");
});

test("greeklishSlug: a long name is cut at a word boundary", () => {
  const long = greeklishSlug("Ιατρείο ".repeat(20));
  assert.ok(long.length <= SLUG_MAX_LENGTH);
  assert.ok(long.startsWith("iatreio-iatreio"));
  assert.ok(!long.endsWith("-"));
  assert.match(long, SLUG_PATTERN);
  assert.equal(greeklishSlug("α".repeat(80)), "a".repeat(SLUG_MAX_LENGTH), "no boundary: a hard cut");
  assert.equal(greeklishSlug("Συχνές ερωτήσεις", 10), "syxnes");
});

test("every greeklishSlug result that is not empty passes the pattern", () => {
  for (const name of ["Συχνές ερωτήσεις", "Dr. Smith & Co.", "2ο Ιατρείο", "Ιατρείο ".repeat(20), "Ευχαριστούμε!"]) {
    const slug = greeklishSlug(name);
    assert.equal(slugFormatProblem(slug), null, name);
  }
});

test("slugFormatProblem: the one Greek sentence for a wrong shape, and the length limit", () => {
  const shape = "Χρησιμοποιήστε μικρά λατινικά γράμματα, αριθμούς και παύλες, με γράμμα στην αρχή.";
  assert.equal(slugFormatProblem("dr-papadopoulos"), null);
  assert.equal(slugFormatProblem("a1-b2"), null);
  for (const bad of ["", "A", "1a", "a--b", "a-", "-a", "a b", "a.b", "ά"]) assert.equal(slugFormatProblem(bad), shape, bad);
  assert.equal(slugFormatProblem("a".repeat(SLUG_MAX_LENGTH)), null);
  assert.equal(slugFormatProblem("a".repeat(SLUG_MAX_LENGTH + 1)), "Χρησιμοποιήστε έως 63 χαρακτήρες.");
});

test("slugFormatProblem: a Windows device name is refused with its own sentence, a path-like one by shape", () => {
  const windows = "Αυτό το όνομα δεν επιτρέπεται στα Windows· διαλέξτε άλλο.";
  const shape = "Χρησιμοποιήστε μικρά λατινικά γράμματα, αριθμούς και παύλες, με γράμμα στην αρχή.";
  for (const device of ["aux", "con", "nul", "prn", "com1", "lpt9", "com0", "lpt0"]) assert.equal(slugFormatProblem(device), windows, device);
  for (const path of ["..", "../x", "a\\b", "C:/x"]) assert.equal(slugFormatProblem(path), shape, path);
  for (const fine of ["console", "auxiliary", "com10", "home", "about"]) assert.equal(slugFormatProblem(fine), null, fine);
});
