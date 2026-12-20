import { Z_LAYERS } from "@/lib/admin-layout";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";

/**
 * The look of «Οι ιστότοποί μου» and «Πελάτες» (plan 62 Phase 5, option B): a header with the command field and the
 * primary button, «Χρειάζονται προσοχή», the filter chips and one row per site. Shared with `clients-screen.tsx`
 * through the same `href`, so a page keeps one copy.
 */
export const DASHBOARD_STYLES = `
.cp-dashboard { box-sizing: border-box; width: 100%; max-width: 72rem; margin: 0 auto; padding: var(--rs-space-5) var(--rs-space-4) var(--rs-space-6); color: ${P.ink}; font-family: var(--rs-font); line-height: 1.45; }
.cp-dashboard h1 { margin: 0; font-size: 1.75rem; line-height: 1.2; letter-spacing: -0.01em; }
.cp-dashboard code { padding: 0.05rem 0.3rem; border-radius: 4px; background: ${P.surfaceAlt}; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 0.85em; overflow-wrap: anywhere; }
.cp-dashboard a { color: ${P.accentInk}; text-underline-offset: 3px; }
.cp-dashboard :is(button, a, input, summary):focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }
/* The skip link waits above the window until Tab reaches it (the editor's has the same look). */
.cp-skip-link { position: absolute; left: var(--rs-space-2); top: var(--rs-space-2); z-index: 50; padding: var(--rs-space-2) var(--rs-space-3); border-radius: var(--rs-radius-md); background: ${P.accent}; color: ${P.onAccent}; font-weight: 600; text-decoration: none; transform: translateY(-300%); }
.cp-dashboard a.cp-skip-link { color: ${P.onAccent}; }
.cp-skip-link:focus { transform: none; }
.cp-dashboard :is(main, h1)[tabindex="-1"]:focus { outline: none; }
/* One height for every box of the toolbar (the search field, the buttons, the menu buttons), so they share a top and a bottom (RS-UI-FIT-e); touch screens raise it below. */
.cp-dash-header { --cp-bar-h: 40px; display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-3); margin-bottom: var(--rs-space-4); }
.cp-dash-title { flex: 1 1 16rem; min-width: 0; }
.cp-dash-prefs { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-2); }
.cp-dash-header .cp-more-menu { flex: none; min-width: var(--cp-bar-h); min-height: var(--cp-bar-h); border-radius: var(--rs-radius-pill); font-size: 1.1rem; line-height: 1; }
.cp-muted { margin-top: var(--rs-space-1); }
.cp-dash-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-2); }
.cp-dash-header .cp-dash-actions > :not(dialog) { box-sizing: border-box; height: var(--cp-bar-h); min-height: var(--cp-bar-h); }
/* A menu button is a wrapper around its button: the button fills the wrapper's height (the menu stylesheet loads after this one). */
.cp-dash-header .cp-dash-actions > .admin-menu-button :is(.cp-button, .admin-menu-trigger) { min-height: var(--cp-bar-h); }
/* The search field takes the free width of the row; the buttons keep their own. */
.cp-dash-header .cp-dash-actions > .cp-command-field { flex: 1 1 18rem; width: auto; min-width: 12rem; }
.cp-button { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; box-sizing: border-box; font: inherit; font-size: var(--rs-text-md); min-height: 40px; padding: 0.4rem 1rem; border: 1px solid ${P.control}; border-radius: var(--rs-radius-pill); background: ${P.surface}; color: ${P.ink}; text-decoration: none; white-space: nowrap; cursor: pointer; }
.cp-button:hover { background: ${P.surfaceAlt}; border-color: ${P.ink}; }
.cp-button[aria-disabled="true"] { opacity: 0.55; cursor: progress; }
.cp-dashboard a.cp-button { color: ${P.ink}; }
.cp-dashboard .cp-button-primary, .cp-dashboard a.cp-button-primary, .cp-button-primary { border-color: ${P.accent}; background: ${P.accent}; color: ${P.onAccent}; font-weight: 600; }
.cp-dashboard .cp-button-primary:hover { border-color: ${P.accent}; background: ${P.accent}; filter: brightness(1.08); }
.cp-button-small { min-height: 34px; padding: 0.2rem 0.8rem; font-size: var(--rs-text-sm); }
.cp-button-quiet { border-color: transparent; background: transparent; }
.cp-button-quiet:hover { background: ${P.surfaceAlt}; border-color: transparent; }
.cp-button[aria-busy="true"] { cursor: progress; opacity: 1; }
.cp-icon-button { display: inline-grid; place-items: center; box-sizing: border-box; min-width: 40px; min-height: 40px; padding: 0; border: 1px solid transparent; border-radius: var(--rs-radius-pill); background: transparent; color: ${P.ink}; font: inherit; font-size: 1.1rem; line-height: 1; cursor: pointer; }
.cp-icon-button:hover { background: ${P.surfaceAlt}; }
.cp-muted { margin: 0; font-size: var(--rs-text-md); color: ${P.muted}; overflow-wrap: anywhere; }
.cp-notice { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-2) var(--rs-space-3); margin: 0 0 var(--rs-space-3); padding: var(--rs-space-2) var(--rs-space-3); border-radius: var(--rs-radius-md); background: ${P.surfaceAlt}; }
.cp-notice-error { background: ${P.dangerBg}; color: ${P.danger}; }
.cp-notice-close { margin-left: auto; min-height: 44px; min-width: 44px; }
/* The toast of a done action or a refusal (RS-UI-E01): fixed at the lower right, its place set by useToastPlace, above the docked trays.
   The boxes inside keep their cp-notice name; the kit toast draws them, so the inline box's look steps aside. */
.cp-toast-place { position: fixed; z-index: ${Z_LAYERS.tray + 1}; display: grid; gap: var(--rs-space-2); justify-items: end; }
.cp-toast-place [hidden] { display: none; }
.cp-toast-place .cp-notice.kit-toast { display: flex; flex-wrap: nowrap; align-items: flex-start; gap: 10px; margin: 0; padding: 12px 14px; border-radius: var(--rs-radius-lg); background: ${P.surface}; color: ${P.ink}; }
.cp-toast-place .kit-toast-body > * { margin: 0; }
.cp-toast-place .cp-notice-close { margin-left: 0; min-width: 0; min-height: 32px; }
/* A phone has no free corner: a fixed toast there lies over the page's own buttons, and over its last ones for good. So it
   stands in the flow at the top of the page, as wide as the page, its buttons on a line under its words, and covers nothing.
   The two boxes are empty without a message, so no gap and no margin is theirs then. */
@media (max-width: 767px) {
  .cp-toast-place { position: static; gap: 0; justify-items: stretch; }
  .cp-toast-place .cp-notice.kit-toast { flex-wrap: wrap; width: auto; min-width: 0; max-width: 100%; margin: 0 0 var(--rs-space-3); }
  .cp-toast-place .kit-toast-body { flex: 1 1 calc(100% - 40px); }
}
.cp-help-route { margin: 0 0 var(--rs-space-3); font-size: var(--rs-text-lg); }
.cp-help-steps, .cp-help-keys { margin: 0 0 var(--rs-space-3); padding-left: 1.25rem; display: grid; gap: var(--rs-space-2); }
.cp-help-keys { list-style: none; padding-left: 0; }
.cp-help-heading { margin: var(--rs-space-3) 0 var(--rs-space-2); font-size: var(--rs-text-md); }
.cp-board-more { display: flex; justify-content: flex-start; margin-top: var(--rs-space-2); }
.cp-input { font: inherit; font-weight: 400; min-height: 40px; box-sizing: border-box; padding: 0.4rem 0.7rem; border: 1px solid ${P.control}; border-radius: var(--rs-radius-md); background: ${P.surface}; color: ${P.ink}; }
.cp-command-field { display: flex; align-items: center; gap: 0.5rem; box-sizing: border-box; width: min(26rem, 100%); min-height: var(--cp-bar-h, 42px); padding: 0.35rem 0.9rem; border: 1px solid ${P.control}; border-radius: var(--rs-radius-pill); background: ${P.surface}; color: ${P.muted}; font: inherit; text-align: left; cursor: pointer; }
.cp-command-field:hover { background: ${P.surfaceAlt}; }
.cp-command-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* The key caps of the search badge: KeyCaps draws them; this only places the badge (and hides it on a phone, below). */
.cp-kbd { flex: none; }
.cp-attention { margin: 0 0 var(--rs-space-3); padding: var(--rs-space-3) var(--rs-space-4); border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-lg); background: ${P.surface}; box-shadow: var(--rs-shadow-1); }
.cp-attention h2 { margin: 0 0 var(--rs-space-1); font-size: var(--rs-text-lg); }
/* The header's «Δείτε» moves the focus here, by keyboard or by a click: the heading shows where it landed (UXF2-B12-E). */
.cp-attention h2[tabindex="-1"]:focus { outline: 3px solid ${P.focus}; outline-offset: 2px; }
.cp-attention ul { list-style: none; margin: 0; padding: 0; }
.cp-attention li { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-2) var(--rs-space-3); padding: var(--rs-space-2) 0; border-top: 1px solid ${P.hairline}; }
.cp-attention li:first-child { border-top: 0; }
.cp-board { margin: 0 0 var(--rs-space-3); padding: var(--rs-space-3) var(--rs-space-4); border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-lg); background: ${P.surface}; box-shadow: var(--rs-shadow-1); }
.cp-board-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rs-space-2); }
.cp-board h2 { margin: 0; font-size: var(--rs-text-lg); }
.cp-board ul { list-style: none; margin: 0; padding: 0; }
.cp-board-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-1) var(--rs-space-3); padding: var(--rs-space-2) 0; border-top: 1px solid ${P.hairline}; overflow-wrap: anywhere; }
.cp-board-dns { flex-basis: 100%; color: ${P.accentInk}; }
.cp-domains { margin: 0 0 var(--rs-space-3); padding: var(--rs-space-3) var(--rs-space-4); border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-lg); background: ${P.surface}; box-shadow: var(--rs-shadow-1); }
.cp-domains-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rs-space-2); }
.cp-domains h2 { margin: 0; font-size: var(--rs-text-lg); }
.cp-domains ul { list-style: none; margin: 0; padding: 0; }
.cp-domain { display: flex; flex-direction: column; align-items: flex-start; gap: var(--rs-space-1); padding: var(--rs-space-2) 0 var(--rs-space-2) var(--rs-space-3); border-top: 1px solid ${P.hairline}; border-left: 4px solid ${P.ok}; }
.cp-domain-unknown { border-left-color: ${P.control}; }
.cp-domain-notice { border-left-color: ${P.accent}; }
.cp-domain-warning { border-left-color: ${P.warnInk}; }
.cp-domain-danger { border-left-color: ${P.danger}; }
.cp-domain-main { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-1) var(--rs-space-3); overflow-wrap: anywhere; }
.cp-domain-line { margin: 0; overflow-wrap: anywhere; }
.cp-domain-badge { padding: 0.1rem 0.55rem; border-radius: var(--rs-radius-pill); background: ${P.accentBg}; color: ${P.accentInk}; font-size: var(--rs-text-sm); font-weight: 600; }
.cp-domain-badge-warning { background: ${P.warnBg}; color: ${P.warnInk}; }
.cp-domain-badge-danger { background: ${P.dangerBg}; color: ${P.danger}; }
.cp-domain-form { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-2) var(--rs-space-3); }
.cp-domain-form :is(input, select) { font: inherit; min-height: 36px; padding: 0.2rem 0.5rem; border: 1px solid ${P.control}; border-radius: var(--rs-radius-sm); background: ${P.surface}; color: ${P.ink}; }
.cp-attention-text { flex: 1 1 14rem; min-width: 0; overflow-wrap: anywhere; }
.cp-filter { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rs-space-2) var(--rs-space-4); margin: 0 0 var(--rs-space-3); }
.cp-filter-field { display: flex; flex-direction: column; gap: var(--rs-space-1); flex: 1 1 16rem; max-width: 26rem; font-size: var(--rs-text-md); font-weight: 600; }
.cp-filter-status:empty { display: none; }
.cp-filter .cp-sort-field { flex: 0 1 12rem; }
.cp-site-list { list-style: none; margin: 0; padding: 0; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-lg); background: ${P.surface}; box-shadow: var(--rs-shadow-1); }
/* The first column takes the largest share (16rem at least), so the name, its details and the folder line with its copy button do not wrap at 1280 px (AUD-09-a-003). The status and backup columns keep 10rem each and wrap their text inside their own cell (UXF3-C14-M); at 1024 px the buttons wrap instead (RS-UI-FIT). */
.cp-site-row { display: grid; grid-template-columns: minmax(16rem, 2fr) minmax(10rem, 1fr) minmax(10rem, 1fr) auto; gap: var(--rs-space-2) var(--rs-space-4); align-items: center; padding: var(--rs-space-3) var(--rs-space-4); border-top: 1px solid ${P.hairline}; }
.cp-site-row:first-child { border-top: 0; }
.cp-site-row:hover { background: ${P.surfaceAlt}; }
.cp-site-row .cp-muted { font-size: var(--rs-text-sm); }
.cp-site-cell { display: flex; flex-direction: column; align-items: flex-start; gap: var(--rs-space-1); min-width: 0; }
/* The shared pill never wraps; inside a row a long status («Μόνο στον υπολογιστή») wraps in its own column. */
.cp-site-cell .kit-pill { white-space: normal; text-align: start; }
.cp-site-title { margin: 0; min-width: 0; font-size: var(--rs-text-lg); line-height: 1.3; overflow-wrap: anywhere; }
.cp-site-title a { color: ${P.ink}; text-decoration: none; }
.cp-site-title a:hover { text-decoration: underline; }
.cp-site-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--rs-space-2); }
/* Beats .admin-menu-trigger, whose stylesheet loads after this one. */
.cp-site-actions .cp-row-menu { border-color: transparent; background: transparent; }
.cp-site-actions .cp-row-menu:hover { background: ${P.surfaceAlt}; }
.cp-site-actions .cp-row-menu { flex: none; min-width: 40px; min-height: 40px; border-radius: var(--rs-radius-pill); font-size: 1.1rem; line-height: 1; }
.cp-card-warn { margin: var(--rs-space-1) 0 0; padding: var(--rs-space-1) var(--rs-space-2); border-radius: var(--rs-radius-sm); background: ${P.warnBg}; color: ${P.warnInk}; font-size: var(--rs-text-md); overflow-wrap: anywhere; }
.cp-card-broken { margin: var(--rs-space-1) 0 0; padding: var(--rs-space-1) var(--rs-space-2); border-radius: var(--rs-radius-sm); background: ${P.dangerBg}; color: ${P.danger}; font-size: var(--rs-text-md); overflow-wrap: anywhere; }
.cp-more { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--rs-space-2) var(--rs-space-4); margin-top: var(--rs-space-4); }
.cp-empty { padding: var(--rs-space-2) 1.25rem var(--rs-space-4); border: 1px dashed ${P.border}; border-radius: var(--rs-radius-lg); text-align: center; }
.cp-empty .cp-dash-actions { justify-content: center; align-items: flex-start; }
.cp-start-option { display: flex; flex-direction: column; align-items: center; gap: var(--rs-space-1); max-width: 14rem; text-align: center; }
.cp-trash { margin-top: var(--rs-space-5); }
.cp-trash h2 { margin: 0; font-size: var(--rs-text-lg); }
.cp-trash summary { min-height: 40px; padding: 0.3rem 0; cursor: pointer; }
.cp-trash details[open] > summary { margin-bottom: var(--rs-space-2); }
.cp-trash-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rs-space-2) var(--rs-space-4); margin-bottom: var(--rs-space-2); }
.cp-trash-actions { display: flex; flex-wrap: wrap; gap: var(--rs-space-2); }
.cp-dashboard .cp-button-danger { border-color: ${P.danger}; color: ${P.danger}; }
.cp-dashboard .cp-button-danger:hover { background: ${P.dangerBg}; border-color: ${P.danger}; }
.cp-trash-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--rs-space-2); }
.cp-trash-list li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rs-space-2) var(--rs-space-4); padding: 0.6rem 0.8rem; border: 1px solid ${P.hairline}; border-radius: var(--rs-radius-md); }
.cp-trash-text { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
.cp-trash-name { font-weight: 600; overflow-wrap: anywhere; }
/* A folder name with its copy button beside it, on one row. */
.cp-folder-line { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
/* The folder name and its copy button stay on one line; the chip is at least 13 px, in dashboard rows and trash rows alike (AUD-09-a-003, c-006). */
.cp-folder-value { display: inline-flex; align-items: center; gap: 0.25rem; white-space: nowrap; }
.cp-site-row .cp-folder-line code, .cp-trash-list .cp-folder-line code { font-size: max(13px, 0.8125rem); }
.cp-dash-footer { margin-top: var(--rs-space-5); font-size: var(--rs-text-md); }
/* From a tablet up the toolbar keeps one row of its own under the title and the switches (UXF3-C14-M). */
@media (min-width: 768px) {
  .cp-dash-header > .cp-dash-actions { flex: 1 1 100%; }
}
@media (max-width: 899px) {
  .cp-site-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .cp-site-row .cp-site-cell:nth-child(3) { grid-column: 1 / -1; }
  .cp-site-actions { grid-column: 1 / -1; justify-content: flex-start; }
}
@media (max-width: 767px) {
  .cp-dashboard { padding: var(--rs-space-3) var(--rs-space-3) var(--rs-space-5); }
  .cp-dashboard h1 { font-size: 1.5rem; }
  /* The header reads in one order (UXF-27): the title block, language and theme (B1-11), then the search on a line of its
     own with its words, then the primary button, then the rest (start menu, Clients, ⋯). The Ctrl K hint means nothing on a phone. */
  .cp-dash-header .cp-dash-actions { flex: 1 1 100%; }
  /* Language and theme: their own row right under the title, before the toolbar, in the page's order (B1-11). */
  .cp-dash-prefs { flex: 1 1 100%; }
  /* The filter chips are one row that scrolls sideways inside its own box, the sort on the same line (B1-11). The padding
     keeps a chip's focus ring (3 px, 2 px out) inside the box, which clips what overflows it. */
  .cp-filter .cp-filter-status { flex: 1 1 100%; }
  .cp-filter .kit-chips { flex: 1 1 0; min-width: 0; flex-wrap: nowrap; overflow-x: auto; padding: 5px; }
  .cp-filter .kit-chips button { flex: none; white-space: nowrap; }
  .cp-filter .cp-sort-field { flex: none; }
  .cp-dash-header .cp-dash-actions > * { order: 3; }
  .cp-dash-header .cp-dash-actions > .cp-command-field { order: 1; flex: 1 1 100%; width: 100%; }
  .cp-dash-header .cp-dash-actions > .cp-button-primary { order: 2; }
  .cp-kbd { display: none; }
  .cp-site-row { grid-template-columns: minmax(0, 1fr); }
}
@media (pointer: coarse) {
  .cp-dash-header { --cp-bar-h: 44px; }
  .cp-button, .cp-input, .cp-icon-button, .cp-site-actions .cp-row-menu { min-height: 44px; min-width: 44px; }
}
`;
