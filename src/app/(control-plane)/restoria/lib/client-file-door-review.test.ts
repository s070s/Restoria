import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setUiLanguage } from "@/lib/ui-text";
import { ClientSiteSheet, CreatedSummary, LoadFromFile, recordNotSavedSentence } from "../components/client-dialog";
import { clientRecordFromForm, EMPTY_CLIENT_FORM } from "./client-form";
import * as fileKind from "./client-file-kind";
import * as clientsCopy from "./clients-copy";

/** The review of UXF-11 (one file door): the sheet's single file loader, its fold, its focus, the notice, the kept notes and the removed screens. */

const RESTORIA = join(process.cwd(), "src", "app", "(control-plane)", "restoria");
const source = (...parts: string[]) => readFileSync(join(RESTORIA, ...parts), "utf8");
const noop = () => undefined;
const drawSheet = (extra: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: noop, onCreated: noop, ...extra } as never));

before(() => setUiLanguage("el"));

const fakeFile = (name: string, text: string | Error) => ({ name, text: () => (text instanceof Error ? Promise.reject(text) : Promise.resolve(text)) });
const QUICKSTART_JSON = JSON.stringify({ kind: "restoria-quickstart" });
const LEGACY = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({ vertical: "doctor", seed: { identity: { name: { el: "Ιατρείο Το Πηγάδι", en: "To Pigadi Office" } }, contact: { phone: "2101234567" } }, items: [], photos: [], submittedAt: "2026-09-22T10:00:00.000Z", ...extra });

test("M1: the «Λεπτομέρειες» summary keeps its disclosure arrow (no display:flex on it)", () => {
  const css = source("components", "client-dialog.tsx");
  const rule = /\.cp-file-details summary \{([^}]*)\}/.exec(css);
  assert.ok(rule, "the summary has a rule");
  assert.doesNotMatch(rule[1], /display:\s*flex/);
  assert.match(rule[1], /min-height:\s*44px/);
});

test("M2: a client or legacy-intake .json is handed to the sheet; a quick-start file, another format and an unreadable file stay with the import dialog", async () => {
  const isSheetFile = fileKind.isClientSheetFile;
  assert.equal(typeof isSheetFile, "function");
  assert.equal(await isSheetFile(fakeFile("dr.json", JSON.stringify({ presetVersion: 1 }))), true);
  assert.equal(await isSheetFile(fakeFile("intake.json", LEGACY())), true);
  assert.equal(await isSheetFile(fakeFile("qs.json", QUICKSTART_JSON)), false);
  assert.equal(await isSheetFile(fakeFile("dr.docx", "x")), false);
  assert.equal(await isSheetFile(fakeFile("dr.json", new Error("NotReadableError"))), false);
});

