import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ADMIN_TITLE_ID, AdminApp, LoadFailureScreen } from "@/app/admin/AdminApp";
import { ADMIN_STYLES } from "@/app/admin/admin-styles";
import EditorShell, { type EditorShellProps } from "@/app/admin/editor-shell";
import { EditorContext, SITE_GROUP_LABELS, SITE_GROUP_OF_SOURCE, type EditorContextValue } from "@/app/admin/editor-context";
import HelpDialog from "@/app/admin/help-dialogs";
import { pickerResultSentence } from "@/app/admin/panels/section-catalogue";
import { listedFiles, notUploadedSentence, writtenSentence } from "@/app/admin/media-library";
import { LocaleProvider } from "@/app/admin/locale-context";
import { FIELD_SPECS } from "@/lib/field-specs";
import { hostUrls, loadFailureMessage, siteItemDisabled, type EditorHost, type LoadFailureKind, type SiteCommands } from "@/app/admin/host";
import type { DraftResponse } from "@/app/admin/types";
import { READ_ONLY_SENTENCE } from "@/lib/publish-status";
import { ratingProblem } from "@/lib/rating-check";
import { redirectProblem } from "@/lib/redirect-check";
import { parseContent, type Content } from "@/lib/schema";
import { IN_SITE_REPOSITORY } from "@/lib/test-fixtures/site-repository";
import { editorMenus, flattenMenus, preferenceItems, withPreferenceItems } from "@/app/admin/shell/editor-menus";
import { UI_KIT_STYLES } from "@/app/admin/ui-kit/styles";
import { BAR_PREFERENCE_CLASS, SHELL_STYLES, TASKBAR_PREFERENCES_IN_MENU_QUERY } from "@/app/admin/shell/shell-styles";
import { COMMAND_FIELD_ICON_ONLY } from "@/lib/task-bar-widths";
import { TOUCH_TARGET } from "@/lib/test-fixtures/task-bar-sums";
import type { Locale } from "@/lib/types";
import type { UiLanguage } from "@/lib/ui-text";
import { editorMenuFacts as menuFacts } from "./test-fixtures/editor-menu-facts";
import { editorShellSource } from "./test-fixtures/editor-shell-source";
import { siteSheetHtml } from "./test-fixtures/site-sheet";

/**
 * The editor frame (plan 34, DESIGN §2.2/§4.1, package B1): the loader's static shell and failure screen, and
 * the frame itself rendered on the server — the task bar, «Περισσότερα», the save status, the host's items and the
 * read-only lock. Interaction (menus, dialogs, drag) needs a browser: the E2E covers it.
 */

const DOCTOR: Content = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
const LOCAL: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: "Ιατρείο Α" };
const LINKED: EditorHost = { ...LOCAL, readOnly: true, siteName: "Δρ Δειγμάτιας (μόνο για ανάγνωση)" };

const COMMANDS: SiteCommands = {
  newSite: () => undefined,
  openSite: () => undefined,
  duplicateSite: () => undefined,
  renameSite: async () => null,
  deleteSite: () => undefined,
  close: () => undefined,
};

/** The host's publishing items as the control plane's `site-editor-menus.ts` (`publishMenuItems`) gives them: only the first one publishes. */
const HOST_PUBLISHING: SiteCommands = {
  ...COMMANDS,
  publishing: [
    { label: "Δημοσίευση", publishes: true, onSelect: () => undefined },
    { label: "Κατάσταση δημοσίευσης", onSelect: () => undefined },
    { label: "Απόκρυψη από το κοινό…", disabled: true, onSelect: () => undefined },
  ],
};
const LOCAL_AT_4 = { revision: 4, siteId: "site-1" } as const;

function shell(host: EditorHost, extra: Partial<EditorShellProps> = {}): string {
  const initial: DraftResponse = { base: DOCTOR, revision: 4, siteId: "site-1" };
  return renderToStaticMarkup(
    createElement(EditorShell, { initial, title: "Ιατρείο — Διαχείριση ιστότοπου", media: [], host, urls: hostUrls(host), ...extra }),
  );
}

