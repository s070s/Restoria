/**
 * One way to compare what a person typed with a name (plan 34, DESIGN §2.3): the insert picker's search and
 * the «type the site's name to delete it» confirmation both fold the two sides with `foldText` and compare
 * the results, so neither case, accents, a final «ς» nor stray spaces make a match fail. Greek and Latin
 * alike: «Συχνές Ερωτήσεις», «συχνες ερωτησεις» and « ΣΥΧΝΕΣ  ερωτήσεις » fold to the same string.
 *
 * Pure and dependency-free, so the editor can use it without the public renderer.
 */

/** Combining marks left by NFD: Greek tonos and dialytika, Latin acute/grave/umlaut/… */
const COMBINING_MARKS = /[̀-ͯ]/g;

/**
 * `s` trimmed, inner whitespace collapsed to one space, Unicode-normalised (NFC), lower-cased, with every
 * accent and diaeresis removed and the final sigma «ς» read as «σ» — so a word typed in capitals (which
 * lower-cases to «σ» or «ς» depending on the engine) still matches.
 */
export function foldText(s: string): string {
  return s
    .normalize("NFD")
    .replace(COMBINING_MARKS, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/ς/g, "σ")
    .replace(/\s+/g, " ")
    .trim();
}

/** One character folded as `foldText` folds it, spaces kept: the search's highlight maps each result back to its place. */
export function foldCharacter(character: string): string {
  return character.normalize("NFD").replace(COMBINING_MARKS, "").toLowerCase().replace(/ς/g, "σ");
}

/** Whether `typed` names `target` once both are folded; an empty or blank `typed` never does. */
export function foldedEquals(typed: string, target: string): boolean {
  const folded = foldText(typed);
  return folded.length > 0 && folded === foldText(target);
}
