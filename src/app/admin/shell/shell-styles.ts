import { ADMIN_COLORS } from "@/lib/admin-palette";
import {
  ANNOUNCE_WORDS_MIN_WIDTH,
  BADGE_COUNT_ONLY_BELOW,
  BADGE_WORDS_MIN_WIDTH,
  COMMAND_FIELD_ICON_ONLY,
  COMMAND_KEYS_MIN_WIDTH,
  FIELD_SHRINK_WEIGHT,
  NAME_LEAST_EM,
  NAME_SHRINK_WEIGHT,
  NARROW_BAR_BELOW,
  PHONE_TOOLBAR_WRAP_BELOW,
  PREFERENCES_ON_BAR_MIN_WIDTH,
  STATUS_SENTENCE_MIN_WIDTH,
  STATUS_SENTENCE_WIDTH_REM,
  TEXTS_ON_BAR_MIN_WIDTH,
} from "@/lib/task-bar-widths";

/**
 * The editor frame's own layout (plan 62 Phase 5, option B): the task bar, the toolbar under it, the notice line and
 * the full-width preview with the inspector beside it (or a bottom sheet under 900 px). Mounted by the shell beside
 * `ADMIN_STYLES` (the widgets) and `UI_KIT_STYLES` (the kit's parts).
 *
 * The task bar gives way by priority, so nothing overlaps, is cut or scrolls sideways at any width: under 1600 px
 * (the phone included) the «Γλώσσα επεξεργαστή» ΕΛ/EN switch and the theme switch move into «Περισσότερα»
 * (`TASKBAR_PREFERENCES_IN_MENU_QUERY`), and the «Κείμενα» switch keeps two small pills on the bar from 1200 px
 * (`TASKBAR_TEXTS_IN_TOOLBAR_QUERY`: UXF-30), and under 1200 px (the phone too) the same pills sit in the toolbar row; under 1200 px the save status keeps its icon and one short word (its sentence
 * stays its tooltip and its text) and the inspector narrows (`admin-layout.ts`); under 1024 px the site's name is shorter;
 * under 1280 px the «Τι λείπει» badge says «3 λείπουν» and under 920 px its icon and count; under 1800 px the
 * «Ανακοίνωση» pill shows only while the announcement is on, as «Ανακοίνωση ενεργή» from 1024 px and as its icon under
 * it (UXF2 V3-4; its sentence is its tooltip), and «Ctrl K» leaves the command field under 1440 px. ↶ ↷ are icons at every width. Each of
 * these widths is the one the sums of `test-fixtures/task-bar-sums.ts` allow (UXF-13 review: the bar fits from 768 px). «Περισσότερα»
 * and the publish button never shrink: the command field gives the room first, down to its icon, and only then a long site
 * name, down to about 8 letters and «…» (its full text in a tooltip; UXF2 V3-4 review, `NAME_SHRINK_WEIGHT`). If a wider
 * font still needs room, the save status gives it last, from 768 px: its sentence or short word ends in «…».
 * 767 px is the phone (`PHONE_QUERY`): the command field becomes an icon and nothing sticks, so the bars never cover the
 * screen (WCAG 1.4.10). The chrome there is three rows — two in the task bar, one in the toolbar, whose page
 * tabs, one device button, «Ενότητες» and «Ρυθμίσεις ιστότοπου» share a row — about 115 px with a mouse, never over 120
 * (UX-028); on a touch phone every control is 44 px tall, so the three rows take about 141 px, never over 144.
 * The tools «Ενότητες» and «Ρυθμίσεις» keep their words from 600 px; under it they are icons (a tooltip, Esc hides it), with a
 * caption under the icon on a finger. Under 600 px (`PHONE_TOOLBAR_WRAP_BELOW`) the toolbar wraps: the page strip has a line of its own (the page select
 * would keep only 30 to 60 px beside the pills and tools), so there are four rows, about 190 px on a touch phone.
 */
const P = ADMIN_COLORS;

/** The widest task bar that lists its preference switches in «Περισσότερα» (the phone too: its bar keeps two rows). */
const PREFERENCES_IN_MENU_MAX_WIDTH = PREFERENCES_ON_BAR_MIN_WIDTH - 1;