/** The `<button>` elements' visible texts. */
function buttons(html: string): string[] {
  return [...html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").trim());
}

test("the loader's static shell is one <h1> and the loading line", () => {
  const html = renderToStaticMarkup(createElement(AdminApp, { title: "Ιατρείο Α", media: [], host: LOCAL }));
  assert.equal(html.match(/<h1\b/g)?.length, 1);
  assert.match(html, /<h1 id="admin-title" tabindex="-1">Ιατρείο Α<\/h1>/);
  assert.match(html, /Φόρτωση του ιστότοπου Ιατρείο Α…/);
  assert.doesNotMatch(html, /<h[2-6]\b/);
});

test("the failure screen says each failure in its own sentence, under the focusable heading", () => {
  const kinds: LoadFailureKind[] = ["not-found", "denied", "unavailable", "invalid"];
  for (const kind of kinds) {
    const failure = kind === "invalid" ? { kind, field: "pages.0.slug" } : { kind };
    const html = renderToStaticMarkup(createElement(LoadFailureScreen, { title: "Ιατρείο", failure }));
    assert.ok(html.includes(`<p role="alert">${loadFailureMessage(failure)}</p>`), kind);
    assert.match(html, new RegExp(`<h1 id="${ADMIN_TITLE_ID}" tabindex="-1">Ιατρείο</h1>`));
  }
});

test("the insert picker's search says how many sections match, in a status line that speaks only while searching", () => {
  assert.equal(pickerResultSentence("", 12), "");
  assert.equal(pickerResultSentence("  ", 0), "");
  assert.equal(pickerResultSentence("χάρ", 0), "Καμία ενότητα δεν ταιριάζει με την αναζήτηση.");
  assert.equal(pickerResultSentence("χάρ", 1), "1 ενότητα ταιριάζει με την αναζήτηση.");
  assert.equal(pickerResultSentence("κ", 7), "7 ενότητες ταιριάζουν με την αναζήτηση.");
});

test("a local upload or crop says what it wrote and that it is listed first", () => {
  // The sentences name the file, not its path (UXF-05 review m4).
  assert.equal(writtenSentence("upload", ["content/media/a.jpg"]), "Η εικόνα ανέβηκε: a.jpg. Εμφανίζεται πρώτη στη λίστα.");
  assert.equal(writtenSentence("upload", ["content/media/a.jpg", "content/media/b.jpg"]), "Ανέβηκαν 2 εικόνες· εμφανίζονται πρώτες στη λίστα.");
  assert.ok(writtenSentence("crop", ["content/media/a-edit.jpg"]).startsWith("Η επεξεργασμένη εικόνα αποθηκεύτηκε ως νέο αρχείο: a-edit.jpg."));
  // An upload of several files that stops part-way names what did not go up, so a second try does not write the rest twice.
  assert.equal(notUploadedSentence(["b.jpg"]), "Δεν ανέβηκε το αρχείο «b.jpg»· ανεβάστε ξανά μόνο αυτό.");
  assert.equal(notUploadedSentence(["b.jpg", "c.png"]), "Δεν ανέβηκαν τα αρχεία «b.jpg», «c.png»· ανεβάστε ξανά μόνο αυτά.");
});

test("the loader imports nothing of the editor statically: the shell, its panels, specs and sentences stay out of its first load", () => {
  // A static import here would put that module (and everything it imports) back into every visit's first load
  // (DESIGN §8.3). Only React, the host adapter and the interface-language store
  // (plan 39 W3: a few hundred bytes; its English entries are a chunk of their own, `ui-text.test.ts`) are
  // allowed; the rest is type imports, which the compiler erases.
  const source = (file: string) => readFileSync(resolve(process.cwd(), file), "utf8");
  const valueImports = (text: string) =>
    [...text.matchAll(/^import\s+(?!type\b)[\s\S]*?\sfrom\s+"([^"]+)";/gm)].map((m) => m[1]).filter((spec) => spec !== undefined);
  const allowed = new Set(["./host", "react", "@/lib/ui-text", "@/lib/ui-text/use-ui-language"]);
  const loaderImports = valueImports(source("src/app/admin/AdminApp.tsx"));
  assert.ok(loaderImports.includes("./host"));
  for (const spec of loaderImports) assert.ok(allowed.has(spec), `AdminApp.tsx may not import ${spec} statically`);
  // host.ts says its failure sentences through `ui()` (the same few hundred bytes the loader already carries), and
  // reads answers with the app's one three-line `isRecord`.
  assert.deepEqual(valueImports(source("src/app/admin/host.ts")), ["@/lib/ui-text", "@/lib/is-record"], "host.ts: types, ui() and isRecord only");
  // The editor is its own chunk, imported with import() (not next/dynamic: see the header of AdminApp.tsx).
  assert.ok(source("src/app/admin/AdminApp.tsx").includes("import(\"./editor-shell\")"));
});

test("the task bar: ← «Οι ιστότοποί μου», one heading (the site's name), the command field, the pill, undo/redo, «Περισσότερα»", () => {
  const html = shell(LOCAL, { commands: COMMANDS });
  assert.equal(html.match(/<h1\b/g)?.length, 1);
  assert.match(html, new RegExp(`<h1 id="${ADMIN_TITLE_ID}" class="editor-title" tabindex="-1" aria-describedby="[^"]+" title="Ιατρείο Α">Ιατρείο Α</h1>`));
  assert.match(html, /<button type="button" class="editor-icon-button editor-back-button" aria-label="Οι ιστότοποί μου"/);
  assert.match(html, /class="editor-command-field" aria-label="Τι θέλετε να αλλάξετε;" aria-keyshortcuts="Control\+K" aria-haspopup="dialog"/);
  assert.match(html, /aria-label="Ανακοίνωση: (ενεργή|ανενεργή) · Ρύθμιση…" title="Ανακοίνωση: (ενεργή|ανενεργή) · Ρύθμιση…" data-announcement-pill=""/);
  // UXF-13: undo and redo are labelled icon buttons whose tooltip says how long undo lasts.
  assert.match(html, /aria-label="Αναίρεση" aria-describedby="[^"]+"/);
  assert.match(html, /aria-label="Επανάληψη" aria-describedby="[^"]+"/);
  assert.ok(html.includes("Η αναίρεση ισχύει μέχρι να κλείσει η καρτέλα."), "undo's lifetime is said");
  // UXF-13 review: they stay icons at every width (the words made the bar overflow); the tooltip names them.
  assert.ok(!html.includes("editor-wide-word") && !SHELL_STYLES.includes("editor-wide-word"), "no word beside the undo and redo icons");
  // RS-UI-E03-b: the kit's Tooltip names them, with their keys as key caps; no editor-tip is left.
  assert.match(html, /<span class="kit-tip-anchor"><button type="button" class="button-quiet editor-undo-button" aria-label="Αναίρεση"[^>]*><svg.*?<\/svg><\/button><span class="kit-tooltip" aria-hidden="true">Αναίρεση<span class="kit-keycaps" aria-hidden="true"><kbd class="kit-keycap">Ctrl<\/kbd><kbd class="kit-keycap">Z<\/kbd><\/span><\/span><\/span>/);
  assert.match(html, /<span class="kit-tooltip" aria-hidden="true">Επανάληψη<span class="kit-keycaps" aria-hidden="true"><kbd class="kit-keycap">Ctrl<\/kbd><kbd class="kit-keycap">Shift<\/kbd><kbd class="kit-keycap">Z<\/kbd><span class="kit-keycaps-or">\/<\/span><kbd class="kit-keycap">Ctrl<\/kbd><kbd class="kit-keycap">Y<\/kbd><\/span><\/span>/);
  assert.ok(!html.includes("editor-tip"), "the old undo tooltip is gone");
  assert.doesNotMatch(html, /<button[^>]*editor-back-button[^>]*title=/, "the back button has the tooltip, not a native title");
  // The chip says its sentence as a tooltip where it shows only icons.
  assert.match(html, /<button type="button" class="editor-announce-pill" data-on="(true|false)" aria-label="Ανακοίνωση: (ενεργή|ανενεργή) · Ρύθμιση…" title="Ανακοίνωση: (ενεργή|ανενεργή) · Ρύθμιση…"/);
  // The old menubar's commands are all in «Περισσότερα», built only when it opens: a closed menu draws no items.
  assert.match(html, /aria-haspopup="menu"[^>]*data-more-menu=""|data-more-menu=""[^>]*aria-haspopup="menu"/);
  assert.doesNotMatch(html, /role="menubar"|role="menuitem"/);
  assert.ok(!html.includes("Οι ιστότοποί μου ›"), "no location bar");
});

test("the toolbar: the page tabs, the device switch, «Ενότητες» and «Ρυθμίσεις ιστότοπου»; no tab list, no phone pane switch", () => {
  const html = shell(LOCAL);
  assert.match(html, /<nav [^>]*aria-label="Σελίδες"/);
  assert.match(html, /data-device-switch="toolbar"/);
  assert.match(html, /<button [^>]*data-outline-button=""[^>]*>/);
  assert.match(html.match(/<button [^>]*data-outline-button=""[^>]*>/)?.[0] ?? "", /aria-expanded="false"/, "«Ενότητες» starts closed");
  assert.match(html, /data-site-settings-button=""/);
  assert.doesNotMatch(html, /role="tab"/, "the settings tabs became «Ρυθμίσεις ιστότοπου»");
  assert.ok(!html.includes('aria-label="Ρυθμίσεις ή προεπισκόπηση"'), "a phone shows the preview with a bottom sheet, no switch");
  assert.match(html, /<iframe[^>]*src="\/admin\/preview"/, "the preview is always mounted");
  assert.doesNotMatch(html, /data-editor-panel="inspector"/, "nothing chosen yet: no inspector");
});

test("the save status is a live region (UXF-13); the frame keeps its own polite region for announcements", () => {
  const html = shell(LOCAL);
  const status = html.match(/<p id="([^"]+)" class="editor-status"([^>]*)>/);
  assert.ok(status);
  // UXF-13 (A7-09): role=status is polite and atomic, so the whole sentence is read when it changes.
  assert.match(status[2], /role="status" aria-atomic="true"/, "the save status is a live region");
  assert.match(html, new RegExp(`aria-describedby="${status[1]}"`), "the heading is described by it");
  assert.equal(html.match(/aria-live="polite"/g)?.length, 1, "one explicit polite region: the announcements");
  // Its words stay in the page when a narrow bar shows only its icon: the heading's description and its tooltip.
  assert.match(status[2], /data-save-state="clean" title="Αποθηκεύτηκε"/);
  assert.match(html, /<span class="editor-status-words">Αποθηκεύτηκε<\/span>/);
  // A narrow bar draws one short word beside the icon (UX-028); only the sentence above is read aloud. Every state's short
  // word is in the page, stacked in one cell, so the slot is as wide as the longest (UXF-13 review); the current one shows.
  assert.match(html, /<span class="editor-status-shorts" aria-hidden="true">/);
  assert.match(html, /<span class="editor-status-short" data-short-state="clean" data-current="true">Αποθηκεύτηκε<\/span>/);
  assert.match(html, /<span class="editor-status-short" data-short-state="error" data-current="false">Δεν αποθηκεύτηκε<\/span>/);
});

