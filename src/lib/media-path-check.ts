/**
 * The warning under an image field whose typed path will not show a picture (audit 38 MEDIA-05, SECTA-07). A path
 * typed or pasted is accepted as ever — saving never fails — but the site only serves files under `content/media/`,
 * so `javascript:…`, `https://…`, `C:\…` and `../…` end as a broken image. The owner is pointed to the picker.
 * Pure, so `npm test` pins it.
 */
import type { FieldProblem } from "@/lib/field-checks";
import { mediaWords, type MediaNoun } from "@/lib/media-noun";
import { ui } from "@/lib/ui-text";

/** An image file under `content/media/`, without spaces, `?` or `#` (the shape the library and the publish accept). */
const MEDIA_IMAGE_PATH = /^content\/media\/[^\s?#\\]+\.(jpe?g|png|webp|gif|svg|avif|ico)$/i;

// `{button}` is the name of the field's own picker button («Αλλαγή φωτογραφίας…», «Αλλαγή εικονιδίου…», …).
export const NOT_A_MEDIA_FILE =
  "Αυτό δεν είναι εικόνα από τα Πολυμέσα, γι' αυτό δεν θα φανεί στον ιστότοπο. Πατήστε «{button}» και διαλέξτε μία.";
export const MISSING_MEDIA_FILE =
  "Δεν υπάρχει τέτοιο αρχείο στα Πολυμέσα, γι' αυτό δεν θα φανεί. Πατήστε «{button}» και ανεβάστε ή διαλέξτε μία εικόνα.";

/**
 * What is wrong with the image path `value`, or `null` (empty is fine: no image). `known` holds the paths of the
 * site's files (committed, staged and published this session); without it only the shape is judged. `noun` is what
 * the field holds, so the sentence names the button the field really shows (UXF2-B4-G).
 */
export function mediaPathProblem(value: string | null | undefined, known: ReadonlySet<string> | null, noun: MediaNoun = "photo"): FieldProblem | null {
  if (!value || value.trim() === "") return null;
  const button = mediaWords(noun).change;
  if (!MEDIA_IMAGE_PATH.test(value)) return { text: ui(NOT_A_MEDIA_FILE, { button }), blocksSave: false };
  if (known && !known.has(value)) return { text: ui(MISSING_MEDIA_FILE, { button }), blocksSave: false };
  return null;
}
