import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ADMIN_TITLE_ID } from "@/app/admin/AdminApp";
import EditorShell from "@/app/admin/editor-shell";
import { finderSource } from "@/app/admin/finder-settings";
import { hostUrls, type EditorHost, type SiteCommands } from "@/app/admin/host";
import { editorMenus, flattenMenus, guideSteps, preferenceItems } from "@/app/admin/shell/editor-menus";
import HelpDialog from "@/app/admin/help-dialogs";
import { inspectorShown } from "@/app/admin/panels/section-inspector";
import { focusLostOnClose, focusOpenerOf, nextLastControl, openerOnShow } from "@/app/admin/panels/inspector-opener";
import { SettingsSkipLink } from "@/app/admin/shell/settings-skip-link";
import { EDITOR_SETTINGS_ID } from "@/app/admin/shell/shell-types";
import { InspectorFrame } from "@/app/admin/ui-kit/inspector-frame";
import { DIALOG_SELECTOR, OUTLINE_SELECTOR, SETTINGS_AREA_SELECTOR } from "./editor-shortcuts";
import { UiLanguageSwitch } from "@/app/admin/ui-language-switch";
import { TextLanguageTabs } from "@/app/admin/shell/text-language-tabs";
import { SHELL_STYLES, TASKBAR_TEXTS_IN_TOOLBAR_QUERY } from "@/app/admin/shell/shell-styles";
import { TEXTS_ON_BAR_MIN_WIDTH } from "./task-bar-widths";
import { taskBarNeededWidth } from "./test-fixtures/task-bar-sums";
import type { DraftResponse } from "@/app/admin/types";
import { ADMIN_PALETTE } from "./admin-palette";
import { DASHBOARD_CRUMB, pageSettingsSubject, sectionName } from "./editor-crumbs";
import { parseContent, type Content } from "./schema";
import { setUiLanguage } from "./ui-text";
import { editorMenuFacts } from "./test-fixtures/editor-menu-facts";
import { editorShellSource } from "./test-fixtures/editor-shell-source";

/**
 * Task 36-3 (`plans/36-later-tasks/EDITOR-UI.md`), as plan 62 Phase 5 keeps it: the editor never lets the operator
 * lose track — the task bar's heading is the site's name and its ← goes back to «Οι ιστότοποί μου», the settings
 * header names what it edits, one name and one accent mark the selected section in «Ενότητες» and on the canvas,
 * and «Τι θέλετε να αλλάξετε;» (Ctrl+K) finds any command, setting, page or section. Rendered on the server like
 * `admin-shell.test.ts`; clicks and keys need a browser (`scripts/e2e-editor.mjs`).
 */

const DOCTOR: Content = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
const LOCAL: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: "Ιατρείο Α" };
const COMMANDS: SiteCommands = {
  newSite: () => undefined,
  openSite: () => undefined,
  duplicateSite: () => undefined,
  renameSite: async () => null,
  deleteSite: () => undefined,
  close: () => undefined,
};

function shell(host: EditorHost, commands?: SiteCommands): string {
  const initial: DraftResponse = { base: DOCTOR, revision: 4, siteId: "site-1" };
  return renderToStaticMarkup(createElement(EditorShell, { initial, title: "Ιατρείο", media: [], host, urls: hostUrls(host), commands }));
}

test("one name per section everywhere, and the page settings line names the page", () => {
  assert.equal(sectionName(0, "Κεντρική εικόνα — Καλώς ήρθατε"), "1. Κεντρική εικόνα — Καλώς ήρθατε");
  assert.equal(pageSettingsSubject("Αρχική"), "Σελίδα «Αρχική»");
});

