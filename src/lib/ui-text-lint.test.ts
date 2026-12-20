import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkRepoUiText, checkUiText, listUiTextFiles, scanUiText, UI_TEXT_NOT_INTERFACE_FILES, unlistedGreekFiles } from "../../scripts/ui-text-scan.mjs";
import { MANUALS } from "./docs-map";
import { readManual } from "./test-fixtures/docs-check";
import { retiredNameIn } from "./editor-glossary";
import { retiredEnglishIn } from "./test-fixtures/editor-glossary-english";
import { skipInSiteRepository } from "./test-fixtures/site-repository";
import { ENGLISH, ENGLISH_AREAS } from "./ui-text/english";

/**
 * The interface-text half of `npm run lint:editor-labels` (plan 39 W3, `scripts/ui-text-scan.mjs`), on small
 * source fixtures: what counts as a shown Greek text, what is left out, and what the check reports.
 */

const kinds = (source: string) => scanUiText(source).problems.map((problem: { kind: string; text: string }) => `${problem.kind}: ${problem.text}`);
const texts = (source: string) => scanUiText(source).texts.map((text: { text: string; exempt: boolean }) => `${text.exempt ? "exempt" : "key"}: ${text.text}`);

test("string literals with Greek are keys; comments, regular expressions and Latin strings are not", () => {
  const source = [
    `// «Αποθήκευση» in a comment`,
    `/* «Άκυρο» in a block comment */`,
    `const a = "Αποθήκευση";`,
    `const b = 'Άκυρο';`,
    "const c = `Κλείσιμο`;",
    `const d = "Save";`,
    `const e = /^(?:Παραλλαγή\\s*)?#?(\\d+)$/i.exec(x);`,
    `const f = (x) => /Ελληνικά/.test(x);`,
    `const g = "Γραμμή \\"με\\" εισαγωγικά";`,
  ].join("\n");
  assert.deepEqual(texts(source), ["key: Αποθήκευση", "key: Άκυρο", "key: Κλείσιμο", 'key: Γραμμή "με" εισαγωγικά']);
  assert.deepEqual(kinds(source), []);
});

test("site-text defaults ({ el: … }) and kept lines need no entry; a kept file is skipped", () => {
  const source = [
    `const defaults = { title: { el: "Υπηρεσίες", en: "Services" }, "el": "Ναι" };`,
    `const tab = { el: "ΕΛ", en: "EN" };`,
    `const button = "ΕΛ"; // ui-text-keep`,
    `// ui-text-keep: the language's own name`,
    `const name = "Ελληνικά";`,
    `const shown = "Αποθήκευση";`,
  ].join("\n");
  assert.deepEqual(texts(source), ["exempt: Υπηρεσίες", "exempt: Ναι", "exempt: ΕΛ", "exempt: ΕΛ", "exempt: Ελληνικά", "key: Αποθήκευση"]);
  assert.deepEqual(scanUiText(`// ui-text-keep-file: a letter to the Doctor\nconst a = \`Γεια ${"$"}{name}\`;`), { keptFile: true, texts: [], problems: [] });
});

test("templates with ${} and Greek, Greek JSX text and Greek joined with + are problems", () => {
  const source = [
    "const a = `Αφαιρέθηκε: ${name}`;",
    "const b = `Latin ${name} only`;",
    "const css = `.x { color: ${P.ink}; } /* «N commits πίσω» */`;",
    `const c = "Η πρώτη πρόταση. " + "Η δεύτερη.";`,
    `const d = "Όνομα: " + name;`,
    `const e = ui("Μία πρόταση.") + ui("Άλλη.");`,
    `const view = <p className="x">Φόρτωση…</p>;`,
    `const more = <div>`,
    `  Πολλές {count} γραμμές`,
    `  κειμένου`,
    `</div>;`,
    `const quiet = <p>Don't stop</p>;`,
    `const wrapped = <p>{ui("Γεια")}</p>;`,
  ].join("\n");
  assert.deepEqual(kinds(source), [
    "joined: Η πρώτη πρόταση. ",
    "joined: Η δεύτερη.",
    "joined: Όνομα: ",
    "template: Αφαιρέθηκε: ${…}",
    "jsx: Φόρτωση…",
    "jsx: Πολλές",
    "jsx: γραμμές κειμένου",
  ]);
});

test("a template's text after a nested ${} with braces and strings is still read", () => {
  const source = "const a = `Πρώτο ${cond ? { x: \"Μέσα\" }.x : `εσωτερικό`} τέλος`;\nconst b = \"Μετά\";";
  assert.deepEqual(kinds(source), ["template: Πρώτο ${…} τέλος"]);
  assert.deepEqual(texts(source), ["key: Μέσα", "key: εσωτερικό", "key: Μετά"]);
});

test("the check: missing, stale and placeholder problems; --only shows one folder", () => {
  const sources = {
    "src/app/admin/a.tsx": `const a = "Αποθήκευση"; const b = "Νέο κείμενο";`,
    "src/app/admin/b.tsx": `const c = "Αλλού";`,
    "src/lib/c.ts": "const d = `Μετρητής ${n}`;",
  };
  const english = { "Αποθήκευση": "Save", "Αλλού": "Elsewhere {x}", "Παλιό κείμενο": "Old text" };
  const all = checkUiText({ sources, english });
  assert.deepEqual(
    all.problems.map((problem: { file: string; kind: string; text: string }) => `${problem.file} ${problem.kind} ${problem.text}`),
    [
      "src/app/admin/a.tsx missing Νέο κείμενο",
      "src/lib/c.ts template Μετρητής ${…}",
      "src/lib/ui-text/en placeholders Αλλού",
      "src/lib/ui-text/en stale Παλιό κείμενο",
    ],
  );

  const own = checkUiText({ sources, english: { "Αποθήκευση": "Save", "Αλλού": "Elsewhere" }, only: "src/app/admin/" });
  assert.deepEqual(
    own.problems.map((problem: { file: string; kind: string }) => `${problem.file} ${problem.kind}`),
    ["src/app/admin/a.tsx missing"],
  );
});

