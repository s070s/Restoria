import { OUTLINE_LABEL, SITE_SETTINGS_LABEL, SITE_SETTINGS_SHORT_LABEL } from "@/app/admin/ui-kit/labels";
import { DASHBOARD_CRUMB } from "@/lib/editor-crumbs";
import { ui } from "@/lib/ui-text";
import { announcementChipText, announcementOnWords, missingBadgeShortWords, missingBadgeWords, textsSwitchWord } from "@/lib/task-bar-copy";
import { saveStatusLabel, saveStatusShortLabel, type SaveState } from "@/lib/save-policy";
import {
  ANNOUNCE_WORDS_MIN_WIDTH,
  BADGE_COUNT_ONLY_BELOW,
  BADGE_WORDS_MIN_WIDTH,
  COMMAND_KEYS_MIN_WIDTH,
  NARROW_BAR_BELOW,
  PHONE_TOOLBAR_WRAP_BELOW,
  PREFERENCES_ON_BAR_MIN_WIDTH,
  STATUS_SENTENCE_MIN_WIDTH,
  STATUS_SENTENCE_WIDTH_REM,
  TEXTS_ON_BAR_MIN_WIDTH,
} from "@/lib/task-bar-widths";

/**
 * Test oracle (moved out of `task-bar-widths.ts`, which keeps the widths the CSS reads): the sums that justify each width of
 * the task bar (UXF-13 review). No browser measures the bar here, so every width is calculated from the CSS: font sizes and
 * paddings of `shell-styles.ts` and `admin-styles.ts`, and the length of each Greek text. The e2e (`taskBarFitSteps`)
 * measures the real bar at the same widths; `task-bar-widths.test.ts` runs these sums against the media queries.
 *
 * Reading the sums: a part's width is its letters times the font size times `GLYPH_EM` (an average Greek letter of
 * system-ui is about 0.5 em wide, bold a little more) plus its padding, border, icon and gap. The bar needs the sum of
 * its parts, a gap between each two of them, and its own side padding; the command field and the site's name take
 * what is left, so the sum is taken with both at the least they must keep.
 */

/**
 * From this width the «on» chip says «Ανακοίνωση ενεργή» beside its dot (the state in words, never a colour alone);
 * below it the chip is its icon, drawn only while on (its sentence is its tooltip and its name). The usual bar with a
 * badge needs 941 px at 1024, 1173 at 1200 and 1214 at 1280 with the words and the command field at its icon (`task-bar-widths.test.ts`).
 */
export const ANNOUNCE_ON_WORDS_MIN_WIDTH = 1024;

/** Average advance of one letter, in em: Segoe UI Greek measures 0.53-0.58 em regular, 0.58-0.59 bold (capitals up to 0.68); the e2e is the real check. */
export const GLYPH_EM = 0.55;
const BOLD_GLYPH_EM = 0.58;
const REM_PX = 16;
/** A finger's target (WCAG 2.5.5): the `(pointer: coarse)` block of `shell-styles.ts` gives every bar control at least this at every width (UXF2 B7-07). */
export const TOUCH_TARGET = 44;
const TEXT_SM_PX = 13;
const TEXT_MD_PX = 14;
const TEXT_BASE_PX = 15;