test("the task bar says where the operator is: ← «Οι ιστότοποί μου», the site's name as the heading, the save status beside it", () => {
  const html = shell(LOCAL, COMMANDS);
  assert.equal(html.match(/<h1\b/g)?.length, 1, "one heading");
  assert.match(html, new RegExp(`aria-label="${DASHBOARD_CRUMB}"[^>]*>`));
  assert.match(html, new RegExp(`<h1 id="${ADMIN_TITLE_ID}" class="editor-title" tabindex="-1" aria-describedby="([^"]+)" title="Ιατρείο Α">Ιατρείο Α</h1>`));
  const statusId = html.match(/aria-describedby="([^"]+)" title="Ιατρείο Α">Ιατρείο Α<\/h1>/)?.[1];
  assert.match(html, new RegExp(`<p id="${statusId}" class="editor-status" role="status" aria-atomic="true" data-save-state="clean" title="Αποθηκεύτηκε">.*?>Αποθηκεύτηκε</span>.*?</p>`));
  // The active page is the page tab that is current; no trail repeats it.
  assert.match(html, /<nav [^>]*aria-label="Σελίδες"[\s\S]*?aria-current="page"/);
  assert.ok(!html.includes('aria-label="Πού βρίσκεστε"'), "the location bar is gone");
});

test("without the dashboard's commands there is no way back", () => {
  assert.ok(!shell(LOCAL).includes(`aria-label="${DASHBOARD_CRUMB}"`));
});

// V3-3: the «Αναζήτηση…» self-entry is gone (the command search listed itself); the task bar's field is the one way in.
test("«Τι θέλετε να αλλάξετε;» is the task bar's command field with Ctrl+K, and the command search no longer lists itself", () => {
  const html = shell(LOCAL, COMMANDS);
  assert.match(html, /<button type="button" class="editor-command-field" aria-label="Τι θέλετε να αλλάξετε;" aria-keyshortcuts="Control\+K"/);
  const items = editorMenus(editorMenuFacts()).flatMap((menu) => menu.items);
  assert.ok(!items.some((item) => item.label === "Αναζήτηση…"));
});

test("the design tokens ship with the editor: both schemes, one accent shared by the outline and the canvas", () => {
  const html = shell(LOCAL, COMMANDS);
  assert.ok(html.includes(`--rs-accent: ${ADMIN_PALETTE.accent};`), "the light accent");
  assert.ok(html.includes("@media (prefers-color-scheme: dark)"), "the dark scheme");
  const overlay = readFileSync(resolve(process.cwd(), "src/app/admin/preview/preview-overlay.tsx"), "utf8");
  // UXF-15 added the white halo after the border (two-tone outline), so the rule is matched up to its border.
  assert.ok(overlay.includes(`.editor-box-selected { border: calc(2px / var(--k, 1)) solid ${ADMIN_PALETTE.accent};`), "the canvas box");
  assert.ok(overlay.includes(`background: ${ADMIN_PALETTE.accent}; color: #fff;`), "the canvas toolbar");
  // The canvas toolbar names the section as its outline row does (the frame sends the names with the content).
  const preview = readFileSync(resolve(process.cwd(), "src/app/admin/preview/PreviewApp.tsx"), "utf8");
  assert.match(preview, /label: editor\.labels\?\.\[index\] \?\? sectionTypeLabel\(type\),/);
  const frame = editorShellSource();
  assert.match(frame, /labels: activeSections \? activeSections\.map\(\(entry, index\) => sectionName\(index, outlineLabel\(entry, locale, blocks\)\)\) : \[\],/);
});

test("the command search lists the doctor's «Ιατρείο» group, and leaves it out where the site has no practice", () => {
  const groups = (content: Content) => finderSource(content, "home", "el").siteGroups.map((group) => group.id);
  assert.ok(groups(DOCTOR).includes("practice"));
  // Only the doctor vertical exists today: "dentist" stands in for a document of another vertical.
  assert.ok(!groups({ ...DOCTOR, vertical: "dentist" } as unknown as Content).includes("practice"));
});

// --- UXF-30: language switches, editor menu and help that fit the job ---------------------------------------------

const GUIDE_TITLE = "Βοήθεια: από το παράδειγμα στη δημοσίευση";
const noop = () => undefined;
const withSiteActions = (): SiteCommands => ({
  ...COMMANDS,
  siteActions: [
    { label: "Οδηγός παράδοσης…", handover: true, onSelect: noop },
    { label: "Καρτέλα πελάτη", onSelect: noop },
  ],
});

