import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { isGreekDoc, MANUALS, type ManualId } from "./docs-map";
import { readManual } from "./test-fixtures/docs-check";
import { retiredNameIn } from "./editor-glossary";
import { skipInSiteRepository } from "./test-fixtures/site-repository";
import { ENGLISH } from "./ui-text/english";

/*
 * The docs describe the engine as it is (plan 34, E3): an editor plus the doctor site engine, started with
 * `npm run editor`, with one CI job, a loopback-only control plane and client sites that ship no editor (plan 62).
 * These checks catch the stale statements a later change could bring back. Line endings are
 * normalised, since the docs are CRLF in the working tree.
 */

const REPO_ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..");
const EDITOR_URL = "http://127.0.0.1:3200/restoria";
/** A site repository may keep its own README and docs, which never carry these engine statements. */
const SITE_DOCS_SKIP = skipInSiteRepository("its README and docs may be the site's own, not the engine's");
const SWEPT_DOCS = [
  "README.md",
  "developerGuide",
  "contentSchema",
  "greekGuide",
  "doctorGuide",
  "takeover",
  "runbook",
  "playbook",
  "accessModel",
  "editorGuide",
] as const;

/** A root file (README.md, CLAUDE.md) or a manual named by its id in the docs map. */
type Source = "README.md" | "CLAUDE.md" | ManualId;

function readDoc(path: string): string {
  return readFileSync(join(REPO_ROOT, path), "utf8").replace(/\r\n/g, "\n");
}

function isManual(source: Source): source is ManualId {
  return source in MANUALS;
}

function readSource(source: Source): string {
  return isManual(source) ? readManual(REPO_ROOT, source) : readDoc(source);
}

function sourcePath(source: Source): string {
  return isManual(source) ? MANUALS[source] : source;
}

test("the README introduces the engine as the editor plus the doctor site engine", { skip: SITE_DOCS_SKIP }, () => {
  const intro = readDoc("README.md").split("\n## ")[0];
  assert.match(intro, /\*\*editor plus the doctor site engine\*\*/);
});

