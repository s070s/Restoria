import assert from "node:assert/strict";
import { test } from "node:test";
import { ADMIN_STYLES } from "@/app/admin/admin-styles";
import { DEVICE_LABELS } from "@/app/admin/live-preview";
import { ADMIN_TOKENS_CSS } from "@/lib/admin-palette";
import { SHELL_STYLES } from "@/app/admin/shell/shell-styles";
import { UI_KIT_STYLES } from "@/app/admin/ui-kit/styles";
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
} from "./task-bar-widths";
import {
  ANNOUNCE_ON_WORDS_MIN_WIDTH,
  COMMAND_FIELD_MIN_WIDE,
  TEXTS_WORD_WIDTH,
  TOUCH_TARGET,
  TEXTS_SWITCH_COMPACT,
  TEXTS_SWITCH_GAP,
  USUAL_PUBLISH_LETTERS,
  WIDEST_PHONE_PUBLISH_LETTERS,
  WIDEST_PUBLISH_LETTERS,
  longestStatusSentence,
  statusSlotWidth,
  phoneBadgeWidth,
  phoneRows,
  phoneStripWidth,
  phoneSelectWidth,
  phoneToolsLineWidth,
  PHONE_SELECT_MIN_WIDTH,
  PHONE_STRIP_BUTTONS_MOUSE,
  PHONE_STRIP_BUTTONS_TOUCH,
  PHONE_STRIP_MIN_WIDTH,
  chipWidth,
  commandFieldLetters,
  taskBarNeededWidth,
  toolbarStripWidth,
} from "./test-fixtures/task-bar-sums";

/**
 * UXF-13 review, finding 1: the task bar must fit at every width from 768 px. No browser measures it here, so the
 * widths of the parts are summed from the CSS and the texts (`test-fixtures/task-bar-sums.ts`), and the media queries of
 * `shell-styles.ts` are checked to use the very same widths. The e2e (`taskBarFitSteps`) measures the real bar.
 */

/** Widths the e2e measures, and the edges of each tier of the bar. */
const CHECKED_WIDTHS = [768, 899, 900, 919, 920, 1023, 1024, 1199, 1200, 1279, 1280, 1439, 1599, 1600, 1799, 1800, 1920] as const;
const READABLE_NAME_LETTERS = 16;
/** In the worst case (the badge shown, the longest publish label) a 768 px bar may squeeze the name, never below this. */
const SQUEEZED_NAME_LETTERS = 8;

function mediaBlock(query: string): string {
  const start = SHELL_STYLES.indexOf(`@media ${query} {`);
  assert.ok(start >= 0, `no @media ${query} block`);
  const next = SHELL_STYLES.indexOf("\n@media", start + 1);
  return SHELL_STYLES.slice(start, next < 0 ? undefined : next);
}

test("the publish label lengths are those of the real labels", () => {
  assert.equal(WIDEST_PUBLISH_LETTERS, "Πρώτη δημοσίευση…".length);
  assert.equal(USUAL_PUBLISH_LETTERS, "Δημοσίευση".length);
});

test("the task bar fits at every width from 768 px in the usual case, with a readable name and a command field with words", () => {
  for (const width of CHECKED_WIDTHS) {
    const commandFieldWidth = width >= 1024 ? COMMAND_FIELD_MIN_WIDE : COMMAND_FIELD_ICON_ONLY;
    const needed = taskBarNeededWidth(width, { nameLetters: READABLE_NAME_LETTERS, commandFieldWidth, badge: false, publishLetters: USUAL_PUBLISH_LETTERS });
    assert.ok(needed <= width, `${width} px: the bar needs ${Math.ceil(needed)} px`);
  }
});

test("the task bar fits in the worst case too (badge with two digits, «Πρώτη δημοσίευση…»): a readable name from 900 px, a squeezed one at 768", () => {
  for (const width of CHECKED_WIDTHS) {
    const nameLetters = width >= 900 ? READABLE_NAME_LETTERS : SQUEEZED_NAME_LETTERS;
    const needed = taskBarNeededWidth(width, { nameLetters, commandFieldWidth: COMMAND_FIELD_ICON_ONLY, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS });
    assert.ok(needed <= width, `${width} px: the bar needs ${Math.ceil(needed)} px`);
  }
});

