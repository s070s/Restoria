/**
 * Which page tabs the strip draws and which go into «Περισσότερες σελίδες (n)» (UXF-31). No browser measures the tabs
 * here, so a tab's width is calculated from its text the way `test-fixtures/task-bar-sums.ts` does it: letters times the font
 * size times an average advance, plus the tab's padding, border and gap. The estimate leans wide, so a tab that
 * barely fits goes into the menu rather than behind the strip's edge; the strip still scrolls if it is wrong. The
 * sizes are in rem, so they follow the browser's own text size (`rootFontPx`).
 */

/** The root font size the constants below were measured at. */
export const DEFAULT_ROOT_FONT_PX = 16;
/** Font size of a tab (`.page-tab`: 0.9rem), as a share of the root font size. */
const TAB_FONT_REM = 0.9;
/** Average advance of one Greek letter in em: Segoe UI measures 0.53-0.58, the active tab is semi-bold, so the wide end. */
const GLYPH_EM = 0.58;
/** A tab's padding (0.7rem each side) in rem, and its border (1 px each side). */
const TAB_PADDING_REM = 2 * 0.7;
const TAB_BORDER = 2;
/** The gap between two tabs (`.page-tabs-list` gap) and the strip's own gap before the buttons after the list. */
export const TAB_GAP = 2;
export const STRIP_GAP = 4;
/** The active tab's ▾ page menu button (`.page-tab-menu`: 30 px, a mouse) and the gap before it. */
export const ACTIVE_MENU_WIDTH = 30 + TAB_GAP;

/** The width one tab, or a button styled as one, needs for `label`. */
export function estimateTabWidth(label: string, rootFontPx: number = DEFAULT_ROOT_FONT_PX): number {
  const root = Number.isFinite(rootFontPx) && rootFontPx > 0 ? rootFontPx : DEFAULT_ROOT_FONT_PX;
  return Math.ceil(label.length * GLYPH_EM * TAB_FONT_REM * root + TAB_PADDING_REM * root + TAB_BORDER);
}

interface PageTabSplitInput {
  /** The text of every tab, in page order. */
  labels: readonly string[];
  /** The page being edited (`-1`: none), always drawn. */
  activeIndex: number;
  /** The width of the strip. */
  available: number;
  /** What the strip keeps for the buttons that are not tabs: «+ Νέα σελίδα» and the active tab's ▾. */
  reserved: number;
  /** The width of the «Περισσότερες σελίδες (n)» button, needed only when some tabs go into it. */
  moreWidth: number;
  /** The browser's text size, which the tabs follow (default 16 px). */
  rootFontPx?: number;
  /** The real width of each tab (measured in the browser); a missing entry falls back to the estimate. */
  measuredWidths?: readonly number[];
}

interface PageTabSplit {
  /** Indexes of the tabs drawn, in page order. */
  shown: number[];
  /** Indexes of the tabs in the menu, in page order. */
  hidden: number[];
  /** The strip is too narrow for the active tab beside its buttons: draw the select a phone has instead of tabs. */
  select: boolean;
}

/**
 * Draws tabs in page order while they fit the budget; the open page is drawn last when it is not among them. When
 * every tab fits there is no menu and no room is kept for its button.
 *
 * V3-2 changed by AUD-09-a-002: the room kept is the open page's own, and only when it is not among the first tabs; the
 * tabs before it then change only when a page from the menu is opened.
 */
export function splitPageTabs({ labels, activeIndex, available, reserved, moreWidth, rootFontPx, measuredWidths }: PageTabSplitInput): PageTabSplit {
  const widths = labels.map((label, index) => (measuredWidths?.[index] ?? estimateTabWidth(label, rootFontPx)) + TAB_GAP);
  const everyIndex = labels.map((_, index) => index);
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (total + reserved <= available) return { shown: everyIndex, hidden: [], select: false };

  const budget = available - reserved - moreWidth - STRIP_GAP;
  // Not even the active tab fits beside «Περισσότερες σελίδες (n)» and «+ Νέα σελίδα»: it would be cut inside the strip.
  if (activeIndex >= 0 && widths[activeIndex] > budget) return { shown: [], hidden: [], select: true };

  // Fill the whole budget in page order; the first misfit ends the row.
  let left = budget;
  const shown: number[] = [];
  for (const index of everyIndex) {
    if (widths[index] > left) break;
    left -= widths[index];
    shown.push(index);
  }
  if (activeIndex >= 0 && !shown.includes(activeIndex)) {
    // The open page is not among them: drop tabs from the end until it fits beside the rest («Αρχική», index 0, goes
    // last), then draw it last.
    left -= widths[activeIndex];
    while (left < 0 && shown.length > 0) left += widths[shown.pop() as number];
    shown.push(activeIndex);
  }
  const hidden = everyIndex.filter((index) => !shown.includes(index));
  return { shown, hidden, select: false };
}

