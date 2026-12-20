/**
 * Which `contact-form` sections and «Σύνθεση» «Φόρμα» parts show a form (audit 37 B-15, plan 53 CODE-004): the
 * Φόρμες tab says it under the form, keeps the form's identifier from being renamed while something uses it (a renamed form leaves every section that names
 * it showing nothing), and names those places before «Αφαίρεση φόρμας». Pure, so `npm test` pins it.
 */
import { resolveSectionEntry, type SectionEntry } from "@/lib/content-resolve";
import { pageLabel } from "@/lib/page-labels";
import type { Part } from "@/lib/parts/schema";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import { storedRoot, treeRows } from "@/lib/parts/tree-edit";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";

/** The form `contact-form` renders when its `formId` is missing or blank, as the section reads it (`text.tsx`). */
export const DEFAULT_FORM_ID = "contact";

/** A stored `formId` as the section reads it: the id, or the default for a missing or blank one. */
export function formIdValue(value: unknown): string {
  return typeof value === "string" && value !== "" ? value : DEFAULT_FORM_ID;
}

/** What `formUsages` reads of a document. */
export type FormUsageSource = Pick<Content, "pages" | "blocks" | "unassigned">;

/** The stored tree of a «Σύνθεση» block, or null for a block of another type or none. Read without the schema, as the
 * editor reads trees (`storedRoot`), so the editor's bundle stays without zod. */
function componentTree(blocks: FormUsageSource["blocks"], blockId: string): Part | null {
  const block = Object.hasOwn(blocks, blockId) ? blocks[blockId] : undefined;
  return block?.type === PARTS_SECTION_TYPE ? storedRoot(block.props) : null;
}

/**
 * Whether a «Σύνθεση» tree shows the form: a «Φόρμα» part naming it, also inside a component the tree places (`use`).
 * `walked` holds the components already entered, so a component that places itself stops there.
 */
function treeShowsForm(root: Part, formId: string, blocks: FormUsageSource["blocks"], walked: ReadonlySet<string>): boolean {
  return treeRows(root).some(({ part }) => {
    if (part.kind === "form") return part.props.formId === formId;
    if (part.kind !== "use" || walked.has(part.props.component)) return false;
    const placed = componentTree(blocks, part.props.component);
    return placed !== null && treeShowsForm(placed, formId, blocks, new Set([...walked, part.props.component]));
  });
}

/** Whether one section (a stored one, or a block's body) shows the form `formId`. */
export function showsForm(type: string, props: Record<string, unknown>, formId: string, blocks: FormUsageSource["blocks"]): boolean {
  if (type === PARTS_SECTION_TYPE) {
    const root = storedRoot(props);
    return root !== null && treeShowsForm(root, formId, blocks, new Set());
  }
  return type === "contact-form" && formIdValue(props.formId) === formId;
}

/**
 * Where the form `formId` is shown, each place once, in document order: «σελίδα «Επικοινωνία»» for a page
 * with such a section (its own, or a shared block placed there), «κοινή ενότητα «…»» for a shared block, and «ενότητα
 * χωρίς θέση» for one in «Χωρίς θέση». Empty when nothing uses it.
 */
export function formUsages(content: FormUsageSource, formId: string): string[] {
  const places: string[] = [];
  const add = (place: string) => {
    if (!places.includes(place)) places.push(place);
  };
  const uses = (entry: SectionEntry) => {
    const section = resolveSectionEntry(content, entry);
    return section !== undefined && showsForm(section.type, section.props, formId, content.blocks);
  };
  for (const page of content.pages) {
    if (page.sections.some(uses)) add(ui("σελίδα «{name}»", { name: pageLabel(page) }));
  }
  for (const [id, block] of Object.entries(content.blocks)) {
    if (showsForm(block.type, block.props, formId, content.blocks)) add(ui("κοινή ενότητα «{name}»", { name: id }));
  }
  if (content.unassigned.some(uses)) add(ui("ενότητα χωρίς θέση"));
  return places;
}

/** What «Αφαίρεση φόρμας» asks first (audit 37 B-6): the form goes with its fields, and the places that show it go blank. */
export function formRemovalMessage(name: string, places: readonly string[]): string {
  const shownIn = ui("Εμφανίζεται σε: {places}· εκεί δεν θα εμφανίζεται πια καμία φόρμα.", { places: places.join(", ") });
  const blank = places.length === 0 ? "" : ` ${shownIn}`;
  return ui("Η φόρμα «{name}» αφαιρείται μαζί με τα πεδία της.{blank} Αμέσως μετά μπορείτε να την επαναφέρετε με «Αναίρεση».", { name, blank });
}

/** The sentence under a form's identifier: where it is used, or that nothing uses it yet. */
export function formUsageSentence(places: readonly string[]): string {
  if (places.length === 0) return ui("Η φόρμα δεν εμφανίζεται ακόμη σε καμία ενότητα «Φόρμα επικοινωνίας» ή «Σύνθεση».");
  return ui("Η φόρμα εμφανίζεται σε: {places}. Ο κωδικός της («Για προχωρημένους») δεν αλλάζει όσο χρησιμοποιείται· για να τον αλλάξετε, διαλέξτε πρώτα άλλη φόρμα σε αυτές τις ενότητες.", { places: places.join(", ") });
}
