import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EDITOR_GLOSSARY, retiredNameIn } from "@/lib/editor-glossary";
import { ENGLISH } from "@/lib/ui-text/english";
import { BrevoKeyDialog } from "../components/brevo-key-dialog";
import { RollbackDialog } from "../components/publish-rollback-dialog";
import { SettingsDialog } from "../components/publish-settings-dialog";
import { UpgradeAllDialog } from "../components/publish-upgrade-all-dialog";
import { MessageDialog } from "../components/site-dialogs";
import { BACKUP_SENTENCES } from "../publish/backup";
import { SitesDashboard } from "../components/sites-dashboard";
import { WordsDialog, WordsLink } from "../components/words-dialog";
import { BACK_TO_SITES } from "./clients-copy";
import { labelledProblem } from "./client-preset";
import { backupNowAction } from "./message-action";
import { BACKUP_BUSY_LABEL, BACKUP_NOW_LABEL, BACKUP_SENT_SENTENCE } from "./publish-copy";
import { describeLocation, makeProblem } from "./quickstart-model";
import { WORDS_DIALOG_TITLE, WORDS_MENU_LABEL } from "./words-copy";

/** The fixes of the UXF-41 review (words dialog reach, the backup button, field labels, the terms of V-A8). */

const ROOT = process.cwd();
const COMPONENTS = "src/app/(control-plane)/restoria/components/";
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const SITE = { slug: "dr-a", displayName: "Ιατρείο Α" };
const noop = () => {};

// ---- M5: «Γλωσσάρι» is one click from every dialog that uses the words, and from the dashboard ⋯ menu ----

test("M5: the publish dialogs that use the vendor words link to «Γλωσσάρι»", () => {
  const dialogs: Record<string, string> = {
    settings: renderToStaticMarkup(createElement(SettingsDialog, { onClose: noop })),
    brevoKey: renderToStaticMarkup(createElement(BrevoKeyDialog, { site: SITE, onClose: noop })),
    rollback: renderToStaticMarkup(createElement(RollbackDialog, { site: SITE, onClose: noop, onDone: noop })),
    upgradeAll: renderToStaticMarkup(createElement(UpgradeAllDialog, { onClose: noop, onDone: noop })),
  };
  for (const [name, markup] of Object.entries(dialogs)) assert.ok(markup.includes(WORDS_DIALOG_TITLE), `${name} has the link`);
});

test("M5: the domain form phase (a state a static render does not reach) draws the link before its buttons", () => {
  const source = read(`${COMPONENTS}publish-domain-dialog.tsx`);
  // AUD-11-g-001: the cancel is the quiet button, as in every dialog.
  assert.match(source, /<WordsLink \/>\s*<div className="admin-dialog-actions">\s*<button type="button" className="admin-dialog-button admin-dialog-quiet" onClick=\{openedFromPlan \? backToPlan : onClose\}>\s*\{ui\(CANCEL\)\}/);
});

test("M5: the dashboard ⋯ menu has «Γλωσσάρι…», which opens the words dialog", () => {
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [], initialTrash: [], now: Date.parse("2026-09-30T12:00:00.000Z") }));
  assert.ok(markup.includes(WORDS_MENU_LABEL), "the menu item");
  assert.equal(ENGLISH[WORDS_MENU_LABEL], "Glossary…");
  const source = read(`${COMPONENTS}sites-dashboard.tsx`) + read(`${COMPONENTS}sites-dashboard-parts.tsx`);
  assert.match(source, /id: "words", label: WORDS_MENU_LABEL, onSelect: \(\) => openDialog\(\{ kind: "words" \}\)/);
  assert.match(source, /dialog\?\.kind === "words" \? <WordsDialog onClose=\{dismissDialog\} \/>/);
});

test("L4: the words dialog lists every word of the glossary's list, and its one button is the first focus; the link is a dialog opener", () => {
  const dialog = renderToStaticMarkup(createElement(WordsDialog, { onClose: noop }));
  for (const name of ["Cloudflare", "GitHub", "Brevo", "Τομέας", "Κατασκευή", "workers.dev"]) assert.ok(dialog.includes(`<strong>${name}</strong>`), name);
  assert.match(dialog, /data-autofocus="">Κλείσιμο<\/button>/);
  assert.equal(dialog.includes("lightDismiss"), false);
  const link = renderToStaticMarkup(createElement(WordsLink));
  assert.match(link, /aria-haspopup="dialog"[^>]*>Γλωσσάρι<\/button>/);
  assert.equal(link.includes("<dialog"), false, "closed until pressed");
});

