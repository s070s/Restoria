import { normalizeBlockId } from "@/lib/block-id";
import { isRecord } from "@/lib/is-record";
import { isGreekStarterCopy } from "@/lib/starter-copy";
import type { Content } from "@/lib/schema";
import { PARTS_LIMITS } from "./limits";
import { OVERRIDE_FIELDS, withInstanceStyle, withOverridesApplied, type OverrideField, type UseOverrides } from "./overrides";
import type { ComponentInfo, Part, UsePart } from "./schema";
import { ancestorIds, findPart, findRow, freshId, insertPart, removePart, storedRoot, treeRows, type TreeRefusal } from "./tree-edit";
import { COMPONENT_CATEGORIES, PARTS_SECTION_TYPE, PARTS_VERSION } from "./tokens";

/*
 * Saved components («Στοιχεία», plan 42 phase 4, DESIGN-PHASES-2-5 §4.2–4.3), the part both the editor and the
 * control plane use. Pure and free of zod (`admin-imports.test.ts`), so the editor can call it: the schema checks
 * live in `components.ts`, which builds on these, and the editor checks the same values with its own zod-free rules.
 */

type Block = Content["blocks"][string];
type SectionEntry = Content["pages"][number]["sections"][number];

/** What a change answers: the new document, or why it cannot be made (an English sentence, like the schema's). */
export type DocumentChange<Extra = object> = ({ ok: true; content: Content } & Extra) | { ok: false; problem: string };

/** Where a part sits: a page's inline «Σύνθεση» section and the part's id in its tree. */
export interface PartLocation {
  pageIndex: number;
  sectionIndex: number;
  partId: string;
}

/** The first id of `base` (cut to fit the id limit), `base-2`, `base-3`… that `taken` does not hold. */
export function uniqueId(base: string, taken: (id: string) => boolean, fallback = "component"): string {
  const stem = (base || fallback).slice(0, PARTS_LIMITS.maxIdLength - 4).replace(/-+$/, "") || fallback;
  if (!taken(stem)) return stem;
  for (let number = 2; ; number += 1) {
    const candidate = `${stem}-${number}`;
    if (!taken(candidate)) return candidate;
  }
}

/** The tree with `change` applied to every part, a container before its children (the children of what it returns). */
export function mapPartTree(part: Part, change: (part: Part) => Part): Part {
  const next = change(part);
  if ((next.kind !== "box" && next.kind !== "list") || !next.children) return next;
  return { ...next, children: next.children.map((child) => mapPartTree(child, change)) } as Part;
}

/** A `parts` block holding `root` as a component. */
export function componentBlock(root: Part, info: ComponentInfo): Block {
  return { type: PARTS_SECTION_TYPE, props: { partsVersion: PARTS_VERSION, root, component: info }, hidden: false };
}

/** The document with one page section replaced. */
function withSection(content: Content, pageIndex: number, sectionIndex: number, entry: SectionEntry): Content {
  const pages = content.pages.map((page, index) =>
    index === pageIndex ? { ...page, sections: page.sections.map((section, at) => (at === sectionIndex ? entry : section)) } : page,
  );
  return { ...content, pages };
}

/** How many components the site keeps (every `parts` block counts toward `maxSavedComponents`). */
export function componentCount(content: Pick<Content, "blocks">): number {
  return Object.values(content.blocks).filter((block) => block.type === PARTS_SECTION_TYPE).length;
}

/**
 * The placing half of «Αποθήκευση στοιχείου» (the checks are the caller's): the box `at` names in `root` (the
 * section's tree) becomes a new `parts` block, and its place an instance of it — the whole section a synced `$ref`
 * when the box is the root, else a `use` part with the box's id and place.
 */
export function placeAsComponent(content: Content, at: PartLocation, root: Part, info: ComponentInfo): { content: Content; blockId: string } {
  const section = content.pages[at.pageIndex].sections[at.sectionIndex];
  const box = findPart(root, at.partId) as Part;
  // The place belongs to the spot the box was in; the instance keeps it.
  const { place, ...componentRoot } = box;
  const blockId = uniqueId(normalizeBlockId(info.name), (id) => id in content.blocks);
  const withBlock: Content = { ...content, blocks: { ...content.blocks, [blockId]: componentBlock(componentRoot as Part, info) } };
  if (box.id === root.id) {
    const placement: SectionEntry = { $ref: blockId, mode: "synced", props: null, ...(section.hidden ? { hidden: true } : {}) };
    return { blockId, content: withSection(withBlock, at.pageIndex, at.sectionIndex, placement) };
  }
  const instance: UsePart = { id: box.id, kind: "use", props: { component: blockId }, ...(place ? { place } : {}) };
  const tree = mapPartTree(root, (part) => (part.id === box.id ? instance : part));
  const placement = { ...section, props: { ...section.props, root: tree } } as SectionEntry;
  return { blockId, content: withSection(withBlock, at.pageIndex, at.sectionIndex, placement) };
}

