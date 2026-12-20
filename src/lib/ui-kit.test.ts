import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { Search } from "lucide-react";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { breakpointOfDevice, DeviceContext, deviceOfBreakpoint } from "@/app/admin/device-context";
import { ADMIN_STYLES } from "@/app/admin/admin-styles";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { ConfirmDialog, Dialog, PromptDialog, TypeToConfirmDialog } from "@/app/admin/dialogs";
import { ActivityTray, trayCorner } from "@/app/admin/ui-kit/activity-tray";
import { Banner } from "@/app/admin/ui-kit/banner";
import { COMMAND_GROUP_LABELS, CommandOption, CommandPalette, EmptyHint } from "@/app/admin/ui-kit/command-palette";
import { CopyValueButton } from "@/app/admin/ui-kit/copy-button";
import { DeviceBadge } from "@/app/admin/ui-kit/device-badge";
import { DeviceSwitch } from "@/app/admin/ui-kit/device-switch";
import { EmptyState } from "@/app/admin/ui-kit/empty-state";
import { KeyCaps } from "@/app/admin/ui-kit/key-caps";
import { PlaceholderBlocks } from "@/app/admin/ui-kit/placeholder";
import { ProgressBar } from "@/app/admin/ui-kit/progress-bar";
import { Tooltip, type TooltipProps } from "@/app/admin/ui-kit/tooltip";
import { TOOLTIP_DELAY_MS } from "@/app/admin/ui-kit/styles";
import { TOAST_MAX_WIDTH, TOAST_SUCCESS_MS, TOAST_TITLES, toastPlace } from "./toast-rules";
import { useTipDismiss } from "@/app/admin/shell/use-tip-dismiss";
import { InspectorFrame, tabAfterKey, type InspectorTab } from "@/app/admin/ui-kit/inspector-frame";
import { COPIED_LABEL, COPIED_MS, COPY_LABEL, OUTLINE_LABEL } from "@/app/admin/ui-kit/labels";
import { focusIsInFrame, placeUnder, Popover } from "@/app/admin/ui-kit/popover";
import { Chips, Segmented } from "@/app/admin/ui-kit/segmented";
import { Spinner, WorkingIcon } from "@/app/admin/ui-kit/spinner";
import { StatusPill } from "@/app/admin/ui-kit/status-pill";
import { UI_KIT_STYLES } from "@/app/admin/ui-kit/styles";
import { ThemeSwitch } from "@/app/admin/ui-kit/theme-switch";
import { INSPECTOR_WIDTH, INSPECTOR_WIDTH_COMPACT, COMPACT_QUERY } from "./admin-layout";

/**
 * The editor's building blocks (plan 62 Phase 5, `src/app/admin/ui-kit/`): the markup and the accessible names
 * the shell, the panels and the dashboard build on, rendered on the server as the first paint shows them.
 */

const noop = () => {};
/** The markup without the stylesheet tags (the kit's and the dialogs' own CSS, hoisted to <head> in a browser). */
const render = (element: ReactElement) => renderToStaticMarkup(element).replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");

test("Segmented: a named group whose chosen button is aria-pressed; icon-only buttons keep their name", () => {
  const html = render(
    createElement(Segmented<string>, {
      label: "Συσκευή προεπισκόπησης",
      options: [
        { value: "a", label: "Υπολογιστής", icon: createElement("svg") },
        { value: "b", label: "Κινητό" },
      ],
      value: "a",
      onChange: noop,
      compactIcons: true,
    }),
  );
  assert.match(html, /<div role="group" aria-label="Συσκευή προεπισκόπησης" class="kit-segmented kit-segmented-icons">/);
  assert.match(html, /<button type="button" aria-pressed="true" aria-label="Υπολογιστής" title="Υπολογιστής"><svg><\/svg><\/button>/);
  assert.match(html, /<button type="button" aria-pressed="false"><span class="kit-segmented-text">Κινητό<\/span><\/button>/);
});

test("Chips: the same choice as wrapping chips", () => {
  const html = render(createElement(Chips<number>, { label: "Μέγεθος", options: [{ value: 1, label: "Μικρό" }, { value: 2, label: "Μεγάλο" }], value: 2, onChange: noop }));
  assert.match(html, /role="group" aria-label="Μέγεθος" class="kit-chips"/);
  assert.match(html, /aria-pressed="true"><span class="kit-segmented-text">Μεγάλο/);
});

test("DeviceSwitch: one named switch over the shared device, marked with its place", () => {
  const html = render(createElement(DeviceContext.Provider, { value: { device: "tablet", setDevice: noop } }, createElement(DeviceSwitch, { place: "toolbar" })));
  assert.match(html, /role="group" aria-label="Συσκευή προεπισκόπησης" data-device-switch="toolbar" class="kit-segmented kit-segmented-compact"/);
  for (const name of ["Υπολογιστής", "Tablet", "Κινητό"]) assert.match(html, new RegExp(`aria-label="${name}"`));
  assert.match(html, /aria-pressed="true" aria-label="Tablet"/);
  // UXF-13 review: from 768 to 1199 px the toolbar's buttons show only icons: each has a tooltip (title) too.
  for (const name of ["Υπολογιστής", "Tablet", "Κινητό"]) assert.match(html, new RegExp(`aria-label="${name}" title="${name}"`));
  // The phone's one button names where a press goes and, in its tooltip and its description, the device shown now.
  assert.match(html, /data-device-cycle="" aria-label="Προβολή: Κινητό" title="Προβολή: Κινητό · Τώρα: Tablet" aria-describedby="([^"]+)"/);
  const describedBy = html.match(/data-device-cycle="" [^>]*aria-describedby="([^"]+)"/)?.[1];
  // `hidden` keeps it out of the accessibility tree where the cycle button is not shown; aria-describedby still reads it.
  assert.ok(html.includes(`<span id="${describedBy}" hidden="">Τώρα: Tablet</span>`), "the description says the device now shown, and is hidden");
  const inspector = render(createElement(DeviceSwitch, { place: "inspector" }));
  assert.match(inspector, /data-device-switch="inspector" class="kit-segmented kit-segmented-icons"/);
  assert.match(inspector, /aria-pressed="true" aria-label="Υπολογιστής"/, "desktop outside a provider");
  assert.doesNotMatch(inspector, /kit-segmented-text/, "icons only in the inspector");
});