/** Pieces of the bar, in px (each from the CSS rule named beside it). */
const BAR_SIDE_PADDING = 24; // `.editor-taskbar` padding 0.75rem both sides
const GAP_WIDE = 8; // `.editor-taskbar` gap var(--rs-space-2)
const GAP_NARROW = 4; // under `NARROW_BAR_BELOW`: var(--rs-space-1)
const ICON_BUTTON = 36; // `.editor-icon-button`: the way back and «Περισσότερα»
const UNDO_REDO_GAP = 4;
const UNDO_REDO_GROUP = 2 * 34.4 + UNDO_REDO_GAP; // two buttons (18 px icon + 14.4 padding + 2 border) and the group's gap
const ICON = 18; // `.editor-announce-pill svg`
const STATUS_ICON = 16;
const STATUS_GAP = 4.8; // 0.3rem
const CHIP_PADDING = 16; // `.editor-announce-pill` padding 0.5rem both sides
const CHIP_PADDING_WORDS = 12; // the on chip's words tier (under 1800 px): 6 px both sides, and no megaphone, so it fits the usual bar at 1024 px
const CHIP_MIN = 36; // the chip keeps a 36 px target
const CHIP_GAP = 6.4; // 0.4rem
const DOT = 8;
const BADGE_BORDER_AND_PADDING = 2 + 16;
const BADGE_GAP = 5.6; // 0.35rem
const BADGE_MIN = 36;
const PUBLISH_PADDING = 2 * 17.6 + 2; // `.button-primary` 1.1rem both sides and its border
const PUBLISH_MENU_HALF = 34; // the ▾ half: 16 + 16 padding + 2 border
/** The three switches «Κείμενα: ΕΛ EN», «Γλώσσα επεξεργαστή: ΕΛ EN» and the theme (`.locale-tab` 0.65rem padding, labels, gaps). */
const PREFERENCE_SWITCHES = 430;
/** The compact site-text switch: two pills of «ΕΛ» / «EN» (12 px letters, 0.4rem padding, 1 px border) and their gap. */
export const TEXTS_SWITCH_COMPACT = 70;
/** The two pills' gap (`.locale-tabs` 0.25rem). */
const PILLS_GAP = 4;
/** The same two pills on a touch screen from 768 px: each at least `TOUCH_TARGET` wide (UXF2 B7-07 review). */
const TEXTS_SWITCH_COMPACT_TOUCH = 2 * TOUCH_TARGET + PILLS_GAP;
/** The bar's gap that joins the switch to its neighbours. */
export const TEXTS_SWITCH_GAP = GAP_WIDE;

/** Letters of the widest label the publish button gets («Πρώτη δημοσίευση…», the first publish) and of the usual one («Δημοσίευση»). */
export const WIDEST_PUBLISH_LETTERS = 17;
export const USUAL_PUBLISH_LETTERS = 10;
/**
 * Letters of the widest words the publish button shows on a phone (under 768 px): «Δημοσίευση…», the phone's short form of
 * «Πρώτη δημοσίευση…» (`SiteMenuItem.phoneLabel`; the full label stays the button's name), or «Δημοσίευση». With the
 * full label and the badge's icon, row 2 wrapped onto a third row at 390 px (UXF2 E2E gate).
 */
export const WIDEST_PHONE_PUBLISH_LETTERS = 11;
/** The least width of the command field that still shows its icon and a few words (from 1024 px); its icon alone is `COMMAND_FIELD_ICON_ONLY`. */
export const COMMAND_FIELD_MIN_WIDE = 120;

/** A space is much narrower than a letter (Segoe UI: 0.27 em), so a text's spaces are counted apart from its letters. */
const SPACE_EM = 0.27;

function lettersWidth(text: string, pixels: number, bold = false): number {
  const spaces = text.split(" ").length - 1;
  const letters = text.length - spaces;
  return Math.ceil((letters * (bold ? BOLD_GLYPH_EM : GLYPH_EM) + spaces * SPACE_EM) * pixels);
}

/** The word «Κείμενα:» before the pills (`.ui-language-name` 13 px) and the group's 0.25rem gap: drawn at every width since UXF2 V3-4 (UXF-30 promised it, the bar hid it from 1200 to 1599 px). */
export const TEXTS_WORD_WIDTH = lettersWidth(textsSwitchWord(), TEXT_SM_PX) + 4;

/** The longest short word among the states that share a bar: a read-only site has its own bar (no publish, no badge). */
export function longestShortStatusWord(readOnly: boolean): number {
  const states: readonly SaveState[] = readOnly ? ["readonly"] : ["clean", "dirty", "saving", "error"];
  return Math.max(...states.map((state) => lettersWidth(saveStatusShortLabel(state), TEXT_SM_PX)));
}

