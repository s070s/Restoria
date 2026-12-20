import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TypeToConfirmDialog, typeToConfirmMatches } from "@/app/admin/dialogs";
import { setUiLanguage, ui } from "@/lib/ui-text";
import { NewSiteDialog } from "../components/site-dialogs";
import {
  DELETE_FOREVER_LABEL,
  deleteDialog,
  deleteForeverDialog,
  EMPTY_TRASH_LABEL,
  EMPTY_TRASH_WORD,
  emptyTrashDialog,
  folderProblemText,
  renameDialog,
  shownFolderProblem,
  trashEntryForSlug,
} from "./dashboard-copy";
import { PUBLISHED_DELETE_NOTE, siteDeleteDialog, UNPUBLISHED_INFO } from "./publish-copy";
import type { TrashEntry } from "./sites";

/**
 * UXF-29: the site dialogs ask by risk (the recoverable move to the trash is a plain question, the permanent deletions
 * ask a typed word), and the names say what they are.
 */

afterEach(async () => {
  await setUiLanguage("el");
});

const COMPONENTS = "src/app/(control-plane)/restoria/components";
const render = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);

test("R-017/R-110: «Διαγραφή…» is a plain question that names the trash and the sites list; it asks no typed name", () => {
  const dialog = deleteDialog({ displayName: "Δρ. Α", slug: "dr-a" });
  assert.equal("displayName" in dialog, false, "a recoverable action asks no name");
  assert.equal(dialog.confirmLabel, "Μεταφορά στον κάδο");
  assert.equal(dialog.destructive, true, "a red button, like every delete (RS-UI-E05)");
  assert.equal(dialog.title, "Μεταφορά του «Δρ. Α» στον κάδο");
  const message = String(dialog.message);
  assert.ok(message.includes("«Δρ. Α»") && message.includes("κάδο"), message);
  assert.ok(message.includes("λίστα ιστότοπων"), "where «Επαναφορά» is: the list, not a page called «Αρχική»");
  assert.ok(!message.includes("αρχική σελίδα"), message);
  assert.ok(!message.includes("γράψτε"), "nothing is typed");
  // The one dialog of the dashboard and the editor keeps the published note ahead of the question.
  const published = siteDeleteDialog({ displayName: "Δρ. Α", slug: "dr-a" }, { ...UNPUBLISHED_INFO, provisioned: true });
  assert.ok(String(published.message).startsWith(PUBLISHED_DELETE_NOTE) && String(published.message).endsWith(message));
});

test("R-017: «Οριστική διαγραφή» asks the site's name and «Άδειασμα κάδου» a word; the button waits for it", () => {
  const forever = deleteForeverDialog({ displayName: "Ιατρείο Α", slug: "iatreio-a" });
  assert.equal(forever.title, "Οριστική διαγραφή του «Ιατρείο Α»");
  assert.equal(forever.confirmLabel, DELETE_FOREVER_LABEL);
  assert.equal(forever.displayName, "Ιατρείο Α");
  assert.ok(String(forever.message).includes("δεν αναιρείται") && String(forever.message).includes("«Ιατρείο Α»"));
  // Trimmed, any case, accents not required; the folder name is accepted too.
  for (const typed of ["Ιατρείο Α", "  ιατρειο α ", "ΙΑΤΡΕΙΟ Α", "iatreio-a"]) {
    assert.ok(typeToConfirmMatches(typed, forever.displayName, forever.folderName), typed);
  }
  for (const typed of ["", "Ιατρείο", "Ιατρείο Β"]) assert.ok(!typeToConfirmMatches(typed, forever.displayName, forever.folderName), typed);

  const all = emptyTrashDialog([{}, { linked: true }]);
  assert.equal(all.title, EMPTY_TRASH_LABEL);
  assert.equal(all.confirmLabel, EMPTY_TRASH_LABEL);
  assert.equal(all.displayName, EMPTY_TRASH_WORD);
  assert.ok(String(all.message).includes(`«${EMPTY_TRASH_WORD}»`), "the sentence says what to type");
  assert.ok(typeToConfirmMatches("αδειασμα", all.displayName) && !typeToConfirmMatches("", all.displayName));

  // As the real dialog draws it: the confirm button is disabled until the word matches.
  const markup = render(createElement(TypeToConfirmDialog, { open: true, ...all, onConfirm: () => {}, onCancel: () => {} }));
  assert.match(markup, /<button type="submit"[^>]*disabled=""[^>]*>Άδειασμα κάδου<\/button>/);
});