test("device-context: the preview's phone is the layout's mobile, both ways", () => {
  assert.equal(breakpointOfDevice("phone"), "mobile");
  assert.equal(breakpointOfDevice("tablet"), "tablet");
  assert.equal(breakpointOfDevice("desktop"), "desktop");
  assert.equal(deviceOfBreakpoint("mobile"), "phone");
  assert.equal(deviceOfBreakpoint("tablet"), "tablet");
  assert.equal(deviceOfBreakpoint("desktop"), "desktop");
});

test("DeviceBadge: «μόνο {device}» on the tablet and the phone, nothing on the desktop", () => {
  assert.equal(render(createElement(DeviceBadge, { device: "desktop" })), "");
  assert.match(render(createElement(DeviceBadge, { device: "phone" })), /<span class="kit-device-badge" data-device-badge="phone">μόνο Κινητό<\/span>/);
  assert.match(render(createElement(DeviceBadge, { device: "tablet" })), /μόνο Tablet/);
});

test("StatusPill: a coloured pill per tone", () => {
  assert.match(render(createElement(StatusPill, { tone: "ok", label: "Online" })), /<span class="kit-pill kit-pill-ok" data-tone="ok">[\s\S]*Online<\/span>/);
  for (const tone of ["ok", "build", "fail", "warn", "local"]) assert.ok(UI_KIT_STYLES.includes(`.kit-pill-${tone} {`), tone);
});

const TABS: InspectorTab[] = [
  { id: "content", label: "Περιεχόμενο" },
  { id: "look", label: "Εμφάνιση" },
  { id: "layout", label: "Διάταξη" },
];

test("InspectorFrame: the named aside the e2e finds, with a tab list whose chosen tab labels the panel", () => {
  const html = render(
    createElement(InspectorFrame, { title: "Κεντρική εικόνα", crumbs: ["Αρχική"], tabs: TABS, activeTab: "look", onTab: noop, onClose: noop }, createElement("p", null, "πεδία")),
  );
  assert.match(html, /<aside class="editor-inspector" data-editor-panel="inspector" aria-label="Ρυθμίσεις επιλογής">/);
  assert.match(html, /<p class="kit-inspector-crumbs">Αρχική<\/p><h2 class="kit-inspector-title" tabindex="-1">Κεντρική εικόνα<\/h2>/, "the heading takes focus by script");
  assert.match(html, /aria-label="Κλείσιμο"/);
  assert.match(html, /role="tablist"/);
  assert.match(html, /id="([^"]+-tab-look)" type="button" role="tab" aria-selected="true" aria-controls="([^"]+)" tabindex="0">Εμφάνιση<\/button>/);
  assert.match(html, /role="tab" aria-selected="false" aria-controls="[^"]+" tabindex="-1">Περιεχόμενο/);
  assert.match(html, /role="tabpanel" aria-labelledby="[^"]+-tab-look" data-inspector-tab="look"><p>πεδία<\/p>/);
  const single = render(createElement(InspectorFrame, { title: "Ρυθμίσεις σελίδας", tabs: TABS.slice(0, 1), activeTab: "content", onTab: noop, onClose: noop }, null));
  assert.doesNotMatch(single, /role="tablist"|role="tabpanel"/, "one tab: no tab row");
});

test("tabAfterKey: arrows wrap round, Home and End jump, other keys do nothing", () => {
  assert.equal(tabAfterKey(TABS, "content", "ArrowRight"), "look");
  assert.equal(tabAfterKey(TABS, "layout", "ArrowRight"), "content");
  assert.equal(tabAfterKey(TABS, "content", "ArrowLeft"), "layout");
  assert.equal(tabAfterKey(TABS, "look", "Home"), "content");
  assert.equal(tabAfterKey(TABS, "look", "End"), "layout");
  assert.equal(tabAfterKey(TABS, "look", "Enter"), null);
  assert.equal(tabAfterKey([], "look", "ArrowRight"), null);
});

