import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { renamedNotice as editorRenamedNotice, UNSUPPORTED_SITE_SENTENCE } from "@/app/admin/host";
import { formatHistoryDate } from "@/lib/history";
import { SLUG_PATTERN } from "@/lib/slug";
import { setUiLanguage } from "@/lib/ui-text";
import { ENGLISH } from "@/lib/ui-text/english";
import { FOLDER_IMPORT_COMMAND_HINT, FOLDER_IMPORT_COMMAND_LABEL } from "./quickstart-copy";
import {
  INTAKE_ORIGIN,
  JSON_ORIGIN,
  keptEntriesProblem,
  newInTrashSentence,
  QUICKSTART_ORIGIN,
  SAMPLE_ORIGIN,
  WIZARD_ORIGIN,
  siteSubtitle,
  createSource,
  dashboardAfterTrash,
  dashboardReturnPath,
  siteRowId,
  deleteDialog,
  emptyTrashOutcome,
  deleteMessage,
  LINKED_DELETE_NOTE,
  derivedFolderName,
  duplicateName,
  duplicateNameNotice,
  typedFolder,
  typedFolderLine,
  typedFolderNotice,
  EMPTY_SITES,
  folderBasename,
  folderLineShown,
  folderProblem,
  siteTabTitle,
  tabTitle,
  FOLDER_RESERVED_PREFIX,
  FOLDER_TAKEN,
  FOLDER_TOO_SHORT,
  FOLDER_WINDOWS_NAME,
  freeFolderName,
  lastSavedLabel,
  LINK_DESCRIPTION,
  MAX_NAME_LENGTH,
  nameProblem,
  NEW_SITE_SOURCES,
  NEW_SITE_VERTICAL,
  renameDialog,
  renamedNotice,
  siteCardActions,
  siteEditorPath,
  sourceLabel,
  trashedLabel,
  TRASHED_PARAM,
  VERTICAL_LABELS,
} from "./dashboard-copy";
import { CLIENT_RECORD_LABEL, clientRecordPath } from "./clients-copy";
import { PUBLISH_MENU_LABELS, siteDeleteDialog, takeOfflineFirstNote, UNPUBLISHED_INFO } from "./publish-copy";
import { SiteError } from "./site-error";
import { parseCreateRequest } from "./site-requests";
import { MAX_DISPLAY_NAME_LENGTH, normalizeDisplayName, validateSiteSlug } from "./sites";