test("README and the developer guide start the local editor at its loopback address", () => {
  for (const source of ["README.md", "developerGuide"] as const) {
    const path = sourcePath(source);
    const text = readSource(source);
    assert.match(text, /npm run editor/, path);
    assert.ok(text.includes(EDITOR_URL), `${path} names ${EDITOR_URL}`);
    assert.match(text, /data\/sites\/<slug>\//, `${path} describes the sites workspace`);
    assert.match(text, /\.trash/, `${path} describes the trash`);
  }
});

test("no swept doc still describes the two-job CI or the 60-second lock", { skip: SITE_DOCS_SKIP }, () => {
  for (const source of SWEPT_DOCS) {
    const path = sourcePath(source);
    const text = readSource(source);
    assert.doesNotMatch(text, /CI's `?doctor-example`? job builds/, path);
    assert.doesNotMatch(text, /passes on either vertical/, path);
    assert.doesNotMatch(text, /60 s heartbeat/, path);
    assert.doesNotMatch(text, /το κλείδωμα λήγει μόνο του \*\*ένα λεπτό\*\*/, path);
    // The animation library `motion` was removed from the dependencies; no doc may list it again.
    assert.doesNotMatch(text, /\*\*motion\*\*|`motion`/, path);
  }
});

test("RUNBOOK lists only the two public API routes and says the site has no editor", () => {
  const runbook = readManual(REPO_ROOT, "runbook");
  assert.match(runbook, /\| `POST \/api\/forms\/:formId` \| anyone/);
  assert.match(runbook, /\| `POST \/api\/newsletter` \| anyone/);
  assert.match(runbook, /\*\*No editor on the site\*\*/);
  assert.doesNotMatch(runbook, /\| `(?:GET|PUT|PATCH|DELETE) \/api\/draft/);
  assert.doesNotMatch(runbook, /\| `POST \/api\/publish`/);
  assert.doesNotMatch(runbook, /\| `GET \/api\/history`/);
});

test("RUNBOOK and ACCESS-MODEL forbid serving the control plane on 0.0.0.0", () => {
  for (const id of ["runbook", "accessModel"] as const) {
    assert.match(readManual(REPO_ROOT, id), /[Nn]ever\s+(?:be\s+)?served?\s+(?:a dev server\s+)?on\s+`0\.0\.0\.0`/, MANUALS[id]);
  }
});

test("the developer guide states the preview invariant", () => {
  assert.match(
    readManual(REPO_ROOT, "developerGuide"),
    /the preview loads no third-party script, posts no form, follows no\n\s*`tel:`\/external link/,
  );
});

test("the editor guide is one of the docs and the doc lists link it", { skip: SITE_DOCS_SKIP }, () => {
  const claude = readDoc("CLAUDE.md");
  assert.match(claude, /The docs, one audience each, in three sets/);
  for (const source of ["CLAUDE.md", "README.md", "developerGuide", "playbook"] as const) {
    assert.ok(readSource(source).includes(MANUALS.editorGuide.split("/").pop() as string), sourcePath(source));
  }
});

test("the Greek guide describes the task bar and its menu, the new save-as-block flow and the local editor", { skip: SITE_DOCS_SKIP }, () => {
  const guide = readManual(REPO_ROOT, "greekGuide");
  for (const phrase of ["**«Περισσότερα»**", "**«Ρυθμίσεις ιστότοπου»**", "**«Ενότητες»**", "«Αποθήκευση ως κοινή ενότητα…»", "«Οι ιστότοποί μου»", "**«Κάδο»**", "«Τυχαία παραλλαγή»"]) {
    assert.ok(guide.includes(phrase), phrase);
  }
  assert.doesNotMatch(guide, /οι\nσύνδεσμοι «Σελίδες · Ταυτότητα · …»/);
});

/** UXF-11 (one file door): the screens it removed are named nowhere in the docs, except in the one section that says they are gone. */
const REMOVED_SCREEN_PHRASES = [/Από φόρμα στοιχείων…/, /Φόρτωση από αρχείο…/, /From an intake form…/, /«Εισαγωγή φόρμας»/, /intake-import UI/];
const OLD_INTAKE_SECTION = /^#{1,6} The old intake form \(no longer a page\)\n[\s\S]*?(?=\n#{1,6} )/m;

function docFiles(folder: string): string[] {
  return readdirSync(join(REPO_ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "plans" || entry.name === "archive" ? [] : docFiles(path);
    return entry.name.endsWith(".md") ? [path] : [];
  });
}

test("no doc names the removed intake screens or the old «Φόρτωση από αρχείο…» (UXF-11)", { skip: SITE_DOCS_SKIP }, () => {
  for (const path of ["README.md", ...docFiles("docs")]) {
    const text = readDoc(path).replace(OLD_INTAKE_SECTION, "");
    for (const phrase of REMOVED_SCREEN_PHRASES) assert.doesNotMatch(text, phrase, path);
  }
});

test("the guides no longer describe the old two-click edit: one click selects and edits (UXF-15 review)", () => {
  const stale = [/click it again/, /click it twice/, /δεύτερο ανοίγει το κείμενο/, /δύο κλικ πάνω/, /μετά άλλο ένα κλικ/];
  for (const source of [...SWEPT_DOCS, "editorQuickstart"] as const) {
    const text = readSource(source);
    for (const pattern of stale) assert.doesNotMatch(text, pattern, `${sourcePath(source)} still says ${pattern}`);
  }
});

/*
 * UXF-43: the docs use the names the screens have after the glossary pass (UXF-42). The glossary's own retired list comes
 * with UXF-42; until then this is the docs' own list of what no doc may say again. The practice site is gone (RS-NO-PRACTICE):
 * the Owner practices on a site made from the example and a test publish.
 */
// Built from pieces: no-practice-start.test.ts forbids the word as a literal in the sources.
const PRACTICE_NAME = ["Εξ", "άσκηση"].join("");
const RETIRED_DOC_NAMES: readonly { readonly name: string; readonly pattern: RegExp }[] = [
  { name: "the retired practice-site name", pattern: new RegExp("«" + PRACTICE_NAME) },
  { name: "a practice site", pattern: /[Pp]ractice site/ },
  // No rehearsal of any kind: the manuals' exercise sections are "Try it" («Δοκιμή»), the test sites and domains are test ones.
  { name: "a rehearsal (a «Rehearsal» section, site, domain or run)", pattern: /[Rr]ehears/ },
  { name: "«Μπλοκ»", pattern: /«(?:Κοινόχρηστα )?[Μμ]πλοκ»/ },
  { name: "«Σε σύνδεση» / «Εκτός σύνδεσης»", pattern: /«(?:Σε σύνδεση|Εκτός σύνδεσης)»/ },
  { name: "«χτίσιμο»", pattern: /[Χχ]τίσιμο|χτίζ|χτίστ/ },
  { name: "the old build-failure line «… δεν βγήκε online» (the screen says «Η κατασκευή στο Cloudflare απέτυχε.»)", pattern: /δεν βγήκε online/ },
  { name: "«Αριθμός παραλλαγής»", pattern: /Αριθμός παραλλαγής/ },
  { name: "«Βιβλιοθήκη πολυμέσων»", pattern: /Βιβλιοθήκη πολυμέσων/ },
  { name: "«Μενού: ΕΛ/EN»", pattern: /Μενού: ΕΛ/ },
  { name: "«Διάρθρωση» (now «Ενότητες»)", pattern: /Διάρθρωση/ },
  { name: "«Κλειδί δημοσίευσης» (now «Κλειδί Cloudflare»)", pattern: /Κλειδί δημοσίευσης/ },
  { name: "«Γλώσσα περιβάλλοντος» (now «Γλώσσα επεξεργαστή»)", pattern: /Γλώσσα περιβάλλοντος/ },
  { name: "«… SEO» (now «… στο Google»)", pattern: /«(?:Τίτλος|Περιγραφή|Ειδικότητα) SEO»/ },
  { name: "«Φάκελος» (now «Όνομα φακέλου»)", pattern: /«Φάκελος»/ },
  // UXF-42's words: the version visitors see is «Δημοσιευμένη τώρα», the guessed badge «Δημοσιευμένος πριν από …».
  { name: "«Online τώρα» / «Δημοσιευμένη έκδοση» (now «Δημοσιευμένη τώρα»)", pattern: /Online τώρα|«Δημοσιευμένη έκδοση»/ },
  { name: "the guessed badge's old shape (now «Δημοσιευμένος πριν από …»)", pattern: /Δημοσιευμένος \(δημοσιεύτηκε/ },
  { name: "the filter chip «Online» in a row of chips", pattern: /· Online(?: ·| \()/ },
  { name: "«Online» as the published state (now «Δημοσιευμένος»)", pattern: /«Online(?:[ »(]|$)|έκδοση online»|Online \(/ },
  // A link to the page, not the notes that say it only redirects (the developer docs do).
  { name: "a link to the /restoria/intake page", pattern: /\]\([^)]*\/restoria\/intake|3200\/restoria\/intake/ },
];

test("no doc names a retired screen name (UXF-43)", { skip: SITE_DOCS_SKIP }, () => {
  for (const path of ["README.md", ...docFiles("docs")]) {
    const text = readDoc(path).replace(OLD_INTAKE_SECTION, "");
    for (const { name, pattern } of RETIRED_DOC_NAMES) assert.doesNotMatch(text, pattern, `${path} still names ${name}`);
  }
});

// The Doctor never opens the editor, and the handover pack prints his guide as it is: the editor-language step lives in the Owner's guides only.
test("the editor-language step is in the Owner's guides, never in the doctor's guide (UXF-43, B2-10)", { skip: SITE_DOCS_SKIP }, () => {
  const doctorGuide = readManual(REPO_ROOT, "doctorGuide");
  for (const id of ["editorGuide", "editorQuickstart"] as const) {
    assert.ok(readManual(REPO_ROOT, id).includes("«Γλώσσα επεξεργαστή: ΕΛ | EN»"), `${MANUALS[id]} describes the editor-language step`);
  }
  assert.doesNotMatch(doctorGuide, /Γλώσσα (?:επεξεργαστή|περιβάλλοντος)|ΕΛ \| EN|Editor settings/);
});

test("the Owner's guides describe the test publish as built: the missing list, then «Δοκιμαστική δημοσίευση…» (UXF-43, B5-01)", { skip: SITE_DOCS_SKIP }, () => {
  for (const id of ["editorGuide", "editorQuickstart", "clientStartToEnd"] as const) {
    const text = readManual(REPO_ROOT, id);
    assert.ok(text.includes("«Τι λείπει πριν τη δημοσίευση»"), `${MANUALS[id]} names the missing list`);
    assert.ok(text.includes("«Δοκιμαστική δημοσίευση…»"), `${MANUALS[id]} names «Δοκιμαστική δημοσίευση…»`);
  }
});

/*
 * UXF2-B8-F: the docs say «το Google» (the search engine is neuter, as the button «Δημοσίευση στο Google…» says), one name for the
 * quickstart file, the Cloudflare key and the site row's «Μεταφορά στον κάδο…», and the English docs are written in US English.
 */
const RETIRED_UXF2_DOC_NAMES: readonly { readonly name: string; readonly pattern: RegExp; readonly greekGuidesOnly?: boolean }[] = [
  { name: "«στη/τη/της Google» for the search engine (it is «το Google»)", pattern: /(?<!\p{L})(?:στη|τη|της) Google/u },
  { name: "«αρχείο δεδομένων» / “data file” (now «αρχείο γρήγορης έναρξης» / “quickstart file”)", pattern: /αρχεί(?:ο|ου|α) δεδομένων|\b[Dd]ata[- ]files?\b/u },
  { name: "“publishing key” (now “Cloudflare key”)", pattern: /\b[Pp]ublishing keys?\b/ },
  { name: "«κλειδιά δημοσίευσης» (now «κλειδιά Cloudflare»)", pattern: /[Κκ]λειδιά δημοσίευσης/u },
  { name: "«Οδηγός Διαχείρισης» (a heading is one capital)", pattern: /Οδηγός Διαχείρισης/u },
  { name: "the guide's «από το δείγμα στη δημοσίευση» (now «από το παράδειγμα…»)", pattern: /από το δείγμα στη δημοσίευση/u },
  // The site row's menu and the editor's site menu only move a site to the trash; only «Άδειασμα κάδου» / «Οριστική διαγραφή» delete.
  { name: "a site row's «Διαγραφή…» (now «Μεταφορά στον κάδο…»)", pattern: /(?:row|site|card)[^\n.]{0,40}(?:Delete…|«Διαγραφή…»)/u },
  { name: "«Διαγραφή ιστότοπου…» (now «Μεταφορά ιστότοπου στον κάδο…»)", pattern: /Διαγραφή ιστότοπου…/u },
  { name: "«Τι λείπει» as a button (now «Τι λείπει πριν τη δημοσίευση…»)", pattern: /«Τι λείπει»/u },
  // The dashboard's chips (UXF2-B8-B) and the checklist's shown titles (UXF2-B8-C).
  { name: "the chips «Με αλλαγές προς δημοσίευση» / «Μόνο στον υπολογιστή» (now «Σε εκκρεμότητα» / «Δεν φαίνονται στο κοινό»)", pattern: /Με αλλαγές προς δημοσίευση|Changes to publish|Μόνο στον υπολογιστή \d|Pending or Only on this computer/u },
  { name: "“Business details” / “Online check” (the checklist shows «Νομικά στοιχεία» / «Έλεγχος δημοσιευμένου ιστότοπου»)", pattern: /Business details|Online check/ },
  // The Owner reads «πρόγραμμα περιήγησης», never «browser» in a Greek text (UXF-42).
  { name: "«browser» inside a Greek text (now «πρόγραμμα περιήγησης»)", pattern: /«[^»]*\bbrowser\b[^»]*»/ },
  { name: "«browser» in the Greek guides (now «πρόγραμμα περιήγησης»)", pattern: /\bbrowser\b/, greekGuidesOnly: true },
];

test("no doc names a name the UXF2-B8 items retired: «στη Google», «αρχείο δεδομένων», “publishing key”, a row's «Διαγραφή…» (UXF2-B8-F)", { skip: SITE_DOCS_SKIP }, () => {
  // Every leftover is listed, so one red run shows all of them (UXF2-B8-F review).
  const found: string[] = [];
  for (const path of ["README.md", ...docFiles("docs")]) {
    const text = readDoc(path).replace(/\s+/g, " ");
    for (const { name, pattern, greekGuidesOnly } of RETIRED_UXF2_DOC_NAMES) {
      if (greekGuidesOnly && !isGreekDoc(path)) continue;
      if (pattern.test(text)) found.push(`${path} still names ${name}`);
    }
  }
  assert.deepEqual(found, []);
});

/** The British forms of the editor's US English (`BRITISH_FORMS` in ui-text-lint.test.ts) plus the ones the prose of the docs held. */
const BRITISH_DOC_FORMS = /\b(?:colour\w*|organis\w*|centre\w*|centred|behaviour\w*|neighbour\w*|authoris\w*|recognis\w*|licences?|favour\w*|catalogue\w*|initialis\w*|customis\w*|minimis\w*|summaris\w*|optimis\w*|normalis\w*|serialis\w*|sanitis\w*|honour\w*|practis\w*|cancell(?!ation)\w*|grey\w*|labelled|defence|judgement)\b/gi;
/**
 * A name that is written as its own code or file keeps its spelling: `normaliseOnBlur`, `quickstart-catalogue.ts`, a CSS prefix
 * `catalogue-`; so does a vendor's own setting, as the vendor writes it (Brevo's «Authorised IPs», as in ui-text-lint's VENDOR_SPELLINGS).
 */
const BRITISH_CODE_NAME = /`[^`\n]*(?:normaliseOnBlur|catalogue)[^`\n]*`|[\w-]+-catalogue\b|\bcatalogue-|«Authorised\s+IPs»/g;

test("the docs are written in US English: color, organization, center, license, catalog, gray, canceled (UXF2-B8-F)", { skip: SITE_DOCS_SKIP }, () => {
  const found: string[] = [];
  for (const path of ["README.md", ...docFiles("docs")]) {
    const british = readDoc(path).replace(BRITISH_CODE_NAME, "").match(BRITISH_DOC_FORMS) ?? [];
    if (british.length > 0) found.push(`${path}: ${[...new Set(british.map((word) => word.toLowerCase()))].join(", ")}`);
  }
  assert.deepEqual(found, []);
});

test("every English name in front of a «Greek» name in the docs is the editor's English for it (UXF2-B8-F)", { skip: SITE_DOCS_SKIP }, () => {
  const wrong: string[] = [];
  // The Greek guides put the Greek name first and its English in brackets, so this pair form is the English docs'.
  const englishDocs = ["README.md", ...docFiles("docs")].filter((path) => !isGreekDoc(path));
  for (const path of englishDocs) {
    const text = readDoc(path).replace(/\s+/g, " ");
    for (const match of text.matchAll(/ \(«([^»]+)»\)/g)) {
      const english = ENGLISH[match[1]];
      // A whole sentence is quoted in the docs' own words, and a stored value in code (`"bar"` («Μπάρα»)) is not a name.
      if (english === undefined || /[.?!]$/.test(english)) continue;
      // The arrow of a menu button («Publish ▾») and the bold marks are not part of the name; the case may follow the sentence.
      const before = text.slice(0, match.index).replace(/\*\*$/, "").replace(/ [▾▸]$/, "");
      if (before.endsWith("`")) continue;
      // The docs may drop a trailing technical note of the English («Close the temporary address (workers.dev)»).
      const names = [english, english.replace(/ \([^)]*\)$/, "")].map((name) => name.toLowerCase());
      if (!names.some((name) => before.toLowerCase().endsWith(name))) wrong.push(`${path}: «${match[1]}» is “${english}”, the doc says …${before.slice(-40)}`);
    }
  }
  assert.deepEqual(wrong, []);
});