test("a 16rem site name that does not shrink (1024 to 1199 px) still fits, in the worst case (UXF-13 re-review L1)", () => {
  const sixteenRem = 16 * 16;
  for (const width of [1024, 1199]) {
    const needed = taskBarNeededWidth(width, { nameWidth: sixteenRem, commandFieldWidth: COMMAND_FIELD_ICON_ONLY, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS });
    assert.ok(needed <= width, `${width} px: the bar needs ${Math.ceil(needed)} px`);
  }
});

test("each long word is allowed only where its sum fits, and the next width down would not fit it", () => {
  const worst = (width: number, nameLetters: number) => taskBarNeededWidth(width, { nameLetters, commandFieldWidth: COMMAND_FIELD_MIN_WIDE, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS });
  // The chip's sentence adds about 220 px: it comes only where the bar still keeps its command field with words.
  assert.ok(worst(ANNOUNCE_WORDS_MIN_WIDTH, READABLE_NAME_LETTERS) <= ANNOUNCE_WORDS_MIN_WIDTH);
  assert.ok(ANNOUNCE_WORDS_MIN_WIDTH >= PREFERENCES_ON_BAR_MIN_WIDTH, "the three switches are on the bar before the chip says its sentence");
  // Showing the sentence at the preference switches' width (1600 px) would not fit.
  const sentenceExtra = taskBarNeededWidth(ANNOUNCE_WORDS_MIN_WIDTH, { nameLetters: 16, commandFieldWidth: 120, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS }) - taskBarNeededWidth(ANNOUNCE_WORDS_MIN_WIDTH - 1, { nameLetters: 16, commandFieldWidth: 120, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS });
  assert.ok(sentenceExtra > 150, `the chip's sentence adds ${Math.ceil(sentenceExtra)} px`);
  assert.ok(worst(PREFERENCES_ON_BAR_MIN_WIDTH, READABLE_NAME_LETTERS) + sentenceExtra > PREFERENCES_ON_BAR_MIN_WIDTH, "the sentence at 1600 px would overflow the worst case");
  assert.ok(BADGE_WORDS_MIN_WIDTH > STATUS_SENTENCE_MIN_WIDTH && BADGE_COUNT_ONLY_BELOW < 1024);
});

test("the save status slot holds its longest sentence whole; its short words are stacked in one cell, so no word is cut", () => {
  const slot = STATUS_SENTENCE_WIDTH_REM * 16;
  assert.ok(longestStatusSentence() <= slot, `the longest sentence needs ${Math.ceil(longestStatusSentence())} px of ${slot}`);
  const styles = SHELL_STYLES;
  assert.ok(styles.includes(`width: ${STATUS_SENTENCE_WIDTH_REM}rem;`), "the sentence slot is that wide");
  assert.match(styles, /\.editor-status-short \{[^}]*grid-area: 1 \/ 1;/, "every short word sits in the same grid cell");
  assert.match(styles, /\.editor-status-short:not\(\[data-current="true"\]\) \{ visibility: hidden; \}/, "the words of other states only size the slot");
  assert.match(styles, /\.editor-status\[data-save-state="readonly"\] \.editor-status-short:not\(\[data-current="true"\]\)/, "a read-only bar sizes itself by its own word");
  assert.ok(mediaBlock(`(max-width: ${STATUS_SENTENCE_MIN_WIDTH - 1}px)`).includes(".editor-taskbar .editor-status { width: auto; }"), "below the sentence the slot is as wide as its longest word");
});

