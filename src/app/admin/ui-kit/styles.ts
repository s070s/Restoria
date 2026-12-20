import { BOTTOM_SHEET_HEIGHT, COMPACT_QUERY, INSPECTOR_WIDTH, INSPECTOR_WIDTH_COMPACT, NARROW_QUERY, Z_LAYERS } from "@/lib/admin-layout";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";

/**
 * The stylesheet of the editor's building blocks (`ui-kit/*`, plan 62 Phase 5, option B): segmented switches,
 * chips, status pills, the device switch and badge, the theme switch, the popover, the inspector frame, the activity
 * tray and the command search. Colours are the `--rs-*` tokens (`ADMIN_COLORS`), so both themes come free.
 *
 * Mounted once per page as `<style href="restoria-admin-kit" precedence="default">` (the editor's shell and the
 * dashboard's pages); each kit component also renders the same tag, which React keeps as one copy.
 */

/** The `<style>` tag's `href`: one copy per page whoever renders it. */
export const UI_KIT_STYLE_HREF = "restoria-admin-kit";

/** How long a hover waits before a tooltip appears (a keyboard focus shows it at once). */
export const TOOLTIP_DELAY_MS = 500;

/** The phone width (`PHONE_QUERY` in `editor-context.ts`): sheets and the tray take the whole width below it. */
const PHONE_QUERY_CSS = "(max-width: 767px)";