/**
 * The dashboard's copy and client-side checks (plan 34, DESIGN §4.7, package B3). The dialogs run these before
 * the server does, so each check is held to the server's own rule and wording here: a name or folder the
 * dialog accepts is one `lib/sites.ts` accepts, and the sentences are the same.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.parse("2026-09-30T12:00:00.000Z");
const none = new Set<string>();

test("labels: verticals and where a site came from (DESIGN §4.7)", () => {
  assert.deepEqual(VERTICAL_LABELS, { doctor: "Ιατρείο" });
  assert.equal(sourceLabel({ kind: "example", ref: "doctor" }), "Από το παράδειγμα ιατρείου");
  assert.equal(sourceLabel({ kind: "starter", ref: null }), "Από έτοιμο πρότυπο");
  assert.equal(sourceLabel({ kind: "blank", ref: null }), "Κενός ιστότοπος");
  assert.equal(sourceLabel({ kind: "link", ref: "C:\\repo" }), "Φάκελος μόνο για ανάγνωση");
  const nameOf = (slug: string) => (slug === "dr-a" ? "Δρ. Α" : null);
  assert.equal(sourceLabel({ kind: "duplicate", ref: "dr-a" }, nameOf), "Διπλότυπο του «Δρ. Α»");
  // The source site was deleted or renamed away: its folder name still says which it was.
  assert.equal(sourceLabel({ kind: "duplicate", ref: "gone" }, nameOf), "Διπλότυπο του «gone»");
});

test("last saved and trashed: relative while that reads well, then the date itself", () => {
  const at = (ms: number) => new Date(NOW - ms).toISOString();
  assert.equal(lastSavedLabel(at(10_000), NOW), "Τελευταία αποθήκευση: μόλις τώρα");
  assert.equal(lastSavedLabel(at(3 * MINUTE), NOW), "Τελευταία αποθήκευση: πριν από 3 λεπτά");
  assert.equal(lastSavedLabel(at(DAY), NOW), "Τελευταία αποθήκευση: πριν από 1 ημέρα");
  const old = at(40 * DAY);
  assert.equal(lastSavedLabel(old, NOW), `Τελευταία αποθήκευση: ${formatHistoryDate(old)}`);
  assert.equal(trashedLabel(at(2 * 60 * MINUTE), NOW), "Μεταφέρθηκε στον κάδο πριν από 2 ώρες");
  assert.equal(trashedLabel(old, NOW), `Μεταφέρθηκε στον κάδο στις ${formatHistoryDate(old)}`);
});

test("a site that cannot open offers only the trash; the others every action", () => {
  assert.deepEqual(siteCardActions({ broken: null }), ["open", "duplicate", "exportData", "importData", "rename", "delete"]);
  assert.deepEqual(siteCardActions({ broken: "Το αρχείο στοιχείων του ιστότοπου (site.json) είναι κατεστραμμένο." }), ["delete"]);
});

test("a display name the dialog accepts is one the server accepts, with the same sentence", () => {
  assert.equal(MAX_NAME_LENGTH, MAX_DISPLAY_NAME_LENGTH);
  for (const name of ["Ιατρείο", "  Δρ. Παπαδόπουλος  ", "", "   ", "a".repeat(80), "a".repeat(81), "δύο\nγραμμές", "tab\tname"]) {
    let server: string | null = null;
    try {
      normalizeDisplayName(name);
    } catch (err) {
      assert.ok(err instanceof SiteError);
      server = err.message;
    }
    assert.equal(nameProblem(name), server, JSON.stringify(name));
  }
});

test("a folder name the dialog accepts is one the server accepts, with the same sentences", () => {
  assert.equal(folderProblem("dr-papadopoulos", none), null);
  assert.equal(folderProblem("Dr-X", none), "Χρησιμοποιήστε μικρά λατινικά γράμματα, αριθμούς και παύλες, με γράμμα στην αρχή.");
  assert.equal(folderProblem("", none), "Χρησιμοποιήστε μικρά λατινικά γράμματα, αριθμούς και παύλες, με γράμμα στην αρχή.");
  assert.equal(folderProblem("demo-site", none), FOLDER_RESERVED_PREFIX);
  assert.equal(folderProblem("taken", new Set(["taken"])), FOLDER_TAKEN);
  for (const reserved of ["con", "prn", "aux", "nul", "com1", "lpt9"]) assert.equal(folderProblem(reserved, none), FOLDER_WINDOWS_NAME, reserved);
  assert.equal(folderProblem("a", none), FOLDER_TOO_SHORT);
  assert.equal(folderProblem("ab", none), null);
  assert.equal(FOLDER_TAKEN, "Υπάρχει ήδη ιστότοπος με αυτό το όνομα φακέλου.");
  for (const slug of ["ok", "con", "com3", "a-b-2", "Dr-X", "1abc", "a--b", "a_b", "demo-x", "template-y", "a".repeat(63), "a".repeat(64), ".trash", "../x"]) {
    const client = folderProblem(slug, none);
    let server: string | null = null;
    try {
      validateSiteSlug(slug);
    } catch (err) {
      assert.ok(err instanceof SiteError);
      server = err.message;
    }
    assert.equal(client, server, slug);
  }
  // One letter is refused for a new name only: the server still opens an existing one-letter folder.
  assert.equal(folderProblem("a", none), FOLDER_TOO_SHORT);
  assert.doesNotThrow(() => validateSiteSlug("a"));
});

test("the folder name is derived live from the Greek name, and is free from the start", () => {
  assert.equal(derivedFolderName("Δρ. Παπαδόπουλος", none), "dr-papadopoulos");
  assert.equal(derivedFolderName("Δρ. Παπαδόπουλος", new Set(["dr-papadopoulos"])), "dr-papadopoulos-2");
  assert.equal(freeFolderName("site", new Set(["site", "site-2"])), "site-3");
  assert.equal(freeFolderName("", new Set([""])), "");
  const long = `${"a".repeat(30)}-${"b".repeat(32)}`;
  assert.equal(long.length, 63);
  const free = freeFolderName(long, new Set([long]));
  assert.ok(free.length <= 63 && SLUG_PATTERN.test(free) && free.endsWith("-2"), free);
  assert.equal(folderProblem(free, new Set([long])), null);
});

test("a copy's name, and a linked folder's name from its path", () => {
  assert.equal(duplicateName("Ιατρείο"), "Ιατρείο (διπλότυπο)");
  const copy = duplicateName("α".repeat(80));
  assert.equal(copy.length, 80);
  assert.equal(nameProblem(copy), null);
  assert.equal(folderBasename("C:\\Users\\GS\\Desktop\\dr-deigmatias\\"), "dr-deigmatias");
  assert.equal(folderBasename("  /home/me/repos/site  "), "site");
  assert.equal(folderBasename(""), "");
});

test("a second copy of one site gets «(διπλότυπο 2)», and so on, each with its English (UXF2-B12-K, B1-15)", async () => {
  const names = new Set(["Α"]);
  const first = duplicateName("Α", names);
  assert.equal(first, "Α (διπλότυπο)");
  names.add(first);
  const second = duplicateName("Α", names);
  assert.equal(second, "Α (διπλότυπο 2)");
  names.add(second);
  assert.equal(duplicateName("Α", names), "Α (διπλότυπο 3)");
  assert.equal(duplicateName("Α"), "Α (διπλότυπο)");
  const long = duplicateName("α".repeat(80), new Set([duplicateName("α".repeat(80))]));
  assert.ok(long.length <= MAX_NAME_LENGTH && long.endsWith(" (διπλότυπο 2)") && nameProblem(long) === null, long);
  await setUiLanguage("en");
  try {
    assert.equal(duplicateName("A", new Set(["A (duplicate)"])), "A (duplicate 2)");
  } finally {
    await setUiLanguage("el");
  }
});

test("a name already in the list gets a soft hint, never an error (UXF2-B12-K, B1-15)", async () => {
  const names = ["Ιατρείο Α", "Β"];
  assert.equal(duplicateNameNotice("  Ιατρείο Α ", names), "Υπάρχει ήδη ιστότοπος με αυτό το όνομα· θα ξεχωρίζει μόνο από το όνομα φακέλου.");
  assert.equal(duplicateNameNotice("Γ", names), null);
  assert.equal(duplicateNameNotice("  ", names), null);
  assert.equal(nameProblem("Ιατρείο Α"), null);
  await setUiLanguage("en");
  try {
    assert.equal(duplicateNameNotice("Β", names), "A site with this name already exists; only its folder name tells them apart.");
  } finally {
    await setUiLanguage("el");
  }
});

test("a typed folder name is made into one instead of refused, and says what will be used (UXF2-B12-K, B1-14)", async () => {
  const none = new Set<string>();
  assert.equal(typedFolder(" Bad Name! "), "bad-name");
  assert.equal(folderProblem(typedFolder("Bad Name!"), none), null);
  assert.equal(typedFolderNotice("Bad Name!"), "Θα χρησιμοποιηθεί «bad-name».");
  assert.equal(typedFolder("Δρ Παπαδόπουλος"), "dr-papadopoulos");
  // Already a folder name: nothing changes and nothing is said.
  assert.equal(typedFolder("dr-site"), "dr-site");
  assert.equal(typedFolderNotice("dr-site"), null);
  assert.equal(typedFolderNotice("  "), null);
  // The errors that stay: empty, reserved, a Windows name, one letter, taken.
  assert.equal(typedFolder("!!!"), "");
  assert.equal(folderProblem(typedFolder("Demo Site"), none), FOLDER_RESERVED_PREFIX);
  assert.equal(folderProblem(typedFolder("NUL"), none), FOLDER_WINDOWS_NAME);
  assert.equal(folderProblem(typedFolder("A"), none), FOLDER_TOO_SHORT);
  assert.equal(folderProblem(typedFolder("My Site"), new Set(["my-site"])), FOLDER_TAKEN);
  await setUiLanguage("en");
  try {
    assert.equal(typedFolderNotice("Bad Name!"), "“bad-name” will be used.");
  } finally {
    await setUiLanguage("el");
  }
});

test("the line under a typed folder: what it becomes, what leaving made of it, and nothing beside a refusal (UXF2-B12-K review)", () => {
  // While typing: what the text becomes.
  assert.equal(typedFolderLine("Bad Name!", null, false), "Θα χρησιμοποιηθεί «bad-name».");
  // After the blur wrote it back: the same line until the next key.
  assert.equal(typedFolderLine("bad-name", "bad-name", false), "Θα χρησιμοποιηθεί «bad-name».");
  assert.equal(typedFolderLine("bad-names", "bad-name", false), null);
  // A folder name typed as one, or an empty field: nothing to say.
  assert.equal(typedFolderLine("dr-site", null, false), null);
  assert.equal(typedFolderLine("", "", false), null);
  // «Demo Site» → demo-site is refused: «will be used» would contradict the error.
  assert.equal(typedFolderLine("Demo Site", null, true), null);
  assert.equal(typedFolderLine("demo-site", "demo-site", true), null);
});

test("the dialogs offer doctor sites only", () => {
  assert.equal(NEW_SITE_VERTICAL, "doctor");
  assert.deepEqual(createSource({ source: "starter", vertical: NEW_SITE_VERTICAL, from: "" }), { kind: "starter", vertical: "doctor" });
  assert.deepEqual(createSource({ source: "blank", vertical: NEW_SITE_VERTICAL, from: "" }), { kind: "blank", vertical: "doctor" });
});

test("every source the dialogs build is a create request the server accepts as it is", () => {
  const cases = [
    createSource({ source: "example", vertical: "doctor", from: "" }),
    createSource({ source: "starter", vertical: "doctor", from: "" }),
    createSource({ source: "blank", vertical: "doctor", from: "" }),
    createSource({ source: "duplicate", vertical: "doctor", from: "dr-a" }),
    createSource({ source: "link", path: "  C:\\repos\\dr-x  " }),
  ];
  assert.deepEqual(cases, [
    { kind: "example", name: "doctor" },
    { kind: "starter", vertical: "doctor" },
    { kind: "blank", vertical: "doctor" },
    { kind: "duplicate", from: "dr-a" },
    { kind: "link", path: "C:\\repos\\dr-x" },
  ]);
  for (const source of cases) {
    assert.deepEqual(parseCreateRequest({ slug: "new-site", displayName: "Νέος", source }).source, source);
  }
});

test("the dialogs' sentences are DESIGN §4.7's, verbatim", () => {
  assert.deepEqual(
    NEW_SITE_SOURCES.map((option) => option.label),
    [
      "Παράδειγμα ιατρείου (πλήρες, με δείγματα κειμένων)",
      "Έτοιμο πρότυπο (βασικές σελίδες, κείμενα προς συμπλήρωση)",
      "Κενός ιστότοπος (αρχική και νομικές σελίδες)",
      "Διπλότυπο υπάρχοντος ιστότοπου",
    ],
  );
  assert.equal(
    deleteMessage("Δρ. Α"),
    "Ο ιστότοπος «Δρ. Α» θα φύγει από τη λίστα ιστότοπων και θα μεταφερθεί στον κάδο. Μπορείτε να τον επαναφέρετε από τον κάδο.",
  );
  assert.equal(
    LINK_DESCRIPTION,
    "Διαδρομή φακέλου του αποθετηρίου (π.χ. C:\\…\\dr-papadopoulou). Ο φάκελος ανοίγει μόνο για ανάγνωση· δεν γράφεται ποτέ τίποτα σε αυτόν.",
  );
  assert.equal(
    EMPTY_SITES,
    "Δεν υπάρχει ακόμη ιστότοπος. Ξεκινήστε με «Νέος πελάτης…».",
  );
  assert.equal(siteEditorPath("dr-a"), "/restoria/sites/dr-a");
});

test("the rename and delete dialogs are one configuration for the dashboard and the editor's File menu", () => {
  const site = { displayName: "Δρ. Α", slug: "dr-a" };
  const rename = renameDialog(site);
  assert.deepEqual([rename.title, rename.confirmLabel], ["Μετονομασία του «Δρ. Α»", "Μετονομασία"]);
  assert.equal(
    rename.message,
    "Αλλάζει μόνο το όνομα στη λίστα. Το όνομα που βλέπουν οι επισκέπτες: Ρυθμίσεις ιστότοπου → Ταυτότητα → Όνομα ιατρείου. Το όνομα φακέλου «dr-a» μένει ίδιο.",
  );
  assert.equal(rename.initialValue, "Δρ. Α");
  assert.equal(rename.validate, nameProblem);
  const remove = deleteDialog(site);
  assert.equal(remove.message, deleteMessage("Δρ. Α"));
  // UXF-29: the move to the trash is a plain question (no typed name); the permanent deletions ask the name.
  assert.deepEqual([remove.title, remove.confirmLabel, remove.destructive], ["Μεταφορά του «Δρ. Α» στον κάδο", "Μεταφορά στον κάδο", true]);
});

test("deleting a linked read-only folder says first that the repository folder itself is never touched", () => {
  const linked = deleteDialog({ displayName: "dr-deigmatias", slug: "dr-deigmatias", readOnly: true });
  assert.equal(linked.message, `${LINKED_DELETE_NOTE} ${deleteMessage("dr-deigmatias")}`);
  assert.equal(LINKED_DELETE_NOTE, "Στον κάδο πηγαίνει μόνο η σύνδεση· ο ίδιος ο φάκελος του αποθετηρίου δεν αγγίζεται ποτέ.");
  assert.equal(deleteDialog({ displayName: "Δρ. Α", slug: "dr-a", readOnly: false }).message, deleteMessage("Δρ. Α"));
  // The editor's File → «Μεταφορά ιστότοπου στον κάδο…» passes the site's read-only state too, as the dashboard does.
  // The body of the deletion moved into `deleteSiteAfterConfirm` (AUD-20-d-024): it takes the site with its read-only state and builds the dialog from it.
  const editor = readFileSync("src/app/(control-plane)/restoria/sites/[slug]/site-editor.tsx", "utf8");
  assert.match(editor, /site: \{ displayName, slug, readOnly: host\.readOnly \}, info, confirm, setOpen/);
  assert.match(editor, /siteDeleteDialog\(site, info\)/);
  // The one dialog both use (`siteDeleteDialog`) keeps the linked note.
  assert.equal(siteDeleteDialog({ displayName: "dr-deigmatias", slug: "dr-deigmatias", readOnly: true }, UNPUBLISHED_INFO).message, linked.message);
});

test("the notes for a published site's delete and restore-as name the real menu item, in whole Greek sentences", () => {
  assert.ok(takeOfflineFirstNote().includes(`«${PUBLISH_MENU_LABELS.offline}»`));
  assert.match(takeOfflineFirstNote(), /^\p{Lu}[^\n]*\.$/u);
});

test("a site deleted from the editor lands on the dashboard naming its trash entry, so the notice offers «Επαναφορά»", () => {
  assert.equal(dashboardAfterTrash("dr-a--2026-09-30T10-15-00Z"), `/restoria?${TRASHED_PARAM}=dr-a--2026-09-30T10-15-00Z`);
  const url = new URL(dashboardAfterTrash("a b&c=d"), "http://127.0.0.1:3200");
  assert.equal(url.pathname, "/restoria");
  assert.equal(url.searchParams.get(TRASHED_PARAM), "a b&c=d", "whatever the entry is called, it comes back intact");
});

test("a rename says one sentence, on the dashboard and from the editor's File menu", () => {
  assert.equal(renamedNotice, editorRenamedNotice);
  assert.equal(renamedNotice("Ιατρείο Παπαδόπουλου"), "Το όνομα του ιστότοπου άλλαξε σε «Ιατρείο Παπαδόπουλου».");
});

test("a card's subtitle names where the site came from; a broken site, whose origin is unknown, names only its vertical", () => {
  const source = { kind: "example", ref: null } as const;
  assert.equal(siteSubtitle({ vertical: "doctor", source, broken: null }), "Ιατρείο · Από το παράδειγμα ιατρείου");
  assert.equal(siteSubtitle({ vertical: "doctor", source: { kind: "blank", ref: null }, broken: "Το αρχείο στοιχείων…" }), "Ιατρείο");
  // A site of an unsupported vertical: its stand-in metadata says «doctor», so the line says nothing; its reason says why.
  assert.equal(siteSubtitle({ vertical: "doctor", source: { kind: "blank", ref: null }, broken: UNSUPPORTED_SITE_SENTENCE }), "");
});

test("UX-024: a demo made from an intake record is «Από φόρμα στοιχείων»; a client file, and a demo made before the origin was kept, stay «Από αρχείο πελάτη»", () => {
  assert.equal(sourceLabel({ kind: "preset", ref: INTAKE_ORIGIN }), "Από φόρμα στοιχείων");
  assert.equal(sourceLabel({ kind: "preset", ref: null }), "Από αρχείο πελάτη");
  assert.equal(siteSubtitle({ vertical: "doctor", source: { kind: "preset", ref: INTAKE_ORIGIN }, broken: null }), "Ιατρείο · Από φόρμα στοιχείων");
});

test("UXF2-B8-B (B8-02): each door of a new site says where it came from; a site made before the origin was kept keeps its old line", () => {
  const line = (ref: string | null) => sourceLabel({ kind: "preset", ref });
  assert.equal(line(WIZARD_ORIGIN), "Από τα στοιχεία του πελάτη");
  assert.equal(line(QUICKSTART_ORIGIN), "Από αρχείο γρήγορης έναρξης");
  assert.equal(line(SAMPLE_ORIGIN), "Δείγμα ιστότοπου");
  assert.equal(line(JSON_ORIGIN), "Από αρχείο πελάτη (JSON)");
  assert.equal(line(INTAKE_ORIGIN), "Από φόρμα στοιχείων");
  assert.equal(line(null), "Από αρχείο πελάτη", "a site made before the origin was kept");
  assert.equal(line("something-else"), "Από αρχείο πελάτη");
  // The client-side doors send their origin (the quickstart import and the sample are tested where they make the site).
  const wizard = readFileSync("src/app/(control-plane)/restoria/components/client-dialog.tsx", "utf8");
  assert.match(wizard, /source: \{ kind: "preset", preset: file, origin: WIZARD_ORIGIN \}/);
});

test("UXF2-B8-B (B8-23): English says «trash» in lower case in running text, as «Show trash» does", () => {
  assert.equal(ENGLISH["Άδειασμα κάδου"], "Empty trash");
  assert.equal(ENGLISH["Μεταφορά στον κάδο"], "Move to trash");
  assert.equal(ENGLISH["Μεταφορά στον κάδο…"], "Move to trash…");
  for (const [greek, english] of Object.entries(ENGLISH)) assert.doesNotMatch(english, /\sTrash/, `${greek}: «Trash» after its first word`);
});

test("UXF2-B8-B (B8-08): the names in the trash notices are quoted in the interface language", async () => {
  const kept = [{ displayName: "Α", message: "Σφάλμα." }] as unknown as Parameters<typeof keptEntriesProblem>[0];
  assert.ok(keptEntriesProblem(kept).includes("«Α»"));
  await setUiLanguage("en");
  try {
    assert.ok(!keptEntriesProblem(kept).includes("«"), keptEntriesProblem(kept));
    assert.ok(keptEntriesProblem(kept).includes("“Α”"));
    assert.ok(!newInTrashSentence([{ displayName: "B" }]).includes("«"));
  } finally {
    await setUiLanguage("el");
  }
});

test("UX-032 (UXF-11): the empty dashboard's box offers «Νέος πελάτης…» and «Από αρχείο…», each the action the menu or the top bar already has", () => {
  const dashboard = readFileSync("src/app/(control-plane)/restoria/components/sites-dashboard.tsx", "utf8") + readFileSync("src/app/(control-plane)/restoria/components/sites-dashboard-parts.tsx", "utf8");
  const empty = dashboard.slice(dashboard.indexOf('<section className="cp-empty">'));
  const box = empty.slice(0, empty.indexOf("</section>"));
  assert.match(box, /data-start-button="client" onClick=\{openClientForm\}>\s*\{ui\(CLIENT_BUTTON_LABEL\)\}/);
  assert.match(box, /data-start-button="fromFile" onClick=\{openFileDoor\}>\s*\{ui\(FROM_FILE_COMMAND_LABEL\)\}/);
  // One action each: the menu's items and the command search use the same functions; «Νέος πελάτης…» is no menu item since RS-UX-REDUNDANT (RD-02): the top-bar button and Ctrl K keep it.
  assert.match(dashboard, /id: "new", label: BLANK_OR_EXAMPLE_LABEL, hint: BLANK_OR_EXAMPLE_HINT, onSelect: openNewSite/);
  assert.doesNotMatch(dashboard, /id: "client", label:/, "the «Νέος ιστότοπος…» menu has no «Νέος πελάτης…» item");
  assert.match(dashboard, /id: "client-primary", label: CLIENT_BUTTON_LABEL, hint: NEW_CLIENT_HINT, onSelect: openClientForm/);
  assert.match(dashboard, /id: "fromFile", label: FROM_FILE_COMMAND_LABEL, hint: FROM_FILE_COMMAND_HINT, onSelect: openFileDoor/);
});

test("RS-QS-FOLDER-UI-f: «Εισαγωγή φακέλου…» sits right after «Από αρχείο…» in the «Νέος ιστότοπος…» menu (so in Ctrl K), and opens a hidden folder picker whose pick opens the folder dialog", () => {
  const dashboard = readFileSync("src/app/(control-plane)/restoria/components/sites-dashboard.tsx", "utf8") + readFileSync("src/app/(control-plane)/restoria/components/sites-dashboard-parts.tsx", "utf8");
  assert.match(
    dashboard,
    /id: "fromFile", label: FROM_FILE_COMMAND_LABEL, hint: FROM_FILE_COMMAND_HINT, onSelect: openFileDoor \},\s*\{ id: "folderImport", label: FOLDER_IMPORT_COMMAND_LABEL, hint: FOLDER_IMPORT_COMMAND_HINT, onSelect: pickImportFolder \}/,
  );
  const input = /<input\s[^>]*?data-quickstart="dashboard-folder"[\s\S]*?\/>/.exec(dashboard)?.[0] ?? "";
  assert.match(input, /type="file"/);
  assert.match(input, /\bmultiple\b/);
  assert.match(input, /\bhidden\b/);
  assert.match(input, /webkitdirectory: ""/);
  assert.match(input, /openDialog\(\{ kind: "quickstartFolder", files \}\)/);
  assert.match(dashboard, /<QuickstartImportDialog open sites=\{sites\} initialFolder=\{dialog\.files\} onClose=\{closeDialog\} \/>/);
  assert.equal(FOLDER_IMPORT_COMMAND_LABEL, "Εισαγωγή φακέλου…");
  assert.equal(ENGLISH[FOLDER_IMPORT_COMMAND_LABEL], "Import a folder…");
  assert.ok(ENGLISH[FOLDER_IMPORT_COMMAND_HINT], "the hint has its English");
  const empty = dashboard.slice(dashboard.indexOf('<section className="cp-empty">'));
  assert.ok(!empty.slice(0, empty.indexOf("</section>")).includes("folderImport"), "not a button of the empty dashboard's box");
});

test("UX-038: the editor offers «Οδηγός παράδοσης…» (the dashboard row's own action) and «Καρτέλα πελάτη» (only when the site has a record), and the page hands over the record's id", () => {
  assert.equal(PUBLISH_MENU_LABELS.handover, "Οδηγός παράδοσης…");
  assert.equal(CLIENT_RECORD_LABEL, "Καρτέλα πελάτη");
  assert.equal(clientRecordPath(7), "/restoria/clients?client=7");
  // The menu items are built in site-editor-menus.ts (moved out of site-editor.tsx by AUD-20-d-024); `readOnly` is read from the context there.
  const editor = readFileSync("src/app/(control-plane)/restoria/sites/[slug]/site-editor-menus.ts", "utf8");
  assert.match(editor, /label: PUBLISH_MENU_LABELS\.handover,[\s\S]*?setFlow\(\{ kind: "handover", site: \{ slug, displayName \}, info: fresh, missingEditor: missingEditorFor\(api\) \}\)/, "UXF-12: the guide opened in the editor jumps in place");
  assert.match(editor, /if \(!readOnly\) \{\s*siteActions\.push/, "a linked read-only folder has no guide here, as its dashboard row has none");
  assert.match(editor, /if \(clientId !== null\) \{\s*siteActions\.push\(\{\s*label: CLIENT_RECORD_LABEL,[\s\S]*?leaveThrough\(api, clientRecordPath\(clientId\)\)/);
  const page = readFileSync("src/app/(control-plane)/restoria/sites/[slug]/page.tsx", "utf8");
  assert.match(page, /clientId=\{timedSync\(route, "readSiteClientRecord", \(\) => clientIdOfSite\(slug\)\)\}/);
});

test("UXF2-B12-F B1-28: the folder line shows only beside a site whose name another listed site shares", () => {
  const named = (slug: string, displayName: string) => ({ slug, displayName });
  const sites = [named("dr-a", "Ιατρείο Α"), named("dr-b", "Ιατρείο Β"), named("dr-b-2", " ιατρείο β ")];
  assert.equal(folderLineShown(sites[0], sites), false);
  assert.equal(folderLineShown(sites[1], sites), true);
  assert.equal(folderLineShown(sites[2], sites), true, "capitals and spaces do not tell two names apart");
  assert.equal(folderLineShown(sites[0], [sites[0]]), false, "a site is not its own twin");
});

test("UXF2-B7-C B7-19: a site's tab names the site and the screen, in the editor's language", async () => {
  assert.equal(siteTabTitle("Ιατρείο Α", "edit"), "Ιατρείο Α — Επεξεργασία — Restoria");
  assert.equal(siteTabTitle("Ιατρείο Α", "view"), "Ιατρείο Α — Προβολή — Restoria");
  await setUiLanguage("en");
  try {
    assert.equal(siteTabTitle("Office A", "edit"), "Office A — Edit — Restoria");
    assert.equal(siteTabTitle("Office A", "view"), "Office A — View — Restoria");
  } finally {
    await setUiLanguage("el");
  }
  const edit = readFileSync("src/app/(control-plane)/restoria/sites/[slug]/page.tsx", "utf8");
  const view = readFileSync("src/app/(control-plane)/restoria/sites/[slug]/view/page.tsx", "utf8");
  assert.match(edit, /tabTitle\("edit", site\.displayName\)/);
  assert.match(view, /tabTitle\("view", site\.meta\.displayName\)/);
});

test("AUD-01-a-001/002: tabTitle gives every screen's tab title in the interface language, the unknown site's included", async () => {
  assert.equal(tabTitle("dashboard"), "Οι ιστότοποί μου — Restoria");
  assert.equal(tabTitle("clients"), "Πελάτες — Restoria");
  assert.equal(tabTitle("edit", "Ιατρείο Α"), "Ιατρείο Α — Επεξεργασία — Restoria");
  assert.equal(tabTitle("view", "Ιατρείο Α"), "Ιατρείο Α — Προβολή — Restoria");
  assert.equal(tabTitle("notFound"), "Η σελίδα δεν βρέθηκε — Restoria");
  await setUiLanguage("en");
  try {
    assert.equal(tabTitle("dashboard"), "My sites — Restoria");
    assert.equal(tabTitle("clients"), "Clients — Restoria");
    assert.equal(tabTitle("edit", "Office A"), "Office A — Edit — Restoria");
    assert.equal(tabTitle("view", "Office A"), "Office A — View — Restoria");
    assert.equal(tabTitle("notFound"), "Page not found — Restoria");
  } finally {
    await setUiLanguage("el");
  }
});

test("UXF3-C5-H (C5-14): an entry that came in after the question is named after «Ο κάδος άδειασε.», with no «δεν ρωτήθηκαν»", () => {
  const { notice } = emptyTrashOutcome({ kept: [], notListed: [{ displayName: "Α" }] });
  assert.ok((notice ?? "").startsWith("Ο κάδος άδειασε. "), String(notice));
  assert.ok(!(notice ?? "").includes("δεν ρωτήθηκαν"));
  assert.match(notice ?? "", /έμειναν εκεί: «Α»/);
});

test("UXF3-C5-H review: in English the emptied-trash notice with entries that came in later is English from its first word", async () => {
  await setUiLanguage("en");
  try {
    const { notice } = emptyTrashOutcome({ kept: [], notListed: [{ displayName: "A" }] });
    assert.equal(notice, "The trash was emptied. These were put in the trash after the question and stayed there: “A”.");
  } finally {
    await setUiLanguage("el");
  }
});

test("AUD-09-f-001: the editor's back arrow returns to the dashboard with its filter and sort and the site's row in view", () => {
  const origin = "http://127.0.0.1:3310";
  assert.equal(siteRowId("aud09-f"), "site-aud09-f");
  assert.equal(dashboardReturnPath(`${origin}/restoria?filter=local&sort=name`, origin, "aud09-f"), "/restoria?filter=local&sort=name#site-aud09-f");
  assert.equal(dashboardReturnPath(`${origin}/restoria`, origin, "aud09-f"), "/restoria#site-aud09-f");
  assert.equal(dashboardReturnPath(`${origin}/restoria?filter=bogus&sort=zzz&other=1`, origin, "aud09-f"), "/restoria#site-aud09-f");
  assert.equal(dashboardReturnPath("http://example.com/restoria?filter=local", origin, "aud09-f"), "/restoria");
  assert.equal(dashboardReturnPath(`${origin}/restoria/clients`, origin, "aud09-f"), "/restoria");
  assert.equal(dashboardReturnPath("", origin, "aud09-f"), "/restoria");
});