test("the media queries use the widths of the sums", () => {
  assert.ok(mediaBlock(`(max-width: ${ANNOUNCE_WORDS_MIN_WIDTH - 1}px)`).includes(".editor-announce-pill .editor-pill-word { display: none; }"), "the chip's sentence from the wide width only");
  const badgeShort = mediaBlock(`(max-width: ${BADGE_WORDS_MIN_WIDTH - 1}px)`);
  assert.ok(badgeShort.includes(".editor-missing-wide { display: none; }") && badgeShort.includes(".editor-missing-short { display: inline; }"), "the badge's words from the wide width only");
  // UXF2 V3-4 (B3-11): the icon gives way to the short words only from 920 px; under it the badge is icon and count.
  assert.ok(mediaBlock(`(min-width: ${BADGE_COUNT_ONLY_BELOW}px) and (max-width: ${BADGE_WORDS_MIN_WIDTH - 1}px)`).includes(".editor-missing-badge svg { display: none; }"), "the icon is hidden between 920 and 1279 px only");
  const badgeCount = mediaBlock(`(max-width: ${BADGE_COUNT_ONLY_BELOW - 1}px)`);
  assert.ok(badgeCount.includes(".editor-missing-count { display: inline; }"), "under 920 px the badge shows its count");
  assert.ok(mediaBlock(`(max-width: ${NARROW_BAR_BELOW - 1}px)`).includes("gap: var(--rs-space-1)"), "under 900 px the bar's gaps narrow");
});

test("UXF-30: the site-text switch is on the bar from 1200 px, where the worst case still fits with it; below, the pills would not fit, so «Περισσότερα» lists it", () => {
  const worstAt = (width: number, extra: Partial<Parameters<typeof taskBarNeededWidth>[1]> = {}) =>
    taskBarNeededWidth(width, { nameLetters: READABLE_NAME_LETTERS, commandFieldWidth: COMMAND_FIELD_ICON_ONLY, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS, ...extra });
  const pills = TEXTS_SWITCH_COMPACT + TEXTS_WORD_WIDTH + TEXTS_SWITCH_GAP; // UXF2 V3-4: with the word «Κείμενα:»
  assert.equal(TEXTS_ON_BAR_MIN_WIDTH, STATUS_SENTENCE_MIN_WIDTH, "it joins at the tier edge the other sums are checked at");
  // The sums of the tier already count the pills (`taskBarNeededWidth`), and they fit (the tests above).
  const added = worstAt(TEXTS_ON_BAR_MIN_WIDTH) - worstAt(TEXTS_ON_BAR_MIN_WIDTH - 1);
  const widerStatus = statusSlotWidth(TEXTS_ON_BAR_MIN_WIDTH) - statusSlotWidth(TEXTS_ON_BAR_MIN_WIDTH - 1);
  assert.ok(Math.abs(added - widerStatus - pills) < 0.01, `from 1200 px the sum counts the pills exactly (${added} = ${widerStatus} + ${pills})`);
  // Under it they do not fit: a 16rem name at 1024 px, and the squeezed 768 px bar.
  assert.ok(worstAt(1024, { nameLetters: undefined, nameWidth: 16 * 16 }) + pills > 1024, "1024 px, a 16rem name");
  assert.ok(worstAt(768, { nameLetters: SQUEEZED_NAME_LETTERS }) + pills > 768, "768 px");
  assert.ok(taskBarNeededWidth(PREFERENCES_ON_BAR_MIN_WIDTH, { nameLetters: READABLE_NAME_LETTERS, commandFieldWidth: COMMAND_FIELD_ICON_ONLY, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS }) <= PREFERENCES_ON_BAR_MIN_WIDTH, "the labelled switches at 1600 px");
});

test("the phone's rows: row 1 leaves the name 8 letters, row 2 never wraps (the 144 px ceiling of UXF-04), with a mouse and with a finger", () => {
  const phoneWidth = 390;
  // Eight letters of the bold 15 px name at the module's honest 0.58 em. Measured in Segoe UI Bold, eight lowercase Greek letters
  // with the «…» are 82.5 px (capitals 92); the sum keeps a few px more than the real bar, so the e2e checks the real name.
  const eightLetters = 8 * 15 * 0.58;
  for (const touch of [false, true]) {
    const rows = phoneRows(touch);
    const room = phoneWidth - rows.rowOneFixed;
    assert.ok(room >= eightLetters, `${touch ? "touch" : "mouse"}: the name keeps ${Math.floor(room)} px, needs ${Math.ceil(eightLetters)}`);
    assert.ok(rows.rowTwo <= phoneWidth, `${touch ? "touch" : "mouse"}: row 2 needs ${Math.ceil(rows.rowTwo)} px of ${phoneWidth}`);
  }
});