export const UI_KIT_STYLES = `
.kit-visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
.kit-icon-button { display: inline-grid; place-items: center; flex: none; width: var(--rs-control-h); height: var(--rs-control-h); padding: 0; border: 1px solid transparent; border-radius: var(--rs-radius-pill); background: transparent; color: ${P.ink}; font: inherit; cursor: pointer; }
.kit-icon-button:hover { background: ${P.surfaceAlt}; }
/* A read-only value with its copy button beside it. */
.kit-copy-row { display: flex; gap: 6px; align-items: center; }
.kit-copy-row > input { flex: 1; min-width: 0; }
.kit-icon-button[aria-pressed="true"] { background: ${P.accentBg}; color: ${P.accentInk}; }
:is(.kit-icon-button, .kit-segmented button, .kit-track button, .kit-chips button, .kit-tabs button, .kit-palette-option, .kit-tray button, .kit-toast-action, .kit-toast-close):focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }

/* A pill pair drawn as one joined track with a filled selected part: the device switch (.kit-segmented) and the ΕΛ/EN pairs (.kit-track). */
.kit-segmented, .kit-track { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid ${P.control}; border-radius: var(--rs-radius-pill); background: ${P.surface}; }
.kit-segmented button, .kit-track button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 5px 12px; border: 0; border-radius: var(--rs-radius-pill); background: transparent; color: ${P.ink}; font: inherit; white-space: nowrap; cursor: pointer; }
.kit-segmented button:hover, .kit-track button:hover { background: ${P.surfaceAlt}; }
.kit-segmented button[aria-pressed="true"], .kit-track button[aria-pressed="true"] { background: ${P.accent}; color: ${P.onAccent}; font-weight: 600; }
/* The language pills have their own bordered look (.locale-tab, .ui-language-button): inside a track the track draws the edge, and the extra class beats their pressed and hover looks. */
.kit-track :is(.locale-tab, .ui-language-button) { border-color: transparent; border-radius: var(--rs-radius-pill); background: transparent; }
.kit-track :is(.locale-tab, .ui-language-button):hover { background: ${P.surfaceAlt}; }
.kit-track :is(.locale-tab, .ui-language-button)[aria-pressed="true"], .kit-track :is(.locale-tab, .ui-language-button)[aria-pressed="true"]:hover { border-color: transparent; background: ${P.accent}; color: ${P.onAccent}; font-weight: 600; }
.kit-segmented-icons button { padding: 5px 9px; }
@media ${COMPACT_QUERY} {
  .kit-segmented-compact .kit-segmented-text { display: none; }
  .kit-segmented-compact button { padding: 5px 9px; }
}

.kit-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.kit-chips button { min-height: 32px; padding: 5px 12px; border: 1px solid ${P.control}; border-radius: var(--rs-radius-pill); background: ${P.surface}; color: ${P.ink}; font: inherit; cursor: pointer; }
.kit-chips button:hover { background: ${P.surfaceAlt}; }
.kit-chips button[aria-pressed="true"] { border-color: ${P.accent}; background: ${P.accentBg}; color: ${P.accentInk}; font-weight: 600; }

.kit-pill { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: var(--rs-radius-pill); font-size: var(--rs-text-sm); font-weight: 600; white-space: nowrap; }
.kit-pill-ok { background: ${P.okBg}; color: ${P.ok}; }
.kit-pill-build { background: ${P.accentBg}; color: ${P.accentInk}; }
.kit-pill-fail { background: ${P.dangerBg}; color: ${P.danger}; }
.kit-pill-warn { background: ${P.warnBg}; color: ${P.warnInk}; }
.kit-pill-local { background: ${P.surfaceAlt}; color: ${P.muted}; }
.kit-pill-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }

/* The blocks of a loading list or card grid (RS-UI-E12): shown only after a second. */
.kit-placeholder { box-sizing: border-box; display: grid; align-content: center; gap: 8px; visibility: hidden; animation: kit-placeholder-show 0s linear 1s forwards; list-style: none; }
.kit-placeholder[data-shape="row"] { min-height: 64px; padding: var(--rs-space-3) var(--rs-space-4); border-top: 1px solid ${P.hairline}; }
.kit-placeholder[data-shape="row"]:first-child { border-top: 0; }
.kit-placeholder[data-shape="card"] { min-height: 120px; padding: 12px; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-md); align-content: end; }
.kit-placeholder-bar { display: block; height: 12px; width: 40%; border-radius: 6px; background: ${P.surfaceAlt}; }
.kit-placeholder-bar + .kit-placeholder-bar { width: 70%; }
@keyframes kit-placeholder-show { to { visibility: visible; } }
@media (prefers-reduced-motion: no-preference) {
  .kit-placeholder-bar { animation: kit-placeholder-pulse 1.6s ease-in-out 1s infinite; }
  @keyframes kit-placeholder-pulse { 50% { opacity: 0.55; } }
}

/* An empty list's block (RS-UI-E04). */
.kit-empty { box-sizing: border-box; display: grid; justify-items: center; gap: var(--rs-space-2); max-width: 36rem; margin: 0 auto; padding: var(--rs-space-5) var(--rs-space-4); text-align: center; color: ${P.ink}; }
.kit-empty-icon { color: ${P.muted}; }
.kit-empty-title { margin: 0; font-size: var(--rs-text-base); font-weight: 700; }
.kit-empty-text { margin: 0; color: ${P.muted}; }
.kit-empty-action { display: flex; justify-content: center; margin-top: var(--rs-space-2); }

/* A problem banner (RS-UI-E18): the tone colours its edge, ground and icon; the text stays in the ink colour. */
.kit-banner { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 10px; align-items: start; margin: 0 0 0.75rem; padding: 10px 12px; border: 1px solid ${P.border}; border-left-width: 4px; border-radius: var(--rs-radius-md); color: ${P.ink}; }
.kit-banner[data-tone="error"] { border-color: ${P.danger}; background: ${P.dangerBg}; }
.kit-banner[data-tone="warn"] { border-color: ${P.warnInk}; background: ${P.warnBg}; }
.kit-banner-icon { grid-row: span 2; margin-top: 1px; }
.kit-banner[data-tone="error"] .kit-banner-icon { color: ${P.danger}; }
.kit-banner[data-tone="warn"] .kit-banner-icon { color: ${P.warnInk}; }
.kit-banner-title { margin: 0; font-weight: 700; }
.kit-banner-text { font-size: var(--rs-text-md); overflow-wrap: anywhere; }
.kit-banner-text p { margin: 0; }
.kit-banner-action { grid-column: 2; margin-top: 6px; }
/* An action that draws nothing (a button shown only for some messages) leaves no gap. */
.kit-banner-action:empty { display: none; }

.kit-device-badge { display: inline-block; margin-inline-start: 6px; padding: 1px 8px; border-radius: var(--rs-radius-pill); background: ${P.accentBg}; color: ${P.accentInk}; font-size: var(--rs-text-xs); font-weight: 700; line-height: 1.5; vertical-align: middle; }

.kit-popover { position: fixed; z-index: ${Z_LAYERS.popover}; box-sizing: border-box; width: max-content; min-width: 240px; max-width: min(420px, calc(100vw - 16px)); max-height: min(70dvh, 640px); overflow: auto; padding: 8px; border: 1px solid ${P.border}; border-radius: var(--rs-radius-lg); background: ${P.surface}; color: ${P.ink}; box-shadow: var(--rs-shadow-2); }

.editor-inspector { box-sizing: border-box; width: ${INSPECTOR_WIDTH}px; min-width: 0; min-height: 0; display: grid; grid-template-rows: auto auto minmax(0, 1fr); border-left: 1px solid ${P.hairline}; background: ${P.surface}; color: ${P.ink}; }
.kit-inspector-head { display: flex; gap: 8px; align-items: flex-start; padding: var(--rs-space-2) var(--rs-space-3) 0; }
.kit-inspector-heading { flex: 1; min-width: 0; }
/* The save status chip of both sheets' heads (the settings sheet and the inspector, UXF-14). */
.settings-save-chip { flex: none; align-self: center; margin: 0; padding: 2px var(--rs-space-3); font-size: 0.8rem; white-space: nowrap; color: ${P.muted}; }
.settings-save-chip[data-save-state="error"] { color: ${P.danger}; font-weight: 600; }
/* A failed save on a phone: a thin strip over the inspector's bottom sheet, so the failure is seen with the preview behind it. */
.kit-save-strip { display: none; }
.kit-inspector-crumbs { margin: 0; font-size: var(--rs-text-sm); color: ${P.muted}; overflow-wrap: anywhere; }
.kit-inspector-title { margin: 2px 0 0; font-size: 1.0625rem; line-height: 1.3; overflow-wrap: anywhere; }
.kit-inspector-title:focus { outline: none; }
.kit-inspector-title:focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }
/* The tabs scroll sideways rather than wrap when a long (English) label meets a narrow inspector. */
.kit-tabs { display: flex; gap: var(--rs-space-1); padding: 0 var(--rs-space-3); overflow-x: auto; scrollbar-width: thin; border-bottom: 1px solid ${P.hairline}; }
.kit-tabs button { flex: none; }
.kit-tabs button { min-height: var(--rs-control-h); padding: 8px 10px; border: 0; border-bottom: 2px solid transparent; background: transparent; color: ${P.muted}; font: inherit; cursor: pointer; }
/* Hover is a tint, never the underline: only the selected tab has one. */
.kit-tabs button:hover:not([aria-selected="true"]) { background: ${P.surfaceAlt}; color: ${P.ink}; }
.kit-tabs button[aria-selected="true"] { border-bottom-color: ${P.accent}; color: ${P.ink}; font-weight: 600; }
.kit-inspector-body { min-height: 0; overflow: auto; padding: var(--rs-space-3); }
/* The phone's once-only «why a tap on text does not edit it» line, first in the sheet's body (V3-10). */
.kit-inspector-note { margin: 0 0 var(--rs-space-3); padding: var(--rs-space-2) var(--rs-space-3); border-radius: var(--rs-radius-md); background: ${P.surfaceAlt}; color: ${P.ink}; font-size: var(--rs-text-sm); }
.kit-sheet-handle, .kit-sheet-expand, .kit-tip-anchor:has(> .kit-sheet-expand) { display: none; }
@media ${COMPACT_QUERY} {
  .editor-inspector { width: ${INSPECTOR_WIDTH_COMPACT}px; }
}
@media ${PHONE_QUERY_CSS} {
  .kit-save-strip { display: block; position: fixed; left: 0; right: 0; bottom: ${BOTTOM_SHEET_HEIGHT}; z-index: ${Z_LAYERS.inspectorSheet}; margin: 0; padding: 4px var(--rs-space-3); border-top: 1px solid ${P.danger}; background: ${P.dangerBg}; color: ${P.danger}; font-size: var(--rs-text-sm); font-weight: 600; }
}
@media ${NARROW_QUERY} {
  .editor-inspector { position: fixed; left: 0; right: 0; bottom: 0; z-index: ${Z_LAYERS.inspectorSheet}; width: auto; height: ${BOTTOM_SHEET_HEIGHT}; border-left: 0; border-top: 1px solid ${P.border}; border-radius: var(--rs-radius-xl) var(--rs-radius-xl) 0 0; box-shadow: var(--rs-shadow-2); }
  .kit-inspector-body { padding-bottom: calc(var(--rs-space-3) + env(safe-area-inset-bottom)); }
  /* While the bottom sheet is up, the activity tray waits above it instead of covering its fields. */
  body:has(.editor-inspector) .kit-tray { bottom: calc(${BOTTOM_SHEET_HEIGHT} + 8px); }
  /* The sheet's handle (drag, ↑ ↓) and «Μεγέθυνση» (UXF-15): the handle's 44 px hit area overlaps the head's top, clear of the buttons on the right. */
  .kit-sheet-handle { position: absolute; top: 0; left: 50%; transform: translateX(-50%); display: flex; align-items: flex-start; justify-content: center; width: 96px; height: 44px; padding-top: 8px; box-sizing: border-box; touch-action: none; cursor: ns-resize; }
  .kit-sheet-handle:focus-visible { outline: 3px solid ${P.focus}; outline-offset: -3px; border-radius: var(--rs-radius-md); }
  .kit-sheet-grip { width: 40px; height: 5px; border-radius: 3px; background: ${P.control}; }
  .kit-inspector-head { padding-top: calc(var(--rs-space-2) + 20px); }
  .kit-sheet-expand { display: inline-grid; }
  .kit-tip-anchor:has(> .kit-sheet-expand) { display: inline-flex; }
}

.kit-tray { position: fixed; right: 16px; bottom: 16px; z-index: ${Z_LAYERS.tray}; box-sizing: border-box; width: min(380px, calc(100% - 32px)); display: grid; gap: 8px; padding: 12px 14px; border: 1px solid ${P.border}; border-radius: var(--rs-radius-lg); background: ${P.surface}; color: ${P.ink}; box-shadow: var(--rs-shadow-2); }
.kit-tray-head { display: flex; gap: 8px; align-items: center; }
.kit-tray-dot { flex: none; width: 10px; height: 10px; border-radius: 50%; background: ${P.accent}; }
.kit-tray[data-tone="ok"] .kit-tray-dot { background: ${P.ok}; }
.kit-tray[data-tone="fail"] .kit-tray-dot { background: ${P.danger}; }
.kit-tray[data-tone="warn"] .kit-tray-dot { background: ${P.warnInk}; }
.kit-tray[data-tone="local"] .kit-tray-dot { background: ${P.control}; }
.kit-tray[data-tone="fail"] { border-color: ${P.danger}; }
.kit-tray-title { flex: 1; min-width: 0; margin: 0; font-size: var(--rs-text-base); font-weight: 700; overflow-wrap: anywhere; }
.kit-tray-clock { font-size: var(--rs-text-sm); color: ${P.muted}; font-variant-numeric: tabular-nums; }
.kit-progress { height: 6px; overflow: hidden; border-radius: 6px; background: ${P.hairline}; }
.kit-progress > span { display: block; height: 100%; border-radius: 6px; background: ${P.accent}; }
.kit-progress[data-tone="ok"] > span { background: ${P.ok}; }
.kit-progress[data-tone="fail"] > span { background: ${P.danger}; }
.kit-progress[data-tone="warn"] > span { background: ${P.warnInk}; }
.kit-steps { display: grid; gap: 5px; margin: 0; padding: 0; list-style: none; }
.kit-steps li { display: flex; gap: 10px; align-items: center; font-size: var(--rs-text-md); }
.kit-step-dot { flex: none; display: grid; place-items: center; width: 22px; height: 22px; border: 2px solid ${P.control}; border-radius: 50%; color: ${P.muted}; font-size: var(--rs-text-xs); font-weight: 700; }
.kit-steps li[data-state="done"] .kit-step-dot { border-color: ${P.ok}; background: ${P.ok}; color: ${P.surface}; }
.kit-steps li[data-state="now"] { font-weight: 600; }
.kit-steps li[data-state="now"] .kit-step-dot { border-color: ${P.accent}; color: ${P.accentInk}; }
.kit-steps li[data-state="failed"] { color: ${P.danger}; font-weight: 600; }
.kit-steps li[data-state="failed"] .kit-step-dot { border-color: ${P.danger}; background: ${P.danger}; color: ${P.surface}; }
.kit-steps li[data-state="todo"] { color: ${P.muted}; }
.kit-tray-actions { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
@media ${PHONE_QUERY_CSS} {
  .kit-tray { left: 8px; right: 8px; bottom: calc(8px + env(safe-area-inset-bottom)); width: auto; }
}

/* The toast (RS-UI-E01): one result of an action, 360–500 px wide and never wider than the window. It sets no place: its caller puts it at the lower right (useToastPlace). */
.kit-toast { box-sizing: border-box; display: flex; gap: 10px; align-items: flex-start; width: max-content; min-width: min(360px, calc(100vw - 32px)); max-width: min(500px, calc(100vw - 32px)); padding: 12px 14px; border: 1px solid ${P.border}; border-left: 4px solid ${P.accent}; border-radius: var(--rs-radius-lg); background: ${P.surface}; color: ${P.ink}; box-shadow: var(--rs-shadow-2); animation: kit-toast-in 0.18s ease-out; }
@keyframes kit-toast-in { from { opacity: 0; } }
.kit-toast[data-tone="ok"] { border-left-color: ${P.ok}; }
.kit-toast[data-tone="error"] { border-left-color: ${P.danger}; }
.kit-toast-icon { flex: none; color: ${P.accent}; }
.kit-toast[data-tone="ok"] .kit-toast-icon { color: ${P.ok}; }
.kit-toast[data-tone="error"] .kit-toast-icon { color: ${P.danger}; }
.kit-toast-body { flex: 1; min-width: 0; display: grid; gap: 2px; }
.kit-toast-title { font-weight: 700; }
.kit-toast-text { overflow-wrap: anywhere; }
.kit-toast-action { flex: none; min-height: 32px; padding: 4px 12px; border: 1px solid ${P.control}; border-radius: var(--rs-radius-pill); background: ${P.surface}; color: ${P.ink}; font: inherit; cursor: pointer; }
.kit-toast-action:hover { background: ${P.surfaceAlt}; }
.kit-toast-close { flex: none; margin: -4px -6px -4px 0; }
@media (prefers-reduced-motion: reduce) {
  .kit-toast { transition: none; animation: none; }
}

.admin-dialog.kit-palette { width: min(640px, calc(100vw - 24px)); margin-top: 12vh; padding: 0; overflow: hidden; }
.kit-palette[open] { display: grid; grid-template-rows: auto auto auto minmax(0, 1fr) auto; max-height: min(70dvh, 640px); }
/* The list and the key line name their rows: the status line is out of flow while it says nothing, and they must not move up. */
.kit-palette-list { grid-row: 4; }
.kit-palette-footer { grid-row: 5; display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; padding: 8px 18px; border-top: 1px solid ${P.hairline}; color: ${P.muted}; font-size: var(--rs-text-xs); }
.kit-palette .admin-dialog-title { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
/* The palette has no padding of its own, and its title is hidden: the head is only the «X», clear of the corner. */
.kit-palette .admin-dialog-head-centre { margin: 0; padding: var(--rs-space-1) var(--rs-space-1) 0; }
.kit-palette-search { position: relative; display: flex; align-items: center; border-bottom: 1px solid ${P.hairline}; }
.kit-palette-search svg { position: absolute; left: 16px; color: ${P.muted}; pointer-events: none; }
.kit-palette-input { box-sizing: border-box; width: 100%; min-height: 56px; padding: 0 18px 0 48px; border: 0; background: transparent; color: ${P.ink}; font: inherit; font-size: 1.0625rem; }
/* The dialog's own focus rule drew the ring outside the full-width field, and the palette's overflow cut its sides (AUD-11-g-002). */
.admin-dialog.kit-palette .kit-palette-input:focus-visible { outline: 3px solid ${P.focus}; outline-offset: -3px; }
.kit-palette-status { margin: 0; padding: 6px 18px 0; font-size: var(--rs-text-sm); color: ${P.muted}; }
.kit-palette-list { margin: 0; padding: 8px; overflow: auto; list-style: none; }
.kit-palette-group { margin: 0; padding: 0; list-style: none; }
.kit-palette-group-title { padding: 8px 10px 4px; font-size: var(--rs-text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: ${P.muted}; }
.kit-palette-option { display: flex; gap: 10px; align-items: center; padding: 9px 10px; border-radius: var(--rs-radius-md); cursor: pointer; }
.kit-palette-option[aria-selected="true"] { background: ${P.accentBg}; color: ${P.accentInk}; box-shadow: inset 3px 0 0 ${P.accent}; }
.kit-palette-option[aria-disabled="true"] { color: ${P.muted}; cursor: default; }
.kit-palette-text { display: flex; flex-direction: column; min-width: 0; }
.kit-palette-hint { font-size: var(--rs-text-xs); opacity: 0.85; }
.kit-palette-shortcut { margin-left: auto; font-size: var(--rs-text-xs); color: inherit; opacity: 0.85; }
.kit-palette-kind { flex: none; margin-left: auto; padding: 1px 8px; border-radius: var(--rs-radius-pill); background: ${P.surfaceAlt}; color: ${P.muted}; font-size: var(--rs-text-xs); font-weight: 600; white-space: nowrap; }
.kit-palette-kind + .kit-palette-shortcut { margin-left: 8px; }
/* The typed letters are bold only: nothing but a link is underlined. */
.kit-palette-mark { background: transparent; color: inherit; font-weight: 700; text-decoration: none; }
.kit-palette-empty { padding: 16px 10px; color: ${P.muted}; }
.kit-palette-empty p { margin: 0; }
/* A shortcut as separate key caps (RS-UI-E02): about 18 px high, 4 px apart, a light border; the menu variant is muted and right-aligned. */
.kit-keycaps { display: inline-flex; align-items: center; gap: 4px; flex: none; white-space: nowrap; }
.kit-keycap { box-sizing: border-box; display: inline-grid; place-items: center; min-width: 18px; min-height: 18px; padding: 0 4px; border: 1px solid ${P.border}; border-radius: 4px; background: ${P.surface}; color: inherit; font: inherit; font-size: var(--rs-text-xs); line-height: 1; }
.kit-keycaps-or { color: ${P.muted}; font-size: var(--rs-text-xs); }
.kit-keycaps-menu { margin-left: auto; padding-left: 1rem; color: ${P.muted}; }
/* The tooltip of an icon-only button (RS-UI-E03): dark, one line, nothing clickable inside. Only its visibility changes, so reduced motion needs nothing more. */
.kit-tip-anchor { position: relative; display: inline-flex; }
.kit-tooltip { position: absolute; top: calc(100% + 6px); inset-inline-start: 0; z-index: ${Z_LAYERS.popover}; display: inline-flex; align-items: center; gap: 8px; width: max-content; max-width: 20rem; padding: 4px 8px; border-radius: var(--rs-radius-md); background: ${P.ink}; color: ${P.surface}; font-size: var(--rs-text-sm); font-weight: 400; white-space: nowrap; pointer-events: none; visibility: hidden; }
.kit-tooltip .kit-keycap { border-color: currentColor; background: transparent; }
.kit-tip-anchor:has(:focus-visible) .kit-tooltip { visibility: visible; }
@media (hover: hover) {
  .kit-tip-anchor:hover .kit-tooltip { visibility: visible; transition: visibility 0s linear ${TOOLTIP_DELAY_MS}ms; }
}
/* Esc hides a shown tooltip until focus leaves (WCAG 1.4.13), and so does the menu its button opened; both after the hover rule, which they must beat. */
.kit-tip-anchor[data-tip-hidden] .kit-tooltip, .kit-tip-anchor:has([aria-expanded="true"]) .kit-tooltip { visibility: hidden; }
/* A hidden box still widens the page or the dialog: a long label's tooltip made a phone's dashboard pan sideways and put a
   dialog off its middle. So a tooltip has no size until it is shown (a scale, unlike display, keeps the hover's delay). */
.kit-tooltip { transform-origin: 0 0; scale: 0; }
.kit-tip-anchor:has(:focus-visible) .kit-tooltip { scale: 1; }
@media (hover: hover) {
  .kit-tip-anchor:hover .kit-tooltip { scale: 1; }
}
.kit-tip-anchor[data-tip-hidden] .kit-tooltip, .kit-tip-anchor:has([aria-expanded="true"]) .kit-tooltip { scale: 0; }
/* At a window's or a dialog's end the bubble opens toward the middle, so a shown one stays inside. */
.admin-dialog-close + .kit-tooltip, .cp-row-menu + .kit-tooltip { inset-inline-start: auto; inset-inline-end: 0; }
@media ${PHONE_QUERY_CSS} {
  .admin-dialog.kit-palette { margin-top: 56px; }
}
@media (max-width: 599px) {
  .kit-palette-shortcut { display: none; }
  .kit-palette-footer { display: none; }
}
/* Field sizes (plan 64, field-size.ts): full width of the column, capped to what usually goes in the box. */
.field-size-xs, .field-size-s, .field-size-m, .field-size-l, .field-size-full { inline-size: 100%; box-sizing: border-box; }
.field-size-xs { max-inline-size: 7rem; }
.field-size-s { max-inline-size: 12rem; }
.field-size-m { max-inline-size: 22rem; }
.field-size-l { max-inline-size: 36rem; }
.field-size-fit { inline-size: auto; max-inline-size: 100%; justify-self: start; }
/* Capped fields line up on the label's left edge: in a column a box with an auto or capped width would otherwise stretch or centre. */
:is(.field, .admin-dialog-field, .cp-clients-field, .cp-filter-field) > :is(.field-size-xs, .field-size-s, .field-size-m, .field-size-l, .field-size-fit) { align-self: flex-start; }
/* Text areas have no drag handle; they grow with what is typed (3 to 14 lines), then scroll. The rows attribute is the fallback where field-sizing is unknown. */
textarea:is(.field-input, .admin-dialog-input, .cp-input), textarea.field-size-full { resize: none; field-sizing: content; line-height: 1.45; min-block-size: calc(3lh + 0.8rem + 2px); max-block-size: calc(14lh + 0.8rem + 2px); overflow-y: auto; }
/* A working button's spinner (the contract is in spinner.tsx): it turns, or stands still for a reader who asks for less motion. */
@keyframes kit-spin { to { transform: rotate(360deg); } }
.kit-spinner { flex: none; animation: kit-spin 0.9s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .kit-spinner { animation: none; }
}
@media (pointer: coarse) {
  .kit-icon-button, .kit-segmented button, .kit-track button, .kit-chips button, .kit-tabs button { min-height: 44px; }
  .kit-icon-button { width: 44px; }
  .kit-palette-option { min-height: 44px; }
}
@media (forced-colors: active) {
  .kit-keycap { border-color: CanvasText; }
  .kit-tooltip { border: 1px solid CanvasText; }
  .kit-toast { border-color: CanvasText; }
  /* Windows high-contrast: a pressed button is drawn by an outline and Highlight, not by its background alone. */
  .kit-icon-button[aria-pressed="true"], .kit-segmented button[aria-pressed="true"], .kit-track button[aria-pressed="true"], .kit-chips button[aria-pressed="true"], .kit-tabs button[aria-selected="true"], .kit-palette-option[aria-selected="true"] { forced-color-adjust: none; background: Highlight; color: HighlightText; }
}
`;
