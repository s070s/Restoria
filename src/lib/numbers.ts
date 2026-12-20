import { resolveKeyword } from "@/lib/keyword";
import { trimmedText } from "@/lib/trimmed-text";

/**
 * «Αριθμοί» (RS-UI-S04): three or four large figures, each with a one-line caption, as static text. The figures are what the
 * Doctor types, never counted or invented by the engine. Pure decisions, kept out of the component so the field spec can import
 * the layouts and the limit without React.
 */

/** `props.layout`: one band of figures, or cards that turn over to show each figure's source (RS-UI-V01). */
export const NUMBERS_LAYOUTS = ["band", "flip"] as const;
export type NumbersLayout = (typeof NUMBERS_LAYOUTS)[number];

export function resolveNumbersLayout(value: unknown): NumbersLayout {
  return resolveKeyword(value, NUMBERS_LAYOUTS, "band");
}

/** How many figures the band draws at most. */
export const NUMBERS_MAX = 4;

/** One figure as the band draws it: kept as typed ('25+', '1.200', '98 %'), with its caption ("" for none). */
export interface NumberEntry {
  value: string;
  caption: string;
  /** The figure's source, for the «Κάρτες με πηγή» look; absent when none is typed. */
  source?: string;
}

/**
 * The figures of an already-localized `props.items`: a row without a figure is left out, and at most `NUMBERS_MAX` come out.
 * Not a list is no figures.
 */
export function numberEntries(value: unknown): NumberEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: NumberEntry[] = [];
  for (const row of value) {
    const { value: figure, caption, source: typed } = (row ?? {}) as { value?: unknown; caption?: unknown; source?: unknown };
    const shown = trimmedText(figure);
    if (!shown) continue;
    const source = trimmedText(typed);
    entries.push({ value: shown, caption: trimmedText(caption), ...(source ? { source } : {}) });
    if (entries.length === NUMBERS_MAX) break;
  }
  return entries;
}