/** The most words a component's name has: a label, «Κάρτα γιατρού» (the editor's labels are short, sale audit D8). */
export const MAX_COMPONENT_NAME_WORDS = 3;

/** Why a component's name cannot be used: none written, longer than `maxComponentNameLength`, or too many words. */
export function componentNameProblem(name: string): "empty" | "too-long" | "too-many-words" | null {
  const trimmed = name.trim();
  if (trimmed === "") return "empty";
  if (trimmed.length > PARTS_LIMITS.maxComponentNameLength) return "too-long";
  return trimmed.split(/\s+/).length > MAX_COMPONENT_NAME_WORDS ? "too-many-words" : null;
}

/** How many words a suggested name keeps («Κάρτα γιατρού»). */
const SUGGESTED_NAME_WORDS = 2;

/** A text value in Greek (a pair's `el`), or null for a bind or none. */
function greekText(value: unknown): string | null {
  if (typeof value === "string") return value;
  return isRecord(value) && typeof value.el === "string" ? value.el : null;
}

/** The Greek text of a text part, or null for a bind or none. */
function partGreekText(part: Part): string | null {
  return isRecord(part.props) ? greekText((part.props as Record<string, unknown>).text) : null;
}

/**
 * The name «Αποθήκευση στοιχείου» suggests for a box: the first two words of its title (or of its first text),
 * without punctuation; null when it holds no text to take one from. The starter's «Γράψτε εδώ…» is never one.
 */
export function suggestComponentName(box: Part): string | null {
  const texts = treeRows(box).filter((row) => {
    if (row.part.kind !== "text" && row.part.kind !== "rich") return false;
    const text = partGreekText(row.part);
    return text !== null && !isGreekStarterCopy(text);
  });
  const titled = texts.find((row) => row.part.kind === "text" && (row.part.props.role === "title" || row.part.props.role === "subtitle"));
  const source = titled ?? texts[0];
  const props = source && isRecord(source.part.props) ? (source.part.props as Record<string, unknown>) : null;
  const text = props ? greekText(props.text) : null;
  if (!text) return null;
  const words = text
    .replace(/<[^>]*>/g, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((word) => word !== "");
  const name = words.slice(0, SUGGESTED_NAME_WORDS).join(" ").slice(0, PARTS_LIMITS.maxComponentNameLength);
  return name === "" ? null : name;
}

/**
 * Why the box `boxId` of `root` cannot stand alone as a component, the editor's zod-free check: it sits inside a
 * list (its values may come from the list's entries, which a component elsewhere would not have).
 */
export function standAloneProblem(root: Part, boxId: string): "in-list" | null {
  const insideList = ancestorIds(root, boxId).some((id) => findPart(root, id)?.kind === "list");
  return insideList ? "in-list" : null;
}

/** One saved component of the site, as the editor reads it (no zod: the shape is checked by hand). */
interface EditorComponent {
  blockId: string;
  info: ComponentInfo | null;
  root: Part;
}

/** A block's `component` details, when they have the shape the schema keeps; else null. */
function infoShape(value: unknown): ComponentInfo | null {
  if (!isRecord(value) || typeof value.name !== "string" || typeof value.version !== "number") return null;
  if (!(COMPONENT_CATEGORIES as readonly unknown[]).includes(value.category)) return null;
  return value as unknown as ComponentInfo;
}

/** The site's saved components: its `parts` blocks that hold a tree, in key order. */
export function editorComponents(blocks: Content["blocks"]): EditorComponent[] {
  const found: EditorComponent[] = [];
  for (const [blockId, block] of Object.entries(blocks)) {
    if (block.type !== PARTS_SECTION_TYPE) continue;
    const root = block.props.root;
    if (!isRecord(root) || root.kind !== "box") continue;
    found.push({ blockId, info: infoShape(block.props.component), root: root as unknown as Part });
  }
  return found;
}

/** The trees of the site's saved components, by block id: what an instance draws and may change. */
export function componentRoots(blocks: Content["blocks"]): Record<string, Part> {
  return Object.fromEntries(editorComponents(blocks).map((component) => [component.blockId, component.root]));
}

/** The props of every «Σύνθεση» tree placed on a page: inline sections and the own copies of a component. */
function placedTreeProps(content: Pick<Content, "pages">): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  for (const page of content.pages) {
    for (const entry of page.sections) {
      if ("type" in entry && entry.type === PARTS_SECTION_TYPE) found.push(entry.props);
      if ("$ref" in entry && entry.mode === "copy" && entry.props) found.push(entry.props);
    }
  }
  return found;
}

/**
 * How many levels sit above component `blockId` where it is placed deepest, also through the components that place
 * it (sale audit D9): editing the component may add only the levels its deepest place still has room for. A loop
 * of components is not followed (the document check reports it).
 */