test("L4: Esc closes the words dialog like every dialog: it is a `Dialog` with light dismiss, which the editor's dialog closes on Esc", () => {
  const source = read(`${COMPONENTS}words-dialog.tsx`);
  assert.match(source, /<Dialog open lightDismiss title=\{WORDS_DIALOG_TITLE\}[^>]*onClose=\{onClose\}>/);
  assert.ok(read("src/app/admin/dialogs.tsx").includes("onCancel={(event) =>"), "the dialog answers the native cancel event (Esc)");
});

// ---- M6: «Αντίγραφο ασφαλείας τώρα» ----

test("M6: the message dialog keeps an empty live line for the result and draws the action's label", () => {
  const action = { label: BACKUP_NOW_LABEL, busyLabel: BACKUP_BUSY_LABEL, onSelect: async () => ({ ok: true, message: BACKUP_SENT_SENTENCE }) };
  const markup = renderToStaticMarkup(createElement(MessageDialog, { open: true, title: "Τίτλος", message: "Μια πρόταση.", onClose: noop, action }));
  assert.match(markup, /<p class="admin-dialog-text" role="status"><\/p>/);
  assert.ok(markup.includes(`>${BACKUP_NOW_LABEL}</button>`));
  assert.doesNotMatch(markup, /<button[^>]*aria-disabled[^>]*>Αντίγραφο ασφαλείας τώρα/, "idle: the button is live");
});

// Changed for UXF2-B12-F review (F1): the editor's action is the shared `backupNowAction` (the dashboard uses it too), so
// its refusal and success are checked by running it, not by matching the editor's source.
test("M6: the editor's backup status hands the dialog a busy label and keeps the dialog open after a refusal", async () => {
  // The backup item is built in `backupMenuItem` of site-editor-menus.ts (moved out of site-editor.tsx by AUD-20-d-024).
  const source = read("src/app/(control-plane)/restoria/sites/[slug]/site-editor-menus.ts");
  assert.match(source, /const backupAction: MessageAction = backupNowAction\(\(\) => backUpSiteNowRequest\(slug\), showBackupStatus\);/);
  assert.doesNotMatch(source, /message: result\.message, action: backupAction/, "a refusal is said once, in the live line, not also in the dialog's sentence");
  const refreshed: string[] = [];
  const refused = backupNowAction(async () => ({ ok: false, message: "Δεν υπάρχει πρόσβαση στο GitHub." }), () => void refreshed.push("read"));
  assert.equal(refused.label, BACKUP_NOW_LABEL);
  assert.equal(refused.busyLabel, BACKUP_BUSY_LABEL);
  assert.deepEqual(await refused.onSelect(), { ok: false, message: "Δεν υπάρχει πρόσβαση στο GitHub." });
  assert.equal(refreshed.length, 0, "a refusal reads nothing again");
  const sent = backupNowAction(async () => ({ ok: true }), () => void refreshed.push("read"));
  assert.deepEqual(await sent.onSelect(), { ok: true, message: BACKUP_SENT_SENTENCE });
  assert.deepEqual(refreshed, ["read"], "after a backup the facts are read again, so the sentence follows");
  assert.equal(ENGLISH[BACKUP_BUSY_LABEL], "Backing up…");
  assert.equal(ENGLISH[BACKUP_SENT_SENTENCE], "The backup was sent.");
});

test("UXF-41 re-review N4: a message dialog without an action draws no empty live line; the button is V-A8's «Αντίγραφο ασφαλείας τώρα»", () => {
  const markup = renderToStaticMarkup(createElement(MessageDialog, { open: true, title: "Τίτλος", message: "Μια πρόταση.", onClose: noop }));
  assert.doesNotMatch(markup, /role="status"/);
  assert.equal(BACKUP_NOW_LABEL, "Αντίγραφο ασφαλείας τώρα");
  assert.equal(ENGLISH[BACKUP_NOW_LABEL], "Back up now");
});

