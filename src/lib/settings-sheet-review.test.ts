import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Dialog } from "@/app/admin/dialogs";
import * as settingsCards from "@/app/admin/panels/settings-cards";
import * as sectionCommands from "@/app/admin/shell/use-section-commands";
import { InspectorFrame } from "@/app/admin/ui-kit/inspector-frame";
import * as dialogStack from "./dialog-stack";
import { modalContext, shortcutContext, type FocusTarget } from "./editor-shortcuts";
import { SETTINGS_PANEL_QUERY } from "./admin-layout";

/**
 * UXF-14 review round: what the first review found in «Ρυθμίσεις ιστότοπου» as a panel beside the preview and its
 * one-card-at-a-time cards (a jump on first open, the section sheet's save status, notices drawn twice, the toggle
 * during a search, a short screen, the shortcuts beside a non-modal panel, Esc in the preview, the Dialog's mode).
 * There is no DOM in this suite: effects are pinned in the source, the rest runs as markup and as plain functions.
 */

const noop = () => undefined;
const render = (element: ReactElement) => renderToStaticMarkup(element).replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

test("F1: the jump to a card runs in a passive effect, after the dialog (its child) has opened and taken its autofocus", () => {
  const sheet = source("src/app/admin/panels/site-settings-sheet.tsx");
  // The jump effect is the one that calls showField/showCard for the `jump` state.
  const jumpEffect = /(useLayoutEffect|useEffect)\(\(\) => \{\s*if \(!jump\) return;[\s\S]*?\}, \[jump, showCard, showField, markCardAtTop\]\);/.exec(sheet);
  assert.ok(jumpEffect, "the jump effect is in the sheet");
  assert.equal(jumpEffect[1], "useEffect", "a layout effect runs before the dialog is open: scrollIntoView and focus do nothing, then the search box takes the keyboard");
  // The index reads the cards' boxes once the dialog is open too (all zero while it is closed), and again after a jump.
  assert.match(sheet, /useEffect\(markCardAtTop, \[markCardAtTop, openCard, matches, searching, sidePanel\]\);/);
});