test("under 1600 px (the phone too) the bar's «Γλώσσα επεξεργαστή» and theme switches are listed in «Περισσότερα», after «Προβολή»; «Κείμενα» is never listed", () => {
  let uiLanguage: UiLanguage = "el";
  let themeToggles = 0;
  const preferences = preferenceItems({
    uiLanguage: "en",
    setUiLanguage: (next) => (uiLanguage = next),
    darkTheme: true,
    toggleTheme: () => (themeToggles += 1),
  });
  const items = flattenMenus(withPreferenceItems(editorMenus(menuFacts()), preferences));
  const labels = items.map((item) => item.label);
  const firstPreference = labels.indexOf("Γλώσσα επεξεργαστή: Ελληνικά");
  assert.deepEqual(labels.slice(firstPreference, firstPreference + 3), ["Γλώσσα επεξεργαστή: Ελληνικά", "Γλώσσα επεξεργαστή: English", "Σκούρο θέμα"]);
  // UXF2 V3-4 (B3-08): a group of its own, «Προτιμήσεις», not «Προβολή» again.
  const groups = withPreferenceItems(editorMenus(menuFacts()), preferences);
  assert.equal(groups.filter((menu) => menu.label === "Προβολή").length, 1, "«Προβολή» appears once");
  assert.deepEqual(groups.find((menu) => menu.label === "Προτιμήσεις")?.items.map((item) => item.label), ["Γλώσσα επεξεργαστή: Ελληνικά", "Γλώσσα επεξεργαστή: English", "Σκούρο θέμα"]);
  assert.equal(items[firstPreference]?.heading, "Προτιμήσεις", "the first item carries the group's heading");
  assert.ok(!labels.some((label) => label.startsWith("Κείμενα:")), "the site-text pills are on the bar or in the toolbar row");
  assert.ok(firstPreference > labels.indexOf("Περιγράμματα ενοτήτων") && firstPreference < labels.indexOf("Συντομεύσεις πληκτρολογίου…"), "after «Προβολή», before «Βοήθεια»");
  assert.equal(items[firstPreference]?.separatorBefore, true, "a group of its own");
  const shown = (label: string) => items.find((item) => item.label === label);
  assert.deepEqual([shown("Γλώσσα επεξεργαστή: English")?.checked, shown("Σκούρο θέμα")?.checked], [true, true]);
  assert.equal(shown("Γλώσσα επεξεργαστή: English")?.group, "Γλώσσα επεξεργαστή");
  shown("Γλώσσα επεξεργαστή: Ελληνικά")?.onSelect();
  shown("Σκούρο θέμα")?.onSelect();
  assert.deepEqual([uiLanguage, themeToggles], ["el", 1]);
  // The same width hides the bar's own switches; the phone's bar keeps two rows.
  assert.equal(TASKBAR_PREFERENCES_IN_MENU_QUERY, "(max-width: 1599px)");
  assert.ok(mediaBlock(TASKBAR_PREFERENCES_IN_MENU_QUERY, SHELL_STYLES).includes(`.editor-taskbar .${BAR_PREFERENCE_CLASS} { display: none; }`));
});