/**
 * The tooltip of an icon-only tool, drawn by hover or by keyboard focus. Hover is only where a mouse hovers: on a touch
 * screen a tap leaves `:hover` on, and the tooltip would stay drawn (UXF-13 review).
 */
const TOOL_TIP_SHOWN = `top: calc(100% + 4px); inset-inline-end: 0; z-index: 30; width: max-content; height: auto; padding: var(--rs-space-1) var(--rs-space-2); overflow: visible; clip-path: none; border-radius: var(--rs-radius-md); background: ${P.ink}; color: ${P.surface}; font-size: var(--rs-text-sm); pointer-events: none;`;

/** A word kept for screen readers and the tooltip, not drawn. */
const CLIPPED = "position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;";

/** Where the task bar's preference switches give way to «Περισσότερα» (`more-menu.tsx` lists them there). */
export const TASKBAR_PREFERENCES_IN_MENU_QUERY = `(max-width: ${PREFERENCES_IN_MENU_MAX_WIDTH}px)`;

/** The class of the task bar's preference switches (Κείμενα, Γλώσσα επεξεργαστή, theme), hidden by that query. */
export const BAR_PREFERENCE_CLASS = "editor-bar-preference";

/**
 * Where the site-text switch «Κείμενα: ΕΛ | EN» gives way to the toolbar row (UXF-30): it stays on the bar from
 * `TEXTS_ON_BAR_MIN_WIDTH`, as two small pills until `PREFERENCES_ON_BAR_MIN_WIDTH` (the sums of `test-fixtures/task-bar-sums.ts`);
 * under it the same pills are drawn in the second row, never only in «Περισσότερα», so the language being edited stays visible.
 */
export const TASKBAR_TEXTS_IN_TOOLBAR_QUERY = `(max-width: ${TEXTS_ON_BAR_MIN_WIDTH - 1}px)`;

/** The class of the site-text switch in the bar. */
export const BAR_TEXTS_CLASS = "editor-texts-switch";

/** The class of the same two pills in the toolbar row: drawn only where the bar has no room for them (UXF-30 review). */
export const TOOLBAR_TEXTS_CLASS = "editor-toolbar-texts";

