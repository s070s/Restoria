import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { driftedEnglish, EDITOR_GLOSSARY } from "@/lib/editor-glossary";
import { ENGLISH } from "@/lib/ui-text/english";
import { FIRST_BUILD_TIME, LATER_BUILD_TIME } from "./publish-copy";
import { WORDS_DIALOG_TITLE, WORD_LINES, wordsYouWillSee } from "./words-copy";

/** «Γλωσσάρι» (UXF-41, R-098): the publish dialogs' list of vendor and technical words, from the glossary. */

/** The words UXF2-B8-E (B8-05) added: the ones the Owner has to act on in the plans and the handover guide. */
const NEW_WORDS = ["Αποθετήριο", "Μηχανή", "Κλειδί κατασκευής", "Nameservers", "Sitemap", "Canonical", "Search Console"];

test("every word the dialog explains is an entry of the glossary, in the order the dialog shows them", () => {
  const words = wordsYouWillSee();
  assert.deepEqual(
    words.map((word) => word.entry.name),
    ["Cloudflare", "Κλειδί Cloudflare", "GitHub", "Brevo", "Turnstile", "Τομέας", "DNS", "Κατασκευή", "Worker", "workers.dev", "Account ID", "Super Administrator", ...NEW_WORDS],
  );
  for (const word of words) {
    assert.ok(EDITOR_GLOSSARY.includes(word.entry), `«${word.entry.name}» is the glossary's own entry`);
    assert.ok(word.line.length > 0 && !word.line.includes("\n"), `«${word.entry.name}» has one line`);
  }
  assert.equal(new Set(WORD_LINES.map((word) => word.name)).size, WORD_LINES.length, "each word once");
});

test("each line, the title and the glossary's names have their English", () => {
  for (const word of wordsYouWillSee()) assert.ok(ENGLISH[word.line], `English for «${word.line}»`);
  assert.equal(WORDS_DIALOG_TITLE, "Γλωσσάρι");
  assert.equal(ENGLISH[WORDS_DIALOG_TITLE], "Glossary");
  assert.equal(ENGLISH["Κατασκευή"], "Build");
  assert.deepEqual(driftedEnglish(ENGLISH).map((entry) => entry.name), [], "Latin names are their own English; the Greek ones agree");
});

test("workers.dev is explained once, as the temporary Cloudflare address", () => {
  const line = wordsYouWillSee().find((word) => word.entry.name === "workers.dev")?.line ?? "";
  assert.match(line, /προσωρινή διεύθυνση του Cloudflare/);
  assert.match(ENGLISH[line] ?? "", /temporary Cloudflare address/);
});

// UXF2-B5-D (B5-08): Brevo is the newsletter service; the contact form's emails go through Cloudflare. Five words the
// dialogs used as if known get their line.
test("the list has the nineteen words, Brevo is the newsletter service, and the new words are explained", () => {
  const words = wordsYouWillSee();
  assert.equal(words.length, 19); // UXF3-C14-P added «Κλειδί Cloudflare»
  const names = words.map((word) => word.entry.name);
  for (const name of ["Turnstile", "Worker", "Account ID", "DNS", "Super Administrator"]) assert.ok(names.includes(name), `«${name}» is explained`);
  const brevo = words.find((word) => word.entry.name === "Brevo")?.line ?? "";
  assert.match(brevo, /newsletter/);
  assert.doesNotMatch(brevo, /στέλνει τα email της φόρμας/);
  assert.match(brevo, /Τα email της φόρμας επικοινωνίας τα στέλνει το Cloudflare/);
  assert.match(EDITOR_GLOSSARY.find((entry) => entry.name === "Brevo")?.fact ?? "", /newsletter/);
});

/** Every string literal of the control plane's publish, lib and components folders (no tests, no comment lines). */
function controlPlaneLiterals(): { where: string; text: string }[] {
  const folders = [join(import.meta.dirname, "..", "publish"), import.meta.dirname, join(import.meta.dirname, "..", "components")];
  const literal = /"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
  const found: { where: string; text: string }[] = [];
  for (const folder of folders) {
    for (const file of readdirSync(folder).filter((name) => /\.tsx?$/.test(name) && !name.includes(".test."))) {
      const lines = readFileSync(join(folder, file), "utf8").split(/\r?\n/);
      lines.forEach((line, index) => {
        if (/^\s*(\/\/|\/\*|\*)/.test(line)) return;
        for (const text of line.match(literal) ?? []) found.push({ where: `${file}:${index + 1}`, text });
      });
    }
  }
  return found;
}

const GREEK_LETTER = /[α-ωά-ώΑ-ΩΆ-Ώ]/;
/** A branch name said bare in a sentence; «(main)» in brackets, next to what it holds, is allowed (review R2, R3). */
const BARE_BRANCH = /(?<![(\w./-])(?:main|restoria-draft)(?![)\w/-])/;

