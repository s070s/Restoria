/**
 * How a freeform button or link names the pop-up it opens (audit 38 FREE-1): `#modal-<blockId>`, the id of the
 * `<dialog>` the page draws for that hidden block. Import-free, so the tiny client code that opens the pop-ups
 * (`src/components/shared/popup-links.tsx`) brings nothing else into the public pages.
 */
export const POPUP_ID_PREFIX = "modal-";

/** The `id` of the `<dialog>` that holds block `blockId`. */
export function popupDomId(blockId: string): string {
  return `${POPUP_ID_PREFIX}${blockId}`;
}

/**
 * The pop-up id a page address names (`#modal-<id>`), or `null` for any other address, and for one whose escapes are
 * malformed (`#modal-%E0`): that opens nothing and must not throw (ENGINE2-06).
 */
export function popupIdFromHash(hash: string): string | null {
  if (!hash.startsWith(`#${POPUP_ID_PREFIX}`)) return null;
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
}

/** What names a pop-up for a screen reader: the words of the button that opened it, else its own heading, else nothing. */
export function popupName(openerText: string | null | undefined, headingText: string | null | undefined): string | null {
  return openerText?.trim() || headingText?.trim() || null;
}

/** The `href` of a button or link that opens block `blockId` as a pop-up. */
export function popupHref(blockId: string): string {
  return `#${popupDomId(blockId)}`;
}
