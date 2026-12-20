import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRepoUiText, checkUiText } from "../../scripts/ui-text-scan.mjs";
import { driftedEnglish, EDITOR_GLOSSARY, retiredNameIn, type GlossaryEntry } from "./editor-glossary";
import { retiredEnglishIn } from "./test-fixtures/editor-glossary-english";
import { ENGLISH } from "./ui-text/english";

/**
 * The editor's glossary (RS-UX-FIX-08, UX-025): one name per fact, kept by `npm run lint:editor-labels`.
 */

test("a retired name is found alone, quoted in a sentence, and before its value; the glossary's own name never is", () => {
  assert.deepEqual(retiredNameIn("Φάκελος"), { retired: "Φάκελος", use: "Όνομα φακέλου" });
  assert.deepEqual(retiredNameIn("Ορίστε πρώτα το «Domain ιστότοπου» και δοκιμάστε ξανά."), { retired: "Domain ιστότοπου", use: "Τομέας" });
  assert.deepEqual(retiredNameIn("{look}Φάκελος: {slug}"), { retired: "Φάκελος", use: "Όνομα φακέλου" });
  assert.deepEqual(retiredNameIn("Νέος υποψήφιος"), { retired: "Νέος υποψήφιος", use: "Νέα καρτέλα πελάτη" });
  // Before a remark or an ellipsis too.
  assert.deepEqual(retiredNameIn("Φάκελος (το όνομα του φακέλου)"), { retired: "Φάκελος", use: "Όνομα φακέλου" });
  assert.deepEqual(retiredNameIn("Νέος υποψήφιος…"), { retired: "Νέος υποψήφιος", use: "Νέα καρτέλα πελάτη" });
  assert.deepEqual(retiredNameIn("Στο πεδίο Domain ιστότοπου (Ρυθμίσεις)"), { retired: "Domain ιστότοπου", use: "Τομέας" });
  // The dashboard's own «Νέος πελάτης…» and the sheet's title «Νέος πελάτης» are not retired names.
  assert.equal(retiredNameIn("Νέος πελάτης…"), null);
  assert.equal(retiredNameIn("Νέος πελάτης"), null);
  for (const entry of EDITOR_GLOSSARY) assert.equal(retiredNameIn(entry.name), null, `«${entry.name}» is its own glossary name`);
  // Words of an ordinary sentence are not names: «φάκελος» inside a sentence, «Έδρα» of another label.
  assert.equal(retiredNameIn("Ο φάκελος ανοίγει μόνο για ανάγνωση."), null);
  assert.equal(retiredNameIn("Στοιχεία ιστότοπου"), null, "a handover step's title is stored data, not a second name");
});

test("every fact of the audit's table has its one name, and no retired name is another fact's name", () => {
  const names = new Set(EDITOR_GLOSSARY.map((entry) => entry.name));
  assert.equal(names.size, EDITOR_GLOSSARY.length, "a name stands for one fact only");
  for (const entry of EDITOR_GLOSSARY) {
    for (const retired of entry.retired) assert.equal(names.has(retired), false, `«${retired}» is retired for «${entry.name}» but is a name too`);
  }
  for (const name of ["Όνομα φακέλου", "Τομέας", "Όνομα ιατρείου", "Σλόγκαν", "Έδρα", "Επωνυμία", "Αριθμός μητρώου", "Κωδικός Google", "Ρυθμίσεις ιστότοπου", "Νέος πελάτης…", "Νέα καρτέλα πελάτη", "Όνομα στη λίστα", "Δείγμα ιστότοπου"]) {
    assert.ok(names.has(name), `«${name}» is in the glossary`);
  }
});