/** The width of the save status slot at a viewport width: the sentence slot, or the icon and the longest short word. */
export function statusSlotWidth(viewport: number, readOnly = false): number {
  if (viewport >= STATUS_SENTENCE_MIN_WIDTH) return STATUS_SENTENCE_WIDTH_REM * REM_PX;
  return STATUS_ICON + STATUS_GAP + longestShortStatusWord(readOnly);
}

/** The longest sentence the slot must hold whole: every state's but a long failure (that ends in «…» and has its tooltip). */
export function longestStatusSentence(): number {
  const sentences = (["clean", "dirty", "saving", "readonly"] as const).map((state) => saveStatusLabel(state, { savedAt: Date.UTC(2026, 0, 1, 12, 34) }));
  const fixedPart = STATUS_ICON + STATUS_GAP;
  return fixedPart + Math.max(...sentences.map((sentence) => lettersWidth(sentence, TEXT_SM_PX)));
}

/** The badge's width at a viewport width, for a count with `digits` digits. */
export function badgeWidth(viewport: number, digits = 2): number {
  const count = Number("9".repeat(digits));
  if (viewport >= BADGE_WORDS_MIN_WIDTH) return BADGE_BORDER_AND_PADDING + ICON + BADGE_GAP + lettersWidth(missingBadgeWords(count), TEXT_SM_PX, true);
  if (viewport >= BADGE_COUNT_ONLY_BELOW) return BADGE_BORDER_AND_PADDING + lettersWidth(missingBadgeShortWords(count), TEXT_SM_PX, true);
  // Under 920 px the count keeps the icon (UXF2 V3-4: the badge is no bare number); the words stay its name.
  return Math.max(BADGE_MIN, BADGE_BORDER_AND_PADDING + ICON + BADGE_GAP + lettersWidth(String(count), TEXT_SM_PX, true));
}

/**
 * The announcement chip's width (0 where it is hidden). From `ANNOUNCE_WORDS_MIN_WIDTH` it says its long sentence in
 * both states; below it only while the announcement is on: the dot and «Ανακοίνωση ενεργή» from
 * `ANNOUNCE_ON_WORDS_MIN_WIDTH` (no megaphone, closer padding), the megaphone alone under it.
 */
export function chipWidth(viewport: number, announcementOn = false): number {
  if (viewport >= ANNOUNCE_WORDS_MIN_WIDTH) return CHIP_PADDING + DOT + CHIP_GAP + ICON + CHIP_GAP + lettersWidth(announcementChipText(false), TEXT_SM_PX);
  if (!announcementOn) return 0;
  if (viewport >= ANNOUNCE_ON_WORDS_MIN_WIDTH) return CHIP_PADDING_WORDS + DOT + CHIP_GAP + lettersWidth(announcementOnWords(), TEXT_SM_PX);
  return Math.max(CHIP_MIN, CHIP_PADDING + ICON);
}

/** The publish split button's width for a label of `letters` letters. */
export function publishWidth(letters: number, touch = false): number {
  const menuHalf = touch ? Math.max(PUBLISH_MENU_HALF, TOUCH_TARGET) : PUBLISH_MENU_HALF;
  return PUBLISH_PADDING + lettersWidth("x".repeat(letters), TEXT_MD_PX, true) + menuHalf;
}

export interface BarSituation {
  /** Letters of the site's name that must stay readable (before its «…»). */
  nameLetters?: number;
  /** The site's name at its real width in px (a 16rem name that does not shrink); used instead of the letters when given. */
  nameWidth?: number;
  commandFieldWidth: number;
  /** The missing badge shows (with a two-digit count). */
  badge: boolean;
  publishLetters: number;
  /** The site's announcement is on: its chip shows below 1800 px too (hidden while off). */
  announcementOn?: boolean;
  /** A coarse pointer: every control is at least `TOUCH_TARGET` (a tablet's bar, 768 px and up; a phone has its own rows, `phoneRows`). */
  touch?: boolean;
}