test("the scanned files: editor folders and listed libs, never tests, fixtures or the public site", () => {
  const root = mkdtempSync(join(tmpdir(), "ui-text-lint-"));
  try {
    const write = (file: string, text: string) => {
      mkdirSync(join(root, file, ".."), { recursive: true });
      writeFileSync(join(root, file), text);
    };
    write("src/app/admin/panel.tsx", `const a = "Αποθήκευση";`);
    write("src/app/admin/panel.test.tsx", `const a = "Τεστ";`);
    write("src/app/(control-plane)/restoria/lib/copy.ts", `const a = "Δημοσίευση";`);
    write("src/app/(control-plane)/restoria/publish/operations-fixture.ts", `const a = "Φόρμα";`);
    write("src/lib/field-specs/text.ts", `const a = "Τίτλος";`);
    write("src/lib/field-labels.ts", `const a = "Ελληνικά";`);
    write("src/lib/slug.ts", `const letters = { α: "a" };`);
    write("src/components/sections/hero.tsx", `const a = "Ιατρείο";`);
    assert.deepEqual(listUiTextFiles(root), [
      "src/app/(control-plane)/restoria/lib/copy.ts",
      "src/app/admin/panel.tsx",
      "src/lib/field-labels.ts",
      "src/lib/field-specs/text.ts",
    ]);
    const result = checkRepoUiText(root, { "Αποθήκευση": "Save", "Δημοσίευση": "Publish" });
    assert.equal(result.fileCount, 4);
    assert.deepEqual(
      result.problems.map((problem: { file: string; text: string }) => `${problem.file} ${problem.text}`),
      ["src/lib/field-labels.ts Ελληνικά", "src/lib/field-specs/text.ts Τίτλος"],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a Greek text in a file the scan does not cover fails, unless the file is named as content (with a reason)", () => {
  const root = mkdtempSync(join(tmpdir(), "ui-text-lint-unlisted-"));
  try {
    const write = (file: string, text: string) => {
      mkdirSync(join(root, file, ".."), { recursive: true });
      writeFileSync(join(root, file), text);
    };
    write("src/lib/new-check.ts", `export const PROBLEM = "Κάτι πήγε στραβά.";`);
    write("src/lib/page-kinds.ts", `export const TITLE = "Πολυμέσα";`); // named in UI_TEXT_NOT_INTERFACE_FILES
    write("src/lib/slug.ts", `const letters = { α: "a" };`);
    write("src/lib/ui-text/en/common.ts", `export const EN = { "Αποθήκευση": "Save" };`);
    write("src/lib/field-labels.test.ts", `const a = "Τεστ";`);
    write("src/app/[locale]/page.tsx", `export const a = "Αρχική";`);
    write("src/app/newroute/page.tsx", `export default () => <p>Γεια σας</p>;`);
    write("src/components/sections/hero.tsx", `const a = "Ιατρείο";`);
    write("src/lib/el-default.ts", `export const defaults = { title: { el: "Υπηρεσίες", en: "Services" } };`);
    const unlisted = unlistedGreekFiles(root, new Set<string>());
    assert.deepEqual(
      unlisted.map((problem: { file: string; kind: string }) => `${problem.kind} ${problem.file}`).sort(),
      ["unlisted src/app/newroute/page.tsx", "unlisted src/lib/new-check.ts"],
    );
    const result = checkRepoUiText(root, {});
    assert.deepEqual(
      result.problems.map((problem: { kind: string; file: string }) => `${problem.kind} ${problem.file}`).sort(),
      ["unlisted src/app/newroute/page.tsx", "unlisted src/lib/new-check.ts"],
    );
    assert.equal(checkRepoUiText(root, {}, "src/app/").problems.length, 1, "--only narrows the unlisted files too");
    for (const reason of Object.values(UI_TEXT_NOT_INTERFACE_FILES)) assert.ok(String(reason).length > 10, "every exception says why");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("this repository: every Greek text is covered by the scan or named as content", () => {
  const { problems } = checkRepoUiText(process.cwd(), ENGLISH);
  assert.deepEqual(
    problems.map((problem: { kind: string; file: string; text: string }) => `${problem.kind} ${problem.file} ${problem.text}`),
    [],
  );
});

test("a site repository (no control plane) skips the stale check but still reports missing English", () => {
  const root = mkdtempSync(join(tmpdir(), "ui-text-lint-site-"));
  try {
    mkdirSync(join(root, "src/app/admin"), { recursive: true });
    writeFileSync(join(root, "src/app/admin/panel.tsx"), `const a = "Αποθήκευση"; const b = "Νέο";`);
    const english = { "Αποθήκευση": "Save", "Ενημέρωση ιστότοπων": "Update sites" };
    const result = checkRepoUiText(root, english);
    assert.deepEqual(
      result.problems.map((problem: { kind: string; text: string }) => `${problem.kind} ${problem.text}`),
      ["missing Νέο"],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ---- one name for a shared section (UXF-32 review) -----------------------------------------------------------

/** «μπλοκ» in any case, but not «μπλοκαρισμένη» (a blocked IP address in the Brevo text: another word). */
const RETIRED_BLOCK_WORD = /μπλοκ(?!αρ)/i;

test("the block word is found in any case and form, and «μπλοκαρισμένη» is another word", () => {
  for (const text of ["Αποθήκευση μπλοκ…", "Μπλοκ «x»", "Κοινόχρηστο μπλοκ", "ΜΠΛΟΚ", "το μπλοκ"]) assert.match(text, RETIRED_BLOCK_WORD, text);
  for (const text of ["Κοινές ενότητες", "μπλοκαρισμένη διεύθυνση IP"]) assert.doesNotMatch(text, RETIRED_BLOCK_WORD, text);
});

test("no Greek text the editor shows says «μπλοκ»: it is «κοινή ενότητα» (R-070); stored block ids are Latin and never match", () => {
  const root = process.cwd();
  const found: string[] = [];
  for (const file of listUiTextFiles(root)) {
    const source = readFileSync(join(root, file), "utf8");
    for (const text of scanUiText(source).texts as { text: string; line: number }[]) {
      if (RETIRED_BLOCK_WORD.test(text.text)) found.push(`${file}:${text.line} ${text.text}`);
    }
  }
  assert.deepEqual(found, []);
  const inEnglishKeys = Object.keys(ENGLISH).filter((greek) => RETIRED_BLOCK_WORD.test(greek));
  assert.deepEqual(inEnglishKeys, [], "an English entry keyed by a retired text");
});

/**
 * UXF-40 (glossary 1, editor side): words the editor's own texts no longer use. The control plane's texts are another
 * lane's (UXF-41), so only the editor's folders and libs are read here, and the English files of the editor.
 */
const RETIRED_EDITOR_WORDS: readonly { word: RegExp; use: string }[] = [
  { word: /επιχείρησ|Επιχείρησ|επιχειρήσ/, use: "«ιατρείο» (the office), «Νομικά στοιχεία» for ΑΦΜ/ΔΟΥ/ΓΕΜΗ" },
  { word: /σκοτειν(?:ό|ού) θέμα/i, use: "«σκούρο θέμα»" },
  { word: /^Σκοτεινό(?: χρώμα)?$/, use: "«Σκούρο» / «Σκούρο χρώμα»" },
  { word: /(?:[Κκ]άντε|κάνετε) κλικ|κλικ σε /, use: "«Πατήστε …»" },
  { word: /τσεκάρ/, use: "«σημειώστε» / «αφαιρέστε το σημάδι»" },
  { word: /ανοίξτε το «Διακοσμητική»|[Κκ]λείστε το αν|Αν το κλείσετε|κλείστε αυτόν τον διακόπτη/, use: "«ενεργοποιήστε» / «απενεργοποιήστε»" },
  { word: /απόσυρ|αποσύρ/i, use: "«Αφαίρεση» / «αφαιρέστε»" },
  { word: /^Αντίγραφο$|Αντίγραφο (?:ενότητας|σελίδας)|Αποθήκευση αντιγράφου/, use: "«Διπλότυπο …» / «Αποθήκευση ως νέα εικόνα» / «Αποθήκευση ως νέος ιστότοπος…»" },
  { word: /^Λάθος$|«Λάθος»/, use: "«Σφάλμα»" },
  { word: /μετακίνηση, αντίγραφο|Το αντίγραφο παίρνει/, use: "«διπλότυπο» (the menu item is «Διπλότυπο ενότητας / σελίδας»)" },
  { word: /^Εισαγωγικό κείμενο$/, use: "«Πρόλογος» (the one name of `intro`)" },
  { word: /^Ξανά$/, use: "«Άλλη παραλλαγή»" },
  { word: /^Ακύρωση$/, use: "«Άκυρο»" },
];

test("UXF-40: the retired words list is empty in the editor's Greek texts", () => {
  const root = process.cwd();
  const found: string[] = [];
  for (const file of listUiTextFiles(root)) {
    if (file.startsWith("src/app/(control-plane)/")) continue;
    const source = readFileSync(join(root, file), "utf8");
    for (const text of scanUiText(source).texts as { text: string; line: number; exempt: boolean }[]) {
      if (text.exempt) continue;
      for (const { word, use } of RETIRED_EDITOR_WORDS) {
        if (word.test(text.text)) found.push(`${file}:${text.line} «${text.text.slice(0, 60)}» → ${use}`);
      }
    }
  }
  assert.deepEqual(found, []);
});

test("UXF-40: the retired words catch lower case, capitals and every verb form", () => {
  const caught = (sample: string) => RETIRED_EDITOR_WORDS.some(({ word }) => word.test(sample));
  for (const sample of ["σκοτεινό θέμα", "Σκοτεινό θέμα", "σκοτεινού θέματος", "Αν την αποσύρετε", "Αποσύρθηκε: {name}.", "Απόσυρση", "η απόσυρση", "αποσύρουν"]) {
    assert.ok(caught(sample), sample);
  }
  for (const sample of ["σκούρο θέμα", "Αφαιρέθηκε: {name}.", "Αφαίρεση βαθμολογίας"]) assert.ok(!caught(sample), sample);
});

test("UXF-40: no Greek key of the listed pairs shares its English value with the other (R-181, R-185)", () => {
  const pairs: [string, string][] = [
    ["Κινητό", "Τηλέφωνο"],
    ["Παρουσίαση", "Εισαγωγή"],
    ["Παρουσίαση", "Πρόλογος"],
    ["Σφάλμα", "Λάθος"],
    ["Σκούρο θέμα", "Σκοτεινό θέμα"],
    ["Αποθηκεύτηκε", "Αποθηκευμένοι συνδυασμοί"],
    ["Αντιγραφή", "Διπλότυπο ενότητας"],
    ["Αντιγραφή", "Αποθήκευση ως νέα εικόνα"],
  ];
  const sharing = pairs.filter(([first, second]) => ENGLISH[first] !== undefined && ENGLISH[first] === ENGLISH[second]).map(([first, second]) => `${first} / ${second}: ${ENGLISH[first]}`);
  assert.deepEqual(sharing, []);
  assert.equal(ENGLISH["Παρουσίαση"], "Presentation");
  assert.equal(ENGLISH["Κινητό"], "Mobile");
});

test("UXF-40: the editor's English says «office» and «Press», never «business», «Click» or «Tap» (A8-13, A8-23)", () => {
  const found: string[] = [];
  for (const area of ["admin", "labels", "field-specs", "common"]) {
    for (const [greek, english] of Object.entries(ENGLISH_AREAS[area])) {
      if (/\bbusiness\b|\bpractice\b|\b[Cc]lick (?:a|an|the|it)\b|\bclicked\b|\bclicks\b|\b[Tt]ap\b/.test(english)) found.push(`${area}: ${greek.slice(0, 50)} → ${english.slice(0, 70)}`);
    }
  }
  assert.deepEqual(found, []);
});

// ---- publish and control-plane words (UXF-41) -----------------------------------------------------------------

/** «χτίζεται», «χτίσιμο», «θα χτιστεί»: a build is «κατασκευή» (R-098). */
const RETIRED_BUILD_WORD = /χτ[ιί][ζσστ]/i;
/** «Σε σύνδεση» / «Εκτός σύνδεσης» for a site shown or hidden read as a network state (R-102). */
const RETIRED_ONLINE_WORDS = /(?:σε|εκτός) σύνδεσης?/i;

test("the retired build and connection words are found in any case", () => {
  for (const text of ["Χτίζεται…", "Το χτίσιμο απέτυχε", "θα χτιστεί ξανά", "Χτίζονται: 2"]) assert.match(text, RETIRED_BUILD_WORD, text);
  for (const text of ["Κατασκευάζεται…", "Νέα κατασκευή"]) assert.doesNotMatch(text, RETIRED_BUILD_WORD, text);
  for (const text of ["Σε σύνδεση", "Εκτός σύνδεσης…", "είναι εκτός σύνδεσης"]) assert.match(text, RETIRED_ONLINE_WORDS, text);
  for (const text of ["Σύνδεση τομέα…", "Δεν ήταν δυνατή η σύνδεση με το GitHub"]) assert.doesNotMatch(text, RETIRED_ONLINE_WORDS, text);
});

test("no Greek text of the publish and control-plane screens says «χτίζεται», «χτίσιμο», «Σε σύνδεση» or «Εκτός σύνδεσης»; their English keys neither (R-098, R-102)", () => {
  const root = process.cwd();
  const found: string[] = [];
  for (const file of listUiTextFiles(root)) {
    const source = readFileSync(join(root, file), "utf8");
    for (const text of scanUiText(source).texts as { text: string; line: number }[]) {
      if (RETIRED_BUILD_WORD.test(text.text) || RETIRED_ONLINE_WORDS.test(text.text)) found.push(`${file}:${text.line} ${text.text.slice(0, 80)}`);
    }
  }
  assert.deepEqual(found, []);
  const inEnglishKeys = Object.keys(ENGLISH).filter((greek) => RETIRED_BUILD_WORD.test(greek) || RETIRED_ONLINE_WORDS.test(greek));
  assert.deepEqual(inEnglishKeys, [], "an English entry keyed by a retired text");
});

// ---- publish and control-plane words, second round (UXF-41 review) ----------------------------------------------------

/** The files of the control plane and its ui-text: UXF-40's editor files (`src/app/admin`, `en/admin.ts`) are its own. */
const CONTROL_PLANE_FILE = /^src\/app\/\(control-plane\)\/|^src\/lib\/ui-text\/en\/(?:publish|control-plane)\.ts$|^src\/lib\/(?:go-public|clients|rating-scan|handover|clients-copy|dashboard-copy)\.ts$/;
/**
 * Retired words of the control-plane texts: «τσεκάρετε» (tick is «σημειώστε»), «Κλείσιμο workers.dev» (the step is «Απενεργοποίηση
 * workers.dev», R-095), a duplicate as «αντίγραφο» (it is «διπλότυπο»; a save as a new site is «νέος ιστότοπος», R-093), «σύνδεση»
 * for reaching GitHub or DoctorAnytime (it is «πρόσβαση», R-102), «Λάθος» as the part mark (it is «Σφάλμα») and «Απόσυρση» of a review
 * (it is «Αφαίρεση»).
 */
const RETIRED_CONTROL_PLANE_WORDS = /(?<!ξε)τσεκάρ|Κλείσιμο workers\.dev|Αντίγραφο του «|Αντίγραφο υπάρχοντος|Αποθήκευση ως αντίγραφο|Το αντίγραφο δεν πήρε|οπότε το αντίγραφο θα έχει|Δεν υπάρχει σύνδεση με το GitHub|σύνδεση με το DoctorAnytime|σημάδι «Λάθος»|με «Απόσυρση»|^Ακύρωση$|σύνδεση στο διαδίκτυο|επανέλθει η σύνδεση|^Αντίγραφο τώρα$/;

test("the retired control-plane words are found", () => {
  for (const text of ["τσεκάρετε «Νομικές σελίδες»", "Κλείσιμο workers.dev", "Αντίγραφο του «Δρ. Α»", "Αποθήκευση ως αντίγραφο", "Δεν υπάρχει σύνδεση με το GitHub", "με το σημάδι «Λάθος»", "με «Απόσυρση» στην κάρτα", "Ακύρωση", "Ελέγξτε τη σύνδεση στο διαδίκτυο", "μόλις επανέλθει η σύνδεση.", "Αντίγραφο τώρα"]) {
    assert.match(text, RETIRED_CONTROL_PLANE_WORDS, text);
  }
  for (const text of ["σημειώστε «Νομικές σελίδες»", "Απενεργοποίηση workers.dev", "Διπλότυπο του «Δρ. Α»", "Αποθήκευση ως νέος ιστότοπος", "Δεν υπάρχει πρόσβαση στο GitHub", "με το σημάδι «Σφάλμα»", "με «Αφαίρεση»", "Άκυρο", "Ελέγξτε την πρόσβαση στο internet", "μόλις επανέλθει η πρόσβαση στο GitHub.", "Αντίγραφο ασφαλείας τώρα"]) {
    assert.doesNotMatch(text, RETIRED_CONTROL_PLANE_WORDS, text);
  }
});

test("no Greek text of the control plane uses a retired word of the second UXF-41 round (R-093, R-095, R-102, V-A8 terms)", () => {
  const root = process.cwd();
  const found: string[] = [];
  for (const file of listUiTextFiles(root).filter((name: string) => CONTROL_PLANE_FILE.test(name))) {
    const source = readFileSync(join(root, file), "utf8");
    for (const text of scanUiText(source).texts as { text: string; line: number }[]) {
      if (RETIRED_CONTROL_PLANE_WORDS.test(text.text)) found.push(`${file}:${text.line} ${text.text.slice(0, 80)}`);
    }
  }
  assert.deepEqual(found, []);
});

test("the English of the publish and control-plane texts speaks of the doctor as «their», never «his» or «him» (R-183)", async () => {
  const publish = (await import("./ui-text/en/publish")).EN;
  const controlPlane = (await import("./ui-text/en/control-plane")).EN;
  const gendered = [...Object.entries(publish), ...Object.entries(controlPlane)].filter(([, english]) => /\b(?:his|him|himself)\b|\bthe Doctor\b/.test(english));
  assert.deepEqual(gendered.map(([greek]) => greek.slice(0, 60)), []);
});

test("one retired name is never written twice in a row: «Νέα κατασκευή» and «Νέα κατασκευή» name two buttons, the row's and the window's (L2)", () => {
  const root = process.cwd();
  const doubled = /«Νέα κατασκευή»[,;]? (?:and|or|και|ή)? ?«Νέα κατασκευή»/;
  const files = ["src/app/(control-plane)/restoria/publish/provision-builds.ts", "src/app/(control-plane)/restoria/publish/site-publish.ts", "src/app/(control-plane)/restoria/publish/domain-finish.ts", "src/app/(control-plane)/restoria/publish/site-domain.test.ts"];
  const manuals = ["playbook", "editorGuide", "runbook"] as const;
  const found = [
    ...manuals.filter((id) => doubled.test(readManual(root, id))).map((id) => MANUALS[id]),
    ...files.filter((file) => doubled.test(readFileSync(join(root, file), "utf8"))),
  ];
  assert.deepEqual(found, []);
  assert.ok(!readManual(root, "editorGuide").includes("κοινό……"), "one ellipsis");
});

// ---- the last glossary pass (UXF-42) ---------------------------------------------------------------------------------

/**
 * «online» for a published site is «δημοσιευμένος» (B1-29, B5-04). Booking online («ραντεβού online», «κράτηση online»,
 * «Κλείστε online») is another thing, and «Έλεγχος online» is a handover step whose title is stored in the client's tasks.
 */
const PUBLISHED_STATE_ONLINE = /(?<!ραντεβού |κράτησης |Κλείστε |Συμβουλή |κράτηση |κουμπί |Κουμπί )\b[Oo]nline\b(?! κράτηση| ραντεβού| ή τηλεφωνικά|:\/\/)/;
// UXF2-B8-E narrowed the exemption to the booking phrases, and only the phrase itself is skipped: a sentence that also says the
// published-state «online» is caught. The stored step title «Έλεγχος online» (`ONLINE_TASK`) is exempt by its exact text in
// `client-rules.ts` only, so a shown sentence that says «έλεγχος online» is caught too.
const BOOKING_ONLINE = /ραντεβού online|κράτησης online|κράτηση online|Online κράτηση|Online ραντεβού|Κλείστε online|κλείστε online|Συμβουλή Online|Online ή τηλεφωνικά|κουμπί online|Κουμπί online/g;
/** Whether a text says «online» for a published site once its booking phrases are left out. */
const saysPublishedOnline = (text: string) => PUBLISHED_STATE_ONLINE.test(text.replace(BOOKING_ONLINE, ""));
const STORED_TITLES_FILE = "src/app/(control-plane)/restoria/lib/client-rules.ts";
// Read as text, not imported: `client-rules.ts` is a Restoria-only path, and a site repository runs this file without it.
const STORED_TITLES_SKIP = skipInSiteRepository(`${STORED_TITLES_FILE} is a Restoria-only path`);
const STORED_TITLES_SOURCE = existsSync(STORED_TITLES_FILE) ? readFileSync(STORED_TITLES_FILE, "utf8") : "";
const ONLINE_TASK = /export const ONLINE_TASK = "([^"]+)";/.exec(STORED_TITLES_SOURCE)?.[1];
/** Whether a text is the client records' stored step title, in the file that holds it. */
const isStoredTitle = (file: string, text: string) => file === STORED_TITLES_FILE && text === ONLINE_TASK;

test("the published-state «online» is found; booking online and the stored step title are not", { skip: STORED_TITLES_SKIP }, () => {
  assert.equal(ONLINE_TASK, "Έλεγχος online", `${STORED_TITLES_FILE} no longer exports ONLINE_TASK as one string`);
  for (const text of ["Online", "Online ({n})", "Ο online ιστότοπος δεν άλλαξε.", "Έκδοση online: {live}.", "δεν βγήκε online"]) assert.match(text, PUBLISHED_STATE_ONLINE, text);
  for (const text of ["Κλείστε ραντεβού online", "Κουμπί online κράτησης", "Δημοσιευμένος"]) assert.doesNotMatch(text, PUBLISHED_STATE_ONLINE, text);
  // UXF2-B8-E: a sentence that says «έλεγχος online» is a real violation now; only the stored title itself is exempt.
  for (const text of ["Ο έλεγχος online δεν πέτυχε.", "Έλεγχος online: πέτυχε"]) {
    assert.ok(saysPublishedOnline(text), text);
    assert.equal(isStoredTitle(STORED_TITLES_FILE, text), false, text);
  }
  assert.equal(isStoredTitle(STORED_TITLES_FILE, "Έλεγχος online"), true);
  assert.equal(isStoredTitle("src/app/admin/panel.tsx", "Έλεγχος online"), false, "a shown text is never exempt");
  // UXF2-B8-E review: a booking phrase no longer hides a published-state «online» in the same text.
  assert.ok(saysPublishedOnline("Κλείστε ραντεβού online· ο online ιστότοπος δεν άλλαξε."));
  for (const booking of ["Κλείστε ραντεβού online", "Online ραντεβού ή κράτηση online", "Συμβουλή Online"]) assert.equal(saysPublishedOnline(booking), false, booking);
});

test("no Greek text of the control plane says «online» for a published site, and no English key is built on it (B1-29, B5-04)", { skip: STORED_TITLES_SKIP }, () => {
  const root = process.cwd();
  const found: string[] = [];
  for (const file of listUiTextFiles(root)) {
    const source = readFileSync(join(root, file), "utf8");
    for (const text of scanUiText(source).texts as { text: string; line: number }[]) {
      if (saysPublishedOnline(text.text) && !isStoredTitle(file, text.text)) found.push(`${file}:${text.line} ${text.text.slice(0, 80)}`);
    }
  }
  assert.deepEqual(found, []);
  const inEnglishKeys = Object.keys(ENGLISH).filter((greek) => saysPublishedOnline(greek) && greek !== ONLINE_TASK);
  assert.deepEqual(inEnglishKeys, [], "an English entry keyed by a retired text");
});

/** The toolbar's «Διάρθρωση» is «Ενότητες» (B3-22), in every case: «Διάρθρωση», «Διάρθρωσης», «διάρθρωση». */
const RETIRED_OUTLINE_WORD = /διάρθρωσ/i;

test("the outline word is found in any case and form", () => {
  for (const text of ["Διάρθρωση", "στη «Διάρθρωση»", "της «Διάρθρωσης»", "όταν βρίσκεστε στη διάρθρωση"]) assert.match(text, RETIRED_OUTLINE_WORD, text);
  assert.doesNotMatch("Ενότητες", RETIRED_OUTLINE_WORD);
});

test("no Greek text of the editor says «Διάρθρωση», and no English key is built on it (B3-22)", () => {
  const root = process.cwd();
  const found: string[] = [];
  for (const file of listUiTextFiles(root)) {
    const source = readFileSync(join(root, file), "utf8");
    for (const text of scanUiText(source).texts as { text: string; line: number }[]) {
      if (RETIRED_OUTLINE_WORD.test(text.text)) found.push(`${file}:${text.line} ${text.text.slice(0, 80)}`);
    }
  }
  assert.deepEqual(found, []);
  assert.deepEqual(Object.keys(ENGLISH).filter((greek) => RETIRED_OUTLINE_WORD.test(greek)), []);
});

test("«Κλειδί δημοσίευσης» is «Κλειδί Cloudflare» in every key and text; the permission list says «άδειες» (B5-17)", () => {
  const found = Object.keys(ENGLISH).filter((greek) => greek.includes("Κλειδί δημοσίευσης") || greek.includes("αυτά τα δικαιώματα"));
  assert.deepEqual(found, []);
  assert.equal(ENGLISH["Κλειδί Cloudflare"], "Cloudflare key");
  assert.equal(ENGLISH["Το κλειδί χρειάζεται αυτές τις άδειες:"], "The key needs these permissions:");
});

/** The search engine is «το Google»: «στο Google», «για το Google», never «στη Google» / «τη Google» (lead note, B2-08). */
const FEMININE_GOOGLE = /(?<!\p{L})(?:στη|τη|της) Google/u;

test("the feminine «η Google» is found; «στο Google» is not", () => {
  for (const text of ["Τίτλος στη Google", "για τη Google", "στη Google…"]) assert.match(text, FEMININE_GOOGLE, text);
  assert.doesNotMatch("Τίτλος στο Google", FEMININE_GOOGLE);
});

test("no Greek text of the editor says «στη Google» or «τη Google», and no English key is built on it (B2-08)", () => {
  const root = process.cwd();
  const found: string[] = [];
  for (const file of listUiTextFiles(root)) {
    const source = readFileSync(join(root, file), "utf8");
    for (const text of scanUiText(source).texts as { text: string; line: number }[]) {
      if (FEMININE_GOOGLE.test(text.text)) found.push(`${file}:${text.line} ${text.text.slice(0, 80)}`);
    }
  }
  assert.deepEqual(found, []);
  assert.deepEqual(Object.keys(ENGLISH).filter((greek) => FEMININE_GOOGLE.test(greek)), []);
});

test("«Γλώσσα περιβάλλοντος» and the SEO labels are gone from every English key (B1-13, B2-08)", () => {
  const found = Object.keys(ENGLISH).filter((greek) => /Γλώσσα περιβάλλοντος|(?:Τίτλος|Περιγραφή|Ειδικότητα) SEO/.test(greek));
  assert.deepEqual(found, []);
});

/** The retired key and language names inside a sentence, in any case and number («κλειδιά δημοσίευσης», «η γλώσσα περιβάλλοντος»). */
const RETIRED_IN_SENTENCES = /κλειδ(?:ί|ιά|ιού) δημοσίευσης|γλώσσα περιβάλλοντος/i;

test("UXF-42 review: no Greek text names the key «κλειδί δημοσίευσης» or the «γλώσσα περιβάλλοντος» inside a sentence (B5-17, B1-13)", () => {
  for (const text of ["Χωρίς κλειδιά δημοσίευσης· …", "Η γλώσσα περιβάλλοντος δεν στάλθηκε σωστά"]) assert.match(text, RETIRED_IN_SENTENCES, text);
  const root = process.cwd();
  const found: string[] = [];
  for (const file of listUiTextFiles(root)) {
    const source = readFileSync(join(root, file), "utf8");
    for (const text of scanUiText(source).texts as { text: string; line: number }[]) {
      if (RETIRED_IN_SENTENCES.test(text.text)) found.push(`${file}:${text.line} ${text.text.slice(0, 80)}`);
    }
  }
  assert.deepEqual(found, []);
  assert.deepEqual(Object.keys(ENGLISH).filter((greek) => RETIRED_IN_SENTENCES.test(greek)), []);
});

// ---- English typography (UXF-42, R-184) -------------------------------------------------------------------------

/** The editor's English is US English (color, organization, center), as the audit's decision says: these are the British forms. */
// UXF3-C5-E (C5-06): the medical specialties too (anaesthesiology, gynaecology, haematology, orthopaedics, paediatrics).
const BRITISH_FORMS = /\b(?:colour\w*|organis\w*|centre\w*|centred|behaviour\w*|neighbour\w*|authoris\w*|recognis\w*|licence|favour\w*|catalogue|initialis\w*|customis\w*|minimis\w*|summaris\w*|optimis\w*|\w*(?:anaesth|gynaec|haemat|orthopaed|paediat)\w*)\b/gi;
const VENDOR_SPELLINGS = /Authorised IPs/g;

test("no English value of the editor uses Greek quote marks « » (R-184): “…” are the English quotes", () => {
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    for (const [greek, english] of Object.entries(entries)) if (/[«»]/.test(english)) found.push(`${area}: ${greek.slice(0, 50)} → ${english.slice(0, 70)}`);
  }
  assert.deepEqual(found, []);
});

test("no English value of the editor uses a British spelling (R-184): color, organization, center", () => {
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    // «Authorised IPs» is the name of a setting on Brevo's own screen, written as Brevo writes it.
    for (const [greek, english] of Object.entries(entries).map(([key, value]) => [key, value.replace(VENDOR_SPELLINGS, "")])) {
      const british = english.match(BRITISH_FORMS) ?? [];
      if (british.length > 0) found.push(`${area}: ${greek.slice(0, 40)} → ${british.join(", ")}`);
    }
  }
  assert.deepEqual(found, []);
});

test("UXF3-C5-E: the new-site specialty presets use US spellings (Orthopedic, Pediatric)", () => {
  const presets = readFileSync(join(process.cwd(), "src/app/(control-plane)/restoria/lib/specialties.ts"), "utf8");
  assert.deepEqual(presets.match(BRITISH_FORMS) ?? [], []);
});

test("UXF3-C5-F (C5-07): “email” is one word in the editor's English and in the site's English messages", () => {
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    for (const [greek, english] of Object.entries(entries)) if (/\be-mail\b/i.test(english)) found.push(`${area}: ${greek.slice(0, 50)} → ${english.slice(0, 70)}`);
  }
  const siteEnglish = readFileSync(join(process.cwd(), "src/messages/en.json"), "utf8");
  if (/\be-mail\b/i.test(siteEnglish)) found.push("src/messages/en.json");
  assert.deepEqual(found, []);
});

test("UXF3-C5-H (C5-15): no English value of the editor uses a contraction (doesn't, can't, it's): help texts are written out", () => {
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    for (const [greek, english] of Object.entries(entries)) {
      if (/\b\w+n't\b|\b(?:it's|you're|you'll|we're)\b/i.test(english)) found.push(`${area}: ${greek.slice(0, 40)} → ${english.slice(0, 70)}`);
    }
  }
  assert.deepEqual(found, []);
});

// The intake form is its own repository; its half of R-187 is checked there.
test("the brand is spelled DoctorAnytime in the quick-start catalogue (R-187)", () => {
  const catalogue = readFileSync(join(process.cwd(), "src/app/(control-plane)/restoria/lib/quickstart-catalogue.ts"), "utf8");
  assert.ok(!/\["Doctoranytime", "Doctoranytime"\]/.test(catalogue), "the catalogue's brand pair");
  assert.ok(catalogue.includes('["DoctorAnytime", "DoctorAnytime"]'));
});

// ---- UXF2-B8-E: the stricter lints (B8-04, B8-08, B8-14, B8-15, B8-18, B8-23, B8-24, B8-29, B8-33) ----------------------

/** Every Greek text the editor shows, with its file and line: the lints below read them once. */
function shownTexts(): { file: string; line: number; text: string }[] {
  const root = process.cwd();
  return listUiTextFiles(root).flatMap((file: string) =>
    (scanUiText(readFileSync(join(root, file), "utf8")).texts as { text: string; line: number }[]).map(({ text, line }) => ({ file, line, text })),
  );
}
const where = (found: { file: string; line: number; text: string }) => `${found.file}:${found.line} ${found.text.slice(0, 80)}`;

/** The vendor's name is neuter in Greek: «του Cloudflare», «στο Cloudflare», never «της Cloudflare» / «η Cloudflare» (B8-18). «η Google» as the company stays (map-consent texts). */
const FEMININE_CLOUDFLARE = /(?<!\p{L})(?:της|στην|στη|την|τη|η) Cloudflare/iu;

test("the feminine «της Cloudflare» is found (the old words-copy and brevo-key texts); «του Cloudflare» and «η Google» as the company are not (B8-18)", () => {
  for (const old of ["Ο έλεγχος της Cloudflare που κρατά τα προγράμματα spam έξω", "(Turnstile της Cloudflare)", "στη Cloudflare", "Η Cloudflare", "από την Cloudflare", "στην Cloudflare"]) assert.match(old, FEMININE_CLOUDFLARE, old);
  for (const fine of ["Ο έλεγχος του Cloudflare", "στο Cloudflare", "η Google λαμβάνει τη διεύθυνση IP"]) assert.doesNotMatch(fine, FEMININE_CLOUDFLARE, fine);
});

test("no Greek text of the editor says «της Cloudflare», and no English key is built on it (B8-18)", () => {
  assert.deepEqual(shownTexts().filter((found) => FEMININE_CLOUDFLARE.test(found.text)).map(where), []);
  assert.deepEqual(Object.keys(ENGLISH).filter((greek) => FEMININE_CLOUDFLARE.test(greek)), []);
});

test("the stems of the retired names catch every case and inflection, and the glossary's own names pass (B8-14)", () => {
  const old: [string, string][] = [
    ["Διαλέξτε την από τη βιβλιοθήκη πολυμέσων.", "Πολυμέσα"],
    ["μια διαδρομή της Βιβλιοθήκης πολυμέσων", "Πολυμέσα"],
    ["Χωρίς κλειδιά δημοσίευσης· ο λογαριασμός επιλέγεται", "Κλειδί Cloudflare"],
    ["Το κλειδί δημοσίευσης λείπει", "Κλειδί Cloudflare"],
    ["Η γλώσσα περιβάλλοντος δεν στάλθηκε σωστά", "Γλώσσα επεξεργαστή"],
    ["Ο αριθμός παραλλαγής πρέπει να είναι από 1 έως 9", "Παραλλαγή εμφάνισης"],
    ["Ενημέρωση από ένα αρχείο δεδομένων", "Αρχείο γρήγορης έναρξης"],
    ["Ο φάκελος έχει δύο αρχεία δεδομένων", "Αρχείο γρήγορης έναρξης"],
    // UXF2-B8-E review: the forms where Greek moves the accent, and capitals, which drop it.
    ["των βιβλιοθηκών πολυμέσων", "Πολυμέσα"],
    ["ΒΙΒΛΙΟΘΗΚΗ ΠΟΛΥΜΕΣΩΝ", "Πολυμέσα"],
    ["ΓΛΩΣΣΑ ΠΕΡΙΒΑΛΛΟΝΤΟΣ", "Γλώσσα επεξεργαστή"],
    ["ΚΛΕΙΔΙ ΔΗΜΟΣΙΕΥΣΗΣ", "Κλειδί Cloudflare"],
    ["ΑΡΙΘΜΟΣ ΠΑΡΑΛΛΑΓΗΣ", "Παραλλαγή εμφάνισης"],
    ["ΑΡΧΕΙΟ ΔΕΔΟΜΕΝΩΝ", "Αρχείο γρήγορης έναρξης"],
  ];
  for (const [text, use] of old) assert.equal(retiredNameIn(text)?.use, use, text);
  for (const fine of ["από τα «Πολυμέσα»", "Χωρίς κλειδί Cloudflare", "Η γλώσσα επεξεργαστή", "Η παραλλαγή εμφάνισης πρέπει", "ένα αρχείο γρήγορης έναρξης", "Η βιβλιοθήκη κρατά μόνο εικόνες"]) assert.equal(retiredNameIn(fine), null, fine);
});

test("no English value keeps a retired English name: «Publishing key», «online site», «media library» (B8-14)", () => {
  for (const old of ["Publishing key: not saved", "the online site stays", "from the Media library"]) assert.notEqual(retiredEnglishIn(old), null, old);
  assert.equal(retiredEnglishIn("Cloudflare key: not saved on this computer"), null);
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    for (const [greek, english] of Object.entries(entries)) if (retiredEnglishIn(english)) found.push(`${area}: ${greek.slice(0, 50)} → ${english.slice(0, 70)}`);
  }
  assert.deepEqual(found, []);
});

test("the group of the online presence is «Online presence», never «Presence online» (B8-14)", () => {
  assert.equal(ENGLISH["Διαδίκτυο"], "Online presence");
  assert.deepEqual(Object.values(ENGLISH).filter((english) => /Presence online/i.test(english)), []);
});

/** `«${` in a text the editor shows: the quote marks follow the language only through `quoted()` (B8-08). */
const QUOTED_TEMPLATE = "«${";
/**
 * Greek-only on purpose or the helper itself: the printed Greek pack, the Greek email, `quoted()`, and `example-identity.ts`,
 * whose `practiceGenitive` writes the Greek content of a new site (the example site's rewrites, the Greek service texts), which
 * keeps «» in either editor language; that file has no editor text.
 */
const QUOTED_TEMPLATE_ALLOWED = [
  "src/lib/ui-text/index.ts",
  "src/app/(control-plane)/restoria/lib/handover-pack.ts",
  "src/app/(control-plane)/restoria/lib/client-email.ts",
  "src/app/(control-plane)/restoria/lib/example-identity.ts",
];

test("a source that writes «${ in a shown text is found; the allowed files exist and are only the Greek-only ones (B8-08)", () => {
  assert.ok("const message = ui(`Το αρχείο «${name}» λείπει`);".includes(QUOTED_TEMPLATE));
  assert.ok(!"const message = quoted(name);".includes(QUOTED_TEMPLATE));
  for (const allowed of QUOTED_TEMPLATE_ALLOWED) assert.ok(existsSync(join(process.cwd(), allowed)), `${allowed} exists`);
});

test("no shown source builds «${…}» by hand: it is `quoted()`, which follows the language (B8-08)", () => {
  const root = process.cwd();
  const found: string[] = [];
  for (const file of listUiTextFiles(root)) {
    // A test kit builds fixtures for the tests; it shows nothing.
    if (QUOTED_TEMPLATE_ALLOWED.includes(file) || file.includes(".testkit.")) continue;
    readFileSync(join(root, file), "utf8")
      .split(/\r?\n/)
      .forEach((line, index) => {
        if (!/^\s*(\/\/|\/\*|\*)/.test(line) && line.includes(QUOTED_TEMPLATE)) found.push(`${file}:${index + 1} ${line.trim().slice(0, 80)}`);
      });
  }
  assert.deepEqual(found, []);
});

test("no Greek text says «≈»: a build takes «συνήθως 2–3 λεπτά», another duration «περίπου» (B8-29)", () => {
  assert.match("≈3 λεπτά", /≈/);
  // `quickstart-zip.ts` holds the DOS code-page tables (a zip's old file names), whose symbols are characters, not text: only
  // those tables (they hold the box characters «░») are skipped, so a sentence of that file with «≈» is still caught.
  const isCodePageTable = (found: { file: string; text: string }) => found.file.endsWith("/quickstart-zip.ts") && found.text.includes("░");
  assert.deepEqual(shownTexts().filter((found) => found.text.includes("≈") && !isCodePageTable(found)).map(where), []);
  assert.deepEqual(Object.keys(ENGLISH).filter((greek) => greek.includes("≈")), []);
});

/** «έλεγχος SEO» became «έλεγχος για το Google» when the labels did (B8-15); the step id `seo` is a key and stays. */
// The accent moves in the genitive («ελέγχου») and is dropped in capitals, so both vowels are written as both forms.
const RETIRED_SEO_CHECK = /[εέ]λ[εέ]γχ\p{L}* SEO/iu;

test("«έλεγχος SEO» is found in any case and form, and no Greek text says it (B8-15)", () => {
  for (const old of ["{count} ευρήματα στον έλεγχο SEO.", "Ο έλεγχος SEO πέρασε", "έλεγχος SEO", "τα ευρήματα του ελέγχου SEO", "ΕΛΕΓΧΟΣ SEO"]) assert.match(old, RETIRED_SEO_CHECK, old);
  assert.doesNotMatch("Ο έλεγχος για το Google πέρασε", RETIRED_SEO_CHECK);
  assert.deepEqual(shownTexts().filter((found) => RETIRED_SEO_CHECK.test(found.text)).map(where), []);
  assert.deepEqual(Object.keys(ENGLISH).filter((greek) => RETIRED_SEO_CHECK.test(greek)), []);
});

/**
 * English says «trash» in lower case in a sentence; «Trash» is only the first word of a label or of a sentence («Done. Trash …»),
 * or the quoted name of the dashboard's section («the “Trash”»). (B8-23)
 */
const CAPITAL_TRASH = /\S.*(?<!“|[.!?:] )\bTrash\b/;

test("a capital «Trash» after the first word is found; the lower-case sentence and the first word are not (B8-23)", () => {
  for (const old of ["Moved to the Trash {whenText}", "Move to Trash", "Empty Trash", "The site was moved to the Trash."]) assert.match(old, CAPITAL_TRASH, old);
  for (const fine of ["Trash ({count})", "Moved to the trash {whenText}", "Move to trash", "Empty trash", "The site was restored. Trash is empty now.", "Open the “Trash”"]) assert.doesNotMatch(fine, CAPITAL_TRASH, fine);
});

test("no English value of the editor says «Trash» after its first word (B8-23)", () => {
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    for (const [greek, english] of Object.entries(entries)) if (CAPITAL_TRASH.test(english)) found.push(`${area}: ${greek.slice(0, 40)} → ${english.slice(0, 70)}`);
  }
  assert.deepEqual(found, []);
});

/** JSON syntax the Owner has to type is quoted with straight quotes on purpose (a client file's keys, «{"lat": …}»); nothing else in Greek is (B8-24). */
const JSON_EXAMPLE = /\{"|\["|"doctor"/;
/**
 * `client-preset.ts` checks the JSON client file: a value it shows as the Owner types it («π.χ. "Urologic"», «"09:00-13:00"»)
 * is a JSON string, a straight-quoted Latin token without spaces. Only those are left out there; any other straight quote is caught.
 */
const CLIENT_FILE_CHECKER = "/client-preset.ts";
const JSON_STRING_VALUE = /"[\x21\x23-\x7E]+"/g;
/** Whether a shown Greek text puts something other than a JSON example or (in the client-file checker) a JSON value in straight quotes. */
function hasStraightQuotedProse(shown: { file: string; text: string }): boolean {
  if (JSON_EXAMPLE.test(shown.text)) return false;
  const text = shown.file.endsWith(CLIENT_FILE_CHECKER) ? shown.text.replace(JSON_STRING_VALUE, "") : shown.text;
  return text.includes('"');
}

test("a Greek text with straight quotes around prose is found; a JSON example is not (B8-24)", () => {
  const old = 'Το χρονικό διάστημα της συνεργασίας, π.χ. "2023–σήμερα".';
  assert.ok(old.includes('"') && !JSON_EXAMPLE.test(old));
  assert.ok(JSON_EXAMPLE.test('Γράψτε {"lat": 37.9, "lng": 23.7}'));
  assert.ok(JSON_EXAMPLE.test('Γράψτε ["Ελληνικά", "English"]'));
  // UXF2-B8-E review: the client-file checker may show a JSON value, never prose in straight quotes.
  const checker = "src/app/(control-plane)/restoria/lib/client-preset.ts";
  assert.equal(hasStraightQuotedProse({ file: checker, text: 'πρέπει να είναι ώρες όπως "09:00-13:00".' }), false);
  assert.equal(hasStraightQuotedProse({ file: checker, text: 'π.χ. "Urologic" ({count} τιμές).' }), false);
  assert.equal(hasStraightQuotedProse({ file: checker, text: old }), true, "prose in the checker is caught");
  assert.equal(hasStraightQuotedProse({ file: checker, text: 'π.χ. "Δρ. Παπαδόπουλος"' }), true, "a Greek value is prose");
  assert.equal(hasStraightQuotedProse({ file: "src/lib/editor-labels.el.ts", text: 'π.χ. "Urologic".' }), true, "only the checker shows JSON values");
});

test("no Greek text of the editor puts prose in straight quotes: it is «…» (B8-24)", () => {
  assert.deepEqual(shownTexts().filter(hasStraightQuotedProse).map(where), []);
});

test("no English value says «clinic.com» or «/clinic)»: the example address is «doctorsoffice» (B8-33)", () => {
  for (const old of ["info@clinic.com", "www.clinic.com", "https://www.facebook.com/clinic)"]) assert.match(old, /clinic\.com|\/clinic\)/, old);
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    for (const [greek, english] of Object.entries(entries)) if (/clinic\.com|\/clinic\)/.test(english)) found.push(`${area}: ${greek.slice(0, 40)} → ${english.slice(0, 70)}`);
  }
  assert.deepEqual(found, []);
});