/** One row of «Περισσότερες σελίδες (n)»: a page index and whether it is the open page. */
interface MorePagesRow {
  index: number;
  checked: boolean;
}

/**
 * The rows of «Περισσότερες σελίδες (n)», in page order: the pages not drawn as tabs and, when the strip draws the
 * open page out of its place (after a page that is in the menu), the open page too, checked, so the menu shows where
 * it stands (V3-2, B3-01). The (n) of the button stays the number of pages not drawn as tabs.
 */
export function morePagesRows(split: PageTabSplit, activeIndex: number): MorePagesRow[] {
  if (split.hidden.length === 0) return [];
  const outOfPlace = activeIndex >= 0 && activeIndex > split.hidden[0];
  const indexes = outOfPlace ? [...split.hidden, activeIndex].sort((first, second) => first - second) : split.hidden;
  return indexes.map((index) => ({ index, checked: index === activeIndex }));
}

/** The canvas text measurer a tab's real width comes from: `(text) => width in px` (`measureText` with the tab's font). */
type TextMeasurer = (text: string) => number;

/** The real width of each tab: the measured text plus the padding and border, the same sum the estimate makes. */
export function measureTabWidths(labels: readonly string[], measureText: TextMeasurer, rootFontPx: number = DEFAULT_ROOT_FONT_PX): number[] {
  const root = Number.isFinite(rootFontPx) && rootFontPx > 0 ? rootFontPx : DEFAULT_ROOT_FONT_PX;
  return labels.map((label) => Math.ceil(measureText(label) + TAB_PADDING_REM * root + TAB_BORDER));
}

interface PageStripLayoutInput {
  labels: readonly string[];
  activeIndex: number;
  /** The strip's measured width; `null` until it is measured (all tabs are drawn). */
  stripWidth: number | null;
  readOnly: boolean;
  /** A phone: always the select. */
  phone: boolean;
  /** The browser's text size (`getComputedStyle(root).fontSize`). */
  rootFontPx: number;
  addLabel: string;
  moreLabel: (count: number) => string;
  /** The real width of each tab, when measured. */
  measuredWidths?: readonly number[];
  /** The real widths of «+ Νέα σελίδα» and «Περισσότερες σελίδες (n)», when measured: the estimate leans wide by about
   * 50 px each, enough to push «Αρχική» out beside a long open page (re-audit of AUD-09-a-002). */
  measuredAddWidth?: number;
  measuredMoreWidth?: number;
}

/** What the page strip draws: the tabs and the menu of the rest, or the select (a phone, or a strip too narrow for the active tab). */
export function pageStripLayout({ labels, activeIndex, stripWidth, readOnly, phone, rootFontPx, addLabel, moreLabel, measuredWidths, measuredAddWidth, measuredMoreWidth }: PageStripLayoutInput): PageTabSplit {
  const everyIndex = labels.map((_, index) => index);
  if (phone) return { shown: [], hidden: [], select: true };
  if (stripWidth === null) return { shown: everyIndex, hidden: [], select: false };
  // A read-only site has no «+ Νέα σελίδα» and no ▾ on the active tab, so it keeps nothing for them.
  const addWidth = measuredAddWidth ?? estimateTabWidth(addLabel, rootFontPx);
  const reserved = (readOnly ? 0 : addWidth + ACTIVE_MENU_WIDTH) + STRIP_GAP;
  const moreWidth = measuredMoreWidth ?? estimateTabWidth(moreLabel(labels.length), rootFontPx);
  return splitPageTabs({ labels, activeIndex, available: stripWidth, reserved, moreWidth, rootFontPx, measuredWidths });
}