// UXF2 V3-4 (B3-08, B3-09): this test asserted the UXF-30 placement of the help item right after «Οδηγός παράδοσης…» in «Ιστότοπος»; the guide now leads «Βοήθεια».
test("UXF-30 / V3-4: «Περισσότερα» has no «Ρυθμίσεις επεξεργαστή…»; the guide is the first item of «Βοήθεια»; «Μεταφορά ιστότοπου στον κάδο…» is the last of «Ιστότοπος», after the way back", () => {
  const menus = editorMenus(editorMenuFacts({ commands: withSiteActions() }));
  const labels = flattenMenus(menus).map((item) => item.label);
  assert.ok(!labels.includes("Ρυθμίσεις επεξεργαστή…"), "the one-control dialog is gone from the menu");
  assert.ok(!labels.includes("Οδηγός"), "the screen-describing «Οδηγός» is renamed");
  const help = menus.find((menu) => menu.label === "Βοήθεια");
  assert.equal(help?.items[0]?.label, `${GUIDE_TITLE}…`, "the first «Βοήθεια» item is the guide");
  assert.equal(help?.items[1]?.label, "Συντομεύσεις πληκτρολογίου…");
  assert.ok(labels.indexOf(`${GUIDE_TITLE}…`) > labels.indexOf("Περιγράμματα ενοτήτων"), "the guide is in «Βοήθεια», after «Προβολή», no longer in «Ιστότοπος»");
  assert.notEqual(labels.indexOf(`${GUIDE_TITLE}…`), labels.indexOf("Καρτέλα πελάτη") + 1, "no longer right after the site actions");
  const site = menus.find((menu) => menu.label === "Ιστότοπος")?.items.filter((item) => item.paletteOnly !== true) ?? [];
  // RS-UX-REDUNDANT RD-03: the way back is the task bar's button, so the menu does not draw it (Ctrl K still lists it).
  assert.ok(!site.some((item) => item.label === "Πίσω στους ιστότοπούς μου"), "the way back is not drawn in «Ιστότοπος»");
  assert.ok(menus.find((menu) => menu.label === "Ιστότοπος")?.items.some((item) => item.label === "Πίσω στους ιστότοπούς μου" && item.paletteOnly === true), "but it stays in Ctrl K");
  assert.equal(site.at(-1)?.label, "Μεταφορά ιστότοπου στον κάδο…", "the move to the trash is last");
  assert.equal(site.at(-1)?.separatorBefore, true, "and apart");
});

test("UXF-30: the help is a task list from the sample to the publish, each step with a link that runs its own command", () => {
  const ran: string[] = [];
  const commands: SiteCommands = {
    ...withSiteActions(),
    siteActions: [
      { label: "Καρτέλα πελάτη", onSelect: () => void ran.push("record") },
      { label: "Οδηγός παράδοσης…", handover: true, onSelect: () => void ran.push("handover") },
    ],
    publishing: [{ label: "Δημοσίευση", publishes: true, onSelect: () => void ran.push("publish") }],
    missing: { count: 2, badgeLabel: "Τι λείπει: 2", refresh: noop, open: () => void ran.push("missing") },
  };
  const api = editorMenuFacts().editorApi;
  const steps = guideSteps({ openSettings: () => void ran.push("settings"), commands, editorApi: api, readOnly: false, publishBlocked: false });
  assert.equal(steps.length, 4, "fill the details, check «Τι λείπει», publish, hand over");
  for (const step of steps) step.action?.run();
  // V3-7 review: with 2 rows missing the publish step goes to «Τι λείπει» first, as the bar's button and Ctrl K do.
  assert.deepEqual(ran, ["settings", "missing", "missing", "handover"]);
  ran.length = 0;
  const nothingMissing = { ...commands, missing: { count: 0, badgeLabel: "Τι λείπει: 0", refresh: noop, open: () => void ran.push("missing") } };
  guideSteps({ openSettings: noop, commands: nothingMissing, editorApi: api, readOnly: false, publishBlocked: false })[2].action?.run();
  assert.deepEqual(ran, ["publish"], "with nothing missing the step publishes");
  const html = renderToStaticMarkup(
    createElement(HelpDialog, { kind: "guide", mac: false, phone: false, content: DOCTOR, steps, onClose: noop }),
  );
  assert.ok(html.includes(GUIDE_TITLE), "the title says the job");
  assert.match(html, /<ol[^>]*>[\s\S]*Οδηγός παράδοσης…[\s\S]*<\/ol>/, "an ordered task list with the handover link");
  assert.ok(html.includes("Η αναίρεση ισχύει μέχρι να κλείσει η καρτέλα."), "how long undo lasts is in the guide");
  assert.equal(guideSteps({ openSettings: noop, commands: undefined, editorApi: api, readOnly: true, publishBlocked: false }).filter((step) => step.action).length, 0, "a read-only site offers no links");
});