/** The width the bar needs at a viewport width (the sum of its parts, its gaps and its padding). */
export function taskBarNeededWidth(viewport: number, situation: BarSituation): number {
  const touch = situation.touch === true;
  const target = (width: number) => (touch ? Math.max(width, TOUCH_TARGET) : width);
  const chip = chipWidth(viewport, situation.announcementOn === true);
  const parts = [
    target(ICON_BUTTON), // the way back
    situation.nameWidth ?? lettersWidth("x".repeat((situation.nameLetters ?? 0) + 1), TEXT_BASE_PX, true), // the name and its «…»
    target(situation.commandFieldWidth),
    touch ? 2 * TOUCH_TARGET + UNDO_REDO_GAP : UNDO_REDO_GROUP,
    statusSlotWidth(viewport),
    target(ICON_BUTTON), // «Περισσότερα»
    publishWidth(situation.publishLetters, touch),
  ];
  if (chip > 0) parts.push(target(chip));
  if (situation.badge) parts.push(target(badgeWidth(viewport)));
  if (viewport >= PREFERENCES_ON_BAR_MIN_WIDTH) parts.push(PREFERENCE_SWITCHES);
  else if (viewport >= TEXTS_ON_BAR_MIN_WIDTH) parts.push((touch ? TEXTS_SWITCH_COMPACT_TOUCH : TEXTS_SWITCH_COMPACT) + TEXTS_WORD_WIDTH);
  const gap = viewport < NARROW_BAR_BELOW ? GAP_NARROW : GAP_WIDE;
  const gaps = (parts.length - 1) * gap;
  return BAR_SIDE_PADDING + parts.reduce((sum, width) => sum + width, 0) + gaps;
}

/** Phone rows (under 768 px, a touch phone's 44 px targets), in px: what each row's parts add up to. */
const PHONE_SIDE_PADDING = 8;
const PHONE_GAP = 2;
const PHONE_TEXT_PX = 12; // `--rs-text-xs`: the way-back word and the status word
const PHONE_BACK_PADDING = 2;
const PHONE_COMMAND_FIELD = 40;
const PHONE_COMMAND_FIELD_TOUCH = 44;
const PHONE_CHIP_PADDING = 4; // 2 px each side
const PHONE_CHIP_GAP = 2;
const PHONE_CHIP_MIN = 36; // the chip keeps a 36 px wide target
const PHONE_STATUS_DOT = 8;
const PHONE_STATUS_GAP = 4;
const PHONE_PUBLISH_PADDING = 8; // `.button-primary` padding-inline var(--rs-space-2) on a phone
const PHONE_BUTTON = 30; // ↶ ↷: min-width 30 with a mouse
const PHONE_BUTTON_TOUCH = 44;
const PHONE_UNDO_GROUP_GAP = 4; // `.editor-bar-group` gap var(--rs-space-1) between ↶ and ↷
const PHONE_BADGE_TO_PUBLISH = 4; // `.editor-missing-badge + .editor-publish-split` margin var(--rs-space-1), on top of the row's gap

export interface PhoneRows {
  /** What row 1 needs without the site's name; the name gets the rest of the viewport. */
  rowOneFixed: number;
  /** Row 2 whole: ↶ ↷, «Περισσότερα», the count badge and the publish button. */
  rowTwo: number;
}

/**
 * The two rows of the phone's task bar for a viewport (`touch`: 44 px targets). Row 2 never wraps while `rowTwo` fits.
 * Row 2 is summed as the browser lays it out: ↶ ↷ in their group, «Περισσότερα», the badge, the badge's margin and the
 * publish split, with a gap between each two (the old sum counted one gap per part and missed the group's and the
 * margin's, 1 px short of the real row that wrapped).
 */
