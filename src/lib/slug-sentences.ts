/**
 * The sentences `slugFormatProblem` (`slug.ts`) answers, apart from the transliteration tables so the interface-text
 * scan reads them (`scripts/ui-text-scan.mjs`, `UI_TEXT_LIB_FILES`) and each has its English.
 */
import { ui } from "@/lib/ui-text";

export const SLUG_SHAPE_SENTENCE = "Χρησιμοποιήστε μικρά λατινικά γράμματα, αριθμούς και παύλες, με γράμμα στην αρχή.";

/** A name Windows keeps for its devices (`aux`, `con`, `nul`, `com1` …): a folder or page by that name cannot be made there. */
export const SLUG_WINDOWS_NAME_SENTENCE = "Αυτό το όνομα δεν επιτρέπεται στα Windows· διαλέξτε άλλο.";

export function slugLengthSentence(maxLength: number): string {
  return ui("Χρησιμοποιήστε έως {maxLength} χαρακτήρες.", { maxLength });
}