test("RS-UI-E02-c: the shortcuts dialog draws each shortcut as key caps and keeps the keys readable", () => {
  const html = renderToStaticMarkup(createElement(HelpDialog, { kind: "shortcuts", mac: false, phone: false, content: DOCTOR, onClose: noop })).replace(/<style[^>]*>[^]*?<\/style>/g, "");
  const save = /<td>Αποθήκευση<\/td><td>(.*?)<\/td>/.exec(html)?.[1] ?? "";
  assert.ok(save.includes('<kbd class="kit-keycap">Ctrl</kbd><kbd class="kit-keycap">S</kbd>'), save);
  assert.ok(save.endsWith('<span class="visually-hidden">Ctrl+S</span>'), "a screen reader reads the keys from the hidden text");
  assert.ok(!html.includes("<kbd>"), "no plain kbd is left");
});

test("UXF-30: no «εστίαση» in the help; the section commands apply to the selected section", () => {
  const shortcuts = renderToStaticMarkup(createElement(HelpDialog, { kind: "shortcuts", mac: false, phone: false, content: DOCTOR, onClose: noop }));
  assert.ok(!shortcuts.includes("εστίαση"));
  assert.ok(shortcuts.includes("επιλεγμένη ενότητα"));
});

test("UXF-30: the interface switch is «Γλώσσα επεξεργαστή» (not «Μενού», which the site menus own); the texts switch says which texts it switches", () => {
  const html = renderToStaticMarkup(createElement(UiLanguageSwitch));
  assert.match(html, /role="group" aria-label="Γλώσσα επεξεργαστή"/);
  assert.match(html, /aria-hidden="true">Γλώσσα επεξεργαστή:<\/span>/);
  const none = { uiLanguage: "el", setUiLanguage: noop, darkTheme: false, toggleTheme: noop } as const;
  const labels = preferenceItems(none).map((item) => item.label);
  assert.deepEqual(labels, ["Γλώσσα επεξεργαστή: Ελληνικά", "Γλώσσα επεξεργαστή: English", "Σκούρο θέμα"], "the texts switch is on the bar or in the toolbar row, never in the menu");
});

