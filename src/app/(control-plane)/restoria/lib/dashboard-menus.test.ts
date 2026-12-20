import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SitesDashboard } from "../components/sites-dashboard";
import { FROM_FILE_COMMAND_HINT } from "./dashboard-command-copy";
import { BLANK_OR_EXAMPLE_HINT, NEW_CLIENT_HINT, SITE_CARD_ACTION_LABELS } from "./dashboard-copy";
import { CLIENTS_PAGE_PATH } from "./clients-copy";
import type { SiteSummary } from "./sites";
import { siteSummary } from "./test-kit";

/**
 * UXF-28: the dashboard's menus tell things apart. What the header, «Περισσότερα», the empty state and a row's ⋯ menu
 * show, as the server renders it (the open menus are in the markup, `hidden` while closed).
 */

const NOW = Date.parse("2026-09-30T12:00:00.000Z");

const site = (slug: string, overrides: Partial<SiteSummary> = {}): SiteSummary => siteSummary(slug, NOW, overrides);

const LOCAL = site("dr-a", { displayName: "Ιατρείο Α" });
const LINKED = site("dr-linked", { displayName: "Δρ. Συνδεδεμένος", readOnly: true, link: { path: "C:\\repos\\dr-linked" }, revision: 0 });

const render = (sites: SiteSummary[]) => renderToStaticMarkup(createElement(SitesDashboard, { initialSites: sites, initialTrash: [], now: NOW }));

/** The menu items of one menu: label, hint (or null), whether disabled and whether drawn as a danger. */
interface MenuRow {
  label: string;
  hint: string | null;
  disabled: boolean;
  danger: boolean;
}

function menuRows(menuMarkup: string): MenuRow[] {
  const items = menuMarkup.match(/<li [^>]*class="admin-menu-item"[^>]*>.*?<\/li>/g) ?? [];
  return items.map((item) => ({
    label: /class="admin-menu-label">([^<]*)/.exec(item)?.[1] ?? "",
    hint: /class="admin-menu-hint"[^>]*>([^<]*)/.exec(item)?.[1] ?? null,
    disabled: item.includes('aria-disabled="true"'),
    danger: item.includes('data-danger="true"'),
  }));
}

/** The menu opened by the button named `label` (its `<ul role="menu">` follows the button). */
function menuOf(markup: string, label: string): MenuRow[] {
  const start = markup.indexOf(`aria-label="${label}"`);
  assert.ok(start >= 0, `no button named ${label}`);
  const menu = /<ul [^>]*role="menu"[^>]*>.*?<\/ul>/.exec(markup.slice(start));
  assert.ok(menu, `no menu after ${label}`);
  return menuRows(menu[0]);
}

test("«Πελάτες» is a button of the header, not an item of «Περισσότερα»", () => {
  const markup = render([LOCAL]);
  const nav = /<nav class="cp-dash-actions".*?<\/nav>/.exec(markup)?.[0] ?? "";
  assert.match(nav, new RegExp(`<a [^>]*href="${CLIENTS_PAGE_PATH}"[^>]*>Πελάτες</a>`));
  assert.ok(!menuOf(markup, "Περισσότερα").some((row) => row.label === "Πελάτες"));
});

test("fleet tools with nothing to act on are disabled and say why (no refusal opens)", () => {
  const rows = menuOf(render([LOCAL]), "Περισσότερα");
  const byLabel = (label: string) => rows.find((row) => row.label === label);
  assert.equal(byLabel("Αναβάθμιση όλων…")?.disabled, true);
  assert.equal(byLabel("Αναβάθμιση όλων…")?.hint, "Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης.");
  assert.equal(byLabel("Επαναφορά από GitHub…")?.disabled, true);
  assert.equal(byLabel("Επαναφορά από GitHub…")?.hint, "Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης.");
  assert.equal(byLabel("Έλεγχος κλειδιών κατασκευής")?.disabled, true);
  assert.equal(byLabel("Έλεγχος κλειδιών κατασκευής")?.hint, "Κανένας δημοσιευμένος ιστότοπος για έλεγχο.");
  assert.equal(byLabel("Εκτύπωση οδηγίας κλειδιού κατασκευής…")?.disabled, false, "the printed guide needs no site");
  assert.equal(byLabel("Εκτύπωση της οδηγίας"), undefined, "the old, unclear name is gone");
});

test("the ways to start have a hint in the menu and in the empty state; «Νέος πελάτης…» is no menu item (RS-UX-REDUNDANT RD-02)", () => {
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [], initialTrash: [], now: NOW }));
  const startRows = menuOf(markup, "Νέος ιστότοπος…");
  const hintOf = (label: string) => startRows.find((row) => row.label === label)?.hint;
  assert.equal(startRows.some((row) => row.label === "Νέος πελάτης…"), false);
  assert.equal(hintOf("Από αρχείο…"), FROM_FILE_COMMAND_HINT);
  assert.equal(hintOf("Ιστότοπος χωρίς πελάτη…"), BLANK_OR_EXAMPLE_HINT);
  assert.equal(BLANK_OR_EXAMPLE_HINT, "Από το παράδειγμα ιατρείου, έτοιμο πρότυπο, κενός ή αντίγραφο άλλου.");
  const emptyState = /<section class="cp-empty">.*?<\/section>/.exec(markup)?.[0] ?? "";
  for (const hint of [NEW_CLIENT_HINT, FROM_FILE_COMMAND_HINT]) assert.ok(emptyState.includes(hint), `the empty state lacks: ${hint}`);
});