export function phoneRows(touch: boolean, publishLetters: number = WIDEST_PHONE_PUBLISH_LETTERS): PhoneRows {
  const back = lettersWidth(ui(DASHBOARD_CRUMB), PHONE_TEXT_PX) + 2 * PHONE_BACK_PADDING;
  const command = touch ? PHONE_COMMAND_FIELD_TOUCH : PHONE_COMMAND_FIELD;
  const chip = Math.max(PHONE_CHIP_MIN, PHONE_CHIP_PADDING + DOT + PHONE_CHIP_GAP + ICON);
  const status = PHONE_STATUS_DOT + PHONE_STATUS_GAP + longestPhoneStatusWord();
  const rowOneParts = [back, command, chip, status];
  const rowOneFixed = PHONE_SIDE_PADDING + rowOneParts.length * PHONE_GAP + rowOneParts.reduce((sum, width) => sum + width, 0);
  const button = touch ? PHONE_BUTTON_TOUCH : PHONE_BUTTON;
  const publish = lettersWidth("x".repeat(publishLetters), TEXT_SM_PX, true) + 2 * PHONE_PUBLISH_PADDING + 2 + (touch ? PHONE_BUTTON_TOUCH : PUBLISH_MENU_HALF);
  const badge = phoneBadgeWidth(touch);
  const undoGroup = 2 * button + PHONE_UNDO_GROUP_GAP;
  const rowTwoParts = [undoGroup, touch ? PHONE_BUTTON_TOUCH : ICON_BUTTON, badge, publish];
  const rowTwoGaps = (rowTwoParts.length - 1) * PHONE_GAP + PHONE_BADGE_TO_PUBLISH;
  const rowTwo = PHONE_SIDE_PADDING + rowTwoGaps + rowTwoParts.reduce((sum, width) => sum + width, 0);
  return { rowOneFixed, rowTwo };
}

/** The phone badge's sides: a 1 px border and `padding-inline: var(--rs-space-1)` each side, and its 0.25rem gap. */
const PHONE_BADGE_SIDES = 2 + 2 * 4;
const PHONE_BADGE_GAP = 4;

/** The phone's badge: its icon beside a two-digit count (UXF2 V3-4, B3-11: no bare number), at least a 36 / 44 px target. */
export function phoneBadgeWidth(touch: boolean): number {
  const iconAndCount = PHONE_BADGE_SIDES + ICON + PHONE_BADGE_GAP + lettersWidth("99", TEXT_SM_PX, true);
  return Math.max(touch ? PHONE_BUTTON_TOUCH : BADGE_MIN, iconAndCount);
}

function longestPhoneStatusWord(): number {
  return longestShortStatusWord(false) * (PHONE_TEXT_PX / TEXT_SM_PX);
}

/** The phone's toolbar row (under 768 px), in px: its side padding and gap, and a tool button (18 px icon, 12 px padding each side, 1 px border). */
const PHONE_TOOLBAR_PADDING = 16; // `.editor-toolbar` padding-inline var(--rs-space-2) both sides
const PHONE_TOOLBAR_GAP = 4; // `.editor-toolbar` and `.editor-toolbar-tools` gap var(--rs-space-1)
const TOOL_ICON_BUTTON = 44;
const TOOL_ICON_GAP = 4; // `.editor-tool` gap before its word
const TEXT_PILLS_PHONE = 70; // the «ΕΛ» «EN» pills (measured 67.7 px)
/** What the page strip keeps for its buttons on a phone: the active page's ⋯ and «+» (44 px each with a finger, 30 / 36 with a mouse) and the strip's two gaps. */
export const PHONE_STRIP_BUTTONS_TOUCH = 2 * 44 + 2 * 4;
export const PHONE_STRIP_BUTTONS_MOUSE = 30 + 36 + 2 * 4;
/** The least width the page strip (`<nav>`) must keep on a phone, beside the pills, the device button and the two tools. */
export const PHONE_STRIP_MIN_WIDTH = 120;

