/**
 * The identifiers of forms, form fields and dropdown options (audit 38 MEDIA-01, 02, 04, 13). Nobody should have
 * to invent them: a new form, field or option gets one made from its name («Κράτηση» → `kratisi`), and an
 * identifier stays editable only as an advanced detail. This file makes them, and says what is wrong with one.
 *
 * Compatibility: ids already in a site are never renamed here. The shape rule is the one the schema applies to a
 * form id (`FORM_ID_PATTERN`); field and option ids were free text, so the same rule is the editor's guide for
 * what a person may type now, not something a saved site is refused for. Pure, so `npm test` pins it.
 */
import { greeklishSlug } from "@/lib/slug";
import { ui } from "@/lib/ui-text";
import { FORM_ID_PATTERN } from "@/lib/value-formats";

/** What an identifier belongs to: the word the messages use, and the id used when the name gives no letters. */
export type IdKind = "form" | "field" | "option";

const KIND_TEXT: Readonly<Record<IdKind, { fallback: string; owner: string }>> = {
  form: { fallback: "form", owner: "άλλη φόρμα" },
  field: { fallback: "field", owner: "άλλο πεδίο αυτής της φόρμας" },
  option: { fallback: "option", owner: "άλλη επιλογή αυτού του πεδίου" },
};

/** Long enough for any name, short enough to read in the preview's HTML. */
const GENERATED_ID_LENGTH = 40;

/** The text a generated id is made from: the Greek name, else the English one. */
export function nameText(name: { el: string; en: string }): string {
  return name.el.trim() || name.en.trim();
}

/** `base`, or `base-2`, `base-3`… when `taken` already has it. */
function freeId(base: string, taken: readonly string[]): string {
  if (!taken.includes(base)) return base;
  let counter = 2;
  while (taken.includes(`${base}-${counter}`)) counter += 1;
  return `${base}-${counter}`;
}

/** The id for a form, field or option called `name`: its transliterated name, not one of `taken`. */
export function idFromName(name: string, kind: IdKind, taken: readonly string[]): string {
  const slug = greeklishSlug(name, GENERATED_ID_LENGTH);
  return freeId(slug || KIND_TEXT[kind].fallback, taken);
}

/**
 * The id after the name changed from `before` to `after`: it follows the name only while it is still the one the
 * old name made (never typed by hand, never made before this feature) and nothing depends on it (`inUse`: a form
 * shown in a section). Otherwise it stays as it is.
 */
export function idAfterRename(
  current: string,
  before: { el: string; en: string },
  after: { el: string; en: string },
  kind: IdKind,
  others: readonly string[],
  inUse = false,
): string {
  if (inUse) return current;
  if (current !== idFromName(nameText(before), kind, others)) return current;
  return idFromName(nameText(after), kind, others);
}

/**
 * What is wrong with `id` as the identifier of a `kind` whose siblings have `others`, in plain words in the editor's
 * interface language (`ui()`), or `null`.
 * An empty id, one with spaces or Greek letters, and one two siblings share are all refused: the visitor's answers
 * are filed under the id, so a repeat makes one answer overwrite the other.
 */
export function idProblem(id: string, kind: IdKind, others: readonly string[]): string | null {
  if (id === "") return ui("Το αναγνωριστικό δεν μπορεί να είναι κενό.");
  if (!FORM_ID_PATTERN.test(id)) return ui("Θέλει λατινικά γράμματα, ψηφία, «-» ή «_», χωρίς κενά, π.χ. kratisi.");
  if (others.includes(id)) return ui("Το αναγνωριστικό το έχει ήδη {owner}.", { owner: ui(KIND_TEXT[kind].owner) });
  return null;
}

/** The ids of `rows` other than the row at `index` (what that row's own id must not repeat). */
export function otherIds(rows: readonly { id: string }[], index: number): string[] {
  return rows.filter((_, position) => position !== index).map((row) => row.id);
}

/** The position of the shown form: the chosen one, kept inside the list (an undo may have removed the last form). */
export function shownIndex(chosen: number, count: number): number {
  return Math.min(chosen, count - 1);
}
