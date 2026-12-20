/**
 * Where the task bar's long words give way: the widths the editor's CSS media queries and flex weights read (`shell-styles.ts`).
 * The sums that justify each width (letters times font size, paddings, gaps) are a test oracle, not shipped code: they live
 * in `src/lib/test-fixtures/task-bar-sums.ts` and `task-bar-widths.test.ts` runs them. The e2e (`taskBarFitSteps`) measures the
 * real bar at the same widths.
 */

/** From this width the save status shows its sentence (a slot of `STATUS_SENTENCE_WIDTH_REM`); below it one short word. */
export const STATUS_SENTENCE_MIN_WIDTH = 1200;
/** From this width the «Τι λείπει» badge says «Τι λείπει: 3» with its icon; below it «3 λείπουν», and under `BADGE_COUNT_ONLY_BELOW` just the count. */
export const BADGE_WORDS_MIN_WIDTH = 1280;
/**
 * Under this width the badge shows only its count (its words stay its accessible name and its tooltip). Not 900: with
 * honest Segoe UI widths the worst case (two-digit badge, «Πρώτη δημοσίευση…», a 16 letter name) needs 902 px with the
 * short words at wide gaps, so the count alone holds a little longer than the narrow gaps and the bottom sheet do.
 */
export const BADGE_COUNT_ONLY_BELOW = 920;
/** Under this width the bar's gaps narrow, and the inspector is a bottom sheet (the `min-width: 900px` rules). */
export const NARROW_BAR_BELOW = 900;
/** From this width the announcement chip says its 31-letter sentence, on or off; below it the chip shows only while the announcement is on (UXF2 V3-4). */
export const ANNOUNCE_WORDS_MIN_WIDTH = 1800;
/** From this width the command field shows its «Ctrl K» hint; below it the placeholder keeps the room (UXF2 V3-4). */
export const COMMAND_KEYS_MIN_WIDTH = 1440;
/** From this width the bar lists its three preference switches itself (`TASKBAR_PREFERENCES_IN_MENU_QUERY`). */
export const PREFERENCES_ON_BAR_MIN_WIDTH = 1600;
/**
 * From this width the site-text switch «Κείμενα:» ΕΛ | EN stays on the bar by itself, as two small pills with its word (it
 * is the one switch that changes what the Owner sees in the preview; UXF-30; the word is drawn at every width since
 * UXF2 V3-4, `TEXTS_WORD_WIDTH`). The tier of `STATUS_SENTENCE_MIN_WIDTH`: the worst case needs 994 px there, 1072 px with
 * the pills and 1134 px with the word too. Below it the bar has no room for them (768 px: 746 px needed already, a 16rem
 * name at 1024 px: 1019 px), so the toolbar row draws them; from `PREFERENCES_ON_BAR_MIN_WIDTH` it is the labelled switch.
 */
export const TEXTS_ON_BAR_MIN_WIDTH = 1200;
/** The widest slot of the save sentence, in rem: it holds the longest sentence but a long failure, which ends in «…». */
export const STATUS_SENTENCE_WIDTH_REM = 14;
/**
 * The least the site's name keeps, in em (about 8 letters and «…»; its full text is its tooltip): from 768 px. From
 * 1024 px the name gives way only after the command field is at its icon (UXF2 V3-4 review: with the on chip's words a
 * long name pushed the bar off screen at 1024, 1200-1321 and 1600-1619 px).
 */
export const NAME_LEAST_EM = 5.5;
/**
 * The bar gives way in three steps, by flex-shrink: the command field down to its icon, then the site's name down to
 * `NAME_LEAST_EM`, and last the save status, whose sentence or short word then ends in «…» (a wider font than the sums
 * assume, as on Linux, pushed the bar off screen while the status was rigid). Each weight is so heavy beside the next
 * that the next part loses no layout pixel while the one before still shrinks. The status keeps flex-shrink 1: a lone
 * flexible item whose factor is under 1 absorbs only that fraction of the overflow (CSS Flexbox §9.7), so the order is
 * made with weights above 1, never with a tiny one (UXF2 V3-4 re-review).
 */
export const NAME_SHRINK_WEIGHT = 100000;
/** The command field's flex-shrink from 1024 px (see `NAME_SHRINK_WEIGHT`). */
export const FIELD_SHRINK_WEIGHT = 100000 * NAME_SHRINK_WEIGHT;

/** The command field's width at its icon alone (from 1024 px it keeps at least that; its name stays its aria-label). */
export const COMMAND_FIELD_ICON_ONLY = 40;

/** Under this width the toolbar row wraps: the page strip takes a full line, the pills and tools sit on the next (UXF-30 re-review 2). */
export const PHONE_TOOLBAR_WRAP_BELOW = 600;