test("UXF-30 re-review: on a phone the device button is an icon, so on one line the page strip keeps 120 px from 600 to 767 px and its «+» is not cut", () => {
  const phoneBlock = mediaBlock("(max-width: 767px)");
  const wordHidden = /\.editor-device-cycle-word \{[^}]*clip-path: inset\(50%\)/.test(phoneBlock);
  assert.ok(wordHidden, "the phone block hides the device button's word");
  assert.match(phoneBlock, /\.editor-toolbar \.editor-device-cycle \{ min-width: 44px; padding-inline: 0; \}/);
  for (const viewport of [PHONE_TOOLBAR_WRAP_BELOW, 767]) {
    const strip = phoneStripWidth(viewport, wordHidden ? 0 : DEVICE_LABELS.desktop.length);
    assert.ok(strip >= PHONE_STRIP_MIN_WIDTH, `${viewport} px: the page strip gets ${Math.floor(strip)} px, needs ${PHONE_STRIP_MIN_WIDTH}`);
    // The select sits beside the active page's ⋯ and «+»: those are cut when the strip is narrower than they are.
    assert.ok(strip >= PHONE_STRIP_BUTTONS_TOUCH, `${viewport} px: the «+» is cut (${Math.floor(strip)} < ${PHONE_STRIP_BUTTONS_TOUCH})`);
  }
  // With the word and the strip on the tools' line at 360 px the strip would be too narrow (the state before the wrap).
  assert.ok(phoneStripWidth(360, DEVICE_LABELS.desktop.length) < PHONE_STRIP_MIN_WIDTH, "the word costs the strip its room");
  assert.ok(PHONE_STRIP_BUTTONS_MOUSE < PHONE_STRIP_BUTTONS_TOUCH);
});