test("the editing terms of the catalogue have their one name, and «Μπλοκ» is retired for «Κοινές ενότητες» (UXF-32 review)", () => {
  const english = new Map(EDITOR_GLOSSARY.map((entry) => [entry.name, entry.english]));
  assert.equal(english.get("Κοινές ενότητες"), "Shared sections");
  assert.equal(english.get("Ενότητες"), "Sections");
  assert.equal(english.get("Στοιχεία"), "Elements");
  assert.equal(english.get("Σύνθεση"), "Composition");
  assert.deepEqual(retiredNameIn("Μπλοκ «x»"), null, "a bare name inside a sentence is the lint's job, not a form");
  assert.deepEqual(retiredNameIn("«Μπλοκ»"), { retired: "Μπλοκ", use: "Κοινές ενότητες" });
  assert.deepEqual(retiredNameIn("Κοινόχρηστα μπλοκ: 3"), { retired: "Κοινόχρηστα μπλοκ", use: "Κοινές ενότητες" });
  assert.deepEqual(retiredNameIn("Κοινόχρηστη ενότητα"), { retired: "Κοινόχρηστη ενότητα", use: "Κοινές ενότητες" });
  assert.equal(english.get("Τμήματα κειμένου"), "Text parts");
  assert.deepEqual(retiredNameIn("Ενότητες κειμένου"), { retired: "Ενότητες κειμένου", use: "Τμήματα κειμένου" });
  // A lowercase body text such as «Αποθήκευση μπλοκ…» is caught by the interface-text test (ui-text-lint.test.ts).
  assert.deepEqual(retiredNameIn("Αποθήκευση μπλοκ και κλείσιμο"), null);
  assert.deepEqual(retiredNameIn("Στο «Κενό κουτί» βάλτε κείμενο"), { retired: "Κενό κουτί", use: "Σύνθεση" });
});

test("the vendor words of the publish plans are glossary names, and Brevo is the newsletter service (UXF2-B5-D, B5-08)", () => {
  const facts = new Map(EDITOR_GLOSSARY.map((entry) => [entry.name, entry.fact]));
  for (const name of ["Turnstile", "Worker", "Account ID", "DNS", "Super Administrator"]) assert.ok(facts.has(name), `«${name}» is in the glossary`);
  assert.match(facts.get("Brevo") ?? "", /newsletter/);
});

test("the English entries of the glossary's names are the glossary's English", () => {
  assert.deepEqual(
    driftedEnglish(ENGLISH).map((entry) => entry.name),
    [],
  );
  const wrong: GlossaryEntry[] = [{ fact: "x", name: "Τομέας", english: "Site domain", retired: [] }];
  assert.deepEqual(driftedEnglish(ENGLISH, wrong), wrong, "a different English is reported");
  assert.deepEqual(driftedEnglish({}, wrong), wrong, "a name without an English entry is reported");
});

test("UXF-40: duplicate, save-as-new, dark theme, legal details and the review removal have their one name (A8-01, A8-11, A8-13, A8-15)", () => {
  const english = new Map(EDITOR_GLOSSARY.map((entry) => [entry.name, entry.english]));
  assert.equal(english.get("Διπλότυπο ενότητας"), "Duplicate section");
  assert.equal(english.get("Διπλότυπο σελίδας…"), "Duplicate page…");
  assert.equal(english.get("Αποθήκευση ως νέα εικόνα"), "Save as new image");
  assert.equal(english.get("Αποθήκευση ως νέος ιστότοπος…"), "Save as new site…");
  assert.equal(english.get("Σκούρο θέμα"), "Dark theme");
  assert.equal(english.get("Νομικά στοιχεία"), "Legal details");
  assert.equal(english.get("Αφαίρεση βαθμολογίας"), "Remove rating");
  assert.deepEqual(retiredNameIn("Απόσυρση βαθμολογίας"), { retired: "Απόσυρση βαθμολογίας", use: "Αφαίρεση βαθμολογίας" });
  assert.deepEqual(retiredNameIn("Αντίγραφο ενότητας"), { retired: "Αντίγραφο ενότητας", use: "Διπλότυπο ενότητας" });
  assert.deepEqual(retiredNameIn("Αντίγραφο σελίδας…"), { retired: "Αντίγραφο σελίδας", use: "Διπλότυπο σελίδας…" });
  assert.deepEqual(retiredNameIn("Αποθήκευση αντιγράφου"), { retired: "Αποθήκευση αντιγράφου", use: "Αποθήκευση ως νέα εικόνα" });
  assert.deepEqual(retiredNameIn("Αποθήκευση αντιγράφου…"), { retired: "Αποθήκευση αντιγράφου…", use: "Αποθήκευση ως νέος ιστότοπος…" });
  assert.deepEqual(retiredNameIn("Σκοτεινό θέμα: το χρώμα"), { retired: "Σκοτεινό θέμα", use: "Σκούρο θέμα" });
  assert.deepEqual(retiredNameIn("Αφαίρεση στοιχείων επιχείρησης"), null, "the plain word is the retired-words test's job");
});