test("F2: the section inspector's head shows the save status chip, and a failed save a thin alert strip for a phone", () => {
  const tabs = [{ id: "content" as const, label: "Περιεχόμενο" }];
  const frame = (saveState?: "clean" | "saving" | "error", saveFailure?: string | null) =>
    render(createElement(InspectorFrame, { title: "Κεντρική εικόνα", tabs, activeTab: "content", onTab: noop, onClose: noop, saveState, saveFailure }));
  // AUD-09-c-008: the bar shows every state but a failure; the panel head draws its chip for a failure only.
  assert.doesNotMatch(frame("clean"), /settings-save-chip/);
  assert.doesNotMatch(frame("saving"), /settings-save-chip/);
  const failed = frame("error", "Η αποθήκευση απέτυχε.");
  assert.match(failed, /<p class="settings-save-chip" data-save-state="error">Δεν αποθηκεύτηκε<\/p>/);
  assert.match(failed, /data-save-state="error">Δεν αποθηκεύτηκε</);
  assert.match(failed, /<p class="kit-save-strip" aria-hidden="true">Δεν αποθηκεύτηκε[^<]*Η αποθήκευση απέτυχε\.<\/p>/);
  assert.doesNotMatch(failed, /kit-save-strip"[^>]*role=/, "L1: the strip is visual only, the bar's alert is the one live region");
  assert.doesNotMatch(frame("clean"), /kit-save-strip/, "the strip only while the save failed");
  assert.doesNotMatch(frame(), /settings-save-chip/, "a frame given no state draws no chip (the dashboard's users)");
  // UXF3-B: while a history version is shown, the bar says so; AUD-09-c-008: the panel head draws no chip for it.
  const previewed = render(createElement(InspectorFrame, { title: "Κεντρική εικόνα", tabs, activeTab: "content", onTab: noop, onClose: noop, saveState: "dirty", previewing: true }));
  assert.doesNotMatch(previewed, /settings-save-chip/);
  // The editor hands the state through the section inspector.
  assert.match(source("src/app/admin/panels/section-inspector.tsx"), /saveState=\{saveState\}/);
  assert.match(source("src/app/admin/editor-shell.tsx"), /<SectionInspector \{\.\.\.panelProps\} saveState=\{saveState\} saveFailure=\{alertText\} previewing=\{previewing\} \/>/);
});

test("F3: beside the preview the bar's notices are live, so the panel draws no footer copy of the notice or the alert", () => {
  assert.equal(settingsCards.sheetCoversBar(true, false), true, "the full modal sheet makes the bar inert: it draws its own copies");
  assert.equal(settingsCards.sheetCoversBar(true, true), false, "the panel beside the preview leaves the bar live: no second alert, no second «Αναίρεση»");
  assert.equal(settingsCards.sheetCoversBar(false, false), false, "no sheet, no cover");
  const shell = source("src/app/admin/editor-shell.tsx");
  assert.match(shell, /noticeActionRef=\{sheetCoversBar\(sheetOpen, panelBeside\) \? undefined : noticeActionRef\}/);
  const sheet = source("src/app/admin/panels/site-settings-sheet.tsx");
  assert.match(sheet, /const drawsNotices = sheetCoversBar\(true, sidePanel\);/);
  assert.doesNotMatch(sheet + shell, /inert behind the sheet/, "the comments say when the bar is inert");
});

test("F4: the save chips are no live regions: autosave does not read «Αποθήκευση…» and «Αποθηκεύτηκε» aloud", () => {
  const html = render(createElement(InspectorFrame, { title: "Α", tabs: [{ id: "content" as const, label: "Π" }], activeTab: "content", onTab: noop, onClose: noop, saveState: "error" }));
  assert.match(html, /settings-save-chip/, "the chip is drawn, so the next line is not vacuous");
  assert.doesNotMatch(html, /settings-save-chip"[^>]*role=/);
  assert.doesNotMatch(source("src/app/admin/panels/site-settings-sheet.tsx"), /className="settings-save-chip" role=/);
});

test("F5: during a search every card is open until it is closed by hand; the toggle then really toggles", () => {
  const { isCardOpen, toggledInSearch } = settingsCards;
  const closed = new Set<settingsCards.SettingsCardId>();
  assert.equal(isCardOpen("media", { allCardsOpen: false, searching: true, openCard: "practice", closedInSearch: closed }), true);
  const afterClick = toggledInSearch(closed, "media");
  assert.equal(isCardOpen("media", { allCardsOpen: false, searching: true, openCard: "practice", closedInSearch: afterClick }), false, "the heading closes while searching");
  assert.equal(isCardOpen("forms", { allCardsOpen: false, searching: true, openCard: "practice", closedInSearch: afterClick }), true, "the others stay open");
  assert.equal(isCardOpen("media", { allCardsOpen: false, searching: true, openCard: "practice", closedInSearch: toggledInSearch(afterClick, "media") }), true, "and opens again");
  assert.equal(closed.size, 0, "a new set each time (React state)");
  // Without a search the accordion rules: one open card; the tests that read the whole sheet open them all.
  assert.equal(isCardOpen("media", { allCardsOpen: false, searching: false, openCard: "practice", closedInSearch: afterClick }), false);
  assert.equal(isCardOpen("practice", { allCardsOpen: false, searching: false, openCard: "practice", closedInSearch: afterClick }), true);
  assert.equal(isCardOpen("media", { allCardsOpen: true, searching: false, openCard: null, closedInSearch: closed }), true);
});

test("F6: the settings panel is for screens at least 561 px tall, where the bars stay put; a short screen gets the modal sheet", () => {
  assert.match(SETTINGS_PANEL_QUERY, /min-width: 1100px/);
  assert.match(SETTINGS_PANEL_QUERY, /min-height: 561px/, "the bars scroll away at 560 px high or less (admin-styles.ts)");
  assert.doesNotMatch(source("src/app/admin/dialogs.tsx"), /max-height: 560px\) \{\s*\.admin-dialog-side\.admin-dialog-nonmodal/, "no panel rule is left that covers the bars");
});

/** An open `<dialog>` as `lastModalDialog` reads it: whether it is modal and which element it holds. */
function fakeDialog(name: string, modal: boolean, holds: object | null = null) {
  return { name, matches: (selector: string) => selector === ":modal" && modal, contains: (node: unknown) => node !== null && node === holds };
}

test("F7: the non-modal panel is the top modal only while the focus is inside it, so the editor's keys work from the page", () => {
  const field = { tagName: "INPUT", isContentEditable: false } as unknown as FocusTarget & Node;
  const toolbarButton = { tagName: "BUTTON", closest: () => null } as unknown as FocusTarget & Node;
  const panel = fakeDialog("panel", false, field);
  assert.equal(dialogStack.lastModalDialog([panel], toolbarButton), null, "focus in the page: no modal on top");
  assert.equal(dialogStack.lastModalDialog([panel], field)?.name, "panel", "focus in the panel: its keys are its own");
  const confirm = fakeDialog("confirm", true);
  assert.equal(dialogStack.lastModalDialog([panel, confirm], toolbarButton)?.name, "confirm", "a modal over the panel is still the top one");
  assert.equal(dialogStack.lastModalDialog([], null), null);
  // L2: a click on plain text in the panel drops the focus to the body: the panel still counts, as the sheet's context.
  const bodyNode = { nodeName: "BODY" } as unknown as Node;
  assert.equal(dialogStack.lastModalDialog([panel], bodyNode)?.name, "panel", "focus fell to the body: the panel's keys, not the structural ones");
  assert.equal(dialogStack.lastModalDialog([panel], null)?.name, "panel", "no active element at all");
  assert.equal(dialogStack.lastModalDialog([], bodyNode), null, "nothing open, nothing on top");
  // So the shortcut context is the plain one: Ctrl+K and the structural keys work with the panel open.
  const top = dialogStack.lastModalDialog([panel], toolbarButton);
  assert.equal(modalContext(toolbarButton, top), shortcutContext(toolbarButton));
  assert.match(source("src/lib/dialog-stack.ts"), /export function topModalDialog\(\)[\s\S]*lastModalDialog\(Array\.from\(document\.querySelectorAll<HTMLDialogElement>\("dialog\[open\]"\)\), document\.activeElement\)/);
});

test("F8: the Dialog draws the non-modal class only when it is given modal={false}", () => {
  const draw = (extra: { modal?: boolean }) =>
    render(createElement(Dialog, { lightDismiss: false, open: true, title: "Ρυθμίσεις ιστότοπου", placement: "side", onClose: noop, ...extra }, createElement("p", null, "κάρτες")));
  assert.match(draw({ modal: false }), /<dialog class="[^"]*admin-dialog-nonmodal[^"]*"/);
  assert.doesNotMatch(draw({}), /admin-dialog-nonmodal/);
  assert.doesNotMatch(draw({ modal: true }), /admin-dialog-nonmodal/);
  // The sheet hands the mode over by the screen's width; a sheet that stopped doing it would fail here, not only in the e2e.
  assert.match(source("src/app/admin/panels/site-settings-sheet.tsx"), /modal=\{!sidePanel\}/);
});

test("F9: Esc in the preview (forwarded as «deselect») with nothing selected closes the settings panel", () => {
  assert.equal(sectionCommands.deselectStep(false, "site"), "close-settings", "the panel is open, nothing selected");
  assert.equal(sectionCommands.deselectStep(false, "style"), "close-settings");
  assert.equal(sectionCommands.deselectStep(true, "site"), "close-settings", "L4: the selection hides under the panel, so the panel closes first");
  assert.equal(sectionCommands.deselectStep(false, "pages"), null, "no panel, no selection: the key is left alone");
  assert.equal(sectionCommands.deselectStep(true, "pages"), "drop-selection", "a selection is dropped first, as before");
  assert.match(source("src/app/admin/shell/use-section-commands.ts"), /case "deselect": \{[\s\S]*deselectStep\(selection !== null, panes\.tab\)[\s\S]*showTab\("pages"\)/);
});

test("L3: a card closed by hand during a search keeps its text in the DOM (hidden), and a jump to it opens it again", () => {
  const sheet = source("src/app/admin/panels/site-settings-sheet.tsx");
  assert.match(sheet, /\{expanded \|\| searching \? \(\s*<div id=\{panelId\} className="settings-card-body" hidden=\{!expanded\}>/);
  assert.match(sheet, /const jumpToCard = useCallback\(\(next: CardJump\) => \{[\s\S]*setClosedInSearch\(\(closed\) => \(closed\.has\(next\.id\) \? toggledInSearch\(closed, next\.id\) : closed\)\)/);
});