test("UXF-30: the site-text switch stays on the bar from the width the sums allow, compact (no word) before the labelled one; the toolbar row holds its pills below", () => {
  assert.equal(TASKBAR_TEXTS_IN_TOOLBAR_QUERY, `(max-width: ${TEXTS_ON_BAR_MIN_WIDTH - 1}px)`);
  assert.ok(SHELL_STYLES.includes(`@media ${TASKBAR_TEXTS_IN_TOOLBAR_QUERY} {\n  .editor-taskbar .editor-texts-switch { display: none; }`), "hidden only where the toolbar row shows it");
  assert.doesNotMatch(SHELL_STYLES, /editor-texts-name \{ display: none; \}/, "UXF2 V3-4: the compact form keeps its word «Κείμενα:»");
  const situation = { nameLetters: 16, commandFieldWidth: 40, badge: true, publishLetters: 17 };
  const needed = taskBarNeededWidth(TEXTS_ON_BAR_MIN_WIDTH, situation);
  assert.ok(needed <= TEXTS_ON_BAR_MIN_WIDTH, `with the texts switch the bar needs ${Math.ceil(needed)} px at ${TEXTS_ON_BAR_MIN_WIDTH} px`);
  const html = shell(LOCAL, COMMANDS);
  assert.match(html, /class="locale-tabs editor-wide-only editor-texts-switch" role="group" aria-label="Γλώσσα κειμένων"/);
  // The toolbar row has its own pills (UXF-30 review), outside the page tabs, shown only under the same width.
  const toolbar = html.slice(html.indexOf('class="editor-toolbar"'));
  assert.match(toolbar, /<div class="editor-toolbar-tools"><div class="locale-tabs editor-toolbar-texts" role="group" aria-label="Γλώσσα κειμένων"[^>]*><span class="ui-language-name editor-texts-name" aria-hidden="true">Κείμενα:<\/span><span class="kit-track">(?:<style[^>]*>[^]*?<\/style>)?<button type="button" aria-pressed="true"[^>]*><span lang="el">ΕΛ<\/span><\/button><button type="button" aria-pressed="false"[^>]*><span lang="en">EN<\/span><\/button><\/span><\/div>/);
  assert.ok(!toolbar.slice(0, toolbar.indexOf("editor-toolbar-tools")).includes("editor-toolbar-texts"), "not inside the page tabs");
  assert.match(SHELL_STYLES, /\.editor-toolbar \.editor-toolbar-texts \{ display: none;/, "hidden by default");
  assert.ok(SHELL_STYLES.includes(`@media ${TASKBAR_TEXTS_IN_TOOLBAR_QUERY} {
  .editor-taskbar .editor-texts-switch { display: none; }
  .editor-toolbar .editor-toolbar-texts { display: inline-flex; }`), "shown exactly where the bar's copy is hidden");
  assert.match(SHELL_STYLES, /@media \(max-width: 767px\) and \(pointer: coarse\) \{[^@]*\.editor-toolbar \.editor-toolbar-texts \.locale-tab \{ min-height: 44px; \}/, "44 px targets on touch");
});

test("UXF-30: changing the editor language redraws the labels but never remounts the preview frame", () => {
  const frame = editorShellSource();
  assert.doesNotMatch(frame, /className="editor-root"[^>]*key=\{uiLanguage\}/, "the whole frame is not keyed by the language");
  const keyed = [...frame.matchAll(/<Fragment key=\{`([a-z]+)-\$\{uiLanguage\}`\}>[\s\S]*?<\/Fragment>/g)];
  assert.ok(keyed.length >= 2, "the labels are drawn again through keyed parts");
  const prefixes = keyed.map((match) => match[1]);
  assert.equal(new Set(prefixes).size, prefixes.length, "sibling parts have different keys (the render test editor-shell-keys.test.ts proves it)");
  for (const part of keyed) assert.ok(!part[0].includes("<LivePreview"), "the preview frame is outside every keyed part");
  assert.ok(frame.includes("<LivePreview"), "the preview is still drawn");
});

/** Each `<button …>` opening tag of `html` with its name and inner markup. */
function languageButtons(html: string) {
  return [...html.matchAll(/<button ([^>]*)>(.*?)<\/button>/g)].map(([, attrs, inner]) => ({ attrs, name: /aria-label="([^"]*)"/.exec(attrs)?.[1], inner }));
}

test("UXF2-B7-14 (review): both language pairs are named in the interface language, which the button's inherited lang matches; only the letters carry their own lang", async () => {
  const expected = {
    el: ["ΕΛ — Ελληνικά", "EN — Αγγλικά"],
    en: ["ΕΛ — Greek", "EN — English"],
  } as const;
  try {
    for (const interfaceLanguage of ["el", "en"] as const) {
      await setUiLanguage(interfaceLanguage);
      const pairs = [
        renderToStaticMarkup(createElement(UiLanguageSwitch)),
        renderToStaticMarkup(createElement(TextLanguageTabs, { locale: "el", setLocale: noop, place: "bar" })),
      ];
      for (const html of pairs) {
        const buttons = languageButtons(html);
        assert.deepEqual(buttons.map((button) => button.name), expected[interfaceLanguage], interfaceLanguage);
        for (const button of buttons) assert.doesNotMatch(button.attrs, /\blang=/, `${interfaceLanguage}: «${button.name}» would be read in another language's voice`);
        assert.deepEqual(buttons.map((button) => button.inner), ['<span lang="el">ΕΛ</span>', '<span lang="en">EN</span>']);
      }
    }
  } finally {
    await setUiLanguage("el");
  }
});

test("UXF2-B7-D (B7-20, B7-13): one banner holds the task bar and the toolbar (device group, «Ενότητες», «Ρυθμίσεις ιστότοπου»); the page nav stays a landmark inside it", () => {
  const html = shell(LOCAL, COMMANDS);
  assert.equal(html.match(/<header\b/g)?.length, 1, "one banner");
  assert.equal(html.match(/<nav\b/g)?.length, 1, "one page nav, no duplicate landmark name");
  const banner = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
  assert.ok(banner.includes('class="editor-taskbar"'), "the task bar");
  assert.ok(banner.includes('class="editor-toolbar"'), "the toolbar row");
  // The e2e's `measureTaskBar` reads `.editor-taskbar`'s children as the bar's side-by-side parts (the banner's own
  // children are stacked rows), so there is one such element and it holds the site's name before the toolbar row.
  assert.equal(html.match(/class="editor-taskbar"/g)?.length, 1, "one task bar element");
  const taskBar = banner.slice(banner.indexOf('class="editor-taskbar"'), banner.indexOf('class="editor-toolbar"'));
  assert.match(taskBar, /<h1\b/, "the site's name inside the task bar");
  assert.ok(banner.includes("data-outline-button"), "«Ενότητες»");
  assert.ok(banner.includes("data-site-settings-button"), "«Ρυθμίσεις ιστότοπου»");
  assert.ok(banner.includes("data-device-cycle") || banner.includes("editor-device"), "the device group");
  assert.match(banner, /<nav [^>]*aria-label="Σελίδες"/, "the page nav inside the banner");
  assert.ok(html.indexOf("</header>") < html.indexOf("<main"), "the banner closes before the main");
  const outline = banner.match(/<button[^>]*data-outline-button=""[^>]*>/)?.[0] ?? "";
  assert.match(outline, /aria-haspopup="dialog"/, "its popover is a dialog (B7-13)");
});

test("UXF2-B7-D (B7-02): a second skip link goes to the settings, drawn only while they are open; the first still goes to the preview", () => {
  const html = shell(LOCAL, COMMANDS);
  assert.equal(html.match(/class="editor-skip-link"/g)?.length, 1, "no settings open: one skip link");
  assert.match(html, /<a class="editor-skip-link" href="#editor-content">Μετάβαση στο περιεχόμενο<\/a>/);
  const open = renderToStaticMarkup(createElement(SettingsSkipLink, { open: true }));
  assert.match(open, /<a class="editor-skip-link" href="#editor-settings">Μετάβαση στις ρυθμίσεις<\/a>/);
  assert.equal(renderToStaticMarkup(createElement(SettingsSkipLink, { open: false })), "");
  const shellSource = readFileSync(resolve(process.cwd(), "src/app/admin/editor-shell.tsx"), "utf8");
  assert.ok(shellSource.indexOf("<SettingsSkipLink") > shellSource.indexOf('className="editor-skip-link"'), "after the first skip link");
});

test("UXF2-B7-D (B7-02): the inspector is shown for a selection or the page settings, not for an in-place edit's closed selection; closing returns focus to the opener", () => {
  assert.equal(inspectorShown({ hasPage: true, hasSelected: true, showsPage: false, closedByEdit: false }), true);
  assert.equal(inspectorShown({ hasPage: true, hasSelected: true, showsPage: false, closedByEdit: true }), false);
  assert.equal(inspectorShown({ hasPage: true, hasSelected: false, showsPage: true, closedByEdit: false }), true);
  assert.equal(inspectorShown({ hasPage: true, hasSelected: false, showsPage: false, closedByEdit: false }), false);
  assert.equal(inspectorShown({ hasPage: false, hasSelected: true, showsPage: false, closedByEdit: false }), false);
  const inspector = readFileSync(resolve(process.cwd(), "src/app/admin/panels/section-inspector.tsx"), "utf8");
  assert.match(inspector, /sheetCarriesEditNote\(/, "V3-10's note logic is kept");
  assert.match(inspector, /openedFrom=\{selection\?\.from \?\? "panel"\}/);
  assert.match(inspector, /focusOpener\(/, "the close goes back to where the focus was");
});

/** A focused element for the opener rules: its tag and the selectors `closest()` finds an ancestor for. */
function control(tagName: string, inside: string[] = []) {
  return { tagName, closest: (selector: string) => (inside.includes(selector) ? {} : null) };
}

test("UXF2-B7-D review (B7-02): the settings give the keyboard back to the control that had it — a row of «Ενότητες» via its button, not a dialog's field, nothing for the frame", () => {
  const row = control("BUTTON", [OUTLINE_SELECTOR]);
  assert.deepEqual(focusOpenerOf(row), { element: row, fromOutline: true }, "a row of «Ενότητες»: its button takes over once the row is gone");
  const barButton = control("BUTTON", [".editor-top"]);
  assert.deepEqual(focusOpenerOf(barButton), { element: barButton, fromOutline: false });
  assert.equal(focusOpenerOf(control("IFRAME")), null, "a pick in the preview: the close goes back to the preview");
  assert.equal(focusOpenerOf(control("BODY")), null);
  assert.equal(focusOpenerOf(control("INPUT", [SETTINGS_AREA_SELECTOR])), null, "a field of the settings is no opener");
  // Ctrl+K: the palette's field is inside a modal dialog that closes; the control before it stays the opener.
  const before = focusOpenerOf(barButton);
  assert.equal(nextLastControl(before, control("INPUT", [DIALOG_SELECTOR])), before);
  assert.equal(nextLastControl(before, control("IFRAME")), null, "the focus went into the preview");
  assert.equal(nextLastControl(before, control("INPUT", [SETTINGS_AREA_SELECTOR])), null);
  assert.equal(openerOnShow(control("IFRAME"), before), null, "shown while the focus is in the frame: the preview");
  assert.equal(openerOnShow(control("BODY"), before), before, "the picked row is gone already: the one recorded before");
  // Any other close (Ctrl+Z took the section, Esc on the page) gives the keyboard back only when it fell to the page.
  assert.equal(focusLostOnClose(control("BODY")), true);
  assert.equal(focusLostOnClose(null), true);
  assert.equal(focusLostOnClose(control("IFRAME")), false, "an Esc in the preview keeps the keyboard there");
  assert.equal(focusLostOnClose(row), false);
  const inspector = readFileSync(resolve(process.cwd(), "src/app/admin/panels/section-inspector.tsx"), "utf8");
  assert.match(inspector, /if \(!shown && wasShown\.current && focusLostOnClose\(document\.activeElement\)\) focusOpener\(openerRef\.current\);/);
  assert.match(inspector, /lastControl\.current = nextLastControl\(lastControl\.current, target\);/);
});

test("UXF2-B7-D review (B7-02): the second skip link names the settings panel, which carries that id", () => {
  const open = renderToStaticMarkup(createElement(SettingsSkipLink, { open: true }));
  assert.ok(open.includes(`href="#${EDITOR_SETTINGS_ID}"`));
  const frame = renderToStaticMarkup(createElement(InspectorFrame, { title: "Ρυθμίσεις σελίδας", tabs: [{ id: "content", label: "Περιεχόμενο" }], activeTab: "content", onTab: () => undefined, onClose: () => undefined, id: EDITOR_SETTINGS_ID }));
  assert.match(frame, new RegExp(`<aside id="${EDITOR_SETTINGS_ID}" class="editor-inspector" data-editor-panel="inspector"`));
  const inspector = readFileSync(resolve(process.cwd(), "src/app/admin/panels/section-inspector.tsx"), "utf8");
  assert.equal(inspector.match(/id=\{EDITOR_SETTINGS_ID\}/g)?.length, 2, "a section's settings and the page's");
});