// B5-09: the lines of a plan the Owner confirms never say «κλάδος» (the branch names stay in code and the audit log)
// and never «Worker » before a name.
test("no Owner-facing Greek string of the control plane says «κλάδος», and none names a «Worker …»", () => {
  const offences = controlPlaneLiterals()
    .filter(({ text }) => /κλάδ|Κλάδ/.test(text) || /Worker (?:\$\{|\{|«)/.test(text))
    .map(({ where, text }) => `${where} ${text.slice(0, 80)}`);
  assert.deepEqual(offences, []);
});

test("no Greek string of the control plane names a branch bare («main», «restoria-draft») (UXF2-B5-D review)", () => {
  const offences = controlPlaneLiterals()
    .filter(({ text }) => GREEK_LETTER.test(text) && BARE_BRANCH.test(text))
    .map(({ where, text }) => `${where} ${text.slice(0, 80)}`);
  assert.deepEqual(offences, []);
});

// Both ways: every listed word is a glossary entry (none dropped), every vendor word of the glossary (a Latin name that
// is its own English) is listed, and every listed word is one a control-plane text really shows.
test("the list and the glossary's vendor words are the same words, and each is used by a control-plane text (UXF2-B5-D review)", () => {
  assert.equal(wordsYouWillSee().length, WORD_LINES.length, "no listed word is dropped for want of a glossary entry");
  const listed = new Set(WORD_LINES.map((word) => word.name));
  const vendorWords = EDITOR_GLOSSARY.filter((entry) => entry.english === entry.name && !GREEK_LETTER.test(entry.name)).map((entry) => entry.name);
  assert.deepEqual(vendorWords.filter((name) => !listed.has(name)), [], "every vendor word of the glossary has its line");
  const texts = controlPlaneLiterals()
    .filter(({ where }) => !where.startsWith("words-copy.ts:"))
    .map(({ text }) => text);
  // A word inside a sentence is written in lower case («το αποθετήριο»), so the match ignores the case.
  const unused = [...listed].filter((name) => !texts.some((text) => text.toLowerCase().includes(name.toLowerCase())));
  assert.deepEqual(unused, [], "every listed word appears in a control-plane text");
});

test("no English entry is keyed by a Greek text that says «κλάδος»", () => {
  assert.deepEqual(Object.keys(ENGLISH).filter((greek) => /κλάδ|Κλάδ/.test(greek)), []);
});

// UXF2-B8-E (B8-05): the seven words of the plans and the guide that were missing, with an English twin each.
test("the list explains the repository, the engine, the build key, nameservers, the sitemap, canonical and Search Console, each in the glossary and in English (B8-05)", () => {
  const words = wordsYouWillSee();
  const names = words.map((word) => word.entry.name);
  for (const name of NEW_WORDS) assert.ok(names.includes(name), `«${name}» is explained`);
  const english = new Map(words.map((word) => [word.entry.name, word.entry.english]));
  assert.equal(english.get("Αποθετήριο"), "Repository");
  assert.equal(english.get("Μηχανή"), "Engine");
  assert.equal(english.get("Κλειδί κατασκευής"), "Build key");
  for (const word of words) assert.ok(ENGLISH[word.line], `English for «${word.line}»`);
  // The names the lines point at are the commands' own names.
  const engine = words.find((word) => word.entry.name === "Μηχανή")?.line ?? "";
  assert.match(engine, /«Αναβάθμιση μηχανής…»/);
  const buildKey = words.find((word) => word.entry.name === "Κλειδί κατασκευής")?.line ?? "";
  assert.match(buildKey, /«Εκτύπωση οδηγίας κλειδιού κατασκευής…»/);
});

// UXF3-C14-P (C1-16): the header and the card say «Κλειδί Cloudflare», so the list explains that name too.
test("the list explains «Κλειδί Cloudflare», the key the header and the card name, and says where it is saved", () => {
  const key = wordsYouWillSee().find((word) => word.entry.name === "Κλειδί Cloudflare");
  assert.ok(key, "«Κλειδί Cloudflare» is explained");
  assert.equal(key.line, "Ο κωδικός του δικού σας λογαριασμού Cloudflare που επιτρέπει στη Restoria να δημοσιεύει· τον αποθηκεύετε μία φορά στις «Ρυθμίσεις δημοσίευσης…».");
  assert.equal(ENGLISH[key.line], "The code from your own Cloudflare account that lets Restoria publish; you save it once in “Publish settings…”.");
});

test("the Turnstile line says «του Cloudflare», not «της Cloudflare» (B8-18)", () => {
  const line = wordsYouWillSee().find((word) => word.entry.name === "Turnstile")?.line ?? "";
  assert.match(line, /έλεγχος του Cloudflare/);
  assert.doesNotMatch(line, /της Cloudflare/);
  assert.equal(Object.keys(ENGLISH).filter((greek) => /έλεγχος της Cloudflare/.test(greek)).length, 0);
});

test("a build takes «συνήθως 4–5 λεπτά» the first time and «συνήθως 2–3» after, and no line says «≈» (B8-29)", () => {
  const line = wordsYouWillSee().find((word) => word.entry.name === "Κατασκευή")?.line ?? "";
  // The publish messages' two build times (`publish-copy.ts`), so the list never says a later build takes as long as the first.
  assert.match(line, new RegExp(`πρώτη φορά ${FIRST_BUILD_TIME}`));
  assert.match(line, new RegExp(`μετά ${LATER_BUILD_TIME}`));
  for (const word of wordsYouWillSee()) assert.ok(!word.line.includes("≈"), word.entry.name);
});