/** The menu items a doc quotes in a pair: “Rename… («Μετονομασία…»)” in the English docs, «Μετονομασία…» (Rename…) in the Greek guides. */
function quotedMenuNames(path: string): string[] {
  // A blockquote's "> " at a line start is not part of a name that runs over two lines.
  const text = readDoc(path).replace(/\r?\n> ?/g, " ").replace(/\s+/g, " ");
  const pairs = isGreekDoc(path) ? /«([^«»]+…)»\*{0,2} \([A-Z][^)]*…\)/g : /…\*{0,2} \(«([^«»]+…)»\)/g;
  // «Προβολή έκδοσης της …» ends in a placeholder for a date or name, not in the «…» of a command.
  const names = new Set([...text.matchAll(pairs)].map((match) => match[1]));
  return [...names].filter((name) => !/\s…$/.test(name));
}

test("every menu item a doc quotes with its «…» is a name the editor has (UXF2-B8-F review)", { skip: SITE_DOCS_SKIP }, () => {
  const unknown: string[] = [];
  for (const path of ["README.md", ...docFiles("docs")]) {
    for (const name of quotedMenuNames(path)) if (ENGLISH[name] === undefined) unknown.push(`${path}: «${name}»`);
  }
  assert.deepEqual(unknown, []);
});