/** A decimal written with a point («0.1», «106.25»); «20.000» (a Greek thousands point) is not one. */
const DECIMAL_POINT = /(?<![\d.])\d+\.\d{1,2}(?!\d)/;

test("a decimal point is found; a decimal comma and a thousands point are not (UXF3-C5-C)", () => {
  for (const old of ["π.χ. 106.25 για", "σε em (π.χ. 0.1)", "Μέγεθος 0.5–10 rem", "ύψος γραμμής 0.8–3."]) assert.match(old, DECIMAL_POINT, old);
  for (const fine of ["π.χ. 106,25 για", "σε em (π.χ. 0,1)", "έως 20.000 χαρακτήρες", "ύψος γραμμής 0,8–3."]) assert.doesNotMatch(fine, DECIMAL_POINT, fine);
});

test("no Greek text of the editor writes a decimal with a point: Greek uses a comma, «0,1»; a JSON example keeps JSON's point (UXF3-C5-C)", () => {
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    for (const greek of Object.keys(entries)) if (DECIMAL_POINT.test(greek) && !JSON_EXAMPLE.test(greek)) found.push(`${area}: ${greek.slice(0, 90)}`);
  }
  assert.deepEqual(found, []);
});

/** Greek keys that name the component library on purpose (a reviewed list): «Βιβλιοθήκη» is its one name. */
const LIBRARY_NAME_KEYS = new Set([
  "Βιβλιοθήκη",
  "Βιβλιοθήκη…",
  "Στη βιβλιοθήκη",
  "από τη βιβλιοθήκη",
  // The title of the component library's empty block (RS-UI-E04-c).
  "Η βιβλιοθήκη είναι άδεια ακόμη",
  "Η βιβλιοθήκη άλλαξε στο μεταξύ. Δείτε ξανά ποιοι ιστότοποι θα αλλάξουν.",
  // The GitHub backup of the component library (library-backup.ts).
  "Το αποθετήριο GitHub restoria-library ανήκει σε έναν ιστότοπο με το ίδιο όνομα φακέλου, οπότε η βιβλιοθήκη δεν στάλθηκε εκεί. Μετονομάστε τον φάκελο εκείνου του ιστότοπου ή το αποθετήριο στο GitHub και δοκιμάστε ξανά.",
]);

