import { pageLabel } from "./page-labels";
import type { Content } from "./schema";
import { ui } from "./ui-text";

/**
 * The name a reusable block is saved under — its key in `content.blocks` and
 * the `$ref` every placement of it carries (the outline row menu's «Αποθήκευση ως
 * κοινή ενότητα…», `outline.tsx`'s `saveSectionAsBlock`). The id also ends up in places that
 * cannot take arbitrary text — a hidden block's id becomes part of a URL fragment
 * and a DOM id (`#modal-<id>`) — so the owner types a free name and this turns
 * it into a plain lower-case ASCII id: «Ώρες λειτουργίας» → `ores-leitourgias`.
 * Pure (and here, not in the component) so `npm test` can pin it: this repo has
 * no component renderer.
 */

/** Per-letter Greek → Latin, the common (ELOT 743-like) spellings. Accents are
 *  already gone by the time this runs; «ου» is handled before it, as a pair. */
const GREEK_TO_LATIN: Record<string, string> = { // ui-text-keep: a letter table, never shown
  α: "a",
  β: "v",
  γ: "g",
  δ: "d",
  ε: "e",
  ζ: "z",
  η: "i",
  θ: "th",
  ι: "i",
  κ: "k",
  λ: "l",
  μ: "m",
  ν: "n",
  ξ: "x",
  ο: "o",
  π: "p",
  ρ: "r",
  σ: "s",
  ς: "s",
  τ: "t",
  υ: "y",
  φ: "f",
  χ: "ch",
  ψ: "ps",
  ω: "o",
};

/**
 * `raw` as a block id: accents and other combining marks stripped, lower-cased,
 * Greek letters spelled in Latin, every run of anything that is not a letter or
 * digit turned into one dash, dashes trimmed off both ends. `""` when nothing is
 * left (only punctuation, or a script this does not know) — `validateBlockId`
 * turns that into a message. Idempotent: an id normalises to itself.
 */
export function normalizeBlockId(raw: string): string {
  return raw
    .trim()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ου/g, "ou")
    .replace(/[α-ω]/g, (letter) => GREEK_TO_LATIN[letter] ?? letter)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** What the dialog says when a name was typed but none of it can be kept (only «!!!», or «日本語»). */
export const UNUSABLE_BLOCK_NAME = "Χρησιμοποιήστε γράμματα (ελληνικά ή λατινικά) ή αριθμούς.";

/**
 * Why `id` (already normalised) cannot be a new block's id, in Greek, or `null`
 * when it can: it is empty — nothing typed, or nothing usable typed (`typed`, the
 * raw name, tells the two apart) — or another block already has it, and saving
 * would overwrite that block and every page placement of it.
 */
export function validateBlockId(id: string, existing: readonly string[], typed: string = id): string | null {
  if (id.trim() === "") return ui(typed.trim() === "" ? "Γράψτε ένα όνομα." : UNUSABLE_BLOCK_NAME);
  if (existing.includes(id)) return ui("Υπάρχει ήδη κοινή ενότητα με αυτό το όνομα.");
  return null;
}

type SectionEntry = Content["unassigned"][number];

/** Whether a section's or block's `props.elements` (a freeform one's) holds an element that opens `id` as a pop-up. */
function opensAsPopup(props: unknown, id: string): boolean {
  if (typeof props !== "object" || props === null) return false;
  const elements = (props as { elements?: unknown }).elements;
  if (!Array.isArray(elements)) return false;
  return elements.some((element: unknown) => {
    if (typeof element !== "object" || element === null) return false;
    return (element as { modalBlockId?: unknown }).modalBlockId === id;
  });
}

/** Whether one page or unassigned entry places block `id` (synced or copied) or opens it as a pop-up. */
function entryUsesBlock(entry: SectionEntry, id: string): boolean {
  if ("$ref" in entry && entry.$ref === id) return true;
  return opensAsPopup(entry.props, id);
}

/**
 * Whether block `id` is still used anywhere: placed on a page or kept among the unassigned entries (a `$ref`,
 * synced or copied), or opened as a pop-up by a freeform element of a section or of another block. Only an
 * unused block may be deleted (plan 34 issue 24): the schema refuses a `$ref` to a missing block, so deleting
 * a placed one would make the next save fail.
 */
export function blockInUse(content: Pick<Content, "pages" | "unassigned" | "blocks">, id: string): boolean {
  const entries = [...content.pages.flatMap((page) => page.sections), ...content.unassigned];
  if (entries.some((entry) => entryUsesBlock(entry, id))) return true;
  return Object.entries(content.blocks).some(([otherId, block]) => otherId !== id && opensAsPopup(block.props, id));
}

/**
 * The Greek names of the pages that place block `id` (a `$ref`, synced or copied), in page order, each once —
 * what the «Κρυφή κοινή ενότητα» notice names: a hidden block is not drawn on them (audit 38 FREE-4).
 */
export function pagesPlacingBlock(content: Pick<Content, "pages">, id: string): string[] {
  return content.pages
    .filter((page) => page.sections.some((entry) => "$ref" in entry && entry.$ref === id))
    .map((page) => pageLabel(page));
}

/** What the «Κοινές ενότητες» tab says under a ticked «Κρυφή κοινή ενότητα» that is still placed on `pages` (names, comma-separated). */
export function hiddenBlockPagesText(pages: string): string {
  return ui("Όσο είναι κρυφή, δεν εμφανίζεται στις σελίδες όπου είναι τοποθετημένη: {pages}. Ανοίγει μόνο από κουμπί ή σύνδεσμο.", { pages });
}

/**
 * The line under «Όνομα κοινής ενότητας»: the id the block will be saved under, «—» while nothing is typed, or — when a
 * name was typed but nothing of it is usable — what to type instead (audit 38 FREE-10).
 */
export function blockIdHint(typed: string, id: string): string {
  if (id === "" && typed.trim() !== "") return ui(UNUSABLE_BLOCK_NAME);
  return ui("Θα αποθηκευτεί με το όνομα: {id}", { id: id || "—" });
}