test("UXF-41 re-review N2, N7 and the late network texts: «πρόσβαση» for reaching GitHub or the internet, the field in quotes in English", () => {
  assert.equal(
    ENGLISH[BACKUP_SENTENCES.offline],
    "GitHub cannot be reached right now. Your changes are safe on this computer, and the backup will be sent automatically as soon as GitHub can be reached again.",
  );
  assert.ok(BACKUP_SENTENCES.offline.endsWith("μόλις επανέλθει η πρόσβαση στο GitHub."));
  for (const file of ["publish/upgrade.ts", "publish/engine-ci.ts", "lib/brevo-key-copy.ts"]) {
    const source = read(`src/app/(control-plane)/restoria/${file}`);
    assert.ok(source.includes("Ελέγξτε την πρόσβαση στο internet"), file);
    assert.ok(!source.includes("σύνδεση στο διαδίκτυο"), file);
  }
  assert.ok(ENGLISH["Το περιεχόμενο του ιστότοπου δεν περνά τον έλεγχο εγκυρότητας στο πεδίο «{path}». Διορθώστε το πεδίο στον επεξεργαστή και δοκιμάστε ξανά."].includes("in the field “{path}”."));
});

// ---- M4: the owner never reads a raw path ----

test("UXF-41 re-review N1: only the preset's `practice.name` and `practice.brandLine` are renamed, the dot is a dot", () => {
  const problem = { field: "practiceXname", message: "«practiceXname»: είναι πολύ μεγάλο." };
  assert.deepEqual(labelledProblem(problem), problem);
});

test("M4: a preset problem names the office's field by its label, not «practice.name», in the quick-start import too", () => {
  const problem = labelledProblem({ field: "practice.name", message: "«practice.name»: είναι πολύ μεγάλο." });
  assert.equal(problem.message, "«Όνομα ιατρείου»: είναι πολύ μεγάλο.");
  assert.equal(problem.field, "practice.name", "the stored name stays");
  const bind = read("src/app/(control-plane)/restoria/lib/quickstart-bind.ts");
  assert.match(bind, /for \(const problem of parsed\.problems\.map\(labelledProblem\)\)/);
  assert.ok(!read("src/app/(control-plane)/restoria/intake/demo-preset.ts").includes("function labelledProblem"), "one definition");
});

test("M4: a place in a file is named by the catalogue's label of its field, in both languages; an unknown key keeps its path", () => {
  const location = { format: "toml", path: "values.doctor.name" } as const;
  assert.equal(describeLocation(location, "el", "doctor.name"), "Πεδίο «Ονοματεπώνυμο ιατρού»");
  assert.equal(describeLocation(location, "en", "doctor.name"), "Field “Doctor's full name”");
  assert.equal(describeLocation({ format: "toml", path: "values.zzz" }, "el", "zzz"), "Θέση values.zzz");
  assert.equal(makeProblem("el", "invalid_value", "refusal", "x", { key: "doctor.name", location }).where, "Πεδίο «Ονοματεπώνυμο ιατρού»");
  assert.equal(ENGLISH["Πεδίο «{label}»"], "Field “{label}”");
});

// ---- M9, L6, L7 ----

test("M9: the leave question's cancel is the shared «Άκυρο»", () => {
  assert.ok(!read("src/app/(control-plane)/restoria/lib/clients-copy.ts").includes("LEAVE_CANCEL_LABEL"));
  assert.match(read(`${COMPONENTS}clients-screen-parts.tsx`) + read(`${COMPONENTS}clients-screen.tsx`), /\{ui\(CANCEL\)\}/);
  const walker = read("scripts/e2e-editor.mjs");
  assert.ok(walker.includes('getByRole("button", { name: "Άκυρο", exact: true })'));
  assert.ok(!walker.includes('name: "Ακύρωση"'));
});

test("L6: «Χτίσιμο» is a retired name of the glossary's «Κατασκευή»", () => {
  assert.deepEqual(retiredNameIn("Το «Χτίσιμο» απέτυχε", EDITOR_GLOSSARY), { retired: "Χτίσιμο", use: "Κατασκευή" });
});

test("L7: the way back from a client record is «Πίσω στους ιστότοπούς μου»", () => {
  assert.equal(BACK_TO_SITES, "Πίσω στους ιστότοπούς μου");
  assert.equal(ENGLISH[BACK_TO_SITES], "Back to my sites");
});