const GREEK_LETTER = /[Ͱ-Ͽ]/;

test("UXF3-C5-I (C5-16, C5-09): the English docs say Media («Πολυμέσα»), never “media library”, and “published site”, never “online site”", { skip: SITE_DOCS_SKIP }, () => {
  const found: string[] = [];
  for (const path of docFiles("docs")) {
    if (GREEK_LETTER.test(path)) continue;
    const text = readDoc(path).replace(/\s+/g, " ");
    for (const retired of text.match(/\bmedia library\b|\bonline site\b/gi) ?? []) found.push(`${path}: ${retired}`);
  }
  assert.deepEqual(found, []);
});

test("UXF3-C5-I (C5-09): the doctor's guide has no «λογαριασμό για λογαριασμό» and no heading that starts «Το newsletter»; it says «ενημερωτικό δελτίο»", { skip: SITE_DOCS_SKIP }, () => {
  const text = readManual(REPO_ROOT, "doctorGuide");
  assert.doesNotMatch(text, /λογαριασμό\s+για\s+λογαριασμό/);
  assert.doesNotMatch(text, /^#+\s+Το newsletter/m);
  assert.match(text, /^## Το ενημερωτικό δελτίο \(newsletter\)$/m);
});

test("UXF3-C5-I (C5-16): both owner guides write the device switch with « · », as the editor shows it", { skip: SITE_DOCS_SKIP }, () => {
  for (const id of ["editorGuide", "editorQuickstart"] as const) {
    const text = readManual(REPO_ROOT, id);
    assert.match(text, /«Υπολογιστής · Tablet · Κινητό»/, MANUALS[id]);
    assert.doesNotMatch(text, /Υπολογιστής \/ Tablet \/ Κινητό/, MANUALS[id]);
  }
});

test("UXF3-C5-I: “email” is one word in the English prose of the docs and of the root README (code and «…» quotes keep their spelling)", { skip: SITE_DOCS_SKIP }, () => {
  const found: string[] = [];
  for (const path of ["README.md", ...docFiles("docs")]) {
    if (GREEK_LETTER.test(path)) continue;
    const prose = readDoc(path).replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`|«[^»\n]*»/g, "");
    for (const spelling of prose.match(/\be-mail\w*/gi) ?? []) found.push(`${path}: ${spelling}`);
  }
  assert.deepEqual(found, []);
});

test("the owner and doctor sets hold no command or code (RS-DOCS-ROLES BR-003)", { skip: SITE_DOCS_SKIP }, () => {
  // The commands live in docs/developer/OWNER-COMMANDS/; an owner or doctor page names the step and links there.
  const command = /`(?:npm|npx|node|git|gh|wrangler|pwsh|powershell|cd|winget|robocopy|curl) [^`]*`/g;
  const fence = /^[ \t]*```/m;
  const found: string[] = [];
  for (const path of [...docFiles("docs/owner"), ...docFiles("docs/doctor")]) {
    const text = readDoc(path);
    for (const match of text.match(command) ?? []) found.push(`${path}: ${match}`);
    if (fence.test(text)) found.push(`${path}: a code fence`);
  }
  assert.deepEqual(found, []);
});

test("the owner and doctor sets use no retired glossary name and never say «practice» in prose (RS-DOCS-ROLES FR-003)", { skip: SITE_DOCS_SKIP }, () => {
  // «ιατρείο» / office is the visible word; "practice" stays only in code (backticks and fences), as the keys `practice.*`.
  const found: string[] = [];
  for (const path of [...docFiles("docs/owner"), ...docFiles("docs/doctor")]) {
    const text = readDoc(path);
    // English prose writes a Latin word such as "browser" in running text: only its «…» names are checked there.
    const names = isGreekDoc(path) ? [text] : [...text.matchAll(/«([^«»]+)»/g)].map((match) => match[1]);
    const retired = names.map((name) => retiredNameIn(name)).find((hit) => hit !== null);
    if (retired) found.push(`${path}: «${retired.retired}» is retired, write «${retired.use}»`);
    const prose = text.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
    for (const word of prose.match(/\b[Pp]ractices?\b/g) ?? []) found.push(`${path}: ${word}`);
  }
  assert.deepEqual(found, []);
});
