import { greeklishKebab } from "@/lib/slug";
import type { MediaPlace } from "@/lib/media-refs";
import { pageLabel } from "@/lib/page-labels";
import { MAX_STEM_LENGTH } from "@/lib/staged-media-paths";
import { ui } from "@/lib/ui-text";
import { isValidMediaPath } from "@/worker/staged-media";

/**
 * The words of a photo's usage and rename (UXF-05), shared by the editor's media list (its delete dialog) and the
 * site's media route (its refusal), so both say the same sentence. The structure of «where is it used» is
 * `findMediaUsage` (`media-refs.ts`); that file stays free of `ui()` because the build scripts import it.
 */

/** «Αρχική», «Κοινή ενότητα «intro»», «Ρυθμίσεις ιστότοπου»: one place, as the Owner knows it. */
function mediaPlaceText(place: MediaPlace): string {
  if (place.kind === "page") {
    const name = pageLabel({ slug: place.slug, nav: place.navLabel ? { label: { el: place.navLabel } } : null });
    return ui("Σελίδα «{name}»", { name });
  }
  if (place.kind === "block") return ui("Κοινή ενότητα «{id}»", { id: place.id });
  return ui("Ρυθμίσεις ιστότοπου");
}

/** What a refused delete says, and what the delete dialog shows instead of its confirm button. */
export function usedInSentence(places: readonly MediaPlace[]): string {
  return ui("Χρησιμοποιείται σε: {places}. Αλλάξτε πρώτα αυτά τα σημεία.", { places: places.map(mediaPlaceText).join(", ") });
}

/** The file name of a `content/media/…` path: what the list shows instead of the path. */
export function mediaFileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** The new path of a renamed file, or the sentence saying why that name cannot be used. */
type RenamedPath = { ok: true; newPath: string } | { ok: false; message: string };

/**
 * `path` renamed to `typedName`: the folder and the extension stay (a typed «.png» is not doubled), the name is made
 * a plain one (lower-case Latin letters, digits and dashes, Greek transliterated) and must not be a file the site
 * already has (`taken`, compared without case, as Windows does).
 */
export function renamedMediaPath(path: string, typedName: string, taken: ReadonlySet<string>): RenamedPath {
  const slash = path.lastIndexOf("/");
  const directory = path.slice(0, slash + 1);
  const extension = path.slice(path.lastIndexOf(".")).toLowerCase();
  const typed = typedName.trim();
  const withoutExtension = typed.toLowerCase().endsWith(extension) ? typed.slice(0, typed.length - extension.length) : typed;
  const stem = greeklishKebab(withoutExtension.normalize("NFKD")).slice(0, MAX_STEM_LENGTH).replace(/[-._]+$/, "");
  if (stem === "") return { ok: false, message: ui("Το όνομα πρέπει να έχει γράμματα ή αριθμούς.") };
  const newPath = `${directory}${stem}${extension}`;
  if (newPath === path) return { ok: false, message: ui("Το αρχείο έχει ήδη αυτό το όνομα.") };
  const others = [...taken].filter((known) => known !== path).map((known) => known.toLowerCase());
  if (others.includes(newPath.toLowerCase())) return { ok: false, message: ui("Υπάρχει ήδη αρχείο με αυτό το όνομα.") };
  if (!isValidMediaPath(newPath)) return { ok: false, message: ui("Αυτό το όνομα δεν γίνεται δεκτό. Δοκιμάστε πιο απλό όνομα.") };
  return { ok: true, newPath };
}
