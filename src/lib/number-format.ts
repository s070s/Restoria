import { uiLocaleOf, type UiLanguage } from "@/lib/ui-text";

/**
 * Numbers as the interface language writes them (UXF-03): «1,2 MB» in Greek, «1.2 MB» in English. One place, so a file
 * size never mixes a Greek comma with an English point. Pure: the language is an argument.
 */

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = 1024 * 1024;
/** A no-break space keeps the number and its unit on one line. */
const UNIT_SPACE = " ";

/** `value` with at most `digits` decimals, the decimal sign of `language`. */
export function formatDecimal(value: number, language: UiLanguage, digits = 1): string {
  return new Intl.NumberFormat(uiLocaleOf(language), { maximumFractionDigits: digits, useGrouping: false }).format(value);
}

/**
 * A contrast ratio as the interface language writes it, always two decimals: «4,50» in Greek, «4.50» in English (UXF-40). It is
 * cut, not rounded: a ratio of 4.499 reads «4,49», never the «4,50» it falls short of.
 */
export function formatRatio(ratio: number, language: UiLanguage): string {
  const cut = Math.floor(ratio * 100) / 100;
  return new Intl.NumberFormat(uiLocaleOf(language), { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }).format(cut);
}

/** A file's size as people read it: «512 B», «420 KB», «1,2 MB» (Greek) or «1.2 MB» (English). */
export function fileSizeText(bytes: number, language: UiLanguage): string {
  if (bytes < BYTES_PER_KB) return `${formatDecimal(Math.max(0, bytes), language, 0)}${UNIT_SPACE}B`;
  if (bytes < BYTES_PER_MB) return `${formatDecimal(bytes / BYTES_PER_KB, language)}${UNIT_SPACE}KB`;
  return `${formatDecimal(bytes / BYTES_PER_MB, language)}${UNIT_SPACE}MB`;
}