test("a row's ⋯ menu: no «Άνοιγμα» (its button does it), «Μεταφορά στον κάδο…» last (B8-22: it moves, only «Άδειασμα κάδου» deletes) and in the danger colour, data-file items explained", () => {
  const markup = render([LOCAL, LINKED]);
  for (const target of [LOCAL, LINKED]) {
    const rows = menuOf(markup, `Ενέργειες για τον ιστότοπο «${target.displayName}»`);
    const labels = rows.map((row) => row.label);
    assert.ok(!labels.includes("Άνοιγμα"), `${target.slug} still lists «Άνοιγμα»`);
    assert.equal(labels.at(-1), "Μεταφορά στον κάδο…", `${target.slug}: the move to the trash is last`);
    assert.ok(!labels.includes("Διαγραφή…"), `${target.slug}: nothing here deletes`);
    assert.deepEqual(rows.filter((row) => row.danger).map((row) => row.label), ["Μεταφορά στον κάδο…"]);
    for (const label of ["Εξαγωγή αρχείου γρήγορης έναρξης…", "Ενημέρωση από αρχείο γρήγορης έναρξης…"]) {
      const row = rows.find((candidate) => candidate.label === label);
      if (row) assert.ok(row.hint && row.hint.length > 0, `${label} has no hint`);
    }
  }
  assert.match(markup, new RegExp(`href="/restoria/sites/dr-a"[^>]*aria-label="Άνοιγμα του «Ιατρείο Α»"`), "the row's «Άνοιγμα» still opens the site");
});

test("a row's data-file hints are about this site and call the file one name (UXF-28 review)", () => {
  const rows = menuOf(render([LOCAL]), `Ενέργειες για τον ιστότοπο «${LOCAL.displayName}»`);
  const hintOf = (label: string) => rows.find((row) => row.label === label)?.hint;
  assert.equal(hintOf("Εξαγωγή αρχείου γρήγορης έναρξης…"), "Τα στοιχεία του ιστότοπου σε αρχείο γρήγορης έναρξης (Word, Excel…).");
  assert.equal(hintOf("Ενημέρωση από αρχείο γρήγορης έναρξης…"), "Ενημερώνει τα στοιχεία του ιστότοπου από αρχείο γρήγορης έναρξης· δείχνει πρώτα τι θα αλλάξει.");
});

test("«Αντίγραφο ιστότοπου…» is «Διπλότυπο ιστότοπου…» (a copy is a duplicate site; «Αντίγραφο» is the backup)", () => {
  assert.equal(SITE_CARD_ACTION_LABELS.duplicate, "Διπλότυπο ιστότοπου…");
});

test("the dashboard's ⋯ buttons draw an icon, not the text glyph", () => {
  const markup = render([LOCAL]);
  assert.ok(!markup.includes("⋯</span>"), "a ⋯ text glyph is still drawn");
  assert.ok(markup.includes("lucide-ellipsis"), "no ellipsis icon");
});

// Changed for UXF3-C14-O (C1-10): the item is «Κενό αρχείο γρήγορης έναρξης…», the glossary's name.
test("UXF2-B12-E (B1-04): «Περισσότερα» holds «Κενό αρχείο γρήγορης έναρξης…» once, above «Βιβλιοθήκη…»; the «Νέος ιστότοπος…» menu does not", () => {
  const markup = render([LOCAL]);
  const labels = menuOf(markup, "Περισσότερα").map((row) => row.label);
  assert.equal(labels.filter((label) => label === "Κενό αρχείο γρήγορης έναρξης…").length, 1);
  assert.ok(labels.indexOf("Κενό αρχείο γρήγορης έναρξης…") < labels.indexOf("Βιβλιοθήκη…"), "above the library");
  assert.ok(!menuOf(markup, "Νέος ιστότοπος…").some((row) => row.label === "Κενό αρχείο γρήγορης έναρξης…"), "the start menu stays as it was (Owner 2026-10-07)");
});

// RS-AUTO-01-e: the account workflows have their own command, right after the library.
test("RS-AUTO-01-e: «Περισσότερα» holds «Λογαριασμοί και κλειδιά…» once, straight after «Βιβλιοθήκη…», and no other menu does", () => {
  const markup = render([LOCAL]);
  const labels = menuOf(markup, "Περισσότερα").map((row) => row.label);
  assert.equal(labels.filter((label) => label === "Λογαριασμοί και κλειδιά…").length, 1);
  assert.equal(labels.indexOf("Λογαριασμοί και κλειδιά…"), labels.indexOf("Βιβλιοθήκη…") + 1);
  assert.ok(!menuOf(markup, "Νέος ιστότοπος…").some((row) => row.label === "Λογαριασμοί και κλειδιά…"));
});