test("task bar Tab order follows what is drawn: ↶ ↷, then «Περισσότερα», then the publish button; on a phone the three share row 2", () => {
  const html = shell(LOCAL, { commands: HOST_PUBLISHING });
  const at = (needle: string) => html.indexOf(needle);
  assert.ok(at('class="editor-bar-group"') > 0 && at('class="editor-bar-group"') < at("data-more-menu"), "↶ ↷ come before More in the DOM");
  assert.ok(at("data-more-menu") < at('class="editor-publish-split"'), "More comes before the publish button");
  // Desktop draws in DOM order (no `order` rule outside the phone block).
  assert.doesNotMatch(SHELL_STYLES.replace(mediaBlock("(max-width: 767px)", SHELL_STYLES), ""), /[\s;{]order:/);
  // Phone: ↶ ↷ and «Περισσότερα» move together after the row break, keeping their DOM order.
  const phone = mediaBlock("(max-width: 767px)", SHELL_STYLES);
  assert.ok(phone.includes(".editor-taskbar .editor-bar-group, .editor-taskbar > .admin-menu-button { order: 6; }"));
});

test("UXF-13 gate: under 1024 px the command search is its icon (as the width sums assume) and the name keeps room for 8 letters", () => {
  const narrow = mediaBlock("(max-width: 1023px)", SHELL_STYLES);
  assert.ok(narrow.includes(`.editor-command-field { flex: none; width: ${COMMAND_FIELD_ICON_ONLY}px;`), "the command field is icon-only");
  assert.ok(narrow.includes(".editor-command-field .editor-command-text, .editor-command-field .kit-keycaps { display: none; }"), "its words and Ctrl K are hidden");
  assert.ok(mediaBlock("(min-width: 768px) and (max-width: 1023px)", SHELL_STYLES).includes(".editor-taskbar .editor-title { min-width: 5.5em; }"), "the name is never squeezed below about 8 letters on one row");
});

test("UXF-13: the missing badge says what it counts; the save status is a fixed slot that is never hidden", () => {
  const missing = { count: 3, badgeLabel: "Τι λείπει πριν τη δημοσίευση: 3", refresh: () => undefined, open: () => undefined };
  const html = shell(LOCAL, { commands: { ...HOST_PUBLISHING, missing } });
  assert.match(html, /<button type="button" class="editor-missing-badge" data-missing-badge="" title="Τι λείπει πριν τη δημοσίευση: 3"[^>]*>/);
  assert.ok(html.includes('<span class="editor-missing-wide">Τι λείπει: 3</span>'), "words with the count");
  assert.ok(html.includes('<span class="editor-missing-short">3 λείπουν</span>'), "the short form");
  assert.ok(html.includes('<span class="editor-missing-count" aria-hidden="true">3</span>'), "the count alone, where even the short form does not fit");
  // A fixed width in every state, so an autosave never moves the bar; no width hides every word of the status.
  assert.ok(SHELL_STYLES.includes("flex: 0 1 auto; min-width: 1rem; width: 14rem; }"), "a fixed slot from 1200 px, wider than every sentence but a long failure; it shrinks only when the bar has nothing else left to give");
  assert.ok(mediaBlock("(max-width: 1199px)", SHELL_STYLES).includes(".editor-taskbar .editor-status .editor-status-shorts { display: grid; }"), "the short words between 768 and 1199 px");
  assert.doesNotMatch(SHELL_STYLES, /.editor-status {[^}]*display: none/);
});

test("V3-7 review: while rows are missing «Δημοσίευση» says what comes first, and the bar's button and Ctrl K both open «Τι λείπει»", () => {
  const ran: string[] = [];
  const withMissing = (count: number): SiteCommands => ({
    ...HOST_PUBLISHING,
    publishing: [{ label: "Δημοσίευση", publishes: true, onSelect: () => void ran.push("publish") }],
    missing: { count, badgeLabel: `Τι λείπει πριν τη δημοσίευση: ${count}`, refresh: () => undefined, open: () => void ran.push("missing") },
  });
  const html = shell(LOCAL, { commands: withMissing(3) });
  const described = /<button type="button" class="button-primary" data-publish="" aria-describedby="([^"]+)">Δημοσίευση<\/button>/.exec(html);
  assert.ok(described, "the publish button has a description");
  assert.ok(html.includes(`<span id="${described[1]}" class="visually-hidden">Πρώτα: 3 στοιχεία λείπουν.</span>`), "it says how many rows come first");
  assert.match(shell(LOCAL, { commands: withMissing(0) }), /data-publish=""(?! aria-describedby)[^>]*>Δημοσίευση</, "nothing missing: no description");
  // The publishing items are Ctrl K's only (`paletteOnly`): read them from the menus, not from «Περισσότερα».
  const paletteEntry = (count: number) =>
    editorMenus(menuFacts({ commands: withMissing(count) }))
      .flatMap((menu) => menu.items)
      .find((item) => item.paletteOnly === true && item.label === "Δημοσίευση");
  assert.ok(paletteEntry(3), "Ctrl K lists «Δημοσίευση»");
  paletteEntry(3)?.onSelect();
  paletteEntry(0)?.onSelect();
  assert.deepEqual(ran, ["missing", "publish"], "Ctrl K «Δημοσίευση» goes the way the bar's button goes");
});