test("R-106: the new-site and copy dialogs name the list name «Όνομα στη λίστα», not «Όνομα ιατρείου»", () => {
  const markup = render(createElement(NewSiteDialog, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  assert.match(markup, /<label[^>]*>Όνομα στη λίστα</);
  assert.ok(!markup.includes("Όνομα ιατρείου"), "the office name is a settings field, not this one");
});

test("R-114: «Τυχαία παραλλαγή» sits under «Περισσότερες επιλογές», closed", () => {
  const markup = render(createElement(NewSiteDialog, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  const details = markup.indexOf("<details");
  assert.ok(details >= 0 && !markup.slice(details).startsWith("<details open"), "a closed details");
  assert.ok(markup.indexOf("Περισσότερες επιλογές") > details && markup.indexOf("Τυχαία παραλλαγή") > markup.indexOf("Περισσότερες επιλογές"));
});

test("R-108: an empty name shows only the name error; a taken folder suggests the next free one", () => {
  const taken = new Set(["dr-a"]);
  assert.equal(shownFolderProblem({ name: "", folder: "", folderEdited: false, taken }), null, "no folder error while the name is empty");
  assert.ok(shownFolderProblem({ name: "", folder: "", folderEdited: true, taken }), "a folder the Owner typed is still checked");
  assert.ok(shownFolderProblem({ name: "Α", folder: "A", folderEdited: false, taken }), "a one-letter folder of a real name is still said");
  const advice = folderProblemText("dr-a", taken);
  assert.ok(advice?.includes("Υπάρχει ήδη") && advice.includes("«dr-a-2»"), String(advice));
  assert.equal(folderProblemText("dr-b", taken), null);
  assert.ok(!folderProblemText("a", taken)?.includes("«"), "only a taken folder gets a suggestion");
});

test("R-109: «Μετονομασία…» says it changes only the name in the list, and where the public name is", async () => {
  const message = String(renameDialog({ displayName: "Δρ. Α", slug: "dr-a" }).message);
  assert.ok(message.includes("Αλλάζει μόνο το όνομα στη λίστα"), message);
  assert.ok(message.includes("Ρυθμίσεις ιστότοπου → Ταυτότητα → Όνομα ιατρείου"), message);
  await setUiLanguage("en");
  const english = ui("Αλλάζει μόνο το όνομα στη λίστα. Το όνομα που βλέπουν οι επισκέπτες: Ρυθμίσεις ιστότοπου → Ταυτότητα → Όνομα ιατρείου. Το όνομα φακέλου «{slug}» μένει ίδιο.", { slug: "dr-a" });
  assert.ok(english.includes("Changes only the name in the list") && english.includes("dr-a"), english);
});

test("R-112: a trashed site's editor address finds its trash entry (the newest), so the page can go to the dashboard's «Επαναφορά»", () => {
  const entry = (slug: string, trashedAt: string): TrashEntry => ({ entry: `${slug}--${trashedAt}`, slug, displayName: slug, trashedAt });
  const trash = [entry("dr-a", "2026-11-02"), entry("dr-b", "2026-11-03"), entry("dr-a", "2026-11-01")];
  assert.equal(trashEntryForSlug(trash, "dr-a")?.entry, "dr-a--2026-11-02", "the list is newest first: the first match");
  assert.equal(trashEntryForSlug(trash, "dr-c"), null);
  const page = readFileSync("src/app/(control-plane)/restoria/sites/[slug]/page.tsx", "utf8");
  assert.match(page, /redirect\(dashboardAfterTrash\(/);
});

test("UXF-29 review, R-027: «Νέος ιστότοπος» starts from «Έτοιμο πρότυπο»; the example doctor stays a choice", () => {
  const markup = render(createElement(NewSiteDialog, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  assert.match(markup, /checked="" value="starter"/);
  assert.doesNotMatch(markup, /checked="" value="example"/);
  assert.match(markup, /value="example"/, "the example is still offered");
});

test("UXF-29 review: «Περισσότερες επιλογές» has an open/closed arrow, the folder error is shown as it is", () => {
  const dialogs = readFileSync(`${COMPONENTS}/site-dialogs.tsx`, "utf8");
  assert.match(dialogs, /\.cp-more-options summary::-webkit-details-marker \{ display: none; \}/);
  assert.match(dialogs, /\.cp-more-options summary::before \{[^\n]*rotate\(-45deg\)/);
  assert.match(dialogs, /\.cp-more-options\[open\] summary::before \{ transform: rotate\(45deg\); \}/);
  assert.doesNotMatch(dialogs, /ui\(folderError\)/, "folderProblemText has translated it already");
});