test("the interface-text check reports a retired name in a shown text, once, with the name to use", () => {
  const source = [`const label = "Όνομα επιχείρησης";`, `const fine = "Όνομα ιατρείου";`, `const kept = "Φάκελος"; // ui-text-keep`].join("\n");
  const english = { "Όνομα επιχείρησης": "Business name", "Όνομα ιατρείου": "Practice name", Φάκελος: "Folder" };
  const { problems } = checkUiText({ sources: { "src/app/admin/panel.tsx": source }, english, checkStale: false });
  assert.deepEqual(
    problems.map((problem: { kind: string; text: string }) => `${problem.kind} ${problem.text}`),
    ["retired «Όνομα επιχείρησης» → «Όνομα ιατρείου»"],
  );
});

test("UXF-42: the published state, the Cloudflare key, the sections and the Google labels have their one name; the older names are retired", () => {
  const english = new Map(EDITOR_GLOSSARY.map((entry) => [entry.name, entry.english]));
  assert.equal(english.get("Δημοσιευμένος"), "Published");
  assert.equal(english.get("Κλειδί Cloudflare"), "Cloudflare key");
  assert.equal(english.get("Ενότητες"), "Sections");
  assert.equal(english.get("Ειδικότητα στο Google"), "Specialty in Google");
  assert.deepEqual(retiredNameIn("Online"), { retired: "Online", use: "Δημοσιευμένος" });
  assert.deepEqual(retiredNameIn("Online (3)"), { retired: "Online", use: "Δημοσιευμένος" });
  assert.deepEqual(retiredNameIn("Online: 2 · Κατασκευάζονται: 1"), { retired: "Online", use: "Δημοσιευμένος" });
  assert.deepEqual(retiredNameIn("Κλειδί δημοσίευσης: Αποθηκεύτηκε"), { retired: "Κλειδί δημοσίευσης", use: "Κλειδί Cloudflare" });
  assert.deepEqual(retiredNameIn("Διάρθρωση"), { retired: "Διάρθρωση", use: "Ενότητες" });
  assert.deepEqual(retiredNameIn("στη «Διάρθρωση»"), { retired: "Διάρθρωση", use: "Ενότητες" });
  assert.deepEqual(retiredNameIn("Ειδικότητα SEO"), { retired: "Ειδικότητα SEO", use: "Ειδικότητα στο Google" });
  assert.deepEqual(retiredNameIn("Γλώσσα περιβάλλοντος"), { retired: "Γλώσσα περιβάλλοντος", use: "Γλώσσα επεξεργαστή" });
  for (const old of ["Σε σύνδεση", "Εκτός σύνδεσης", "Βιβλιοθήκη πολυμέσων", "Μενού: ΕΛ/EN", "Στοιχεία επιχείρησης (ΑΦΜ, ΓΕΜΗ)", "Αριθμός παραλλαγής"]) assert.notEqual(retiredNameIn(old), null, `«${old}» is retired`);
});