/** The least the page select keeps once the strip has its own line (the open page's name must read). */
export const PHONE_SELECT_MIN_WIDTH = 200;
/** The width the page select gets on the strip's own line: the line minus the row's padding, the select's ⋯ and «+» buttons and the strip's two gaps. */
export function phoneSelectWidth(viewport: number): number {
  return viewport - PHONE_TOOLBAR_PADDING - PHONE_STRIP_BUTTONS_TOUCH;
}
/** The caption under a tool's icon on a finger (under `PHONE_TOOLBAR_WRAP_BELOW`): `--rs-text-xs` (the editor's least size, R-174), 2 px padding and a 1 px border each side. */
const CAPTION_PX = 12;
const CAPTION_PADDING_AND_BORDER = 2 * 2 + 2;
/** The words of the tools: «Ενότητες», and «Ρυθμίσεις» (the short form of «Ρυθμίσεις ιστότοπου», shown under `TEXTS_ON_BAR_MIN_WIDTH`). */
const OUTLINE_WORD = OUTLINE_LABEL;
const SETTINGS_SHORT_WORD = SITE_SETTINGS_SHORT_LABEL;
const SETTINGS_LONG_WORD = SITE_SETTINGS_LABEL;
/** The three compact icon buttons of the device switch (768 to 1199 px): 36 px each and their 4 px gaps (an estimate; the e2e measures the real row). */
const DEVICE_GROUP_COMPACT = 3 * 36 + 2 * 4;
const DEVICE_GROUP_COMPACT_TOUCH = 3 * TOUCH_TARGET + 2 * 4;
const TOOLBAR_PADDING_WIDE = 24; // `.editor-toolbar` padding var(--rs-space-3) both sides, from 768 px
const TOOLBAR_GAP_WIDE = 8;
/** From this width the device switch is its three compact buttons (under it the one cycling button: the phone). */
const ONE_ROW_TOOLBAR_FROM = 768;

/** A tool button with its word beside the icon (the words show from 600 px). */
function toolWithWord(word: string): number {
  return TOOL_ICON_BUTTON + TOOL_ICON_GAP + lettersWidth(ui(word), TEXT_SM_PX);
}

/**
 * Test oracle on purpose (UXF3-C6-05): the sums the bar's media queries must keep; `task-bar-widths.test.ts` runs them, and nothing in the
 * shipped code calls them (the CSS holds the real widths, the e2e measures them).
 * The width the second line (pills and tools) needs under 600 px: icons with a mouse, and on a finger (`touch`) the words
 * as captions under the icons. It fits from 360 px with captions; a narrower line wraps (the CSS), so nothing scrolls sideways.
 */
export function phoneToolsLineWidth(touch: boolean): number {
  const caption = (word: string) => Math.max(TOOL_ICON_BUTTON, lettersWidth(ui(word), CAPTION_PX) + CAPTION_PADDING_AND_BORDER);
  const tool = (word: string) => (touch ? caption(word) : TOOL_ICON_BUTTON);
  const tools = [TEXT_PILLS_PHONE + TEXTS_WORD_WIDTH, TOOL_ICON_BUTTON, tool(OUTLINE_WORD), tool(SETTINGS_SHORT_WORD)];
  return PHONE_TOOLBAR_PADDING + tools.reduce((sum, width) => sum + width, 0) + (tools.length - 1) * PHONE_TOOLBAR_GAP;
}

/**
 * The width the page strip gets in a phone's toolbar row: the viewport minus the row's padding, the strip's gap and the
 * tools (pills with their word, the device button, «Ενότητες», «Ρυθμίσεις», their gaps). `wordLetters`: the letters of the
 * word the device button still shows (0: an icon only; before the re-review it showed the longest, 11 letters). From
 * `PHONE_TOOLBAR_WRAP_BELOW` the two tools show their words (UXF2 V3-4); under it they are icons.
 */