test("the inspector is 380 px, 340 px under 1200 px and a 62 dvh bottom sheet under 900 px", () => {
  assert.ok(UI_KIT_STYLES.includes(`.editor-inspector { box-sizing: border-box; width: ${INSPECTOR_WIDTH}px;`));
  assert.ok(UI_KIT_STYLES.includes(`@media ${COMPACT_QUERY} {\n  .editor-inspector { width: ${INSPECTOR_WIDTH_COMPACT}px; }`));
  assert.match(UI_KIT_STYLES, /@media \(max-width: 899px\) \{\n {2}\.editor-inspector \{ position: fixed;[^}]*height: var\(--editor-sheet-h, 62dvh\);/);
});

test("ActivityTray: a polite, named live region; the steps show only while expanded", () => {
  const props = {
    title: "Δημοσίευση",
    tone: "build" as const,
    progress: 0.5,
    clock: "1:02",
    steps: [
      { label: "Έλεγχος", state: "done" as const },
      { label: "Ανέβασμα", state: "now" as const },
    ],
    expanded: false,
    onToggle: noop,
    onClose: noop,
  };
  const closed = render(createElement(ActivityTray, props));
  assert.match(closed, /<section class="kit-tray" data-activity-tray="" data-tone="build" aria-live="polite" aria-label="Δραστηριότητα">/);
  assert.match(closed, /<span class="kit-tray-clock" aria-hidden="true">1:02<\/span>/);
  // UXF2-B5-B (B5-29): the chevron shows the steps; «Λεπτομέρειες» is the tray's own button that opens a dialog.
  assert.match(closed, /aria-expanded="false" aria-label="Βήματα"/);
  assert.match(render(createElement(ActivityTray, { ...props, expanded: true })), /aria-expanded="true" aria-label="Απόκρυψη βημάτων"/);
  const names = [...closed.matchAll(/aria-label="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(names).size, names.length, "no two tray controls share a name");
  assert.match(closed, /aria-label="Κλείσιμο"/);
  // UXF2-B5-B (B5-14): a running box passes no `onClose`, so it has no ✕.
  assert.doesNotMatch(render(createElement(ActivityTray, { ...props, onClose: undefined })), /aria-label="Κλείσιμο"/);
  assert.match(closed, /<div class="kit-progress" data-tone="build" role="progressbar" aria-label="Δημοσίευση" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"/);
  assert.doesNotMatch(closed, /kit-steps/);
  // UXF-24 review L6: several boxes at once each carry their own name.
  assert.match(render(createElement(ActivityTray, { ...props, label: "Δραστηριότητα: Ιατρείο Α" })), /aria-label="Δραστηριότητα: Ιατρείο Α">/);
  const open = render(createElement(ActivityTray, { ...props, expanded: true, progress: null }));
  assert.match(open, /<li data-state="now" aria-current="step">/);
  assert.match(open, /Ανέβασμα<span class="kit-visually-hidden"> — σε εξέλιξη<\/span>/);
  assert.doesNotMatch(open, /progressbar/, "no bar when the share is unknown");
});

test("ThemeSwitch: one pressed-or-not button named «Σκούρο θέμα» (light on the server)", () => {
  const html = render(createElement(ThemeSwitch));
  assert.match(html, /<span class="kit-tip-anchor"><button type="button" class="kit-icon-button" aria-label="Σκούρο θέμα" aria-pressed="false" data-theme-switch="">/);
  assert.ok(html.includes('<span class="kit-tooltip" aria-hidden="true">Σκούρο θέμα</span>'), "its tooltip says what a press does; no native title beside it");
  assert.ok(!html.includes("title="));
});

test("Popover: nothing while closed; open, a named non-modal panel", () => {
  const anchorRef = { current: null };
  assert.equal(render(createElement(Popover, { anchorRef, open: false, onClose: noop, label: "Ενότητες" }, "x")), "");
  const html = render(createElement(Popover, { anchorRef, open: true, onClose: noop, label: "Ενότητες" }, "x"));
  assert.match(html, /<div role="dialog" aria-label="Ενότητες" class="kit-popover" data-popover=""/);
  assert.doesNotMatch(html, /aria-modal/);
});

test("Dialog placement side: a sheet with a head (title, subtitle, close), a body and a pinned footer", () => {
  const html = render(
    createElement(
      Dialog,
      { lightDismiss: false, open: true, title: "Ρυθμίσεις ιστότοπου", subtitle: "Όλα σε ένα μέρος", placement: "side", wide: true, description: "Κείμενο.", footer: createElement("button", null, "OK"), onClose: noop },
      createElement("p", null, "κάρτες"),
    ),
  );
  assert.match(html, /<dialog class="admin-dialog admin-dialog-wide admin-dialog-side" data-placement="side" aria-labelledby="[^"]+" aria-describedby="[^"]+">/);
  assert.match(html, /<div class="admin-dialog-head"><div class="admin-dialog-heading"><h2 id="[^"]+" class="admin-dialog-title">Ρυθμίσεις ιστότοπου<\/h2><p class="admin-dialog-subtitle">Όλα σε ένα μέρος<\/p><\/div><span class="kit-tip-anchor"><button type="button" class="admin-dialog-close" aria-label="Κλείσιμο"/);
  assert.match(html, /<div class="admin-dialog-body"><p id="[^"]+" class="admin-dialog-text">Κείμενο\.<\/p><p>κάρτες<\/p><\/div><div class="admin-dialog-footer"><button>OK<\/button><\/div><\/dialog>/);
});

test("Dialog: centred by default, as before, with the subtitle under the title and the footer last", () => {
  const html = render(createElement(Dialog, { lightDismiss: false, open: true, title: "Μετονομασία", subtitle: "Σελίδα", footer: createElement("button", null, "OK"), onClose: noop }));
  assert.match(html, /<dialog class="admin-dialog" aria-labelledby="[^"]+">/);
  assert.ok(html.includes('<div class="admin-dialog-head admin-dialog-head-centre"><div class="admin-dialog-heading"><h2 id='), html);
  assert.ok(html.includes('class="admin-dialog-title">Μετονομασία</h2><p class="admin-dialog-subtitle">Σελίδα</p></div><span class="kit-tip-anchor"><button type="button" class="admin-dialog-close" aria-label="Κλείσιμο">'), html);
  assert.ok(html.endsWith('<div class="admin-dialog-footer"><button>OK</button></div></dialog>'), html);
  assert.ok(!html.includes("data-placement"));
});

test("RS-UI-E05-a: the shared dialogs draw a quiet cancel first and the filled or red main button last; a delete stands apart", () => {
  const actionsOf = (element: ReactElement) => [...(render(element).split('<div class="admin-dialog-actions">')[1] ?? "").matchAll(/<button [^>]*class="([^"]*)"/g)].map((match) => match[1]);
  const quiet = "admin-dialog-button admin-dialog-quiet";
  const confirm = { open: true, title: "Τ", message: "Κ.", onConfirm: noop, onCancel: noop };
  assert.deepEqual(actionsOf(createElement(ConfirmDialog, confirm)), [quiet, "admin-dialog-button admin-dialog-primary"]);
  assert.deepEqual(actionsOf(createElement(ConfirmDialog, { ...confirm, destructive: true })), [quiet, "admin-dialog-button admin-dialog-danger"]);
  assert.deepEqual(actionsOf(createElement(PromptDialog, { open: true, title: "Τ", label: "Όνομα", onSubmit: noop, onCancel: noop })), [quiet, "admin-dialog-button admin-dialog-primary"]);
  assert.deepEqual(actionsOf(createElement(TypeToConfirmDialog, { open: true, title: "Τ", message: "Κ.", displayName: "Α", onConfirm: noop, onCancel: noop })), [quiet, "admin-dialog-button admin-dialog-danger"]);
  const styles = renderToStaticMarkup(createElement(Dialog, { lightDismiss: false, open: true, title: "Τ", onClose: noop }));
  assert.ok(styles.includes(".admin-dialog-actions .admin-dialog-danger { margin-inline-start: var(--rs-space-4); }"));
});

test("a side sheet scrolls in its body only: anything placed absolutely inside stays inside the body", () => {
  const styles = renderToStaticMarkup(createElement(Dialog, { lightDismiss: false, open: true, title: "Τ", placement: "side", onClose: noop }));
  assert.match(styles, /\.admin-dialog-body \{ position: relative; overflow: auto;/);
  assert.match(styles, /\.admin-dialog-side \{[^}]*overflow: hidden;/);
});

test("CommandPalette: a modal dialog whose search box is a combobox over grouped options", () => {
  const html = render(
    createElement(CommandPalette, {
      placeholder: "Τι θέλετε να αλλάξετε;",
      onClose: noop,
      commands: [
        // V3-3: an empty box lists the `start` commands only (a disabled one never starts, it is found by typing).
        { id: "publish", group: "actions", label: "Δημοσίευση", shortcut: "Ctrl+Shift+P", start: true, run: noop },
        { id: "identity", group: "settings", label: "Ταυτότητα", start: true, run: noop },
        { id: "undo", group: "actions", label: "Αναίρεση", start: true, run: noop },
      ],
    }),
  );
  assert.match(html, /<dialog class="admin-dialog kit-palette"/);
  assert.match(html, /class="admin-dialog-title">Αναζήτηση εντολών<\/h2>/);
  assert.match(html, /<input class="kit-palette-input field-size-full" type="search" role="combobox" aria-label="Αναζήτηση εντολών" aria-expanded="true" aria-controls="([^"]+)" aria-autocomplete="list" aria-activedescendant="[^"]+-option-0" placeholder="Τι θέλετε να αλλάξετε;"/);
  assert.match(html, /role="listbox" aria-label="Αναζήτηση εντολών"/);
  assert.match(html, /Ενέργειες<\/div><div id="[^"]+-option-0" role="option" aria-selected="true" class="kit-palette-option" data-command="publish"><span>Δημοσίευση<\/span><span class="kit-palette-kind" aria-hidden="true">Ενέργεια<\/span><span class="kit-palette-shortcut"><span class="kit-keycaps" aria-hidden="true"><kbd class="kit-keycap">Ctrl<\/kbd><kbd class="kit-keycap">Shift<\/kbd><kbd class="kit-keycap">P<\/kbd>/);
  assert.match(html, /id="[^"]+-option-1" role="option" aria-selected="false" class="kit-palette-option" data-command="undo"/, "grouped order: both actions first");
  assert.match(html, /Ρυθμίσεις<\/div><div id="[^"]+-option-2"[^>]*data-command="identity"/);
  // V3-3 review: a disabled row (shown once something is typed) is announced as disabled.
  const disabledRow = render(
    createElement(CommandOption, { command: { id: "redo", group: "actions", label: "Επανάληψη", disabled: true, run: noop }, id: "row-1", selected: false, query: "", onHover: noop, onRun: noop }),
  );
  assert.match(disabledRow, /<div id="row-1" role="option" aria-selected="false" aria-disabled="true" class="kit-palette-option" data-command="redo">/);
});

test("UXF-42 review: Ctrl K's sections heading is not the name of the «Ενότητες» action listed above it", () => {
  const html = render(
    createElement(CommandPalette, {
      placeholder: "Τι θέλετε να αλλάξετε;",
      onClose: noop,
      commands: [
        { id: "outline", group: "actions", label: OUTLINE_LABEL, start: true, run: noop },
        { id: "section:home:hero", group: "sections", label: "1. Κεντρική εικόνα", start: true, run: noop },
      ],
    }),
  );
  assert.match(html, /Ενότητες σελίδων<\/div><div id="[^"]+-option-\d+"[^>]*data-command="section:home:hero"/);
  assert.match(html, /Ενέργειες<\/div><div id="[^"]+-option-\d+"[^>]*data-command="outline"><span>Ενότητες<\/span>/);
  assert.notEqual(COMMAND_GROUP_LABELS.sections, OUTLINE_LABEL);
});

test("Popover: a press in the preview frame closes it, a blur to the window's other places does not (EDITOR2-07)", () => {
  // A press inside an iframe never reaches the page's pointerdown listener; the window blurs and the frame holds focus.
  assert.equal(focusIsInFrame({ tagName: "IFRAME" }), true);
  assert.equal(focusIsInFrame({ tagName: "BUTTON" }), false, "another tab or window: the focused control is unchanged");
  assert.equal(focusIsInFrame({ tagName: "BODY" }), false);
  assert.equal(focusIsInFrame(null), false);
});

test("Popover follows its anchor: placeUnder keeps 6 px under the anchor after the anchor moved (REGRESSION2-06)", () => {
  const popover = { offsetWidth: 200 } as HTMLElement;
  const anchorAt = (top: number, left: number) => ({ getBoundingClientRect: () => ({ top, bottom: top + 40, left }) }) as unknown as HTMLElement;
  const globals = globalThis as { window?: { innerWidth: number } };
  const saved = globals.window;
  globals.window = { innerWidth: 390 };
  try {
    assert.deepEqual(placeUnder(anchorAt(100, 20), popover), { top: 146, left: 20 });
    assert.deepEqual(placeUnder(anchorAt(40, 20), popover), { top: 86, left: 20 }, "the page scrolled 60 px: the popover moved with it");
    assert.deepEqual(placeUnder(anchorAt(100, 300), popover), { top: 146, left: 182 }, "kept inside the window");
  } finally {
    globals.window = saved;
  }
});

test("UXF2-B5-A review R5: the docked bar clears the tray's corner: the tray placed there, or the column that stacks several runs", () => {
  interface Box { name: string; parentElement: Box | null }
  const stack: Box = { name: "stack", parentElement: null };
  const tray: Box = { name: "tray", parentElement: stack };
  assert.equal(trayCorner(tray, "fixed").name, "tray", "one run: the tray stands in the corner itself");
  assert.equal(trayCorner(tray, "static").name, "stack", "several runs (folded or not on a phone): their column's height");
  assert.equal(trayCorner({ name: "alone", parentElement: null }, "static").name, "alone");
});

test("RS-UI-E07-a: a selected tab has a 2 px accent underline and a bolder label; hover tints without an underline; focus keeps its outline", () => {
  assert.match(UI_KIT_STYLES, /\.kit-tabs button \{ min-height[^\n]*border-bottom: 2px solid transparent;/);
  assert.ok(UI_KIT_STYLES.includes(`.kit-tabs button[aria-selected="true"] { border-bottom-color: ${P.accent}; color: ${P.ink}; font-weight: 600; }`));
  assert.ok(UI_KIT_STYLES.includes(`.kit-tabs button:hover:not([aria-selected="true"]) { background: ${P.surfaceAlt}; color: ${P.ink}; }`));
  assert.match(UI_KIT_STYLES, new RegExp(`\\.kit-tabs button[^)]*\\):focus-visible \\{ outline: 3px solid ${P.focus.replace(/[()]/g, "\\$&")}; outline-offset: 2px; \\}`));
});

test("RS-UI-E07-c: .kit-track draws a pill pair like the device switch: one joined track, a filled selected part, hover and focus unlike it", () => {
  assert.ok(UI_KIT_STYLES.includes(".kit-segmented, .kit-track { display: inline-flex; gap: 2px; padding: 2px;"));
  assert.ok(UI_KIT_STYLES.includes(".kit-segmented button, .kit-track button { display: inline-flex;"));
  assert.ok(UI_KIT_STYLES.includes(`.kit-segmented button:hover, .kit-track button:hover { background: ${P.surfaceAlt}; }`));
  assert.ok(UI_KIT_STYLES.includes(`.kit-segmented button[aria-pressed="true"], .kit-track button[aria-pressed="true"] { background: ${P.accent}; color: ${P.onAccent}; font-weight: 600; }`));
  assert.match(UI_KIT_STYLES, /\.kit-segmented button, \.kit-track button, \.kit-chips button[^)]*\):focus-visible/);
  assert.match(UI_KIT_STYLES, /@media \(forced-colors: active\) \{[^@]*\.kit-track button\[aria-pressed="true"\]/);
});

test("RS-UI-E07-c: inside a track the language pills lose their own edge, and the track's selected look beats theirs", () => {
  const pills = ".kit-track :is(.locale-tab, .ui-language-button)";
  assert.ok(UI_KIT_STYLES.includes(`${pills} { border-color: transparent; border-radius: var(--rs-radius-pill); background: transparent; }`));
  assert.ok(UI_KIT_STYLES.includes(`${pills}[aria-pressed="true"], ${pills}[aria-pressed="true"]:hover { border-color: transparent; background: ${P.accent}; color: ${P.onAccent}; font-weight: 600; }`));
});

test("RS-UI-E01-a: a success leaves after 6 s; each tone has its title", () => {
  assert.equal(TOAST_SUCCESS_MS, 6000);
  assert.deepEqual(TOAST_TITLES, { ok: "Έγινε", error: "Δεν έγινε", info: "Σε εξέλιξη" });
});

test("RS-UI-E01-b: toastPlace puts the toast at the area's lower right, above a docked layer over that corner", () => {
  const area = { left: 0, right: 1280, top: 0, bottom: 800 };
  assert.deepEqual(toastPlace(area, [], 1280, 800), { right: 12, bottom: 12, maxWidth: TOAST_MAX_WIDTH });
  assert.equal(TOAST_MAX_WIDTH, 500);
  assert.equal(toastPlace(area, [{ left: 900, right: 1270, top: 600, bottom: 790 }], 1280, 800).bottom, 212, "800 - 600 + 12");
  assert.equal(toastPlace(area, [{ left: 900, right: 1270, top: 0, bottom: 790 }], 1280, 800).bottom, 12, "a layer that starts at the area's top is beside it");
  // The preview of the editor ends before the window does (an inspector at the right): the toast keeps to the preview.
  const preview = { left: 0, right: 900, top: 100, bottom: 800 };
  assert.deepEqual(toastPlace(preview, [], 1280, 800), { right: 392, bottom: 12, maxWidth: 500 });
  // A narrow area: the toast takes its width less the margins.
  assert.equal(toastPlace({ left: 0, right: 400, top: 0, bottom: 800 }, [], 400, 800).maxWidth, 376);
});

test("RS-UI-E01-b: useToastPlace writes right, bottom and maxWidth of its element, and cleans up its listeners", () => {
  const source = readFileSync(resolve("src/app/admin/ui-kit/toast.tsx"), "utf8").replace(/\r\n/g, "\n");
  assert.ok(source.includes("export function useToastPlace(element: RefObject<HTMLElement | null>, areaOf: () => ScreenBox | null, active: boolean): void {"));
  for (const property of ["right", "bottom", "maxWidth"]) assert.ok(source.includes(`toast.style.${property} = `), property);
  assert.ok(source.includes('window.removeEventListener("resize", place);') && source.includes("observer.disconnect();"));
  assert.ok(!source.includes("requestAnimationFrame"), "no loop");
});

test("RS-UI-E01-a: the toast is 360–500 px wide inside the window, and moves only where motion is allowed", () => {
  assert.match(UI_KIT_STYLES, /\.kit-toast \{[^}]*min-width: min\(360px, calc\(100vw - 32px\)\); max-width: min\(500px, calc\(100vw - 32px\)\);/);
  assert.ok(UI_KIT_STYLES.includes(`border-left: 4px solid ${P.accent}`));
  assert.ok(UI_KIT_STYLES.includes(`.kit-toast[data-tone="error"] { border-left-color: ${P.danger}; }`));
  const reduced = UI_KIT_STYLES.slice(UI_KIT_STYLES.indexOf("@media (prefers-reduced-motion: reduce) {\n  .kit-toast"));
  assert.ok(reduced.startsWith("@media (prefers-reduced-motion: reduce) {\n  .kit-toast { transition: none; animation: none; }\n}"));
  assert.match(UI_KIT_STYLES, /\.kit-toast-action, \.kit-toast-close\):focus-visible/);
});

test("RS-UI-E03-a: Tooltip wraps the button and draws its name, and its shortcut as key caps, in an aria-hidden bubble", () => {
  const button = createElement("button", { "aria-label": "Αναίρεση" });
  const withKeys = render(createElement(Tooltip, { label: "Αναίρεση", shortcut: "Ctrl+Z" } as TooltipProps, button));
  assert.equal(
    withKeys,
    '<span class="kit-tip-anchor"><button aria-label="Αναίρεση"></button><span class="kit-tooltip" aria-hidden="true">Αναίρεση<span class="kit-keycaps" aria-hidden="true"><kbd class="kit-keycap">Ctrl</kbd><kbd class="kit-keycap">Z</kbd></span></span></span>',
  );
  const plain = render(createElement(Tooltip, { label: "Κλείσιμο" } as TooltipProps, createElement("button", { "aria-label": "Κλείσιμο" })));
  assert.equal(plain, '<span class="kit-tip-anchor"><button aria-label="Κλείσιμο"></button><span class="kit-tooltip" aria-hidden="true">Κλείσιμο</span></span>');
});

test("RS-UI-E03-a: the tooltip is dark and one line; hover shows it after 500 ms, keyboard focus at once, Esc hides it", () => {
  assert.equal(TOOLTIP_DELAY_MS, 500);
  assert.match(UI_KIT_STYLES, new RegExp(`\\.kit-tooltip \\{[^}]*background: ${P.ink.replace(/[()]/g, "\\$&")}; color: ${P.surface.replace(/[()]/g, "\\$&")};[^}]*white-space: nowrap; pointer-events: none; visibility: hidden; \\}`));
  assert.ok(UI_KIT_STYLES.includes("@media (hover: hover) {\n  .kit-tip-anchor:hover .kit-tooltip { visibility: visible; transition: visibility 0s linear 500ms; }\n}"));
  assert.ok(UI_KIT_STYLES.includes(".kit-tip-anchor:has(:focus-visible) .kit-tooltip { visibility: visible; }"), "focus shows it with no delay");
  assert.ok(UI_KIT_STYLES.indexOf('.kit-tip-anchor[data-tip-hidden] .kit-tooltip, .kit-tip-anchor:has([aria-expanded="true"]) .kit-tooltip { visibility: hidden; }') > UI_KIT_STYLES.indexOf(".kit-tip-anchor:hover .kit-tooltip"), "Esc, and an open menu, beat the hover rule");
  assert.match(UI_KIT_STYLES, /@media \(forced-colors: active\) \{[^@]*\.kit-tooltip \{ border: 1px solid CanvasText; \}/);
});

test("RS-UI-E03: a hidden tooltip has no size, so a long label widens neither a phone's page nor a dialog; a shown one at an end opens inward", () => {
  const sizeless = UI_KIT_STYLES.indexOf(".kit-tooltip { transform-origin: 0 0; scale: 0; }");
  const byFocus = UI_KIT_STYLES.indexOf(".kit-tip-anchor:has(:focus-visible) .kit-tooltip { scale: 1; }");
  const byHover = UI_KIT_STYLES.indexOf("@media (hover: hover) {\n  .kit-tip-anchor:hover .kit-tooltip { scale: 1; }\n}");
  const dismissed = UI_KIT_STYLES.indexOf('.kit-tip-anchor[data-tip-hidden] .kit-tooltip, .kit-tip-anchor:has([aria-expanded="true"]) .kit-tooltip { scale: 0; }');
  assert.ok(sizeless >= 0 && byFocus > sizeless && byHover > sizeless, "no size at rest, its size when shown");
  assert.ok(dismissed > byFocus && dismissed > byHover, "Esc, and an open menu, take the size away again");
  assert.ok(UI_KIT_STYLES.includes(".admin-dialog-close + .kit-tooltip, .cp-row-menu + .kit-tooltip { inset-inline-start: auto; inset-inline-end: 0; }"));
});

test("RS-UI-E03-a: the anchor carries the Esc handlers of useTipDismiss: not hidden at first, Esc and blur handled", () => {
  let handlers: ReturnType<typeof useTipDismiss> | undefined;
  const Probe = () => {
    handlers = useTipDismiss();
    return null;
  };
  renderToStaticMarkup(createElement(Probe));
  assert.equal(handlers?.["data-tip-hidden"], undefined, "a tooltip starts shown-able");
  assert.equal(typeof handlers?.onKeyDown, "function");
  assert.equal(typeof handlers?.onBlur, "function");
  assert.ok(!render(createElement(Tooltip, { label: "Κλείσιμο" } as TooltipProps, createElement("button"))).includes("data-tip-hidden"));
  const source = readFileSync(resolve("src/app/admin/ui-kit/tooltip.tsx"), "utf8");
  assert.ok(source.includes('<span className="kit-tip-anchor" {...useTipDismiss()}>'), "the anchor takes Esc and blur");
  assert.ok(!source.includes("stopPropagation"), "a dialog's Esc still works");
});

test("RS-UI-E02-b: KeyCaps draws one key cap per key, alternatives apart, nothing for an empty shortcut", () => {
  const html = render(createElement(KeyCaps, { shortcut: "Ctrl+Shift+Z, Ctrl+Y" }));
  assert.equal(
    html,
    '<span class="kit-keycaps" aria-hidden="true"><kbd class="kit-keycap">Ctrl</kbd><kbd class="kit-keycap">Shift</kbd><kbd class="kit-keycap">Z</kbd><span class="kit-keycaps-or">/</span><kbd class="kit-keycap">Ctrl</kbd><kbd class="kit-keycap">Y</kbd></span>',
  );
  assert.equal(render(createElement(KeyCaps, { shortcut: "" })), "");
  assert.match(render(createElement(KeyCaps, { shortcut: "⌘K", className: "kit-keycaps-menu" })), /^<span class="kit-keycaps kit-keycaps-menu" aria-hidden="true"><kbd class="kit-keycap">⌘<\/kbd><kbd class="kit-keycap">K<\/kbd><\/span>$/);
});

test("RS-UI-E02-b: the key-cap look: 4 px apart, 18 px high, a 1 px border and a 4 px radius; the menu variant is muted and right-aligned", () => {
  assert.ok(UI_KIT_STYLES.includes(".kit-keycaps { display: inline-flex; align-items: center; gap: 4px;"));
  assert.match(UI_KIT_STYLES, /\.kit-keycap \{[^}]*min-height: 18px;[^}]*border: 1px solid [^;]+;[^}]*border-radius: 4px;/);
  assert.ok(UI_KIT_STYLES.includes(`border: 1px solid ${P.border}; border-radius: 4px;`));
  assert.ok(UI_KIT_STYLES.includes(`.kit-keycaps-menu { margin-left: auto; padding-left: 1rem; color: ${P.muted}; }`));
  assert.match(UI_KIT_STYLES, /@media \(forced-colors: active\) \{\s*\.kit-keycap \{ border-color: CanvasText; \}/);
});

test("RS-UI-E09-e: every dialog error line starts with a circle-alert icon drawn by the style, in the text colour", () => {
  const dialogStyles = renderToStaticMarkup(createElement(Dialog, { lightDismiss: false, open: true, title: "Τ", onClose: noop }));
  assert.match(dialogStyles, /\.admin-dialog-error \{ display: flex; gap: 6px; /);
  const icon = /\.admin-dialog-error::before \{ content: ""; flex: none; width: 1em; height: 1em; [^}]*background: currentColor; -webkit-mask: url\("data:image\/svg\+xml,([^"]+)"\) center \/ contain no-repeat; mask: url\("data:image\/svg\+xml,\1"\) center \/ contain no-repeat; \}/.exec(dialogStyles);
  assert.ok(icon, "the ::before rule with the mask");
  const svg = decodeURIComponent(icon[1]);
  assert.ok(svg.includes('viewBox=\'0 0 24 24\'') && svg.includes("<circle cx='12' cy='12' r='10'/>") && svg.includes("y1='8' y2='12'") && svg.includes("x2='12.01' y1='16' y2='16'"), svg);
});

test("RS-UI-E09-c: CopyValueButton is a named icon button with a hidden, empty status line beside it", () => {
  const html = render(createElement(CopyValueButton, { value: "dr-a", name: "Όνομα φακέλου" }));
  assert.match(html, /^<button type="button" class="kit-icon-button kit-copy-button" aria-label="Αντιγραφή: Όνομα φακέλου" title="Αντιγραφή: Όνομα φακέλου">/);
  assert.match(html, /<svg [^>]*lucide-copy[^>]*aria-hidden="true"/);
  assert.ok(html.endsWith('<span class="kit-visually-hidden" role="status"></span>'), html);
  assert.ok(UI_KIT_STYLES.includes(".kit-copy-row { display: flex; gap: 6px; align-items: center; }"));
  assert.ok(UI_KIT_STYLES.includes(".kit-copy-row > input { flex: 1; min-width: 0; }"));
});

test("RS-UI-E09-c: the copy words are written once, in ui-kit/labels.ts, and the technician fold uses them", () => {
  assert.deepEqual([COPY_LABEL, COPIED_LABEL, COPIED_MS], ["Αντιγραφή", "Αντιγράφηκε", 2000]);
  const fold = readFileSync(resolve("src/app/admin/ui-kit/technician-fold.tsx"), "utf8");
  assert.ok(fold.includes('import { COPIED_LABEL, COPIED_MS, COPY_LABEL } from "./labels";'));
  assert.doesNotMatch(fold, /const COPY(?:ED)?_(?:LABEL|MS) =/);
});

test("RS-UI-E06-a: WorkingIcon shows the spinner in place of the icon while working, the icon otherwise; Spinner alone is one svg", () => {
  const icon = createElement("span", { id: "i" });
  const working = render(createElement(WorkingIcon, { working: true, icon }));
  assert.match(working, /^<svg [^>]*class="[^"]*kit-spinner[^"]*"/);
  assert.match(working, /aria-hidden="true"/);
  assert.doesNotMatch(working, /id="i"/);
  assert.equal(render(createElement(WorkingIcon, { working: false, icon })), '<span id="i"></span>');
  assert.equal(render(createElement(WorkingIcon, { working: false })), "");
  const alone = render(createElement(Spinner));
  assert.match(alone, /^<svg [^>]*kit-spinner[^>]*>.*<\/svg>$/);
});

test("RS-UI-E06-a: the spinner turns, and stands still for a reader who asks for less motion", () => {
  assert.ok(UI_KIT_STYLES.includes("@keyframes kit-spin { to { transform: rotate(360deg); } }"));
  assert.ok(UI_KIT_STYLES.includes(".kit-spinner { flex: none; animation: kit-spin 0.9s linear infinite; }"));
  assert.ok(UI_KIT_STYLES.includes("@media (prefers-reduced-motion: reduce) {\n  .kit-spinner { animation: none; }\n}"));
});

test("RS-UI-E06-a: every surface has the borderless quiet weight, and a working button is not dimmed", () => {
  const dialogStyles = renderToStaticMarkup(createElement(Dialog, { lightDismiss: false, open: true, title: "Τ", onClose: noop }));
  const busy = '[aria-busy="true"] { cursor: progress; opacity: 1; }';
  assert.ok(dialogStyles.includes(".admin-dialog-quiet { border-color: transparent; background: transparent; }"));
  assert.match(dialogStyles, /\.admin-dialog-quiet:hover[^{]*\{ border-color: transparent; background: [^;]+; \}/);
  assert.ok(dialogStyles.includes(`.admin-dialog-button${busy}`));
  assert.ok(ADMIN_STYLES.includes(`:is(.button-primary, .button-secondary, .button-ghost, .button-quiet)${busy}`));
  // Placed after the dimming rules, so the working button keeps full opacity.
  assert.ok(ADMIN_STYLES.indexOf(`)${busy}`) > ADMIN_STYLES.indexOf(".button-quiet:disabled"));
});

test("RS-AUD-11-x-j: the command search's focus ring sits inside the field on all four sides (AUD-11-g-002)", () => {
  assert.ok(UI_KIT_STYLES.includes(".admin-dialog.kit-palette .kit-palette-input:focus-visible { outline: 3px solid"));
  assert.match(UI_KIT_STYLES, /\.admin-dialog\.kit-palette \.kit-palette-input:focus-visible \{[^}]*outline-offset: -3px;/);
});

test("RS-UI-E18-a: Banner is an alert with an icon, a title, its sentences and one action; its tone colours the edge and the icon, not the text", () => {
  const full = render(createElement(Banner, { title: "Δεν έγινε: Δημοσίευση", action: createElement("button", null, "Χ") }, "Λείπει το κλειδί."));
  assert.match(full, /<div class="kit-banner" data-tone="error" role="alert"><svg [^>]*aria-hidden="true"/);
  assert.ok(full.endsWith('<p class="kit-banner-title">Δεν έγινε: Δημοσίευση</p><div class="kit-banner-text">Λείπει το κλειδί.</div><div class="kit-banner-action"><button>Χ</button></div></div>'), full);
  const bare = render(createElement(Banner, { title: "Τ", tone: "warn" }));
  assert.match(bare, /data-tone="warn"/);
  assert.doesNotMatch(bare, /kit-banner-text|kit-banner-action/);
  assert.match(UI_KIT_STYLES, /.kit-banner { display: grid; [^}]*border-left-width: 4px; /);
  assert.ok(UI_KIT_STYLES.includes(`.kit-banner[data-tone="error"] { border-color: ${P.danger}; background: ${P.dangerBg}; }`));
  assert.ok(UI_KIT_STYLES.includes(`.kit-banner[data-tone="warn"] { border-color: ${P.warnInk}; background: ${P.warnBg}; }`));
  assert.ok(UI_KIT_STYLES.includes(`border-radius: var(--rs-radius-md); color: ${P.ink}; }`));
});

test("RS-UI-E04-a: EmptyState is a centred title, sentence and at most one action; its icon is hidden from a screen reader", () => {
  const texts = { title: "Έτοιμοι για τον πρώτο πελάτη", text: "Δεν υπάρχει ακόμη καμία καρτέλα πελάτη." };
  const full = render(createElement(EmptyState, { ...texts, action: createElement("button", null, "x") }));
  assert.equal(full, '<div class="kit-empty"><p class="kit-empty-title">Έτοιμοι για τον πρώτο πελάτη</p><p class="kit-empty-text">Δεν υπάρχει ακόμη καμία καρτέλα πελάτη.</p><div class="kit-empty-action"><button>x</button></div></div>');
  assert.ok(!render(createElement(EmptyState, texts)).includes("kit-empty-action"));
  assert.ok(render(createElement(EmptyState, { ...texts, icon: Search })).startsWith('<div class="kit-empty"><span class="kit-empty-icon" aria-hidden="true"><svg '));
  const rule = /^\.kit-empty \{.*$/m.exec(UI_KIT_STYLES)?.[0] ?? "";
  assert.ok(rule.includes("max-width: 36rem;") && rule.includes("text-align: center;") && !rule.includes("background"), rule);
  assert.ok(UI_KIT_STYLES.includes(`.kit-empty-icon { color: ${P.muted}; }`));
});

test("RS-UI-E12-a: PlaceholderBlocks draws its count of hidden blocks, shown after a second, pulsing only where motion is welcome", () => {
  const block = (tag: string) => `<${tag} class="kit-placeholder" data-shape="row" aria-hidden="true"><span class="kit-placeholder-bar"></span><span class="kit-placeholder-bar"></span></${tag}>`;
  assert.equal(render(createElement(PlaceholderBlocks, { count: 3, shape: "row" })), block("div").repeat(3));
  assert.equal(render(createElement(PlaceholderBlocks, { count: 2, shape: "row", item: "li" })), block("li").repeat(2));
  assert.ok(UI_KIT_STYLES.includes("visibility: hidden; animation: kit-placeholder-show 0s linear 1s forwards;"));
  assert.ok(UI_KIT_STYLES.includes("@keyframes kit-placeholder-show { to { visibility: visible; } }"));
  assert.match(UI_KIT_STYLES, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.kit-placeholder-bar \{ animation: kit-placeholder-pulse 1\.6s ease-in-out 1s infinite; \}/);
  assert.equal(UI_KIT_STYLES.split("animation: kit-placeholder-pulse").length - 1, 1, "the pulse is named once, inside that block");
});

test("RS-UI-E13-a: ProgressBar is one 6 px bar in its tone's colour, its share kept inside 0-100", () => {
  const bar = (value: number) => render(createElement(ProgressBar, { value, tone: "build", label: "Δημοσίευση" }));
  assert.equal(bar(0.5), '<div class="kit-progress" data-tone="build" role="progressbar" aria-label="Δημοσίευση" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span style="width:50%"></span></div>');
  assert.ok(bar(1.7).includes('aria-valuenow="100"') && bar(-1).includes('aria-valuenow="0"'));
  for (const [tone, colour] of [["ok", P.ok], ["fail", P.danger], ["warn", P.warnInk]]) {
    assert.ok(UI_KIT_STYLES.includes(`.kit-progress[data-tone="${tone}"] > span { background: ${colour}; }`), tone);
  }
  assert.ok(UI_KIT_STYLES.includes(".kit-progress { height: 6px;"));
});

test("RS-UI-E11-b: a command row marks the typed letters, shows its kind as a chip, and the selected row has an accent bar", () => {
  const row = (group: "actions" | "settings" | "pages" | "sections" | "sites", query: string) =>
    render(createElement(CommandOption, { command: { id: "p", group, label: "Δημοσίευση", run: noop }, id: "o", selected: true, query, onHover: noop, onRun: noop }));
  assert.ok(row("actions", "δημο").includes('<mark class="kit-palette-mark">Δημο</mark>σίευση'), row("actions", "δημο"));
  assert.ok(!row("actions", "").includes("<mark"));
  // With a hint the label and the hint stand in a column: the label is one box there, so a bold match stays in its line.
  const hinted = render(createElement(CommandOption, { command: { id: "p", group: "actions", label: "Από αρχείο…", hint: "Ένα αρχείο.", run: noop }, id: "o", selected: true, query: "αρχείο", onHover: noop, onRun: noop }));
  assert.ok(hinted.includes('<span class="kit-palette-text"><span>Από <mark class="kit-palette-mark">αρχείο</mark>…</span><span id="o-hint" class="kit-palette-hint"'), hinted);
  for (const [group, kind] of [["actions", "Ενέργεια"], ["settings", "Ρύθμιση"], ["pages", "Σελίδα"], ["sections", "Ενότητα"], ["sites", "Ιστότοπος"]] as const) {
    assert.ok(row(group, "").includes(`<span class="kit-palette-kind" aria-hidden="true">${kind}</span>`), kind);
  }
  assert.ok(UI_KIT_STYLES.includes(`.kit-palette-option[aria-selected="true"] { background: ${P.accentBg}; color: ${P.accentInk}; box-shadow: inset 3px 0 0 ${P.accent}; }`));
  assert.ok(UI_KIT_STYLES.includes(".kit-palette-mark { background: transparent; color: inherit; font-weight: 700; text-decoration: none; }"));
});

test("RS-UI-E11-c: the command search ends with its keys as key caps, hidden under 600 px", () => {
  const html = render(createElement(CommandPalette, { commands: [], placeholder: "Τ", onClose: noop }));
  const footer = html.slice(html.indexOf('<div class="kit-palette-footer" aria-hidden="true">'));
  assert.ok(footer.startsWith('<div class="kit-palette-footer" aria-hidden="true">') && footer.endsWith("<span>Κλείσιμο</span></div></dialog>"), footer);
  assert.equal(footer.split('class="kit-keycaps"').length - 1, 3);
  assert.deepEqual([...footer.replace(/<span class="kit-keycaps"[^>]*>/g, "").matchAll(/<span>([^<]+)</g)].map((match) => match[1]), ["Επιλογή", "Εκτέλεση", "Κλείσιμο"]);
  assert.ok(footer.includes(">Enter<") && footer.includes(">Esc<"));
  assert.match(UI_KIT_STYLES, /@media \(max-width: 599px\) \{\s*\.kit-palette-shortcut \{ display: none; \}\s*\.kit-palette-footer \{ display: none; \}/);
});

test("RS-UI-E11-d: a typed search that finds nothing shows two lines in the list; a blank box shows none", () => {
  assert.equal(render(createElement(EmptyHint, { query: " ζζζ " })), '<div class="kit-palette-empty"><p>Καμία εντολή για «ζζζ».</p><p>Δοκιμάστε μια άλλη λέξη ή το όνομα μιας σελίδας.</p></div>');
  assert.ok(!render(createElement(CommandPalette, { commands: [], placeholder: "Τ", onClose: noop })).includes("kit-palette-empty"));
  const source = readFileSync("src/app/admin/ui-kit/command-palette.tsx", "utf8");
  assert.ok(source.includes('{query.trim() !== "" && ordered.length === 0 ? <EmptyHint query={query} /> : null}'), "drawn only for a typed search with no row");
});

test("RS-UI-E16-a: a StatusPill can start with a dot in its tone's colour", () => {
  assert.equal(render(createElement(StatusPill, { tone: "ok", label: "Δημοσιευμένος", dot: true })), '<span class="kit-pill kit-pill-ok" data-tone="ok"><span class="kit-pill-dot" aria-hidden="true"></span>Δημοσιευμένος</span>');
  assert.equal(render(createElement(StatusPill, { tone: "ok", label: "Δημοσιευμένος" })), '<span class="kit-pill kit-pill-ok" data-tone="ok">Δημοσιευμένος</span>');
  assert.ok(UI_KIT_STYLES.includes(".kit-pill-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }"));
});