test("UXF-42 (B4-29, B2-30): «browser» is retired anywhere in a Greek text, and «Πίνακας ένταξης» for «Πίνακας παράδοσης»", () => {
  const english = new Map(EDITOR_GLOSSARY.map((entry) => [entry.name, entry.english]));
  assert.equal(english.get("Πρόγραμμα περιήγησης"), "Browser");
  assert.equal(english.get("Πίνακας παράδοσης"), "Handover board");
  for (const text of ["στον browser σας", "Άνοιγμα με το πρόγραμμα του Browser", "«browser»", "browser"]) {
    assert.deepEqual(retiredNameIn(text), { retired: "browser", use: "Πρόγραμμα περιήγησης" }, text);
  }
  assert.equal(retiredNameIn("στο πρόγραμμα περιήγησης"), null);
  assert.equal(retiredNameIn("Ο σύνδεσμος browserstack"), null, "only the whole word");
  assert.deepEqual(retiredNameIn("«Πίνακας ένταξης»"), { retired: "Πίνακας ένταξης", use: "Πίνακας παράδοσης" });
  assert.deepEqual(retiredNameIn("Πίνακας ένταξης"), { retired: "Πίνακας ένταξης", use: "Πίνακας παράδοσης" });
  const { problems } = checkUiText({ sources: { "src/app/admin/panel.tsx": `const a = "Ανοίξτε το στον browser";` }, english: {}, checkStale: false });
  assert.ok(problems.some((problem: { kind: string }) => problem.kind === "retired"), "the lint reports it");
});

test("UXF-42: no Greek text of this repository's interface keeps a retired name (the lint's own scan)", () => {
  const { problems } = checkRepoUiText(process.cwd(), ENGLISH);
  const retired = problems.filter((problem: { kind: string }) => problem.kind === "retired");
  assert.deepEqual(
    retired.map((problem: { file: string; text: string }) => `${problem.file} ${problem.text}`),
    [],
  );
});

test("UXF2-B8-E (B8-01, B8-05): the quickstart file has one name, «αρχείο δεδομένων» is retired in every case and form, and the plans' words are glossary names", () => {
  const english = new Map(EDITOR_GLOSSARY.map((entry) => [entry.name, entry.english]));
  assert.equal(english.get("Αρχείο γρήγορης έναρξης"), "Quickstart file");
  for (const old of ["Αρχείο δεδομένων", "Εισαγωγή αρχείου δεδομένων…", "σε ένα αρχείο δεδομένων", "τα αρχεία δεδομένων του φακέλου"]) {
    assert.deepEqual(retiredNameIn(old)?.use, "Αρχείο γρήγορης έναρξης", old);
  }
  assert.equal(retiredNameIn("Ενημέρωση από αρχείο γρήγορης έναρξης…"), null);
  for (const [name, englishName] of [["Αποθετήριο", "Repository"], ["Μηχανή", "Engine"], ["Κλειδί κατασκευής", "Build key"], ["Nameservers", "Nameservers"], ["Sitemap", "Sitemap"], ["Canonical", "Canonical"], ["Search Console", "Search Console"]]) {
    assert.equal(english.get(name), englishName, name);
  }
});

test("UXF2-B8-E (B8-14): the stems catch the inflected and lower-case retired names; the glossary's own names and plain «βιβλιοθήκη» pass", () => {
  assert.equal(retiredNameIn("…της Βιβλιοθήκης πολυμέσων…")?.use, "Πολυμέσα");
  assert.equal(retiredNameIn("από τη βιβλιοθήκη πολυμέσων")?.use, "Πολυμέσα");
  assert.equal(retiredNameIn("Χωρίς κλειδιά δημοσίευσης·")?.use, "Κλειδί Cloudflare");
  assert.equal(retiredNameIn("Η γλώσσα περιβάλλοντος δεν στάλθηκε")?.use, "Γλώσσα επεξεργαστή");
  assert.equal(retiredNameIn("Ο αριθμός παραλλαγής πρέπει")?.use, "Παραλλαγή εμφάνισης");
  assert.equal(retiredNameIn("Η βιβλιοθήκη κρατά μόνο εικόνες"), null, "the component library is another thing");
  for (const entry of EDITOR_GLOSSARY) assert.equal(retiredNameIn(entry.name), null, entry.name);
});

test("UXF2-B8-E (B8-14): a retired English name is found in any case", () => {
  assert.deepEqual(retiredEnglishIn("Publishing key: Saved"), { retired: "Publishing key", use: "Cloudflare key" });
  assert.deepEqual(retiredEnglishIn("the online site"), { retired: "online site", use: "Published" });
  assert.equal(retiredEnglishIn("Cloudflare key: Saved"), null);
});
