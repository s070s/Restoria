/**
 * The heights of the inspector's bottom sheet on a phone (UXF-15): the preview above it stays usable at 30 dvh, the
 * fields have room at 90 dvh, and 62 dvh is where it opens. The handle (drag, ↑ ↓ keys) and «Μεγέθυνση» choose among
 * them; framework-free, so the choice is unit-tested here (`inspector-sheet.test.ts`).
 */
export const SHEET_HEIGHTS_DVH = [30, 62, 90] as const;
export type SheetHeightDvh = (typeof SHEET_HEIGHTS_DVH)[number];

export const DEFAULT_SHEET_DVH: SheetHeightDvh = 62;
export const EXPANDED_SHEET_DVH: SheetHeightDvh = 90;

/**
 * What opened the sheet: a tap in the preview (a pick, or «Ρυθμίσεις» on the section's toolbar there: the Owner is
 * looking at the site) or anything else (the outline, page settings, Ctrl K, an insert, «Μετάβαση»). Said by the
 * selection itself (`SelectTarget.from`), not guessed from where the focus is.
 */
export type SheetOpenSource = "preview" | "panel";

/**
 * V3-10: where the sheet opens. From a tap in the preview it opens low (30 dvh), so the section just tapped stays in
 * view above it; from the panel, the outline or Ctrl K the fields need room (62 dvh).
 */
export function openingSheetHeight(source: SheetOpenSource): SheetHeightDvh {
  return source === "preview" ? SHEET_HEIGHTS_DVH[0] : DEFAULT_SHEET_DVH;
}

/**
 * V3-10 (B3-13): whether a section's sheet carries the once-only `NARROW_EDIT_NOTE` as its first line. Only where the
 * inspector is a bottom sheet over the preview (`bottomSheet`, a window under 900 px), the preview is too narrow to edit
 * text in place (`phoneFrame`, the «Κινητό» device) and the site can be written. Everywhere else the preview draws the
 * note itself (`narrowNotePlace`), so it is said in one place. Only for a section with text the canvas would edit in
 * place (`hasInlineText`), as the preview's own rule: a section without such text has nothing to redirect.
 */
export function sheetCarriesEditNote(where: { bottomSheet: boolean; phoneFrame: boolean; readOnly: boolean; hasInlineText: boolean }): boolean {
  return where.bottomSheet && where.phoneFrame && !where.readOnly && where.hasInlineText;
}

/** The height a dragged one lands on: the nearest of the three (an unreadable value gives the default). */
export function snapSheetHeight(dvh: number): SheetHeightDvh {
  if (!Number.isFinite(dvh)) return DEFAULT_SHEET_DVH;
  let nearest: SheetHeightDvh = DEFAULT_SHEET_DVH;
  for (const height of SHEET_HEIGHTS_DVH) {
    if (Math.abs(height - dvh) < Math.abs(nearest - dvh)) nearest = height;
  }
  return nearest;
}

/** One height up or down from `current`; it stops at the smallest and the largest. */
export function stepSheetHeight(current: SheetHeightDvh, direction: "up" | "down"): SheetHeightDvh {
  const index = SHEET_HEIGHTS_DVH.indexOf(current);
  const next = direction === "up" ? index + 1 : index - 1;
  return SHEET_HEIGHTS_DVH[Math.min(SHEET_HEIGHTS_DVH.length - 1, Math.max(0, next))];
}

/** «Μεγέθυνση»: the largest height, or, from the largest, back to the one the sheet opens at. */
export function toggleExpandedSheet(current: SheetHeightDvh): SheetHeightDvh {
  return current === EXPANDED_SHEET_DVH ? DEFAULT_SHEET_DVH : EXPANDED_SHEET_DVH;
}