test("UXF-30 re-review 2: under 600 px the page strip has a line of its own (select at least 200 px at 320, 360 and 390 px) and the tools' line fits", () => {
  const wrap = mediaBlock(`(max-width: ${PHONE_TOOLBAR_WRAP_BELOW - 1}px)`);
  assert.match(wrap, /\.editor-toolbar \{ flex-wrap: wrap;/, "the toolbar wraps");
  assert.match(wrap, /\.editor-toolbar > nav \{ flex: 1 0 100%; \}/, "the page strip takes the whole line");
  for (const viewport of [320, 360, 390]) {
    const select = phoneSelectWidth(viewport);
    assert.ok(select >= PHONE_SELECT_MIN_WIDTH, `${viewport} px: the page select gets ${Math.floor(select)} px, needs ${PHONE_SELECT_MIN_WIDTH}`);
    assert.ok(phoneToolsLineWidth(false) <= viewport, `${viewport} px: the tools' line needs ${Math.ceil(phoneToolsLineWidth(false))} px`);
  }
  // Without the wrap the strip shares the line with the tools (the state before this fix): the select would be far under 200 px.
  for (const viewport of [360, 390]) assert.ok(phoneStripWidth(viewport, 0) - PHONE_STRIP_BUTTONS_TOUCH < PHONE_SELECT_MIN_WIDTH, `${viewport} px: no wrap leaves under 200 px`);
});

/** UXF2 V3-4: the usual case at one width: the readable name, a badge, the usual publish label; the command field gives way first, down to its icon. */
const usualWithBadge = (width: number, extra: Partial<Parameters<typeof taskBarNeededWidth>[1]> = {}) =>
  taskBarNeededWidth(width, { nameLetters: READABLE_NAME_LETTERS, commandFieldWidth: COMMAND_FIELD_ICON_ONLY, badge: true, publishLetters: USUAL_PUBLISH_LETTERS, ...extra });

test("V3-4 (B3-07, B7-03): below 1800 px the chip is hidden while off; while on it says «Ανακοίνωση ενεργή» from 1024 px, and that fits at 1024 and 1280 px", () => {
  const below = mediaBlock(`(max-width: ${ANNOUNCE_WORDS_MIN_WIDTH - 1}px)`);
  assert.ok(below.includes('.editor-announce-pill[data-on="false"] { display: none; }'), "the off chip is hidden");
  assert.ok(below.includes(".editor-announce-pill .editor-pill-short { display: inline; }"), "the on chip's short words show");
  assert.equal(ANNOUNCE_ON_WORDS_MIN_WIDTH, 1024, "the 1023 px block below is this width");
  const iconOnly = mediaBlock("(max-width: 1023px)");
  assert.ok(iconOnly.includes(".editor-taskbar .editor-announce-pill .editor-pill-short, .editor-taskbar .editor-announce-dot { display: none; }"), "under the words' width the chip is its icon, no colour-only dot");
  assert.equal(chipWidth(1279, false), 0, "an off chip takes no room");
  assert.ok(chipWidth(ANNOUNCE_WORDS_MIN_WIDTH, false) > 0, "the long sentence shows in both states from 1800 px");
  assert.ok(chipWidth(ANNOUNCE_ON_WORDS_MIN_WIDTH, true) > chipWidth(ANNOUNCE_ON_WORDS_MIN_WIDTH - 1, true) + 100, "the words are about 150 px");
  for (const width of [1024, 1280]) {
    const needed = usualWithBadge(width, { announcementOn: true });
    assert.ok(needed <= width, `${width} px: the bar with the on chip's words needs ${Math.ceil(needed)} px`);
  }
});

test("V3-4 (B3-04): «Κείμενα:» is on the site-text switch at every width: the bar fits at 1200 and 1280 px with it, the toolbar row from 600 to 1199 px keeps the page strip its room", () => {
  assert.ok(!/editor-texts-name \{ display: none; \}/.test(SHELL_STYLES), "no rule hides the word");
  for (const width of [1200, 1280]) {
    const needed = usualWithBadge(width, { announcementOn: true });
    assert.ok(needed <= width, `${width} px: the bar with the word needs ${Math.ceil(needed)} px`);
    const worst = taskBarNeededWidth(width, { nameLetters: READABLE_NAME_LETTERS, commandFieldWidth: COMMAND_FIELD_ICON_ONLY, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS });
    assert.ok(worst <= width, `${width} px: the worst case with the word needs ${Math.ceil(worst)} px`);
  }
  assert.ok(TEXTS_WORD_WIDTH > 50 && TEXTS_WORD_WIDTH < 80, `the word «Κείμενα:» is about 60 px (${TEXTS_WORD_WIDTH})`);
  for (const width of [600, 768, 1024, 1199]) {
    const strip = toolbarStripWidth(width);
    assert.ok(strip >= PHONE_STRIP_MIN_WIDTH, `${width} px: the page strip gets ${Math.floor(strip)} px, needs ${PHONE_STRIP_MIN_WIDTH}`);
  }
});

test("V3-4 (B3-11): the tools keep their words from 600 px (the short «Ρυθμίσεις» below 1200); only under 600 px they are icons, captions on a finger", () => {
  const down = mediaBlock("(max-width: 1199px)");
  assert.ok(down.includes(".editor-tool .editor-tool-short { display: inline; }"), "the short word of the settings tool shows below 1200 px");
  assert.doesNotMatch(down, /\.editor-tool \.editor-tool-word \{ position: absolute/, "the outline word is not hidden by the 1200 px rule");
  const phone = mediaBlock(`(max-width: ${PHONE_TOOLBAR_WRAP_BELOW - 1}px)`);
  assert.match(phone, /\.editor-tool \.editor-tool-word, \.editor-tool \.editor-tool-short \{ position: absolute;/, "under 600 px the words are clipped (the tooltip shows them)");
  const caption = mediaBlock(`(max-width: ${PHONE_TOOLBAR_WRAP_BELOW - 1}px) and (pointer: coarse)`);
  assert.match(caption, /\.editor-toolbar \.editor-tool \{ flex-direction: column;/, "a caption under the icon on a finger");
  // V3-4 review: the caption is the editor's least text size (R-174, `editor-text-size.test.ts`), not 10 px.
  assert.match(caption, /font-size: var\(--rs-text-xs\)/, "12 px caption");
  for (const viewport of [360, 390]) assert.ok(phoneToolsLineWidth(true) <= viewport, `${viewport} px: the tools' line with captions needs ${Math.ceil(phoneToolsLineWidth(true))} px`);
  // Under 360 px the captioned line may wrap (`.editor-toolbar-tools { flex-wrap: wrap; }`), so nothing is cut or scrolls sideways.
  assert.match(caption, /\.editor-toolbar-tools \{ flex-wrap: wrap; max-width: 100%; \}/, "a too narrow line wraps");
});

test("V3-4 (B7-06): Esc hides a shown tip (data-tip-hidden, cleared on blur): undo, redo and the icon tools", () => {
  assert.ok(UI_KIT_STYLES.includes(".kit-tip-anchor[data-tip-hidden] .kit-tooltip, .kit-tip-anchor:has([aria-expanded=\"true\"]) .kit-tooltip { visibility: hidden; }"), "the kit tooltip of undo, redo and the icon buttons");
  assert.ok(SHELL_STYLES.includes('.editor-tool[data-tip-hidden]:not([aria-expanded="true"]) .editor-tool-word'), "the tools' tip");
});

test("V3-4 (B3-20): Ctrl K shows in the command field from 1440 px only, and at 1280 px the field keeps at least 22 letters of its placeholder", () => {
  assert.equal(COMMAND_KEYS_MIN_WIDTH, 1440);
  assert.ok(mediaBlock(`(max-width: ${COMMAND_KEYS_MIN_WIDTH - 1}px)`).includes(".editor-command-field .kit-keycaps { display: none; }"), "the hint is hidden below 1440 px");
  const letters = commandFieldLetters(1280, { nameLetters: READABLE_NAME_LETTERS, badge: true, publishLetters: USUAL_PUBLISH_LETTERS });
  assert.ok(letters >= 22, `1280 px: the command field keeps ${Math.floor(letters)} letters`);
});

test("V3-4 review: the on chip's words never push the bar off screen; from 1024 px a long name gives way once the command field is at its icon, never under 5.5em", () => {
  // Without this the bar overflowed with the chip on: a 16rem name and a badge needed 1322 px at 1280 and 1620 at 1600.
  const nameGivesWay = mediaBlock("(min-width: 1024px)");
  assert.ok(nameGivesWay.includes(`.editor-taskbar .editor-title { flex-shrink: ${NAME_SHRINK_WEIGHT}; min-width: ${NAME_LEAST_EM}em; }`), "from 1024 px the name shrinks after the field, down to its least");
  assert.ok(nameGivesWay.includes(`.editor-taskbar .editor-command-field { flex-shrink: ${FIELD_SHRINK_WEIGHT}; }`), "from 1024 px the command field shrinks first");
  // Scaled shrink factors: the name (≤ 16rem basis) × NAME_SHRINK_WEIGHT against the field (18rem) × FIELD_SHRINK_WEIGHT; the name's share of the field's 248 px must stay under 1/64 px.
  assert.ok((16 * 16 * NAME_SHRINK_WEIGHT * 248) / (18 * 16 * FIELD_SHRINK_WEIGHT) < 1 / 64, "the name loses no layout pixel while the field still shrinks");
  // The save status (its slot × 1) against the name (at least NAME_LEAST_EM of 15 px × NAME_SHRINK_WEIGHT), over all the name can give (16rem).
  assert.ok((STATUS_SENTENCE_WIDTH_REM * 16 * 16 * 16) / (NAME_LEAST_EM * 15 * NAME_SHRINK_WEIGHT) < 1 / 64, "the save status loses no layout pixel while the name still shrinks");
  const leastName = NAME_LEAST_EM * 15;
  for (const width of CHECKED_WIDTHS) {
    const worstOn = { nameWidth: leastName, commandFieldWidth: COMMAND_FIELD_ICON_ONLY, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS, announcementOn: true };
    const needed = taskBarNeededWidth(width, worstOn);
    assert.ok(needed <= width, `${width} px: the worst case with the on chip needs ${Math.ceil(needed)} px with the name at its least`);
  }
});

test("V3-4 review (B3-11): the phone's badge counts its icon beside the count", () => {
  for (const touch of [false, true]) {
    // Border 1 px × 2, padding 4 px × 2, the 18 px icon, the 4 px gap and «99».
    assert.equal(phoneBadgeWidth(touch), 2 + 2 * 4 + 18 + 4 + Math.ceil(2 * 0.58 * 13), `${touch ? "touch" : "mouse"}: the badge counts its icon beside the count`);
  }
});

test("UXF2 E2E gate: the sum of the phone's row 2 never counts less than the real bar the e2e measured", () => {
  // 2026-11-21, a finger at 390 px, «Πρώτη δημοσίευση…» and «67»: the row's padding 4, ↶ ↷ in their group (44 + 4 + 44), a 2 px
  // gap, «Περισσότερα» 44, a gap, the badge 46.2, a gap and its 4 px margin, the publish split 189.9 and the padding 4.
  // The old sum said 389 px, so row 2 «fitted» while the real one wrapped onto a third row.
  const measured = 4 + 92 + 2 + 44 + 2 + 46.2 + 2 + 4 + 189.9 + 4;
  const summed = phoneRows(true, WIDEST_PUBLISH_LETTERS).rowTwo;
  assert.ok(summed >= measured, `row 2 sums ${summed} px, the real row is ${measured} px`);
});

test("UXF2 E2E gate: the phone's row 2 stays whole from 360 to 390 px, with a mouse and with a finger", () => {
  for (const touch of [false, true]) {
    for (const phoneWidth of [360, 375, 390]) {
      const rowTwo = phoneRows(touch).rowTwo;
      assert.ok(rowTwo <= phoneWidth, `${touch ? "touch" : "mouse"} at ${phoneWidth} px: row 2 needs ${Math.ceil(rowTwo)} px`);
    }
  }
});

// The labels' half of this check (publish-copy is control-plane code, which a site repository does not keep) is in
// src/app/(control-plane)/restoria/lib/publish-phone-label.test.ts.
test("UXF2 E2E gate: a phone's publish button shows its short words, and the sum counts the longest it can show", () => {
  const phoneBlock = mediaBlock("(max-width: 767px)");
  assert.match(phoneBlock, /\.editor-taskbar \.editor-publish-words:has\(\+ \.editor-publish-short\) \{ position: absolute;[^}]*clip-path: inset\(50%\)/, "the full label is clipped, not hidden: it stays the name");
  assert.match(phoneBlock, /\.editor-taskbar \.editor-publish-short \{ display: inline; \}/);
  // The two parts the old sum missed are in the CSS the sum reads.
  assert.match(phoneBlock, /\.editor-taskbar > \.editor-missing-badge \+ \.editor-publish-split \{ margin-inline-start: var\(--rs-space-1\); \}/);
});

test("UXF2 toast review 5: the ↶ ↷ group's 4 px gap that the phone's row 2 counts is the gap the CSS draws", () => {
  // `PHONE_UNDO_GROUP_GAP` (test-fixtures/task-bar-sums.ts) copies `.editor-bar-group`'s gap: var(--rs-space-1), 0.25rem = 4 px.
  const groupRule = /^\.editor-bar-group \{([^}]*)\}/m.exec(ADMIN_STYLES)?.[1] ?? "";
  assert.match(groupRule, /gap: var\(--rs-space-1\);/, "the undo group's gap is var(--rs-space-1)");
  assert.match(ADMIN_TOKENS_CSS, /--rs-space-1: 0\.25rem;/, "var(--rs-space-1) is 4 px");
  // No rule of the task bar draws the group with another gap (the sum would then miss it again).
  assert.doesNotMatch(SHELL_STYLES, /\.editor-bar-group(,[^{]*)?\s*\{[^}]*\bgap:/, "the task bar keeps the group's own gap");
});

test("UXF2 B7-07: with 44 px touch targets at every width, a tablet's bar still fits (768 to 1920 px) and a phone's row 2 does not wrap (360 and 390 px)", () => {
  assert.equal(TOUCH_TARGET, 44);
  // The CSS and the sums use the same 44: the coarse block draws it on the bar's controls at every width.
  const coarse = SHELL_STYLES.slice(SHELL_STYLES.indexOf("@media (pointer: coarse) {"));
  assert.match(coarse, /\.editor-icon-button \{ width: 44px; height: 44px; \}/);
  assert.match(coarse, /\.editor-publish-more[^{]*\{[^}]*min-width: 44px/);
  for (const width of CHECKED_WIDTHS) {
    const nameLetters = width >= 900 ? READABLE_NAME_LETTERS : SQUEEZED_NAME_LETTERS;
    const worst = taskBarNeededWidth(width, { nameLetters, commandFieldWidth: COMMAND_FIELD_ICON_ONLY, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS, touch: true });
    assert.ok(worst <= width, `${width} px with a finger: the worst case needs ${Math.ceil(worst)} px`);
  }
  // A finger's bar is wider than a mouse's by the bigger targets: the sum must count them (it fails if `touch` is ignored).
  const bar = { nameLetters: READABLE_NAME_LETTERS, commandFieldWidth: COMMAND_FIELD_ICON_ONLY, badge: true, publishLetters: USUAL_PUBLISH_LETTERS };
  assert.ok(taskBarNeededWidth(1024, { ...bar, touch: true }) > taskBarNeededWidth(1024, bar) + 30, "the 44 px targets cost the bar width");
  for (const phoneWidth of [360, 390]) {
    const rows = phoneRows(true);
    assert.ok(rows.rowTwo <= phoneWidth, `${phoneWidth} px: row 2 needs ${Math.ceil(rows.rowTwo)} px and would wrap`);
  }
});

test("UXF2 B7-07 review: from 768 px a finger's site-text pills and device buttons are 44 px wide too, and the bar and the toolbar row still fit", () => {
  const tablet = mediaBlock("(min-width: 768px) and (pointer: coarse)");
  assert.match(tablet, /\.editor-toolbar \.kit-segmented-compact button[^{]*\{ min-width: 44px; \}/, "the device buttons");
  assert.match(tablet, /\.editor-toolbar-texts \.locale-tab \{ min-width: 44px; \}/, "the toolbar row's pills");
  const barPills = mediaBlock(`(min-width: ${TEXTS_ON_BAR_MIN_WIDTH}px) and (max-width: ${PREFERENCES_ON_BAR_MIN_WIDTH - 1}px) and (pointer: coarse)`);
  assert.match(barPills, /\.editor-texts-switch \.locale-tab \{ min-width: 44px; \}/, "the bar's pills");
  for (const width of [768, 1024, 1199]) {
    const strip = toolbarStripWidth(width, true);
    assert.ok(strip >= PHONE_STRIP_MIN_WIDTH, `${width} px with a finger: the page strip gets ${Math.floor(strip)} px, needs ${PHONE_STRIP_MIN_WIDTH}`);
    // The sum counts the wider targets (it fails if `touch` is ignored).
    assert.ok(strip < toolbarStripWidth(width) - 40, `${width} px: the 44 px pills and device buttons cost the strip room`);
  }
  for (const width of [1200, 1280, 1440, 1599]) {
    const worst = taskBarNeededWidth(width, { nameLetters: READABLE_NAME_LETTERS, commandFieldWidth: COMMAND_FIELD_ICON_ONLY, badge: true, publishLetters: WIDEST_PUBLISH_LETTERS, touch: true });
    assert.ok(worst <= width, `${width} px with a finger: the worst case with the 44 px pills needs ${Math.ceil(worst)} px`);
  }
});
