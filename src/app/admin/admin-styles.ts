import { ADMIN_COLORS, LANGUAGE_PILL_MIN_WIDTH } from "@/lib/admin-palette";

/**
 * The editor's stylesheet (plan 34, DESIGN §4.1; refreshed in task 36-3, `plans/36-later-tasks/EDITOR-UI.md`):
 * the base widget CSS, plus the frame's common parts — the sticky top with the notice lines, the sticky full-height
 * preview and the phone layout below 768 px (option B's task bar, toolbar and inspector are `shell/shell-styles.ts`
 * and the kit's, plan 62 Phase 5). Rendered once by the editor shell as a hoisted `<style href precedence>`; the menus,
 * dialogs and field lists own their CSS the same way.
 *
 * Colours are `ADMIN_COLORS` — `var(--rs-…)` references whose values `ADMIN_TOKENS_CSS` sets for the light and
 * the dark scheme (`admin-palette.test.ts` holds each text/background pair to WCAG AA in both). Spacing, radius
 * and type sizes are the same file's `--rs-space-*`, `--rs-radius-*` and `--rs-text-*` tokens.
 *
 * Buttons: `.button-primary` (the accent fill, one per area), `.button-secondary` / `.button-ghost` (bordered;
 * the two names are one style), `.button-quiet` (borderless, the bar's tools). The accent means "current":
 * the selected section, the active page, tab and chip.
 *
 * Option B (plan 62 Phase 5): the app sits on `page`, cards and bars on `surface`; every input, button and switch
 * border is `control` (3:1, WCAG 1.4.11) while `border` stays for decorative card edges; text on a selected
 * (`accentBg`) row or chip is `accentInk`; buttons are pills, inputs `--rs-input-h` tall with 10 px corners.
 */
const P = ADMIN_COLORS;