test("UXF-13 review: a tap on a touch screen leaves no tooltip drawn (hover only where a mouse hovers; focus everywhere)", () => {
  const withoutHover = SHELL_STYLES.replace(/@media \(hover: hover\)[^{]*\{(?:\n[^\n]*)*?\n\}/g, "");
  assert.doesNotMatch(withoutHover, /:hover \.editor-(tip|tool-word)/, "a tooltip shown by :hover outside @media (hover: hover)");
  assert.ok(UI_KIT_STYLES.includes(".kit-tip-anchor:has(:focus-visible) .kit-tooltip { visibility: visible; }"), "the keyboard still shows the kit tooltip");
  assert.ok(mediaBlock("(hover: hover)", UI_KIT_STYLES).includes(".kit-tip-anchor:hover .kit-tooltip"), "the mouse shows it by hover");
  assert.doesNotMatch(UI_KIT_STYLES.replace(/@media \(hover: hover\)[^{]*\{(?:\n[^\n]*)*?\n\}/g, ""), /:hover \.kit-tooltip/, "a kit tooltip shown by :hover outside @media (hover: hover)");
  // UXF2 V3-4: the tools keep their words down to 600 px, so the hover tip is only for the icons under it.
  assert.match(SHELL_STYLES, /@media \(hover: hover\) and \(max-width: 599px\) \{\n\s+\.editor-tool:not\(\[aria-expanded="true"\]\):hover \.editor-tool-word/);
});

test("the phone's chrome is one task bar of two rows and one toolbar row, about 115 px, never over 120 (UX-028)", () => {
  const phone = mediaBlock("(max-width: 767px)", SHELL_STYLES);
  // The toolbar: the page tabs, one device button, «Ενότητες» and «Ρυθμίσεις ιστότοπου» share one row that does not wrap, 34 px tabs, no scrollbar.
  assert.ok(phone.includes(".editor-toolbar { flex-wrap: nowrap;"), "one toolbar row");
  assert.doesNotMatch(phone, /\.editor-toolbar > nav \{[^}]*flex-basis: 100%/, "the tabs no longer take a row of their own");
  assert.ok(phone.includes(".editor-toolbar > nav { flex: 1 1 0; min-width: 0; scrollbar-width: none; }"));
  assert.ok(phone.includes(".editor-toolbar-tools { margin-left: 0; flex-wrap: nowrap;"));
  assert.ok(phone.includes(".editor-toolbar .page-tab, .editor-toolbar .page-tab-menu { min-height: 34px; }"));
  // The device switch becomes one cycling button on the phone and stays three buttons elsewhere.
  assert.ok(phone.includes(".editor-device-group { display: none; }") && phone.includes(".editor-toolbar .editor-device-cycle { display: inline-flex;"));
  assert.ok(SHELL_STYLES.includes(".editor-status-shorts, .editor-toolbar .editor-device-cycle, .editor-back-word { display: none; }"), "hidden outside the phone and the narrow bar");
  // The task bar: two rows of 36 px, the save status kept in one short word, never a third row.
  assert.doesNotMatch(phone, /\.editor-status \{ display: none; \}/, "the phone keeps its save status");
  // UXF-13 review: the slot is as wide as its longest word (a grid stack), never a fixed 7rem that cut «Δεν αποθηκεύτηκε»;
  // the dot is the spec's 8 px; the way back is its word (no arrow), so the name keeps 8 letters at 390 px.
  assert.ok(phone.includes(".editor-taskbar .editor-status { order: 4; flex: none; gap: 4px; font-size: var(--rs-text-xs); }"), "the status is on row 1, as wide as its longest word; the name ellipsizes first");
  assert.ok(phone.includes(".editor-taskbar .editor-status svg, .editor-taskbar .editor-back-button svg { display: none; }"), "no icon: a dot for the status, the word for the way back");
  assert.ok(phone.includes('.editor-taskbar .editor-status::before { content: ""; width: 8px; height: 8px;'), "the status's 8 px dot");
  assert.ok(phone.includes(".editor-back-word { display: inline; }"), "the way back is named on a phone (UXF-13)");
  assert.ok(phone.includes(".editor-taskbar .editor-bar-group .button-quiet { min-height: 36px; min-width: 30px; padding: 0.25rem 0.3rem; }"));
  assert.ok(phone.includes(".editor-taskbar .button-primary { font-size: var(--rs-text-sm); padding-inline: var(--rs-space-2); }"), "the publish button is narrow enough for row 2 (its padding 8 px, the sums in task-bar-widths.ts)");
  assert.ok(phone.includes(".editor-command-field { flex: none; width: 40px; min-height: 36px;"));
  // The rows add up: task bar 2 + 36 + 36 + 2, toolbar 1 (border) + 2 + 34 + 2 (padding and tab).
  const rows = { taskBar: 2 + 36 + 36 + 2, toolbar: 1 + 2 + 34 + 2 };
  assert.ok(rows.taskBar + rows.toolbar <= 120, String(rows.taskBar + rows.toolbar) + " px");
});

test("the toolbar draws the device switch as the three-button group and as one cycling button named for the device a press goes to", () => {
  const html = shell(LOCAL);
  assert.match(html, /<span class="editor-device-group"><div role="group" aria-label="Συσκευή προεπισκόπησης" data-device-switch="toolbar"/);
  assert.match(html, /<button type="button" class="editor-tool editor-device-cycle" data-device-cycle="" aria-label="Προβολή: Tablet" title="Προβολή: Tablet · Τώρα: Υπολογιστής" aria-describedby="[^"]+">/);
});

test("the local frame: no draft button, «Δημοσίευση» only when the host has a publishing item, the site commands only when supplied", () => {
  const plain = shell(LOCAL);
  const labels = buttons(plain);
  assert.ok(!labels.includes("Αποθήκευση προχείρου") && !labels.includes("Δημοσίευση"), "a site saves itself; with no host item it does not publish");
  assert.ok(!labels.some((label) => label.includes("Οι ιστότοποί μου")) && !plain.includes('aria-label="Οι ιστότοποί μου"'), "no commands, no way back");
  const publishing = shell(LOCAL, { commands: HOST_PUBLISHING });
  assert.match(publishing, /<button type="button" class="button-primary" data-publish=""[^>]*>Δημοσίευση<\/button>/);
});

test("«Περισσότερα» holds the old menubar's items: File with the site commands, section commands aria-disabled while nothing is selected", () => {
  const facts = menuFacts({ commands: COMMANDS });
  const items = editorMenus(facts).flatMap((menu) => menu.items);
  const labels = items.map((item) => item.label);
  for (const item of ["Αποθήκευση", "Νέος ιστότοπος…", "Άνοιγμα…", "Διπλότυπο ιστότοπου…", "Μετονομασία…", "Ιστορικό εκδόσεων…", "Μεταφορά ιστότοπου στον κάδο…", "Πίσω στους ιστότοπούς μου"]) {
    assert.ok(labels.includes(item), item);
  }
  assert.equal(items.find((item) => item.label === "Αποθήκευση")?.shortcut?.aria, "Control+S");
  assert.ok(!flattenMenus(editorMenus(menuFacts())).some((item) => item.label === "Νέος ιστότοπος…"), "no commands, no site items");
  assert.ok(flattenMenus(editorMenus(facts)).some((item) => item.label === "Νέος ιστότοπος…"), "«Περισσότερα» shows the site commands");
  for (const item of ["Διπλότυπο ενότητας", "Μετακίνηση πάνω", "Μετακίνηση κάτω", "Απόκρυψη ενότητας", "Διαγραφή ενότητας"]) {
    assert.equal(items.find((candidate) => candidate.label === item)?.disabled, true, item);
  }
  // The device radios always show (the preview follows them on a phone too), named as a group.
  const devices = items.filter((item) => item.group === "Συσκευή προεπισκόπησης");
  assert.deepEqual(devices.map((item) => item.checked), [true, false, false]);
  assert.ok(!labels.includes("Πλαϊνή στήλη"), "no sidebar to show or hide");
});

test("UX-038: the host's site actions («Οδηγός παράδοσης…», «Καρτέλα πελάτη») are in «Περισσότερα» and Ctrl K after «Μετονομασία…», run with the editor's api, and are absent when the host gives none", () => {
  const ran: string[] = [];
  const siteActions = [
    { label: "Οδηγός παράδοσης…", onSelect: () => void ran.push("handover") },
    { label: "Καρτέλα πελάτη", onSelect: () => void ran.push("record") },
  ];
  const facts = menuFacts({ commands: { ...COMMANDS, siteActions } });
  const shown = flattenMenus(editorMenus(facts)).map((item) => item.label);
  assert.deepEqual(shown.slice(shown.indexOf("Μετονομασία…") + 1, shown.indexOf("Μετονομασία…") + 3), ["Οδηγός παράδοσης…", "Καρτέλα πελάτη"]);
  const all = editorMenus(facts).flatMap((menu) => menu.items);
  all.find((item) => item.label === "Οδηγός παράδοσης…")?.onSelect();
  all.find((item) => item.label === "Καρτέλα πελάτη")?.onSelect();
  assert.deepEqual(ran, ["handover", "record"]);
  const without = flattenMenus(editorMenus(menuFacts({ commands: COMMANDS }))).map((item) => item.label);
  assert.ok(!without.includes("Οδηγός παράδοσης…") && !without.includes("Καρτέλα πελάτη"));
});

test("RS-UX-REDUNDANT RD-03, RD-04: «Περισσότερα» does not draw the way back, nor «Διπλότυπο ιστότοπου…» on a read-only site (the task bar has them); Ctrl K lists both", () => {
  const drawn = (readOnly: boolean) => flattenMenus(editorMenus(menuFacts({ commands: COMMANDS, readOnly }))).map((item) => item.label);
  assert.ok(!drawn(false).includes("Πίσω στους ιστότοπούς μου") && drawn(false).includes("Διπλότυπο ιστότοπου…"), "editable: the copy stays, the way back goes");
  assert.ok(!drawn(true).includes("Πίσω στους ιστότοπούς μου") && !drawn(true).includes("Διπλότυπο ιστότοπου…"), "read-only: both go");
  const palette = editorMenus(menuFacts({ commands: COMMANDS, readOnly: true })).flatMap((menu) => menu.items).map((item) => item.label);
  assert.ok(palette.includes("Πίσω στους ιστότοπούς μου") && palette.includes("Διπλότυπο ιστότοπου…"), "Ctrl K still lists both");
  assert.ok(drawn(true).includes("Μεταφορά ιστότοπου στον κάδο…"), "the «Ιστότοπος» group keeps its other items");
});

test("a read-only (linked) site: the banner, the copy button, and every editing control inside a disabled fieldset", () => {
  const html = shell(LINKED, { commands: COMMANDS });
  assert.ok(html.includes(READ_ONLY_SENTENCE));
  assert.ok(buttons(html).includes("Διπλότυπο ιστότοπου…"));
  // Nothing is chosen yet, so no panel shows; each panel locks its own fields (`panels/`). No page can be added.
  assert.ok(!buttons(html).includes("+ Νέα σελίδα"));
  assert.match(html, /class="editor-status-words">Μόνο για ανάγνωση</);
  assert.equal(flattenMenus(editorMenus(menuFacts({ commands: COMMANDS, readOnly: true }))).find((item) => item.label === "Αποθήκευση")?.disabled, true);
  assert.doesNotMatch(html, /data-outline-add/, "no «Προσθήκη ενότητας» on a site that cannot be written");
});

test("a read-only (linked) site's notice offers the host's «Επεξεργασία εδώ…» when the host gives it", () => {
  const label = "Επεξεργασία εδώ…";
  const withAttach = shell(LINKED, { commands: { ...COMMANDS, attach: { label, run: () => undefined } } });
  assert.match(withAttach, new RegExp(`<p class="editor-notice editor-notice-warn">[^<]*<button type="button" class="button-ghost">${label}</button></p>`));
  assert.ok(!buttons(shell(LINKED, { commands: COMMANDS })).includes(label), "absent when the host offers none");
});

test("a redirect that starts at a live page is said wherever the operator is; without a publishing item, the sentence alone", () => {
  const page = DOCTOR.pages.find((candidate) => candidate.enabled && candidate.slug !== "home");
  assert.ok(page);
  const colliding: Content = { ...DOCTOR, redirects: [{ from: `/el/${page.slug}`, to: "/el", permanent: true }] };
  const problem = redirectProblem(colliding);
  assert.ok(problem);
  const to = '<button type="button" class="button-ghost" title="Άνοιγμα στις Ρυθμίσεις ιστότοπου">Άνοιγμα ρυθμίσεων</button>';
  assert.ok(!shell(LOCAL).includes("ανακατεύθυνσ"), "no redirect, no notice");
  // A sticky notice of the frame: the Σελίδες tab is showing, and the redirects list sits in a closed group of another tab.
  const local = shell(LOCAL, { initial: { base: colliding, revision: 4, siteId: "site-1" } });
  assert.ok(local.includes(`<p class="editor-notice editor-notice-warn">${problem}${to}</p>`), "nothing here publishes: the sentence alone");
});

test("«Επεξεργασία στοιχείων», the rating notice and the redirect notice land on a group the Ιστότοπος tab really has, under its own name", () => {
  const html = siteSheetHtml(DOCTOR, { host: LOCAL });
  const groups = new Set([...html.matchAll(/<section id="site-settings-[^"]+" class="settings-card" data-settings-card="[^"]+" data-site-group="([^"]+)"[^>]*><h3[^>]*><button[^>]*>([^<]+)</g)].map((m) => `${m[1]}=${m[2].replace(/&amp;/g, "&")}`));
  const wanted = [...Object.values(FIELD_SPECS).flatMap((spec) => (spec.data ? [SITE_GROUP_OF_SOURCE[spec.data.source]] : [])), "rating" as const, "advanced" as const];
  assert.ok(wanted.length > 1);
  for (const group of wanted) assert.ok(groups.has(`${group}=${SITE_GROUP_LABELS[group]}`), group);
});

test("the «Οδηγός» describes the layout the operator sees: the preview with the settings beside it, or below it on a phone", () => {
  const guide = (phone: boolean) =>
    renderToStaticMarkup(createElement(HelpDialog, { kind: "guide", mac: false, phone, content: DOCTOR, onClose: () => undefined }));
  const desktop = guide(false);
  assert.match(desktop, /οι ρυθμίσεις της ανοίγουν στα δεξιά/);
  assert.match(desktop, /«Τι θέλετε να αλλάξετε;» \(Ctrl\+K\)/);
  assert.match(desktop, /«Περισσότερα → Αποθήκευση»/);
  assert.doesNotMatch(desktop, /«Ρυθμίσεις \| Προεπισκόπηση»|το μενού «Επεξεργασία»|καρτέλα «Ιστότοπος»/);
  const phone = guide(true);
  assert.match(phone, /οι ρυθμίσεις της ανοίγουν από κάτω/);
  assert.match(phone, /αγγίξετε μια ενότητα/);
  assert.doesNotMatch(phone, /Αριστερά|δεξιά|κλικ/);
});

test("the «Οδηγός» says what the history holds: the saved versions", () => {
  const guide = renderToStaticMarkup(createElement(HelpDialog, { kind: "guide", mac: false, phone: false, content: DOCTOR, onClose: () => undefined }));
  assert.ok(guide.includes("με «Ιστορικό εκδόσεων…» σε μια παλιότερη αποθηκευμένη μορφή."));
});

/** The `@media <query>` block of `styles`. */
function mediaBlock(query: string, styles = ADMIN_STYLES): string {
  const start = styles.indexOf(`@media ${query} {`);
  assert.ok(start >= 0, `no @media ${query} block`);
  const next = styles.indexOf("\n@media", start + 1);
  return styles.slice(start, next < 0 ? undefined : next);
}

test("nothing sticks where it could cover the screen: on a phone and on a short screen the bars scroll with the page", () => {
  // WCAG 1.4.10 at 320×256: the wrapped bar used to stick and cover most of the screen.
  const phone = mediaBlock("(max-width: 767px)");
  assert.ok(phone.includes(".editor-top { position: static; }"), "the phone's bars and notices");
  // The inspector sticks beside the preview only where there is a column for it, and fills the screen on a short one.
  assert.match(SHELL_STYLES, /@media \(min-width: 900px\) \{\n {2}\.editor-work > \.editor-inspector \{ position: sticky;/);
  assert.ok(mediaBlock("(min-width: 900px) and (max-height: 560px)", SHELL_STYLES).includes(".editor-work > .editor-inspector { top: 0; height: 100dvh; }"));
  // Where the bar does stick, its notice lines are capped however many pile up.
  assert.match(ADMIN_STYLES, /\n\.editor-notices \{[^}]*max-height: 30dvh; overflow-y: auto;/);
});

// MEDIA-10: the search used to leave the new files in the list (and the count) whatever was typed; it narrows them too now.
test("a local upload's new files lead the media list; a search narrows them like the rest", () => {
  const files = [{ path: "content/media/a.jpg" }, { path: "content/media/logo.png" }, { path: "content/media/new-photo.jpg" }];
  const fresh = new Set(["content/media/new-photo.jpg"]);
  assert.deepEqual(listedFiles(files, "", fresh).map((m) => m.path), ["content/media/new-photo.jpg", "content/media/a.jpg", "content/media/logo.png"]);
  assert.deepEqual(listedFiles(files, "logo", fresh).map((m) => m.path), ["content/media/logo.png"], "a search the new file does not match hides it too");
  assert.deepEqual(listedFiles(files, "new", fresh).map((m) => m.path), ["content/media/new-photo.jpg"]);
  assert.deepEqual(listedFiles(files, "ζζζ", fresh), [], "no match: nothing listed, so the panel says «Καμία αντιστοίχιση.»");
  assert.deepEqual(listedFiles(files, " LOGO ", new Set()).map((m) => m.path), ["content/media/logo.png"]);
  assert.deepEqual(listedFiles(files, "", new Set()), files);
});

test("a document change that leaves the keyboard on <body> (an undone Ctrl+D) moves it to the selected row or the heading", () => {
  // Checked live too (headless): Ctrl+D then Ctrl+Z on an outline row left focus on <body> before this rescue.
  const source = editorShellSource().replace(/\r\n/g, "\n");
  const rescue = source.match(/const contentShown = useRef\(false\);[\s\S]*?\}, \[content\]\);/)?.[0] ?? "";
  assert.ok(rescue, "the rescue effect runs on every document change");
  assert.match(rescue, /active !== document\.body\) return;/);
  assert.match(rescue, /\[data-section-key\]\[aria-current="true"\]/);
  assert.match(rescue, /getElementById\(ADMIN_TITLE_ID\)/);
});

// ---- THEME-14 (rest): the host's «Δημοσίευση» (task bar and «Περισσότερα») is held back like the client's own ---------------------------------


/** The task bar's «Δημοσίευση» button's opening tag. */
function publishButton(html: string): string {
  const found = html.match(/<button type="button" class="button-primary" data-publish=""[^>]*>/)?.[0];
  assert.ok(found, "the task bar's «Δημοσίευση»");
  return found;
}
const publishOff = (html: string) => / aria-disabled="true"/.test(publishButton(html)) && !/ disabled=""/.test(publishButton(html));
/** Whether «Περισσότερα» shows item `label` held back, for a document that does or does not block publishing. */
const menuOff = (label: string, publishBlocked: boolean) =>
  editorMenus(menuFacts({ commands: HOST_PUBLISHING, publishBlocked })).flatMap((menu) => menu.items).find((item) => item.label === label)?.disabled === true;

// UXF3-A (C2-02): hard-to-read colours are a warning in the publish list, so the editor warns and never holds publishing back.
test("THEME-14: hard-to-read colours are said on every tab and the host's publishing item stays on", () => {
  const clean = shell(LOCAL, { commands: HOST_PUBLISHING });
  assert.equal(publishOff(clean), false, "the example publishes as it stands");
  assert.equal(menuOff("Δημοσίευση", false), false);
  assert.equal(menuOff("Κατάσταση δημοσίευσης", false), false);
  assert.ok(!clean.includes("Η δημοσίευση δεν επιτρέπεται"), "no problem, no notice");

  const hard: Content = { ...DOCTOR, theme: { ...DOCTOR.theme, tokens: { "--foreground": { light: "#0d0c0a", dark: "#0d0c0a" } } } };
  const html = shell(LOCAL, { commands: HOST_PUBLISHING, initial: { base: hard, ...LOCAL_AT_4 } });
  assert.equal(publishOff(html), false, "the task bar's «Δημοσίευση» is not held back");
  assert.equal(menuOff("Δημοσίευση", false), false, "nor is the one in «Περισσότερα»");
  assert.equal(menuOff("Απόκρυψη από το κοινό…", false), true, "an item the host itself turned off stays off");
  assert.match(html, /<p class="editor-notice editor-notice-warn">\d+ ζευγάρια? χρωμάτων στο «Στυλ» δεν διαβάζ(εται|ονται) εύκολα\. Διορθώστε τ[οα]· η δημοσίευση συνεχίζει\./);
  assert.ok(!html.includes("Η δημοσίευση δεν επιτρέπεται"), "a warning is not a refusal");
  assert.doesNotMatch(publishButton(html), /aria-disabled|aria-describedby/);
});

test("THEME-14: an incomplete rating and a redirect over a live page hold the host's «Δημοσίευση» back too, and the notice says so", () => {
  const page = DOCTOR.pages.find((candidate) => candidate.enabled && candidate.slug !== "home");
  assert.ok(page);
  const rating: Content = { ...DOCTOR, rating: { average: 0, count: 0, asOf: "", featuredReviews: [], candidates: [] } };
  const colliding: Content = { ...DOCTOR, redirects: [{ from: `/el/${page.slug}`, to: "/el", permanent: true }] };
  for (const [name, base, problem] of [
    ["rating", rating, ratingProblem(rating.rating)],
    ["redirect", colliding, redirectProblem(colliding)],
  ] as const) {
    assert.ok(problem, name);
    const html = shell(LOCAL, { commands: HOST_PUBLISHING, initial: { base, ...LOCAL_AT_4 } });
    assert.equal(publishOff(html), true, name);
    assert.ok(html.includes(`Η δημοσίευση δεν επιτρέπεται: ${problem}`), `${name}: the notice says publishing is refused`);
  }
});

test("THEME-14: only an item that says it publishes is held back; a local site whose host adds none keeps its plain notices", () => {
  const hard: Content = { ...DOCTOR, theme: { ...DOCTOR.theme, tokens: { "--foreground": { light: "#0d0c0a", dark: "#0d0c0a" } } } };
  const noPublish: SiteCommands = { ...COMMANDS, publishing: [{ label: "Δημοσίευση", onSelect: () => undefined }] };
  // A host item that does not say it publishes is no task-bar button, and «Περισσότερα» keeps it on.
  assert.doesNotMatch(shell(LOCAL, { commands: noPublish, initial: { base: hard, ...LOCAL_AT_4 } }), /data-publish/);
  assert.equal(editorMenus(menuFacts({ commands: noPublish, publishBlocked: true })).flatMap((menu) => menu.items).find((item) => item.label === "Δημοσίευση")?.disabled, false);
  assert.equal(siteItemDisabled({ disabled: false, publishes: true }, true), true);
  assert.equal(siteItemDisabled({ publishes: true }, false), false);
  assert.equal(siteItemDisabled({}, true), false);
  assert.equal(siteItemDisabled({ disabled: true }, false), true);
  // The control plane marks exactly its «Δημοσίευση» / «Πρώτη δημοσίευση…» item (a site repository has none, E7).
  if (IN_SITE_REPOSITORY) return;
  // The menu items are built in site-editor-menus.ts (moved out of site-editor.tsx by AUD-20-d-024).
  const menus = readFileSync(resolve(process.cwd(), "src/app/(control-plane)/restoria/sites/[slug]/site-editor-menus.ts"), "utf8");
  assert.match(menus, /publishes: item\.action === "publish",/);
});

test("the editor's «Ιστότοπος» has the phone action bar and the header's menu groups (plan 62: no content-only host)", () => {
  const site = siteSheetHtml(DOCTOR, { host: LOCAL });
  assert.ok(site.includes('data-site-group="mobileBar"'), "the phone action bar");
  assert.ok(site.includes("site.header.cta.label.el"), "the header button's words");
  assert.ok(site.includes("site.header.groups"), "the menu groups");
});

test("EDITOR2-02: a failed save is said inside the open settings sheet, as an alert, because the strip under the bar is inert behind it", () => {
  const failed = "Η αποθήκευση απέτυχε. Δοκιμάστε ξανά.";
  const withFailure = siteSheetHtml(DOCTOR, { host: LOCAL, saveFailure: failed });
  assert.match(withFailure, /<p class="settings-notice editor-notice-error" role="alert">Η αποθήκευση απέτυχε\. Δοκιμάστε ξανά\.<\/p>/);
  assert.ok(!siteSheetHtml(DOCTOR, { host: LOCAL }).includes("editor-notice-error"), "nothing is said while nothing failed");
  // The alert is always in the page (hidden while empty), so the sentence that arrives is announced.
  assert.match(siteSheetHtml(DOCTOR, { host: LOCAL }), /<p class="visually-hidden" role="alert"><\/p>/);
});

test("EDITOR2-02: the shell computes the failed save's sentence once and gives it to the notices and to the sheet", () => {
  const source = (file: string) => readFileSync(resolve(process.cwd(), file), "utf8");
  const shell = source("src/app/admin/editor-shell.tsx");
  assert.equal(shell.match(/saveState === "error" \? save\.message : null/g)?.length, 1, "one computation");
  assert.match(shell, /alertText=\{alertText\}/);
  assert.match(shell, /saveFailure=\{alertText\}/);
  assert.doesNotMatch(source("src/app/admin/shell/editor-notices.tsx"), /save\.message/, "the notices take the sentence, they do not make it");
});

// --- UXF2 V3-4: bar and menu words -----------------------------------------------------------------------------------

test("V3-4: the announcement chip carries its state in words (long and short) and in data-on, which hides it while off below 1800 px", () => {
  const withAnnouncement = (enabled: boolean) => {
    const base = parseContent({ ...JSON.parse(JSON.stringify(DOCTOR)), announcement: { enabled, message: { el: "Κλειστά", en: "Closed" } } });
    return shell(LOCAL, { commands: COMMANDS, initial: { base, revision: 4, siteId: "site-1" } });
  };
  const on = withAnnouncement(true);
  assert.match(on, /<button type="button" class="editor-announce-pill" data-on="true" aria-label="Ανακοίνωση: ενεργή · Ρύθμιση…"/);
  assert.ok(on.includes('<span class="editor-pill-short" aria-hidden="true">Ανακοίνωση ενεργή</span>'), "the short words of the on chip");
  const off = withAnnouncement(false);
  assert.match(off, /class="editor-announce-pill" data-on="false" aria-label="Ανακοίνωση: ανενεργή · Ρύθμιση…"/);
  assert.ok(SHELL_STYLES.includes('.editor-announce-pill[data-on="false"] { display: none; }'), "the off chip is hidden below 1800 px");
});

test("V3-4: the toolbar's tools say their words: «Ενότητες» and «Ρυθμίσεις» (its name stays «Ρυθμίσεις ιστότοπου»), and each can hide its tip with Esc", () => {
  const html = shell(LOCAL, { commands: COMMANDS });
  const toolbar = html.slice(html.indexOf('class="editor-toolbar"'));
  assert.ok(toolbar.includes('<span class="editor-tool-word">Ενότητες</span>'));
  assert.ok(toolbar.includes('<span class="editor-tool-word editor-tool-word-long">Ρυθμίσεις ιστότοπου</span><span class="editor-tool-short" aria-hidden="true">Ρυθμίσεις</span>'));
  const tipSource = readFileSync(resolve(process.cwd(), "src/app/admin/shell/use-tip-dismiss.ts"), "utf8");
  assert.match(tipSource, /event\.key === "Escape"\) setHidden\(true\)/, "Esc hides the tip");
  assert.match(tipSource, /onBlur: \(\) => setHidden\(false\)/, "blur brings it back");
  assert.ok(readFileSync(resolve(process.cwd(), "src/app/admin/shell/toolbar.tsx"), "utf8").includes("useTipDismiss()"), "toolbar.tsx uses it");
  assert.ok(readFileSync(resolve(process.cwd(), "src/app/admin/ui-kit/tooltip.tsx"), "utf8").includes("useTipDismiss()"), "the kit's Tooltip uses it (undo, redo and the other icon buttons)");
});

test("V3-4: the command field names Ctrl K in its tooltip (its on-screen hint leaves under 1440 px)", () => {
  const html = shell(LOCAL, { commands: COMMANDS });
  assert.match(html, /aria-haspopup="dialog" title="Τι θέλετε να αλλάξετε; \((Ctrl|Control)[^)]*K\)"/);
});

test("UXF2 B7-07: a finger gets 44 px on the icon tools and «Περισσότερα» at every width, not only on a phone (WCAG 2.5.5)", () => {
  const coarse = SHELL_STYLES.indexOf("@media (pointer: coarse) {");
  assert.ok(coarse >= 0, "a (pointer: coarse) block without max-width");
  const block = SHELL_STYLES.slice(coarse, SHELL_STYLES.indexOf("\n}\n", coarse));
  assert.match(block, /\.editor-tool[^{]*\{[^}]*min-height: 44px/, "the icon tools");
  assert.match(block, /\.editor-publish-more[^{]*\{[^}]*min-width: 44px/, "the publish menu half");
  assert.match(block, /\.editor-icon-button \{ width: 44px; height: 44px; \}/, "the way back and «Περισσότερα»");
  assert.equal(TOUCH_TARGET, 44, "the width model counts the same 44 px");
});

test("UXF2 B7-18: the help line under a field is 13 px (--rs-text-sm), not 12", () => {
  assert.match(ADMIN_STYLES, /\n\.field-desc \{ font-size: var\(--rs-text-sm\);/);
});
