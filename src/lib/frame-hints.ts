/**
 * Said once per session where the preview is too narrow to edit text in place (the «Κινητό» device): the section's text
 * is changed in its settings. Drawn by the preview (`preview-overlay.tsx`) or, over a bottom sheet, as the sheet's first
 * line (`inspector-frame.tsx`, V3-10); both claim the same `createShowOnce` key, "narrow".
 */
export const NARROW_EDIT_NOTE = "Σε αυτή την προβολή η επεξεργασία γίνεται από τις ρυθμίσεις της ενότητας.";

/**
 * A hint that shows once per browser session (UXF-15): the preview's inline-edit hint is a help for the first
 * selection, not a label on every selected section. `storage` is `sessionStorage` (or `null`: the claim is then kept
 * in memory); a browser that refuses storage still claims once, per page load.
 */
export function createShowOnce(storage: Pick<Storage, "getItem" | "setItem"> | null): (key: string) => boolean {
  const claimedHere = new Set<string>();
  return (key) => {
    if (claimedHere.has(key)) return false;
    claimedHere.add(key);
    const storageKey = `restoria-editor-hint-${key}`;
    try {
      if (storage && storage.getItem(storageKey) !== null) return false;
      storage?.setItem(storageKey, "1");
    } catch {
      // Storage refused: the in-memory claim above is all there is.
    }
    return true;
  };
}