test("UXF3-C5-A (C5-03): the media store is «Πολυμέσα» in every text; «βιβλιοθήκη» only where it speaks of saved elements, looks or versions", () => {
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    for (const greek of Object.keys(entries)) {
      const speaksOfLibrary = /βιβλιοθήκ/i.test(greek);
      const isComponentLibrary = /στοιχεί|εμφανίσ|έκδοση/.test(greek) || LIBRARY_NAME_KEYS.has(greek);
      if (speaksOfLibrary && !isComponentLibrary) found.push(`${area}: ${greek.slice(0, 90)}`);
    }
  }
  assert.deepEqual(found, []);
});

test("UXF3-C5-A (C5-03): the English of the saved box says «element», as the glossary and the tab do, never «component»", () => {
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    for (const [greek, english] of Object.entries(entries)) if (/\bcomponents?\b/i.test(english)) found.push(`${area}: ${greek.slice(0, 50)} → ${english.slice(0, 70)}`);
  }
  assert.deepEqual(found, []);
});

/**
 * The Greek name itself in English quotes is right only where the English says it is what the Greek page shows
 * («(“Φέρτε μαζί σας” on the Greek page)») or glosses a Greek brand name in brackets («Golden Guide (Χρυσός Οδηγός)»).
 */
function namesGreekOnPurpose(english: string, name: string): boolean {
  const quotedGreek = `“${name}”`;
  const onGreekPage = [...english.matchAll(/\(([^()]*) on the Greek page\)/g)].some((match) => match[1].includes(quotedGreek));
  return onGreekPage || english.includes(`(${name})`);
}

