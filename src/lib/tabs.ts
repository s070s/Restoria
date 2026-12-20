/**
 * The pure rules of a row of tabs (WAI-ARIA tabs pattern, automatic activation), used by the «Καρτέλες» list of the
 * building parts (`src/components/parts/parts-tabs.tsx`): which tab a key moves to, and the literal class strings,
 * in a plain module so the client island carries only these few lines.
 */

/**
 * The tab a key on the focused tab asks for, or null for every other key (and for a key held with a modifier:
 * Alt+ArrowLeft is the browser's Back). ArrowLeft / ArrowRight move one tab and wrap at the ends; Home / End go to
 * the first and the last tab.
 */
export function tabForKey(
  key: string,
  current: number,
  total: number,
  modifiers: { altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean } = {},
): number | null {
  if (!(total > 0)) return null;
  if (modifiers.altKey || modifiers.ctrlKey || modifiers.metaKey || modifiers.shiftKey) return null;
  switch (key) {
    case "ArrowRight":
      return (current + 1) % total;
    case "ArrowLeft":
      return (current - 1 + total) % total;
    case "Home":
      return 0;
    case "End":
      return total - 1;
    default:
      return null;
  }
}

/** The row of tabs: it wraps onto a second line on a narrow phone instead of making the page wider. */
export const TAB_LIST_CLASS = "flex flex-wrap gap-x-2 border-b border-border";

/**
 * One tab, at least 44 px high. The chosen one (`aria-selected`) is underlined in the accent colour and drawn in the
 * text colour; the colour change is the only effect, so there is no movement to reduce.
 */
export const TAB_CLASS =
  "-mb-px min-h-11 border-b-2 border-transparent px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:rounded-t-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold aria-selected:border-gold aria-selected:text-foreground motion-reduce:transition-none";

/** A tab's panel; it can take the focus (Tab from the row), so it shows a ring then. */
export const TAB_PANEL_CLASS = "pt-6 focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold";