export const ADMIN_STYLES = `
.editor-root { --editor-bar-h: 7rem; min-height: 100dvh; background: ${P.page}; color: ${P.ink}; font-family: var(--rs-font); font-size: var(--rs-text-base); line-height: 1.45; }
.editor-top { position: sticky; top: 0; z-index: 20; background: ${P.surface}; border-bottom: 1px solid ${P.hairline}; box-shadow: var(--rs-shadow-1); }
.editor-status { font-size: var(--rs-text-sm); color: ${P.subtle}; white-space: nowrap; margin: 0; }
.editor-bar-group { display: flex; align-items: center; flex-wrap: wrap; gap: var(--rs-space-1); }
.editor-title { display: flex; min-width: 0; margin: 0; font-size: inherit; font-weight: inherit; line-height: 1.3; }
.editor-title:focus { outline: none; }
.editor-title:focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; border-radius: var(--rs-radius-sm); }
/* The notice lines stick with the bar, so however many pile up they never take more than a third of the screen. */
.editor-notices { display: flex; flex-direction: column; max-height: 30dvh; overflow-y: auto; }
.editor-notice { display: flex; align-items: center; flex-wrap: wrap; gap: var(--rs-space-2) var(--rs-space-3); margin: 0; padding: var(--rs-space-1) var(--rs-space-3); font-size: var(--rs-text-md); border-top: 1px solid ${P.hairline}; }
/* The commit line and its «Αναίρεση» float at the bottom of the preview, above the docked bars and the bottom sheet: out of
   the bar's flow, so the bar's height, and with it the preview, does not change when the line comes and goes (B3-14), and
   never over the top of the preview, where it hid the selected section's toolbar. It is a toast at the lower right
   (RS-UI-E01-d): \`toastPlace\` sets the right, the widest and the bottom; these are the values before it has measured. Only its buttons take a click: a click on
   its sentence goes through to the preview under it (a heading, «+ Ενότητα εδώ»), so the line hides no text to edit. */
.editor-notices-float { position: fixed; z-index: 1; right: 1rem; bottom: 1rem; width: max-content; max-width: calc(100vw - 2rem); pointer-events: none; }
.editor-notices-float button { pointer-events: auto; }
/* The kit toast draws the line's edge and shadow; in a narrow preview it takes the room there is. */
.editor-notices-float .kit-toast { min-width: min(360px, 100%); max-width: 100%; }
.editor-notice-close { margin-inline-start: auto; font-size: var(--rs-text-lg, 1.25rem); line-height: 1; }
.editor-notice-info { background: ${P.surfaceAlt}; color: ${P.ink}; }
.editor-notice-ok { background: ${P.surface}; color: ${P.ok}; }
.editor-notice-warn { background: ${P.warnBg}; color: ${P.warnInk}; }
.editor-notice-error { background: ${P.dangerBg}; color: ${P.danger}; }
.editor-notice p { margin: 0; }
.editor-notice .plain-list { color: inherit; max-height: 30dvh; overflow-y: auto; }
.editor-notice details[open] { flex-basis: 100%; }
.editor-notice summary { cursor: pointer; }
.editor-preview { position: sticky; top: var(--editor-bar-h); height: calc(100dvh - var(--editor-bar-h)); overflow: hidden; box-sizing: border-box; padding: var(--rs-space-3); background: ${P.page}; }
.editor-preview > div { height: 100%; }
.editor-panel-title { margin: 0; font-size: var(--rs-text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: ${P.muted}; }
.editor-panel-title:focus { outline: none; }
.editor-panel-title:focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }
.page-list { display: flex; flex-wrap: wrap; gap: var(--rs-space-1); }
.outline-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--rs-space-1); }
.outline-select { display: flex; align-items: center; gap: var(--rs-space-2); width: 100%; min-height: 40px; box-sizing: border-box; padding: 0.35rem 0.6rem; font: inherit; font-size: var(--rs-text-md); text-align: left; border: 1px solid ${P.border}; border-radius: var(--rs-radius-md); background: ${P.surface}; color: ${P.ink}; cursor: pointer; }
.outline-select:hover { background: ${P.surfaceAlt}; }
.outline-select[aria-current="true"] { border-color: ${P.accent}; box-shadow: inset 4px 0 0 ${P.accent}; background: ${P.accentBg}; color: ${P.accentInk}; font-weight: 600; }
.outline-select .outline-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.outline-badge { flex: none; font-size: var(--rs-text-xs); padding: 0.05rem 0.45rem; border-radius: var(--rs-radius-pill); background: ${P.warnBg}; color: ${P.warnInk}; }
.editor-settings { border-top: 1px solid ${P.hairline}; padding-top: var(--rs-space-3); display: flex; flex-direction: column; gap: var(--rs-space-3); }
/* The settings' header sticks under the tab list while their fields scroll, so the panel always names what it edits. */
.editor-settings-title { margin: 0; min-width: 0; font-size: var(--rs-text-base); font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.editor-settings-title:focus { outline: none; }
.editor-settings-title:focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }
.settings-subject { color: ${P.accentInk}; }
.editor-details { border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-lg); padding: var(--rs-space-2) var(--rs-space-3); background: ${P.surface}; }
.editor-details > summary { cursor: pointer; font-weight: 600; min-height: 32px; display: flex; align-items: center; gap: var(--rs-space-2); list-style: none; }
.editor-details > summary::-webkit-details-marker { display: none; }
.editor-details > summary::before { content: ""; flex: none; width: 0.45rem; height: 0.45rem; margin: 0 0.15rem; border-right: 2px solid ${P.muted}; border-bottom: 2px solid ${P.muted}; transform: rotate(-45deg); transition: transform 120ms ease; }
.editor-details[open] > summary::before { transform: rotate(45deg); }
.editor-details[open] > summary { margin-bottom: var(--rs-space-3); }
.empty-state { display: flex; flex-direction: column; align-items: flex-start; gap: var(--rs-space-2); margin: 0; padding: var(--rs-space-4); border: 1px dashed ${P.border}; border-radius: var(--rs-radius-lg); color: ${P.muted}; }
.empty-state p { margin: 0; }
.picker-search { width: 100%; box-sizing: border-box; }
.editor-root ::placeholder { color: ${P.muted}; opacity: 1; }
/* Links read in the accent ink; zero specificity, so a link styled as a button keeps its own colours. */
:where(.editor-root a) { color: ${P.accentInk}; }
.picker-group-title { font-weight: 600; font-size: var(--rs-text-md); margin: 0.75rem 0 0.35rem; padding: 0; }
.picker-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: 0.4rem; list-style: none; margin: 0; padding: 0; }
.picker-card { width: 100%; min-height: 44px; box-sizing: border-box; padding: 0.4rem 0.6rem; font: inherit; font-size: var(--rs-text-md); text-align: left; border: 1px solid ${P.border}; border-radius: var(--rs-radius-md); background: ${P.surface}; color: ${P.ink}; cursor: pointer; }
.picker-card:hover { background: ${P.surfaceAlt}; border-color: ${P.accent}; }
.shortcut-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
.shortcut-table th, .shortcut-table td { text-align: left; padding: 0.35rem 0.5rem; border-bottom: 1px solid ${P.hairline}; }
.visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
.field-group { display: flex; flex-direction: column; gap: 0.9rem; }
.field { display: flex; flex-direction: column; gap: 0.25rem; }
.field-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.field-label { font-weight: 600; font-size: var(--rs-text-md); }
.field-desc { font-size: var(--rs-text-sm); color: ${P.muted}; margin: 0; }
.field-input { font: inherit; padding: 0.4rem 0.75rem; border: 1px solid ${P.control}; border-radius: var(--rs-radius-md); background: ${P.surface}; color: ${P.ink}; }
.field-input:hover { border-color: ${P.ink}; }
:is(input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"]), select).field-input { min-height: var(--rs-input-h); box-sizing: border-box; }
.field-input[aria-invalid="true"] { border-color: ${P.danger}; border-width: 2px; }
.field-input::placeholder { color: ${P.muted}; opacity: 1; }
/* Field sizes and the text-area rule: UI_KIT_STYLES (ui-kit/styles.ts), one source for every editor screen. */
.rich-field { display: flex; flex-direction: column; gap: 0.35rem; }
.rich-toolbar, .rich-link-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem; }
.rich-link-row .field-input { flex: 1; min-width: 10rem; }
.rich-link-row > p { flex-basis: 100%; margin: 0; }
.rich-input { min-height: 6rem; max-height: 28rem; overflow-y: auto; line-height: 1.5; overflow-wrap: anywhere; }
.rich-input > :first-child { margin-top: 0; }
.rich-input p, .rich-input ul, .rich-input ol, .rich-input h1, .rich-input h2, .rich-input h3, .rich-input h4 { margin: 0 0 0.5em; }
.rich-input ul, .rich-input ol { padding-left: 1.4em; }
.rich-input ul { list-style: disc; }
.rich-input ol { list-style: decimal; }
.rich-input h1, .rich-input h2, .rich-input h3, .rich-input h4 { font-size: 1.1em; font-weight: 700; }
.rich-input blockquote { margin: 0 0 0.5em; padding: 0.25em 0.75em; border-left: 4px solid ${P.accentInk}; }
.rich-input a { color: ${P.accentInk}; text-decoration: underline; }
.field-toggle { display: flex; align-items: flex-start; gap: 0.5rem; min-height: 24px; font-size: var(--rs-text-md); }
.field-toggle input[type="checkbox"], .field-toggle input[type="radio"] { flex-shrink: 0; width: 18px; height: 18px; margin: 3px; accent-color: ${P.accent}; }
.field-subgroup-title { margin: 0.5rem 0 0; font-size: var(--rs-text-base); }
.list-row { display: flex; align-items: flex-end; gap: 0.5rem; }
.list-row > .field, .list-row > .field-input { flex: 1; min-width: 0; }
.locale-tabs { display: flex; flex-wrap: wrap; gap: 0.25rem; }
.editor-texts-name { align-self: center; }
.locale-tab { font: inherit; font-size: var(--rs-text-xs); min-width: ${LANGUAGE_PILL_MIN_WIDTH}; min-height: 28px; padding: 0.2rem 0.65rem; border: 1px solid ${P.control}; border-radius: var(--rs-radius-pill); background: ${P.surface}; color: ${P.ink}; cursor: pointer; }
.locale-tab:hover { background: ${P.surfaceAlt}; }
.locale-tab-active, .locale-tab-active:hover { background: ${P.accentBg}; color: ${P.accentInk}; border-color: ${P.accent}; font-weight: 600; }
.locale-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; margin-top: 0.3rem; }
.locale-missing { font-size: var(--rs-text-xs); color: ${P.warnInk}; }
.locale-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: ${P.warnInk}; margin-left: 4px; vertical-align: middle; }
.button-primary { display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem; font: inherit; font-size: var(--rs-text-md); font-weight: 600; min-height: var(--rs-control-h); padding: 0.35rem 1.1rem; border: 1px solid ${P.accent}; border-radius: var(--rs-radius-pill); background: ${P.accent}; color: ${P.onAccent}; cursor: pointer; }
.button-primary:hover:not(:disabled, [aria-disabled="true"]) { filter: brightness(1.08); }
.button-primary:disabled, .button-primary[aria-disabled="true"] { opacity: 0.55; cursor: default; }
.button-ghost, .button-secondary { font: inherit; font-size: var(--rs-text-sm); min-height: 30px; padding: 0.2rem 0.8rem; border: 1px solid ${P.control}; border-radius: var(--rs-radius-pill); background: ${P.surface}; color: ${P.ink}; cursor: pointer; }
.button-ghost:hover:not(:disabled), .button-secondary:hover:not(:disabled) { background: ${P.surfaceAlt}; border-color: ${P.ink}; }
.button-ghost:disabled, .button-secondary:disabled { opacity: 0.55; cursor: default; }
.button-ghost > svg { display: block; margin: 0 auto; }
/* The icon-only buttons name themselves in the title attribute, which a keyboard never shows: the focus shows it too (the mouse keeps the native one). */
[data-row-action="up"], [data-row-action="down"], .page-tab-menu { position: relative; }
[data-row-action="up"]:focus-visible:not(:hover)::after, [data-row-action="down"]:focus-visible:not(:hover)::after, .page-tab-menu:focus-visible:not(:hover)::after { content: attr(title); position: absolute; top: calc(100% + 4px); inset-inline-start: 0; z-index: 30; width: max-content; max-width: 16rem; padding: 0.2rem 0.5rem; border-radius: var(--rs-radius-md); background: ${P.ink}; color: ${P.surface}; font-size: var(--rs-text-sm); font-weight: 400; pointer-events: none; }
.button-ghost[aria-pressed="true"] { border-color: ${P.accent}; box-shadow: 0 0 0 1px ${P.accent}; background: ${P.accentBg}; color: ${P.accentInk}; }
.button-quiet { display: inline-flex; align-items: center; gap: 0.35rem; font: inherit; font-size: var(--rs-text-sm); min-height: 32px; padding: 0.25rem 0.7rem; border: 1px solid transparent; border-radius: var(--rs-radius-pill); background: transparent; color: ${P.ink}; cursor: pointer; }
.button-quiet:hover:not(:disabled) { background: ${P.surfaceAlt}; }
.button-quiet:disabled { color: ${P.muted}; opacity: 0.7; cursor: default; }
.button-quiet svg { flex: none; width: 16px; height: 16px; }
:is(.button-primary, .button-secondary, .button-ghost, .button-quiet)[aria-busy="true"] { cursor: progress; opacity: 1; }
.save-status { font-size: var(--rs-text-sm); margin: 0.5rem 0 0; }
.save-status-ok { color: ${P.ok}; }
/* A problem line that starts with its icon (the field kit's ProblemLine): the icon beside the text, not above it. */
.save-status:has(> svg:first-child) { display: flex; gap: 6px; align-items: flex-start; }
.save-status > svg:first-child { flex: none; margin-top: 0.15em; }
.save-status-error { color: ${P.danger}; }
.save-status-warn { color: ${P.warnInk}; background: ${P.warnBg}; padding: 0.6rem 0.8rem; border-radius: var(--rs-radius-md); }
.save-status-warn .plain-list { color: inherit; }
.history-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.4rem; }
.history-row { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; padding: 0.5rem 0.7rem; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-md); background: ${P.surface}; flex-wrap: wrap; }
.history-meta { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.history-when { display: flex; align-items: center; flex-wrap: wrap; gap: 0.2rem 0.5rem; }
.history-date { font-size: var(--rs-text-sm); font-weight: 600; }
.history-badge { font-size: var(--rs-text-xs); font-weight: 600; padding: 0.1rem 0.4rem; border-radius: var(--rs-radius-pill); background: ${P.ok}; color: ${P.surface}; }
.history-message { font-size: var(--rs-text-md); overflow-wrap: anywhere; }
.history-sha { font-size: var(--rs-text-xs); font-family: monospace; color: ${P.muted}; }
.debug-json { background: ${P.surfaceAlt}; color: ${P.ink}; padding: 1rem; border-radius: var(--rs-radius-md); font-size: 0.75rem; overflow: auto; max-height: 60dvh; margin: 0 0 0.75rem; }
/* A collapsible header is a control: at least 24 px tall, 44 px on touch (the @media (pointer: coarse) block). */
.admin-details summary { cursor: pointer; font-size: var(--rs-text-md); min-height: 24px; padding-block: 0.15rem; box-sizing: border-box; }
.section-row-actions { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.section-add { display: flex; gap: 0.5rem; margin-top: 0.5rem; flex-wrap: wrap; }
.token-row { display: flex; align-items: flex-end; gap: 0.6rem; padding: 0.5rem 0.7rem; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-md); background: ${P.surface}; flex-wrap: wrap; }
.token-color-field { display: flex; flex-direction: column; gap: 0.15rem; font-size: 0.75rem; }
/* A font or text-style row: its plain name on a line of its own, then each control under its visible name. */
.token-row-labelled > .section-badge { flex: 0 0 100%; padding: 0; background: none; color: ${P.ink}; font-size: var(--rs-text-md); font-weight: 600; }
/* Its notes and warnings take a line of their own under the controls. */
.token-row-labelled > p { flex: 0 0 100%; margin: 0; }
.token-field { display: flex; flex-direction: column; align-items: stretch; gap: 0.15rem; flex: 1 1 9rem; min-width: 0; text-align: left; }
.contrast-banner { padding: 0.6rem 0.8rem; border-radius: var(--rs-radius-md); background: ${P.dangerBg}; }
.contrast-failure-list { margin: 0.4rem 0 0; padding-left: 1.1rem; font-size: var(--rs-text-sm); color: ${P.danger}; }
.plain-list { margin: 0.3rem 0 0; padding-left: 1.1rem; font-size: var(--rs-text-sm); color: ${P.muted}; }
.element-row { display: flex; flex-direction: column; gap: 0.6rem; padding: 0.6rem 0.8rem; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-md); background: ${P.surface}; }
/* A list row's name opens it (UXF2-B4-H): the same chevron as «.editor-details», since display: flex drops the native marker. */
.row-details > .row-summary { cursor: pointer; font-weight: 600; min-height: 32px; display: flex; align-items: center; gap: var(--rs-space-2); list-style: none; }
.row-details > .row-summary::-webkit-details-marker { display: none; }
.row-details > .row-summary::before { content: ""; flex: none; width: 0.45rem; height: 0.45rem; margin: 0 0.15rem; border-right: 2px solid ${P.muted}; border-bottom: 2px solid ${P.muted}; transform: rotate(-45deg); transition: transform 120ms ease; }
.row-details[open] > .row-summary::before { transform: rotate(45deg); }
.row-details[open] > .row-summary { margin-bottom: 0.6rem; }
.row-details-body { display: flex; flex-direction: column; gap: 0.6rem; }
.element-row-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; }
/* The animation panel (RS-ANIM-05): live effect tiles, sliders paired with numbers, the curve editor. Every class is admin-anim-prefixed. */
.admin-anim-control { display: flex; flex-direction: column; gap: 0.35rem; align-items: flex-start; }
.admin-anim-control > div[id] { align-self: stretch; }
.admin-anim { display: flex; flex-direction: column; gap: 0.75rem; margin-top: 0.4rem; padding: 0.7rem; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-md); background: ${P.surfaceAlt}; container-type: inline-size; }
.admin-anim-toolbar { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.admin-anim-group { display: flex; flex-direction: column; gap: 0.75rem; }
.admin-anim-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: 0.6rem; padding: 0.35rem; }
.admin-anim-tile { position: relative; border: 1px solid ${P.control}; border-radius: var(--rs-radius-md); background: ${P.surface}; }
.admin-anim-tile:has(.admin-anim-tile-button[aria-pressed="true"]) { border-color: ${P.accent}; box-shadow: 0 0 0 1px ${P.accent}; }
.admin-anim-tile-button { display: flex; flex-direction: column; align-items: stretch; gap: 0.3rem; width: 100%; min-height: 5.5rem; padding: 0.5rem; border: 0; border-radius: inherit; background: transparent; color: ${P.ink}; font: inherit; font-size: var(--rs-text-sm); text-align: left; cursor: pointer; }
.admin-anim-tile-sample { display: flex; flex-direction: column; gap: 0.25rem; padding: 0.4rem; border-radius: 0.35rem; background: ${P.surfaceAlt}; }
.admin-anim-tile-sample span { display: block; height: 0.4rem; border-radius: 0.2rem; background: ${P.control}; }
.admin-anim-tile-sample span:last-child { width: 60%; }
.admin-anim-tile-name { font-weight: 600; }
.admin-anim-tile-caption { color: ${P.muted}; font-size: var(--rs-text-xs); }
.admin-anim-tone { align-self: flex-start; padding: 0.05rem 0.45rem; border-radius: var(--rs-radius-pill); background: ${P.warnBg}; color: ${P.warnInk}; font-size: var(--rs-text-xs); }
.admin-anim-struck { text-decoration: line-through; }
.admin-anim-field { display: flex; flex-direction: column; gap: 0.25rem; }
.admin-anim-field-head { display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
.admin-anim-pair { display: flex; align-items: center; gap: 0.6rem; }
.admin-anim-slider { flex: 1 1 auto; min-width: 0; accent-color: ${P.accent}; }
.admin-anim-number { flex: 0 0 auto; }
.admin-anim-reset { min-height: 24px; padding-block: 0; font-size: 0.75rem; }
.admin-anim-warnings { display: flex; flex-direction: column; gap: 0.3rem; margin: 0; padding: 0; list-style: none; }
.admin-anim-curve { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.5rem 0; }
.admin-anim-curve-graph { position: relative; width: 100%; max-width: 15rem; aspect-ratio: 2 / 3; border: 1px solid ${P.control}; border-radius: 0.4rem; background: ${P.surface}; touch-action: none; }
.admin-anim-curve-graph svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.admin-anim-curve-unit { fill: ${P.surfaceAlt}; stroke: ${P.border}; stroke-width: 1; vector-effect: non-scaling-stroke; }
.admin-anim-curve-guide { stroke: ${P.muted}; stroke-width: 1; stroke-dasharray: 3 3; vector-effect: non-scaling-stroke; }
.admin-anim-curve-line { fill: none; stroke: ${P.accent}; stroke-width: 2.5; vector-effect: non-scaling-stroke; }
.admin-anim-handle { position: absolute; width: 1.5rem; height: 1.5rem; margin: -0.75rem 0 0 -0.75rem; padding: 0; border: 2px solid ${P.accent}; border-radius: 50%; background: ${P.surface}; cursor: grab; touch-action: none; }
.admin-anim-curve-numbers { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.4rem; }
.admin-anim-number-label { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.admin-anim-curve-numbers .field-input { width: 100%; min-width: 0; box-sizing: border-box; }
@container (max-width: 20rem) { .admin-anim-curve-numbers { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.admin-anim-ball-row { display: flex; align-items: center; flex-wrap: wrap; gap: 0.6rem; }
.admin-anim-ball-track { position: relative; flex: 1 1 8rem; height: 1.6rem; border: 1px solid ${P.border}; border-radius: 999px; background: ${P.surface}; }
.admin-anim-ball { position: absolute; top: 0.25rem; left: 0.25rem; width: 1rem; height: 1rem; border-radius: 50%; background: ${P.accent}; animation: admin-anim-run 1.2s both; }
@keyframes admin-anim-run { from { left: 0.25rem; } to { left: calc(100% - 1.25rem); } }
.element-layout-fields { display: flex; gap: 0.6rem; flex-wrap: wrap; align-items: flex-end; }
.element-layout-fields .field { flex: 1 1 80px; min-width: 0; }
.element-layout-fields input[type="number"] { width: 100%; box-sizing: border-box; }
.media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 0.75rem; }
.media-card { margin: 0; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-md); overflow: hidden; background: ${P.surface}; display: flex; flex-direction: column; }
.media-thumb-wrap { position: relative; aspect-ratio: 4 / 3; background: ${P.surfaceAlt}; }
.media-thumb { width: 100%; height: 100%; object-fit: cover; display: block; }
.media-thumb-video { display: flex; align-items: center; justify-content: center; }
.media-thumb-video > svg { width: 2.5rem; height: 2.5rem; }
.media-badge { position: absolute; top: 4px; left: 4px; background: ${P.ink}; color: ${P.surface}; font-size: var(--rs-text-xs); padding: 0.1rem 0.4rem; border-radius: var(--rs-radius-pill); }
.media-caption { font-size: var(--rs-text-xs); font-family: monospace; padding: 0.35rem 0.5rem 0; overflow-wrap: anywhere; }
.media-card > .field-desc { padding: 0 0.5rem; }
.media-card-actions { display: flex; flex-wrap: wrap; gap: 0.3rem; padding: 0.4rem 0.5rem 0.6rem; }
.media-editor { border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-md); padding: 0.8rem; background: ${P.surfaceAlt}; display: flex; flex-direction: column; gap: 0.6rem; }
.media-editor-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.media-editor-toolbar { display: flex; gap: 0.35rem; flex-wrap: wrap; }
.media-editor-canvas-wrap { position: relative; max-width: 480px; touch-action: none; }
.media-editor-image { width: 100%; height: auto; display: block; user-select: none; }
.crop-box { position: absolute; border: 2px solid ${P.ok}; background: color-mix(in srgb, ${P.ok} 12%, transparent); cursor: move; touch-action: none; }
.crop-handle { position: absolute; width: 20px; height: 20px; background: ${P.ok}; border-radius: 50%; touch-action: none; }
.crop-handle-nw { left: -10px; top: -10px; cursor: nwse-resize; }
.crop-handle-ne { right: -10px; top: -10px; cursor: nesw-resize; }
.crop-handle-sw { left: -10px; bottom: -10px; cursor: nesw-resize; }
.crop-handle-se { right: -10px; bottom: -10px; cursor: nwse-resize; }
/* X, Y, Πλάτος, Ύψος: two pairs, or one row of four when the editor is wide — never three and one alone. */
.media-editor { container-type: inline-size; }
.media-editor-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; }
.media-editor-fields .field-input { width: 100%; min-width: 0; box-sizing: border-box; }
@container (min-width: 30rem) { .media-editor-fields { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.media-path-row { display: flex; align-items: stretch; flex-wrap: wrap; gap: 0.4rem; }
.media-path-row .field-input { flex: 1; min-width: 12rem; }
.media-pick-preview { display: block; max-width: 240px; height: auto; max-height: 240px; object-fit: contain; border: 1px solid ${P.hairline}; border-radius: 4px; background: ${P.surfaceAlt}; }
/* A free picture is shown on a light checkerboard, so a transparent background is visible in the form. */
.media-pick-preview.admin-frame-free { background: repeating-conic-gradient(#e6e6e6 0% 25%, #ffffff 0% 50%) 50% / 16px 16px; }
.admin-frame-choice { min-width: 0; margin: 0; padding: 0; border: 0; }
.media-picker { border: 1px solid ${P.border}; border-radius: var(--rs-radius-md); padding: 0.6rem; background: ${P.surfaceAlt}; display: flex; flex-direction: column; gap: 0.5rem; }
.media-pick-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 0.4rem; max-height: 280px; overflow: auto; }
.media-pick { position: relative; display: flex; flex-direction: column; gap: 0.2rem; text-align: left; font: inherit; font-size: var(--rs-text-xs); border: 1px solid ${P.border}; border-radius: 4px; background: ${P.surface}; color: ${P.ink}; padding: 0.2rem; cursor: pointer; }
.media-pick[aria-pressed="true"] { border-color: ${P.accent}; box-shadow: 0 0 0 1px ${P.accent}; background: ${P.accentBg}; color: ${P.accentInk}; }
.media-pick img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; }
.media-pick-caption { overflow-wrap: anywhere; }
.editor-root :is(button, [href], input, select, textarea, summary, [tabindex]):focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }
@media (max-width: 767px) {
  /* The page itself scrolls: on a phone the bars (two or three rows at 320 px) and their notices scroll away with it
     instead of sticking — stuck together they could cover the whole screen (WCAG 1.4.10, C34). */
  .editor-top { position: static; }
  .editor-notices { max-height: none; overflow: visible; }
  .editor-wide-only { display: none !important; }
  /* Fills what the bar leaves at the top of the page, and at least 60 % of a short screen (scrolled to). */
  .editor-preview { position: static; height: max(60dvh, calc(100dvh - var(--editor-bar-h))); padding: 0.25rem; }
  .button-ghost, .button-secondary, .locale-tab, .button-primary, .button-quiet { min-height: 40px; font-size: var(--rs-text-md); }
}
@media (min-width: 768px) and (max-height: 560px) {
  /* A short screen (a zoomed-in page, a small laptop window): the bars and their notices scroll away, then the
     preview sticks at the top and fills the screen. */
  .editor-top { position: static; }
  .editor-notices { max-height: none; overflow: visible; }
  .editor-preview { top: 0; height: 100dvh; }
}
@media (pointer: coarse) {
  /* A finger needs 44 px (WCAG 2.5.5); a mouse gets the 24 px minimum above (2.5.8). */
  .field-toggle, .button-ghost, .button-primary, .locale-tab, .field-input { min-height: 44px; }
  .editor-details > summary { min-height: 44px; }
  .row-details > .row-summary { min-height: 44px; }
  .admin-details summary { min-height: 44px; padding-block: 0.6rem; }
  .button-secondary, .button-quiet { min-height: 44px; }
  /* An icon-only button is 16 px of icon plus padding, about 43.6 px: 44 px wide as well as high. */
  .button-ghost:has(> svg:only-child) { min-width: 44px; }
  .field-toggle input[type="checkbox"], .field-toggle input[type="radio"] { width: 24px; height: 24px; }
  .admin-anim-handle { width: 2.75rem; height: 2.75rem; margin: -1.375rem 0 0 -1.375rem; }
  .admin-anim-slider { min-height: 44px; }
  /* The crop corners: big enough to take with a finger, centred on the corner as the 12 px ones are. */
  .crop-handle { width: 32px; height: 32px; }
  .crop-handle-nw { left: -16px; top: -16px; }
  .crop-handle-ne { right: -16px; top: -16px; }
  .crop-handle-sw { left: -16px; bottom: -16px; }
  .crop-handle-se { right: -16px; bottom: -16px; }
}
@media (prefers-reduced-motion: reduce) {
  .editor-details > summary::before { transition: none; }
  .row-details > .row-summary::before { transition: none; }
  /* The live tiles and the curve's ball do not move for someone who asked for less motion (the tiles' own marks are the site's generated rules). */
  .admin-anim-tile, .admin-anim-tile::before { animation: none !important; transition: none !important; translate: none !important; scale: none !important; rotate: none !important; transform: none !important; }
  .admin-anim-ball { animation: none; left: calc(100% - 1.25rem); }
}
@media (forced-colors: active) {
  /* Windows high-contrast: backgrounds are dropped, so a chosen / open / current state is also drawn by an outline and the system's Highlight. */
  .locale-tab-active, .page-tab[aria-current="page"], .editor-tool[aria-expanded="true"], .editor-tool[aria-pressed="true"], .admin-menu-item[data-active="true"] { forced-color-adjust: none; background: Highlight; color: HighlightText; }
  .admin-menu-item[data-active="true"] :is(.admin-menu-hint, .kit-keycaps-menu) { color: HighlightText; }
}
`;