export function placedLevels(content: Pick<Content, "pages" | "blocks">, blockId: string, walked: ReadonlySet<string> = new Set()): number {
  const inside = new Set([...walked, blockId]);
  let deepest = 0;
  const visit = (props: Record<string, unknown>, holder: string | null) => {
    const root = storedRoot(props);
    if (!root) return;
    for (const row of treeRows(root)) {
      if (row.part.kind !== "use" || row.part.props.component !== blockId) continue;
      const above = holder === null || inside.has(holder) ? 0 : placedLevels(content, holder, inside);
      deepest = Math.max(deepest, row.depth + above);
    }
  };
  for (const [id, block] of Object.entries(content.blocks)) {
    if (block.type === PARTS_SECTION_TYPE && id !== blockId) visit(block.props, id);
  }
  for (const props of placedTreeProps(content)) visit(props, null);
  return deepest;
}

/** The Greek names of the site's saved components, by block id: what the editor calls each (sale audit D8). */
export function componentNames(blocks: Readonly<Record<string, { type: string; props: Record<string, unknown> }>>): Record<string, string> {
  const names: Record<string, string> = {};
  for (const [blockId, block] of Object.entries(blocks)) {
    // A raw document (the publish check's) may hold anything here: only a well-formed component has a name.
    const info = isRecord(block) && block.type === PARTS_SECTION_TYPE && isRecord(block.props) ? infoShape(block.props.component) : null;
    if (info) names[blockId] = info.name;
  }
  return names;
}

// ---------------------------------------------------------------------------------------------------------------
// Instances

/**
 * A `use` part with one override set (`value`) or removed (`undefined`), the bookkeeping only (the editor checks the
 * value with `editor-checks.ts`).
 */
export function setOverrideValue(use: UsePart, partId: string, field: OverrideField, value: unknown): UsePart {
  const overrides: Record<string, Record<string, unknown>> = { ...(use.props.overrides ?? {}) };
  const fields: Record<string, unknown> = { ...(overrides[partId] ?? {}) };
  if (value === undefined) delete fields[field];
  else fields[field] = value;
  if (Object.keys(fields).length > 0) overrides[partId] = fields;
  else delete overrides[partId];
  const props: UsePart["props"] = { component: use.props.component };
  if (Object.keys(overrides).length > 0) props.overrides = overrides as UseOverrides;
  return { ...use, props };
}

/** The prop of a part an override field changes: a box's link is its `link`, every other field its own name. */
export function overrideProp(kind: Part["kind"], field: OverrideField): string {
  return field === "target" && kind === "box" ? "link" : field;
}

/** One part of a component an instance may change: the part as the instance draws it, and the fields it takes. */
export interface InstancePart {
  part: Part;
  fields: readonly OverrideField[];
  /** The instance changes this part already. */
  changed: boolean;
}

/** The parts of `componentRoot` an instance may change (D12 a: texts, images, links), as `use` draws them. */
export function instanceParts(use: UsePart, componentRoot: Part): InstancePart[] {
  const overrides = use.props.overrides ?? {};
  const drawn = withOverridesApplied(componentRoot, overrides);
  return treeRows(drawn)
    .map((row) => ({ part: row.part, fields: OVERRIDE_FIELDS[row.part.kind] ?? [], changed: row.part.id in overrides }))
    .filter((entry) => entry.fields.length > 0);
}

/** A copy of `part` and its children, each keeping its id unless `taken` holds it (then a fresh one); fills `taken`. */
function copyKeepingIds(part: Part, taken: Set<string>): Part {
  const id = taken.has(part.id) ? freshId(part.kind, taken) : part.id;
  taken.add(id);
  const copy = { ...structuredClone(part), id } as Part;
  if ((copy.kind !== "box" && copy.kind !== "list") || !copy.children) return copy;
  return { ...copy, children: copy.children.map((child) => copyKeepingIds(child, taken)) } as Part;
}

/**
 * «Αποσύνδεση» (DESIGN §4.3): the `use` part `useId` of `root` replaced by an independent copy of its component
 * (`componentRoot`), with the instance's changes made and its place and hiding (every device) kept; ids already in the tree get
 * fresh ones. A refusal when it is no `use` part, or when the copy would break a limit of the tree.
 */
export function detachInstance(root: Part, useId: string, componentRoot: Part): Part | TreeRefusal | "not-an-instance" {
  const row = findRow(root, useId);
  if (!row || row.parentId === null || row.part.kind !== "use") return "not-an-instance";
  const use = row.part;
  const drawn = withOverridesApplied(componentRoot, use.props.overrides ?? {});
  const without = removePart(root, useId);
  const taken = new Set(treeRows(without).map((entry) => entry.part.id));
  const copy = copyKeepingIds(drawn, taken);
  const hidden = use.style?.hidden ?? copy.style?.hidden;
  const style = hidden === undefined ? copy.style : { ...copy.style, hidden };
  const placed = withInstanceStyle({ ...copy, ...(style ? { style } : {}), ...(use.place ? { place: use.place } : {}) } as Part, use);
  return insertPart(without, row.parentId, row.index, placed);
}