export function phoneStripWidth(viewport: number, wordLetters: number): number {
  const word = wordLetters > 0 ? TOOL_ICON_GAP + lettersWidth("x".repeat(wordLetters), TEXT_SM_PX) : 0;
  const withWords = viewport >= PHONE_TOOLBAR_WRAP_BELOW;
  const outline = withWords ? toolWithWord(OUTLINE_WORD) : TOOL_ICON_BUTTON;
  const settings = withWords ? toolWithWord(SETTINGS_SHORT_WORD) : TOOL_ICON_BUTTON;
  const tools = [TEXT_PILLS_PHONE + TEXTS_WORD_WIDTH, TOOL_ICON_BUTTON + word, outline, settings];
  const toolsWidth = tools.reduce((sum, width) => sum + width, 0) + (tools.length - 1) * PHONE_TOOLBAR_GAP;
  return viewport - PHONE_TOOLBAR_PADDING - PHONE_TOOLBAR_GAP - toolsWidth;
}

/**
 * Test oracle on purpose (UXF3-C6-05, see `phoneToolsLineWidth`).
 * The width the page strip keeps in the toolbar row from 600 to 1199 px (the tools with their words; the site-text pills
 * only under `TEXTS_ON_BAR_MIN_WIDTH`, where the bar has no room for them). It must stay at `PHONE_STRIP_MIN_WIDTH`;
 * `touch`: a coarse pointer's 44 px pills and device buttons.
 */
export function toolbarStripWidth(viewport: number, touch = false): number {
  if (viewport < ONE_ROW_TOOLBAR_FROM) return phoneStripWidth(viewport, 0);
  // A touch screen's pills and device buttons are at least TOUCH_TARGET wide from 768 px (UXF2 B7-07 review).
  const textPills = touch ? Math.max(TEXT_PILLS_PHONE, TEXTS_SWITCH_COMPACT_TOUCH) : TEXT_PILLS_PHONE;
  const deviceGroup = touch ? DEVICE_GROUP_COMPACT_TOUCH : DEVICE_GROUP_COMPACT;
  const pills = viewport < TEXTS_ON_BAR_MIN_WIDTH ? [textPills + TEXTS_WORD_WIDTH] : [];
  const settings = toolWithWord(viewport < TEXTS_ON_BAR_MIN_WIDTH ? SETTINGS_SHORT_WORD : SETTINGS_LONG_WORD);
  const tools = [...pills, deviceGroup, toolWithWord(OUTLINE_WORD), settings];
  const toolsWidth = tools.reduce((sum, width) => sum + width, 0) + (tools.length - 1) * TOOLBAR_GAP_WIDE;
  return viewport - TOOLBAR_PADDING_WIDE - TOOLBAR_GAP_WIDE - toolsWidth;
}

/** The command field's own parts: its border, padding (var(--rs-space-3) both sides), icon and gap; and the «Ctrl K» hint with its gap. */
const COMMAND_FIELD_CHROME = 2 + 2 * 12 + ICON + 8;
const COMMAND_FIELD_MAX = 32 * REM_PX;
const COMMAND_KEYS_WIDTH = lettersWidth("Ctrl K", 12) + 2 * 5.6 + 2 + 8;

/** Test oracle on purpose (UXF3-C6-05, see `phoneToolsLineWidth`). How many letters of its placeholder the command field shows at a width, with the room the rest of the bar leaves it (and the «Ctrl K» hint from `COMMAND_KEYS_MIN_WIDTH`). */
export function commandFieldLetters(viewport: number, situation: Omit<BarSituation, "commandFieldWidth">): number {
  const needed = taskBarNeededWidth(viewport, { ...situation, commandFieldWidth: 0 });
  const room = Math.min(viewport - needed, COMMAND_FIELD_MAX);
  const keys = viewport >= COMMAND_KEYS_MIN_WIDTH ? COMMAND_KEYS_WIDTH : 0;
  return (room - COMMAND_FIELD_CHROME - keys) / (GLYPH_EM * TEXT_BASE_PX);
}
