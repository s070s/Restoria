import { DIALOG_SELECTOR, OUTLINE_SELECTOR, SETTINGS_AREA_SELECTOR } from "@/lib/editor-shortcuts";

/**
 * Where the keyboard goes when the settings close (UXF2-B7-D, B7-02): back to the control that had it when they
 * opened. Pure rules over the part of an element they read, so the tests hold them without a browser.
 */

/** The part of a focused element the rules read (a DOM element qualifies). */
interface OpenerTarget {
  tagName: string;
  closest(selectors: string): unknown;
}

/** A control the focus stood on. `fromOutline`: a row of «Ενότητες», gone once its popover closes (its button takes over). */
export interface FocusOpener<Target extends OpenerTarget = OpenerTarget> {
  element: Target;
  fromOutline: boolean;
}

/** Tags that are no control: the page itself. */
const PAGE_TAGS: ReadonlySet<string> = new Set(["BODY", "HTML"]);

/** The opener a focused element makes; `null` for the preview's frame, the page itself and anything inside the settings. */
export function focusOpenerOf<Target extends OpenerTarget>(target: Target | null): FocusOpener<Target> | null {
  if (!target) return null;
  const tag = target.tagName.toUpperCase();
  if (tag === "IFRAME" || PAGE_TAGS.has(tag)) return null;
  if (target.closest(SETTINGS_AREA_SELECTOR)) return null;
  return { element: target, fromOutline: Boolean(target.closest(OUTLINE_SELECTOR)) };
}

/**
 * The last control after the focus moved to `target`. A modal dialog keeps the one before it: the dialog closes and
 * hands the focus back, so settings opened from «Αναζήτηση» (Ctrl+K) go back to where Ctrl+K was pressed.
 */
export function nextLastControl<Target extends OpenerTarget>(previous: FocusOpener<Target> | null, target: Target | null): FocusOpener<Target> | null {
  if (target?.closest(DIALOG_SELECTOR)) return previous;
  return focusOpenerOf(target);
}

/** The opener once the settings show: none while the focus is in the frame (a pick in the preview), else the last control. */
export function openerOnShow<Target extends OpenerTarget>(active: OpenerTarget | null, last: FocusOpener<Target> | null): FocusOpener<Target> | null {
  if (active?.tagName.toUpperCase() === "IFRAME") return null;
  return last;
}

/** Whether closing the settings left the keyboard on the page itself (the field that had it went with them). */
export function focusLostOnClose(active: OpenerTarget | null): boolean {
  if (!active) return true;
  return PAGE_TAGS.has(active.tagName.toUpperCase());
}