export const SHELL_STYLES = `
.editor-taskbar { display: flex; align-items: center; gap: var(--rs-space-2); min-width: 0; padding: var(--rs-space-1) var(--rs-space-3); }
.editor-taskbar .editor-title { flex: 0 0 auto; min-width: 0; max-width: 16rem; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; }
.editor-icon-button { display: inline-grid; place-items: center; flex: none; width: 36px; height: 36px; padding: 0; border: 1px solid transparent; border-radius: var(--rs-radius-pill); background: transparent; color: ${P.ink}; cursor: pointer; }
.editor-icon-button:hover { background: ${P.surfaceAlt}; }
.editor-icon-button[aria-expanded="true"] { background: ${P.surfaceAlt}; border-color: ${P.border}; }
.editor-icon-button svg, .editor-command-field svg, .editor-announce-pill svg, .editor-tool svg, .editor-missing-badge svg, .editor-undo-button svg { width: 18px; height: 18px; flex: none; }
.editor-command-field { display: flex; align-items: center; gap: var(--rs-space-2); flex: 1 1 18rem; min-width: 40px; max-width: 32rem; min-height: 38px; margin: 0 auto; padding: var(--rs-space-1) var(--rs-space-3); border: 1px solid ${P.control}; border-radius: var(--rs-radius-pill); background: ${P.surface}; color: ${P.muted}; font: inherit; text-align: left; cursor: pointer; }
.editor-command-field:hover { background: ${P.surfaceAlt}; }
.editor-command-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* The announcement chip opens the settings sheet: it looks like a link (underlined words), not like a switch. */
.editor-announce-pill { display: inline-flex; align-items: center; gap: 0.4rem; flex: none; min-height: 36px; padding: var(--rs-space-1) var(--rs-space-2); border: 0; border-radius: var(--rs-radius-pill); background: transparent; color: ${P.accentInk}; font: inherit; font-size: var(--rs-text-sm); white-space: nowrap; cursor: pointer; }
.editor-announce-pill .editor-pill-word, .editor-announce-pill .editor-pill-short { text-decoration: underline; text-underline-offset: 3px; }
.editor-announce-pill .editor-pill-short { display: none; }
.editor-announce-pill:hover { background: ${P.surfaceAlt}; }
.editor-missing-badge { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem; flex: none; min-width: 36px; min-height: 36px; padding: 0 var(--rs-space-2); border: 1px solid ${P.warnInk}; border-radius: var(--rs-radius-pill); background: ${P.warnBg}; color: ${P.warnInk}; font: inherit; font-size: var(--rs-text-sm); font-weight: 600; cursor: pointer; }
.editor-missing-badge:hover { background: ${P.surfaceAlt}; }
.editor-missing-short, .editor-missing-count { display: none; }
.editor-publish-short { display: none; }
.editor-announce-dot { width: 8px; height: 8px; border-radius: 50%; background: ${P.muted}; }
.editor-announce-dot[data-on="true"] { background: ${P.ok}; }
/* The save status is a slot of fixed width, so the bar never re-flows at an autosave (UXF-13): its sentence from
   1200 px in a slot wider than every sentence (a long failure ends in «…», in full in its tooltip and in the field's own
   warning), one short word below. The short words of every state sit in one grid cell, the others hidden, so the slot is
   as wide as the longest word and none is cut; a read-only bar counts only its own word. Only when the command field and
   the name are at their least (a font wider than the sums assume) does the slot shrink, down to its icon, and its words
   end in «…» (NAME_SHRINK_WEIGHT); its width never follows its words. */
.editor-taskbar .editor-status { display: inline-flex; align-items: center; gap: 0.3rem; flex: 0 1 auto; min-width: 1rem; width: ${STATUS_SENTENCE_WIDTH_REM}rem; }
.editor-taskbar .editor-status svg { width: 16px; height: 16px; flex: none; }
.editor-taskbar .editor-status[data-save-state="error"] { color: ${P.danger}; }
.editor-status-words { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.editor-status-shorts, .editor-toolbar .editor-device-cycle, .editor-back-word { display: none; }
.editor-status-short { grid-area: 1 / 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--rs-text-sm); }
.editor-status-short:not([data-current="true"]) { visibility: hidden; }
.editor-status-shorts { grid-template-columns: minmax(0, auto); min-width: 0; }
.editor-status[data-save-state="readonly"] .editor-status-short:not([data-current="true"]), .editor-status:not([data-save-state="readonly"]) .editor-status-short[data-short-state="readonly"] { display: none; }
.editor-device-group { display: contents; }
.editor-taskbar .admin-menu-button { flex: none; }
.editor-taskbar .button-primary { flex: none; white-space: nowrap; min-height: 36px; border-radius: var(--rs-radius-pill); padding: var(--rs-space-1) var(--rs-space-4); }
/* «Δημοσίευση» with its «▾» menu: one pill in two halves, the menu opening under the right edge. */
.editor-publish-split { display: inline-flex; flex: none; }
.editor-taskbar .editor-publish-split .button-primary:first-child { border-start-end-radius: 0; border-end-end-radius: 0; }
.editor-taskbar .editor-publish-split .editor-publish-more { min-width: 32px; padding: 0 var(--rs-space-2); border-start-start-radius: 0; border-end-start-radius: 0; border-inline-start-color: color-mix(in srgb, ${P.onAccent} 45%, transparent); }
.editor-publish-more svg { width: 16px; height: 16px; flex: none; }
/* The bar's small groups never wrap onto a second line of their own; ↶ ↷ are icons at every width (their words are a tooltip). */
.editor-taskbar .editor-bar-group, .editor-taskbar .locale-tabs, .editor-taskbar .ui-language-switch { flex: none; flex-wrap: nowrap; }
.editor-taskbar .editor-bar-group .button-quiet { display: inline-flex; align-items: center; gap: 0.3rem; min-width: 34px; justify-content: center; padding: 0.25rem 0.45rem; font-size: var(--rs-text-base); }
.editor-toolbar { display: flex; align-items: center; gap: var(--rs-space-2); min-width: 0; padding: var(--rs-space-1) var(--rs-space-3); border-top: 1px solid ${P.hairline}; }
.editor-toolbar > nav { flex: 1 1 auto; min-width: 0; }
.editor-toolbar-tools { display: flex; align-items: center; gap: var(--rs-space-2); flex: none; margin-left: auto; }
.editor-tool { position: relative; display: inline-flex; align-items: center; gap: var(--rs-space-1); min-height: 32px; padding: var(--rs-space-1) var(--rs-space-3); border: 1px solid ${P.control}; border-radius: var(--rs-radius-pill); background: ${P.surface}; color: ${P.ink}; font: inherit; font-size: var(--rs-text-sm); white-space: nowrap; cursor: pointer; }
.editor-tool:hover { background: ${P.surfaceAlt}; }
.editor-tool[aria-expanded="true"], .editor-tool[aria-pressed="true"] { background: ${P.accentBg}; border-color: ${P.accent}; }
.editor-work { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
/* The inspector takes its column only while it shows (a section or a page's settings chosen). */
.editor-work:has(> .editor-inspector) { grid-template-columns: minmax(0, 1fr) var(--editor-inspector-w, 380px); }
@media (min-width: 900px) {
  .editor-work > .editor-inspector { position: sticky; top: var(--editor-bar-h); height: calc(100dvh - var(--editor-bar-h)); overflow-y: auto; box-sizing: border-box; }
}
/* On a short screen the bars scroll away (\`admin-styles.ts\`), so the inspector fills the screen like the preview. */
@media (min-width: 900px) and (max-height: 560px) {
  .editor-work > .editor-inspector { top: 0; height: 100dvh; }
}
.editor-outline-anchor { position: relative; display: inline-flex; }
/* The site-text pills of the toolbar row: drawn only where the bar does not hold them (shown by the \`TASKBAR_TEXTS_IN_TOOLBAR_QUERY\` block below). */
.editor-toolbar .${TOOLBAR_TEXTS_CLASS} { display: none; flex: none; flex-wrap: nowrap; }
.editor-toolbar .${TOOLBAR_TEXTS_CLASS} .locale-tab { min-width: 0; padding-inline: 0.4rem; }
@media ${TASKBAR_PREFERENCES_IN_MENU_QUERY} {
  .editor-taskbar .${BAR_PREFERENCE_CLASS} { display: none; }
}
/* The site-text switch says «Κείμενα:» at every width (UXF2 V3-4): two small pills from 1200 px, the labelled switch from 1600 px, the toolbar row below 1200 px. */
@media (min-width: ${TEXTS_ON_BAR_MIN_WIDTH}px) and (max-width: ${PREFERENCES_ON_BAR_MIN_WIDTH - 1}px) {
  .editor-taskbar .${BAR_TEXTS_CLASS} .locale-tab { min-width: 0; padding-inline: 0.4rem; }
}
/* «Ctrl K» stays in the field's name and aria-keyshortcuts; under 1440 px the placeholder keeps its room (UXF2 V3-4). */
@media (max-width: ${COMMAND_KEYS_MIN_WIDTH - 1}px) {
  .editor-command-field .kit-keycaps { display: none; }
}
@media (max-width: ${STATUS_SENTENCE_MIN_WIDTH - 1}px) {
  .editor-work { --editor-inspector-w: 340px; }
  .editor-taskbar .editor-status { width: auto; }
  .editor-status-words { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .editor-taskbar .editor-status .editor-status-shorts { display: grid; }
  /* «Ρυθμίσεις ιστότοπου» keeps its long words as its name and shows the short «Ρυθμίσεις»; «Ενότητες» keeps its word (UXF2 V3-4). */
  .editor-tool .editor-tool-word-long { ${CLIPPED} }
  .editor-tool .editor-tool-short { display: inline; }
}
.editor-tool-short { display: none; }
@media (max-width: ${BADGE_WORDS_MIN_WIDTH - 1}px) {
  /* The badge keeps its short words where the bar is full. */
  .editor-missing-wide { display: none; }
  .editor-missing-short { display: inline; }
}
/* The icon only gives way to the short words; under 920 px it stays beside the count. */
@media (min-width: ${BADGE_COUNT_ONLY_BELOW}px) and (max-width: ${BADGE_WORDS_MIN_WIDTH - 1}px) {
  .editor-missing-badge svg { display: none; }
}
@media (max-width: 1023px) {
  .editor-taskbar .editor-title { max-width: 12rem; flex: 0 ${NAME_SHRINK_WEIGHT} auto; }
  /* The on chip is its megaphone here (ANNOUNCE_ON_WORDS_MIN_WIDTH): no room for its words, and no dot, whose colour alone would say the state. */
  .editor-taskbar .editor-announce-pill .editor-pill-short, .editor-taskbar .editor-announce-dot { display: none; }
  .editor-taskbar .editor-announce-pill svg { display: block; }
  .editor-taskbar .editor-announce-pill { padding-inline: var(--rs-space-2); }
  /* The command search is its icon alone here (COMMAND_FIELD_ICON_ONLY in task-bar-widths.ts); its name stays its aria-label. */
  .editor-command-field { flex: none; width: ${COMMAND_FIELD_ICON_ONLY}px; padding: 0; justify-content: center; }
  .editor-command-field .editor-command-text, .editor-command-field .kit-keycaps { display: none; }
}
/* On one row (768-1023 px) the name keeps room for about 8 letters and «…»; its full text is its tooltip. */
@media (min-width: 768px) and (max-width: 1023px) {
  .editor-taskbar .editor-title { min-width: ${NAME_LEAST_EM}em; }
}
/* From 1024 px the name shrinks after the command field, which is far heavier to shrink and gives way first, down to its
   icon; then a long name ends in «…», so the on chip's words never push the bar off screen (UXF2 V3-4 review). */
@media (min-width: 1024px) {
  .editor-taskbar .editor-title { flex-shrink: ${NAME_SHRINK_WEIGHT}; min-width: ${NAME_LEAST_EM}em; }
  .editor-taskbar .editor-command-field { flex-shrink: ${FIELD_SHRINK_WEIGHT}; }
}
/* The announcement chip says its sentence only where the bar has the room (it is the chip's tooltip below). */
/* Under 1800 px the chip shows only while the announcement is on, with its short words; under 1024 px it is its icon (UXF2 V3-4). */
@media (max-width: ${ANNOUNCE_WORDS_MIN_WIDTH - 1}px) {
  .editor-announce-pill .editor-pill-word { display: none; }
  .editor-announce-pill[data-on="false"] { display: none; }
  .editor-announce-pill .editor-pill-short { display: inline; }
  /* The words and the dot say it: no megaphone, a closer padding (the usual bar with a badge still fits at 1024 px, test-fixtures/task-bar-sums.ts). */
  .editor-announce-pill svg { display: none; }
  .editor-announce-pill { padding-inline: 6px; }
}
/* Under 900 px: the inspector is a bottom sheet (the \`min-width: 900px\` rule above), and the bar's gaps narrow. */
@media (max-width: ${NARROW_BAR_BELOW - 1}px) {
  .editor-work:has(> .editor-inspector) { grid-template-columns: minmax(0, 1fr); }
  .editor-taskbar { gap: var(--rs-space-1); }
}
/* Under 1200 px the bar has no room for the site-text switch: the toolbar row shows its two pills instead (after the rules above, so their blocks are found first). */
@media ${TASKBAR_TEXTS_IN_TOOLBAR_QUERY} {
  .editor-taskbar .${BAR_TEXTS_CLASS} { display: none; }
  .editor-toolbar .${TOOLBAR_TEXTS_CLASS} { display: inline-flex; }
}
/* The badge keeps only its count a little beyond that; its words stay its accessible name (clipped, not hidden). */
@media (max-width: ${BADGE_COUNT_ONLY_BELOW - 1}px) {
  .editor-missing-short { display: inline-block; position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .editor-missing-count { display: inline; }
}
@media (max-width: 767px) {
  /* Two rows of 36 px: «Οι ιστότοποί μου», the name, the command search, the announcement and the save status in one short word (shown
     whole: the name gives way first, ending in «…»); then ↶ ↷, «Περισσότερα», the missing count and the publish button. The empty break
     (order 5) keeps the second row's parts together whatever the name's width; the status (order 4) stays on the first row. */
  .editor-taskbar, .editor-taskbar *, .editor-toolbar, .editor-toolbar * { box-sizing: border-box; }
  .editor-taskbar { flex-wrap: wrap; gap: 0 2px; padding: 2px var(--rs-space-1); }
  /* The status is as wide as its longest word (the grid stack), so no word is cut; its 8 px dot is the spec's, a 16 px icon cost room the name needs. */
  .editor-taskbar .editor-status { order: 4; flex: none; gap: 4px; font-size: var(--rs-text-xs); }
  .editor-taskbar .editor-status svg, .editor-taskbar .editor-back-button svg { display: none; }
  .editor-taskbar .editor-status::before { content: ""; width: 8px; height: 8px; flex: none; border-radius: 50%; background: currentColor; }
  .editor-taskbar .editor-status .editor-status-short { font-size: var(--rs-text-xs); }
  .editor-taskbar .editor-bar-group .button-quiet { min-height: 36px; min-width: 30px; padding: 0.25rem 0.3rem; }
  /* «Πρώτη δημοσίευση…» with its «▾» is the widest part of row 2 (about 200 px at 16 px): a smaller type and padding keep row 2 whole at 390 px (sums: test-fixtures/task-bar-sums.ts). */
  .editor-taskbar .button-primary { font-size: var(--rs-text-sm); padding-inline: var(--rs-space-2); }
  /* With the badge's icon, «Πρώτη δημοσίευση…» still pushed the publish split onto a third row: the button shows its phone
     words («Δημοσίευση…»); the full label stays its name and tooltip (UXF2 E2E gate; WIDEST_PHONE_PUBLISH_LETTERS). */
  .editor-taskbar .editor-publish-words:has(+ .editor-publish-short) { ${CLIPPED} }
  .editor-taskbar .editor-publish-short { display: inline; }
  .editor-taskbar::before { content: ""; order: 5; flex: 0 0 100%; height: 0; }
  .editor-taskbar .editor-bar-group, .editor-taskbar > .admin-menu-button { order: 6; }
  .editor-taskbar .editor-publish-split, .editor-taskbar > .button-primary { order: 7; margin-inline-start: auto; }
  /* The count badge sits left of the publish button and takes the free space instead of it. */
  .editor-taskbar > .editor-missing-badge { order: 7; margin-inline-start: auto; gap: 0.25rem; padding-inline: var(--rs-space-1); }
  .editor-taskbar > .editor-missing-badge + .editor-publish-split { margin-inline-start: var(--rs-space-1); }
  .editor-taskbar .editor-title { flex: 1 1 0; max-width: none; }
  /* The way back says where it goes: «Οι ιστότοποί μου», as its word alone (the arrow cost the name its room). */
  .editor-taskbar .editor-icon-button.editor-back-button { display: inline-flex; width: auto; padding-inline: 2px; font-size: var(--rs-text-xs); white-space: nowrap; }
  .editor-back-word { display: inline; }
  /* The chip keeps a 36 px target with a smaller padding; its sentence is its tooltip. */
  .editor-taskbar .editor-announce-pill { min-width: 36px; justify-content: center; gap: 2px; padding-inline: 2px; }
  .editor-command-field { flex: none; width: 40px; min-height: 36px; padding: 0; justify-content: center; margin: 0; }
  .editor-command-field .editor-command-text, .editor-command-field .kit-keycaps { display: none; }
  /* One toolbar row: the page tabs scroll sideways (no scrollbar: a swipe or Tab moves them) beside the tools. */
  .editor-toolbar { flex-wrap: nowrap; gap: var(--rs-space-1); padding: 2px var(--rs-space-2); }
  .editor-toolbar > nav { flex: 1 1 0; min-width: 0; scrollbar-width: none; }
  .editor-toolbar .page-tab, .editor-toolbar .page-tab-menu { min-height: 34px; }
  .editor-toolbar .page-tab-menu { min-width: 34px; }
  .editor-toolbar-tools { margin-left: 0; flex-wrap: nowrap; gap: var(--rs-space-1); }
  .editor-device-group { display: none; }
  .editor-toolbar .editor-device-cycle { display: inline-flex; justify-content: center; }
  /* Icon only: the word cost the page strip 78 px, and the strip must keep 120 px beside the two ΕΛ / EN pills (UXF-30). The aria-label and the title still name the device. */
  .editor-toolbar .editor-device-cycle { min-width: 44px; padding-inline: 0; }
  .editor-device-cycle-word { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}
/* A narrow phone: the page strip (select + «+») takes a full line, the pills and tools sit on the next, in their order (UXF-30). */
@media (max-width: ${PHONE_TOOLBAR_WRAP_BELOW - 1}px) {
  .editor-toolbar { flex-wrap: wrap; row-gap: 0; }
  .editor-toolbar > nav { flex: 1 0 100%; }
  /* Under 600 px the tools are icons: their word is a tooltip on keyboard focus (not while their popover is open), and Esc hides it (WCAG 1.4.13). */
  .editor-tool .editor-tool-word, .editor-tool .editor-tool-short { ${CLIPPED} }
  .editor-tool:not([aria-expanded="true"]):focus-visible .editor-tool-word { ${TOOL_TIP_SHOWN} }
  .editor-tool[data-tip-hidden]:not([aria-expanded="true"]) .editor-tool-word { display: none; }
}
/* The same tooltip on hover, only where a mouse hovers: a tap on a touch screen would leave it drawn. */
@media (hover: hover) and (max-width: ${PHONE_TOOLBAR_WRAP_BELOW - 1}px) {
  .editor-tool:not([aria-expanded="true"]):hover .editor-tool-word { ${TOOL_TIP_SHOWN} }
}
/* A finger has no hover: the word stays as a caption under each icon (UXF2 V3-4, B7-06), at the editor's least size (R-174); under 360 px the line wraps. */
@media (max-width: ${PHONE_TOOLBAR_WRAP_BELOW - 1}px) and (pointer: coarse) {
  .editor-toolbar .editor-tool { flex-direction: column; justify-content: center; gap: 0; padding-inline: 2px; }
  .editor-toolbar .editor-tool .editor-tool-word:not(.editor-tool-word-long), .editor-toolbar .editor-tool .editor-tool-short { position: static; display: block; width: auto; height: auto; overflow: visible; clip-path: none; padding: 0; background: transparent; color: inherit; font-size: var(--rs-text-xs); line-height: 1.1; }
  .editor-toolbar-tools { flex-wrap: wrap; max-width: 100%; }
}
/* A finger gets 44 px (WCAG 2.5.5) on every bar and toolbar control at every width, a tablet's too (UXF2 B7-07); the sums of \`test-fixtures/task-bar-sums.ts\` count the same TOUCH_TARGET. */
@media (pointer: coarse) {
  .editor-taskbar .editor-icon-button { width: 44px; height: 44px; }
  .editor-taskbar .editor-bar-group .button-quiet, .editor-command-field, .editor-taskbar .button-primary, .editor-announce-pill, .editor-missing-badge, .editor-tool { min-height: 44px; }
  .editor-taskbar .editor-bar-group .button-quiet, .editor-command-field, .editor-announce-pill, .editor-missing-badge, .editor-tool, .editor-taskbar .editor-publish-split .editor-publish-more { min-width: 44px; }
}
/* From 768 px a tablet has the room for 44 px wide site-text pills and device buttons too (the sums count them); a phone keeps them narrow for the page strip (UXF-30). */
@media (min-width: 768px) and (pointer: coarse) {
  .editor-toolbar .kit-segmented-compact button, .editor-toolbar .${TOOLBAR_TEXTS_CLASS} .locale-tab { min-width: 44px; }
}
/* Not from 1600 px: there the labelled switch's pills are wider already. */
@media (min-width: ${TEXTS_ON_BAR_MIN_WIDTH}px) and (max-width: ${PREFERENCES_ON_BAR_MIN_WIDTH - 1}px) and (pointer: coarse) {
  .editor-taskbar .${BAR_TEXTS_CLASS} .locale-tab { min-width: 44px; }
}
@media (max-width: 767px) and (pointer: coarse) {
  /* What the all-width block above cannot say on a phone: the phone rows' own sizes here are more specific or set a width (WCAG 2.5.5). */
  .editor-command-field { width: 44px; }
  .editor-toolbar .page-tab, .editor-toolbar .page-tab-menu { min-height: 44px; }
  .editor-toolbar .page-tab-menu { min-width: 44px; }
  .editor-toolbar .${TOOLBAR_TEXTS_CLASS} .locale-tab { min-height: 44px; }
}
/* The skip link: the first stop of the Tab key, drawn only while it has the focus. */
.editor-skip-link { position: absolute; left: var(--rs-space-2); top: var(--rs-space-2); z-index: 50; padding: var(--rs-space-2) var(--rs-space-3); border-radius: var(--rs-radius-md); background: ${P.accent}; color: ${P.onAccent}; font-weight: 600; text-decoration: none; transform: translateY(-300%); }
.editor-skip-link:focus { transform: none; outline: 3px solid ${P.focus}; outline-offset: 2px; }
`;