test("UXF3-C5-B (C5-01): a Greek text that quotes the name «X» of another entry writes the English of X in its English quotes (an example after «π.χ.», or the Greek name itself said to be on the Greek page, is fine)", () => {
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    for (const [greek, english] of Object.entries(entries)) {
      for (const match of greek.matchAll(/(π\.χ\. )?«([^«»]+)»/g)) {
        const [, example, name] = match;
        const englishName = ENGLISH[name];
        if (example !== undefined || englishName === undefined) continue;
        if (english.includes(`“${englishName}”`)) continue;
        if (english.includes(`“${name}”`) && namesGreekOnPurpose(english, name)) continue;
        found.push(`${area}: ${greek.slice(0, 60)} → «${name}» = “${englishName}” missing in: ${english.slice(0, 80)}`);
      }
    }
  }
  assert.deepEqual(found, []);
});

test("UXF3-C5-B review: an example after «π.χ.» that names a section still says its English name (“Main image”, not “Hero”)", () => {
  const english = ENGLISH["Η «Αρχική» δεν έχει καμία ορατή ενότητα, οπότε ο ιστότοπος δεν μπορεί να κατασκευαστεί. Προσθέστε μια ενότητα (π.χ. «Κεντρική εικόνα») ή εμφανίστε μια κρυφή και ενεργοποιήστε τη σελίδα."];
  assert.match(english ?? "", /\(e\.g\. “Main image”\)/);
});

