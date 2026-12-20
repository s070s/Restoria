/*
 * The starter's placeholder copy (`site-seeds.ts`, the «Σύνθεση» starter): every Greek default says «Γράψτε εδώ…».
 * One rule for the publish check, which refuses it on a live site, and for the editor, which never suggests it as a
 * name (sale audit D8). Compared without accents or case.
 */

/** The Greek placeholder's match key (`matchKey` of «Γράψτε εδώ»). */
const GREEK_STARTER_COPY = "γραψτε εδω"; // ui-text-keep: a match key, never shown

/** Lower case, without accents, final sigma as σ: «Ιατρείο» and «ΙΑΤΡΕΙΟ» compare equal. */
export function matchKey(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ς/g, "σ"); // ui-text-keep: letter swap, never shown
}

/** Whether a Greek text is the starter's placeholder copy. */
export function isGreekStarterCopy(text: string): boolean {
  return matchKey(text).includes(GREEK_STARTER_COPY);
}

/** The English twin of the starter's «Γράψτε εδώ…»: «Write … here» at the start or after a dash («Service 1 — write the title here»). */
const ENGLISH_STARTER_COPY = /(^|—\s*)write\b[^.!?]*\bhere\b/i;

/** Whether an English text is the starter's placeholder copy. */
export function isEnglishStarterCopy(text: string): boolean {
  return ENGLISH_STARTER_COPY.test(text.trim());
}