// Changed for UXF3-C14-O (C1-09): the panel no longer has its own import button, so it passes no `onClientFile` on; the
// import dialog still hands a client file to the sheet when a command opens it, and the sheet's own file row reads one.
test("M2: the import dialog hands such a file to the sheet through onClientFile, and the panel has no import door of its own", () => {
  const dialogs = source("components", "quickstart-dialogs.tsx");
  assert.match(dialogs, /onClientFile\?: \(file: File\) => void/);
  assert.match(dialogs, /isClientSheetFile\(/);
  assert.match(dialogs, /onClientFile\(/);
  const panel = source("components", "quickstart-panel.tsx");
  assert.doesNotMatch(panel, /onClientFile|QuickstartImportDialog/);
  assert.match(source("components", "client-dialog.tsx"), /<QuickstartPanel \/>/);
  // Outside the sheet the refusal's pointer is true: «Από αρχείο…» is the dashboard's command.
  assert.match(source("lib", "quickstart-model.ts"), /ανοίξτε το με «Από αρχείο…»/);
});

test("L1: «Από αρχείο…» opens the sheet with the focus on «Επιλογή αρχείου…», not on the doctor's name; «Νέος πελάτης…» keeps the name", () => {
  const withFocus = drawSheet({ focusFileRow: true });
  const marks = withFocus.match(/data-autofocus/g) ?? [];
  assert.equal(marks.length, 1, "one autofocus in the sheet");
  assert.match(withFocus, /<button[^>]*data-autofocus[^>]*>Επιλογή αρχείου…<\/button>/);
  const row = renderToStaticMarkup(createElement(LoadFromFile, { id: "f", loaded: { state: "none" }, onPick: noop, autoFocus: true } as never));
  assert.match(row, /data-autofocus/);
  const dashboard = source("components", "sites-dashboard.tsx") + source("components", "sites-dashboard-parts.tsx");
  assert.match(dashboard, /FROM_FILE_COMMAND_LABEL[^\n]*onSelect: openFileDoor/);
  assert.match(dashboard, /const openFileDoor = \(\) => openDialog\(\{ kind: "client", from: null, focusFileRow: true \}\)/);
  assert.match(dashboard, /data-start-button="fromFile" onClick=\{openFileDoor\}/);
  assert.match(dashboard, /focusFileRow=\{dialog\.focusFileRow\}/);
});

test("L2: the page passes a code and the screen words it when drawn, so a language switch changes it, and it leaves the address after the first draw", async () => {
  assert.equal(clientsCopy.clientsNoticeCode("intake-moved"), "intake-moved");
  for (const unknown of [undefined, "", "other", ["intake-moved"]]) assert.equal(clientsCopy.clientsNoticeCode(unknown), null);
  assert.equal(clientsCopy.clientsNoticeText("intake-moved"), "Η εισαγωγή φόρμας γίνεται πλέον στην αρχική σελίδα: «Νέος ιστότοπος…» → «Από αρχείο…».");
  await setUiLanguage("en");
  try {
    assert.equal(clientsCopy.clientsNoticeText("intake-moved"), "Form import is now on the main page: “New site…” → “From a file…”.");
  } finally {
    await setUiLanguage("el");
  }
  const page = source("clients", "page.tsx");
  assert.match(page, /clientsNoticeCode\(notice\)/);
  assert.doesNotMatch(page, /clientsNoticeText/);
  const screen = source("components", "clients-screen-parts.tsx") + source("components", "clients-screen.tsx");
  assert.match(screen, /clientsNoticeText\(/);
  assert.match(screen, /router\.replace\(CLIENTS_PAGE_PATH\)/);
});

test("L3: the legacy intake's notes travel from the file to the new client's record; the colours are not carried", () => {
  const reading = fileKind.readClientFileText(LEGACY({ notes: "Δεν το έστειλε ο ίδιος ο γιατρός.", seed: { identity: { name: "Χ" }, contact: {}, themeTokens: { primary: { light: "#111111", dark: "#eeeeee" } } } }));
  assert.ok(reading.kind === "intake");
  assert.equal(reading.notes, "Δεν το έστειλε ο ίδιος ο γιατρός.");
  const plain = fileKind.readClientFileText(LEGACY());
  assert.ok(plain.kind === "intake");
  assert.equal(plain.notes, "");
  const record = clientRecordFromForm({ ...EMPTY_CLIENT_FORM, nameEl: "Ιατρείο Το Πηγάδι" }, "to-pigadi", reading.notes);
  assert.equal(record.notes, "Δεν το έστειλε ο ίδιος ο γιατρός.");
  assert.equal(clientRecordFromForm({ ...EMPTY_CLIENT_FORM, nameEl: "Α" }, "a").notes, "");
  const dialog = source("components", "client-dialog.tsx");
  assert.match(dialog, /setRecordNotes\(reading\.kind === "intake" \? reading\.notes : ""\)/);
  assert.match(dialog, /onSiteCreated\?\.\(result\.value\.site, values, result\.value\.clientFile, recordNotes\)/);
  assert.match(source("components", "sites-dashboard.tsx") + source("components", "sites-dashboard-parts.tsx"), /onSiteCreated=\{\(site, values, clientFile, notes\) => linkClientRecord\(dialog\.from, site\.slug, values, clientFile, notes\)\}/);
});

test("L7: «Λεπτομέρειες» shows only on step 1, outside the form, and is described by the file row's hint", () => {
  const markup = drawSheet();
  const summary = /<summary[^>]*aria-describedby="([^"]+)"/.exec(markup);
  assert.ok(summary, "the summary has aria-describedby");
  assert.ok(markup.includes(`id="${summary[1]}"`), "it names the file row's hint");
  assert.match(source("components", "client-dialog.tsx"), /\{step === FIRST_STEP \? \(\s*<details className="cp-file-details"/);
});

test("L8: the file row hands a non-.json and a quick-start .json to the import dialog (initialFile); a client or intake .json is read in the sheet", () => {
  const dialog = source("components", "client-dialog.tsx");
  const load = /const loadFile = async \(picked: File\) => \{([\s\S]*?)\n {2}\};/.exec(dialog);
  assert.ok(load, "loadFile found");
  assert.match(load[1], /if \(!isClientJsonName\(picked\.name\)\) \{\s*setImportFile\(picked\);\s*return;/);
  assert.match(load[1], /if \(reading\.kind === "quickstart"\) \{\s*setImportFile\(picked\);\s*return;/);
  assert.match(dialog, /initialFile=\{importFile\}/);
});

test("L4: no comment or test still names the old label «Φόρτωση από αρχείο…» in the sheet's sources", () => {
  for (const file of ["components/client-dialog.tsx", "lib/client-form.ts", "lib/dashboard-copy.ts", "components/preset-dialog.tsx", "lib/client-dialog-file.test.ts"]) {
    assert.doesNotMatch(source(...file.split("/")), /Φόρτωση από αρχείο…/, file);
  }
  assert.doesNotMatch(readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "api", "sites", "route.ts"), "utf8"), /intake\/actions/);
});

const REMOVED_INTAKE_MODULES = [
  "actions", "page-controls", "demo-view", "demo-site", "demo-copy", "outcome-source", "outcome-banner", "result-banner", "styles", "importer", "import-error", "payload", "validate",
];

test("L6: the intake modules no screen reaches any more, and their tests, are gone; the modules the stored records need stay", () => {
  for (const name of REMOVED_INTAKE_MODULES) {
    for (const extension of [".ts", ".tsx", ".test.ts", ".test.tsx"]) assert.equal(existsSync(join(RESTORIA, "intake", name + extension)), false, name + extension);
  }
  for (const kept of ["page.tsx", "client-record.ts", "demo-preset.ts", "pipeline-store.ts", "types.ts"]) assert.equal(existsSync(join(RESTORIA, "intake", kept)), true, kept);
  // Nothing still imports a removed module.
  const files: string[] = [];
  const walk = (folder: string) => {
    for (const entry of readdirSync(folder)) {
      const path = join(folder, entry);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(entry)) files.push(path);
    }
  };
  walk(join(process.cwd(), "src"));
  const names = REMOVED_INTAKE_MODULES.join("|");
  const insideIntake = new RegExp(`from "\\./(${names})"`);
  const fromOutside = new RegExp(`from "[^"]*intake/(${names})"`);
  for (const path of files) {
    const text = readFileSync(path, "utf8");
    assert.doesNotMatch(text, fromOutside, path);
    if (path.includes(join("restoria", "intake"))) assert.doesNotMatch(text, insideIntake, path);
  }
});

const CREATED = {
  done: { site: { slug: "dr-a", displayName: "Δρ. Α" }, url: "/admin/dr-a", preset: {} },
  report: { unfilled: [], leftovers: [], photosCopied: 0, photosSkipped: 0, photosFolderFound: null },
  clientFile: undefined,
  uploaded: 0,
  failedUploads: [],
};

test("UXF3-C14-N (C1-02): a refused client record is said under «Ο ιστότοπος δημιουργήθηκε.», as an alert; a saved one says nothing", () => {
  const refused = renderToStaticMarkup(createElement(CreatedSummary, { created: { ...CREATED, recordProblem: "Το τηλέφωνο δεν είναι σωστό." }, onOpen: noop } as never));
  assert.match(refused, /Ο ιστότοπος δημιουργήθηκε\./);
  assert.match(refused, /<p [^>]*role="alert"[^>]*>Η καρτέλα του πελάτη στους «Πελάτες» δεν αποθηκεύτηκε: Το τηλέφωνο δεν είναι σωστό\. Φτιάξτε την από «Πελάτες» → «Νέα καρτέλα πελάτη»\.<\/p>/);
  const saved = renderToStaticMarkup(createElement(CreatedSummary, { created: { ...CREATED, recordProblem: null }, onOpen: noop } as never));
  assert.doesNotMatch(saved, /δεν αποθηκεύτηκε/);
});

test("UXF3-C14-N (C1-02): the sheet waits for the record's answer, and the dashboard returns its refusal instead of failing behind the sheet", () => {
  assert.match(source("components", "client-dialog.tsx"), /const recordRefusal = onSiteCreated\?\.\(result\.value\.site, values, result\.value\.clientFile, recordNotes\)/);
  assert.match(source("components", "client-dialog.tsx"), /const recordProblem = \(await recordRefusal\) \?\? null;/);
  const dashboard = source("components", "sites-dashboard.tsx") + source("components", "sites-dashboard-parts.tsx");
  assert.match(dashboard, /const linkClientRecord = .*: Promise<string \| null> =>/);
  assert.doesNotMatch(dashboard, /if \(!result\.ok\) fail\(result\.message\)/);
});

test("UXF3-C14-N review: a refusal that comes after the sheet was closed is said on the dashboard, in the summary's words", () => {
  const dialog = source("components", "client-dialog.tsx");
  assert.match(dialog, /if \(!guard\.finish\(\)\) \{\s*\/\/[^\n]*\n\s*if \(recordProblem\) onRecordProblemUnshown\?\.\(recordNotSavedSentence\(recordProblem\)\);\s*return;\s*\}/);
  assert.match(source("components", "sites-dashboard.tsx") + source("components", "sites-dashboard-parts.tsx"), /onRecordProblemUnshown=\{fail\}/);
  assert.equal(
    recordNotSavedSentence("Το τηλέφωνο δεν είναι σωστό"),
    "Η καρτέλα του πελάτη στους «Πελάτες» δεν αποθηκεύτηκε: Το τηλέφωνο δεν είναι σωστό. Φτιάξτε την από «Πελάτες» → «Νέα καρτέλα πελάτη».",
  );
});

test("UXF3-C14-N (C1-13): the created sheet no longer shows the form's «Τέσσερα σύντομα βήματα» instruction", () => {
  const dialog = source("components", "client-dialog.tsx");
  assert.match(dialog, /description=\{created \? undefined : CLIENT_SHEET_DESCRIPTION\}/);
  assert.doesNotMatch(dialog, /description=\{CLIENT_SHEET_DESCRIPTION\}/);
});