test("UXF3-C5-B (C5-02): the help of each default title names the default the English page shows, read from src/messages/en.json", () => {
  const messages = JSON.parse(readFileSync(join(process.cwd(), "src/messages/en.json"), "utf8")) as Record<string, Record<string, string>>;
  const helps: [string, string[]][] = [
    ["Ο τίτλος πάνω από τη λίστα «Φέρτε μαζί σας». Αν μείνει κενός, εμφανίζεται «Φέρτε μαζί σας».", [messages.steps.bringTitle]],
    ["Ο τίτλος της λωρίδας, π.χ. «Κλείστε το ραντεβού σας». Αν μείνει κενός, εμφανίζεται «Επικοινωνήστε μαζί μας».", [messages.ctaBand.title]],
    [
      "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Συνεργασίες» και «Φορείς και σύλλογοι». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
      [messages.logoStrip.kicker, messages.logoStrip.title],
    ],
    ["Ο τίτλος πάνω από τον πίνακα τιμών. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Τιμοκατάλογος».", [messages.insurance.feesTitle]],
    [
      "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Κοινωνικά δίκτυα» και «Ακολουθήστε μας». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
      [messages.socialLinks.kicker, messages.socialLinks.title],
    ],
  ];
  for (const [greek, defaults] of helps) {
    const english = ENGLISH[greek];
    assert.ok(english, `no English entry for: ${greek.slice(0, 60)}`);
    for (const value of defaults) assert.ok(english.includes(`“${value}”`), `“${value}” missing in: ${english}`);
  }
});

test("UXF3-C5-B (C5-12): «Ωράριο» is “Opening hours” in every area that has it", () => {
  const found: string[] = [];
  for (const [area, entries] of Object.entries(ENGLISH_AREAS)) {
    if ("Ωράριο" in entries && entries["Ωράριο"] !== "Opening hours") found.push(`${area}: ${entries["Ωράριο"]}`);
  }
  assert.deepEqual(found, []);
  assert.equal(ENGLISH["Ωράριο"], "Opening hours");
});
