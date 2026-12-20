import { normalizeBlockId } from "@/lib/block-id";
import { isMediaFilePath } from "@/lib/safe-urls";
import type { Content } from "@/lib/schema";
import { forEachPart, parsedPartTree, type IssuePath } from "./checks";
import { componentBlock, componentCount, mapPartTree, uniqueId, type DocumentChange, type PartLocation } from "./component-edits";
import { PARTS_LIMITS } from "./limits";
import { overrideProblems, withoutOverrides, type OverrideProblem, type UseOverrides } from "./overrides";
import { ComponentInfo, Part } from "./schema";
import { PARTS_SECTION_TYPE, PARTS_VERSION, type ComponentCategory } from "./tokens";

export { mapPartTree, uniqueId, type DocumentChange, type PartLocation } from "./component-edits";

/*
 * Saved components («Στοιχεία», plan 42 phase 4, DESIGN-PHASES-2-5 §4.3), the storage side. Pure: the editor and
 * the control plane both call these on a whole document and get a new one back (the old one is never changed).
 *
 * - A site component is a `blocks` entry of type `parts` whose props say what it is (`component`: name,
 *   category, version and, for a library copy, `from`). It is placed with today's synced `$ref`, or inside
 *   another tree with a `use` part. No new top-level key, so older engines and the Doctor's `/admin` read the
 *   document as before.
 * - A `use` part may change texts, images and links of its component's parts by their ids (D12 a, `overrides.ts`).
 * - The Owner's library holds copies (`data/library/`); a site carries everything it draws, so inserting from the
 *   library copies the tree into the site's `blocks`, and an update is applied only when someone asks (D11 a).
 */

type Block = Content["blocks"][string];
type SectionEntry = Content["pages"][number]["sections"][number];

/** A block's or section's `component` details, or null when it says none (or a broken one the schema reports). */
export function componentInfoOf(props: unknown): ComponentInfo | null {
  if (typeof props !== "object" || props === null) return null;
  const parsed = ComponentInfo.safeParse((props as { component?: unknown }).component);
  return parsed.success ? parsed.data : null;
}

/** One saved component of a site. */
interface SavedComponent {
  blockId: string;
  /** Null for a `parts` block saved before components had details (it is still usable, under its block id). */
  info: ComponentInfo | null;
  root: Part;
}

/** The site's saved components: its `parts` blocks that hold a tree, in key order. */
export function savedComponents(content: Pick<Content, "blocks">): SavedComponent[] {
  const found: SavedComponent[] = [];
  for (const [blockId, block] of Object.entries(content.blocks)) {
    if (block.type !== PARTS_SECTION_TYPE) continue;
    const root = parsedPartTree(block.props);
    if (root) found.push({ blockId, info: componentInfoOf(block.props), root });
  }
  return found;
}

const LIMIT_PROBLEM = `a site keeps at most ${PARTS_LIMITS.maxSavedComponents} saved components`;



// ---------------------------------------------------------------------------------------------------------------
// The document's trees

/** One part tree of the document and where its root sits. */
interface TreeAt {
  root: Part;
  path: IssuePath;
}

/** A section entry with its tree changed by `change`, or itself (a non-parts entry, one without a tree). */
function mapEntryTree(entry: SectionEntry, path: IssuePath, holdsTree: boolean, change: (tree: TreeAt) => Part): SectionEntry {
  if (!holdsTree || !entry.props) return entry;
  const root = parsedPartTree(entry.props);
  if (!root) return entry;
  const next = change({ root, path: [...path, "props", "root"] });
  return next === root ? entry : ({ ...entry, props: { ...entry.props, root: next } } as SectionEntry);
}

/**
 * The document with `change` applied to every part tree: each `parts` block, each inline `parts` section (pages
 * and unassigned) and the own props of a copied `$ref` to a `parts` block. A tree `change` returns unchanged stays
 * the same object.
 */
export function mapDocumentTrees(content: Content, change: (tree: TreeAt) => Part): Content {
  const isPartsBlock = (ref: string) => content.blocks[ref]?.type === PARTS_SECTION_TYPE;
  const holdsTree = (entry: SectionEntry) => ("type" in entry ? entry.type === PARTS_SECTION_TYPE : isPartsBlock(entry.$ref) && entry.mode === "copy");
  const blocks: Content["blocks"] = {};
  for (const [blockId, block] of Object.entries(content.blocks)) {
    const root = block.type === PARTS_SECTION_TYPE ? parsedPartTree(block.props) : null;
    const next = root ? change({ root, path: ["blocks", blockId, "props", "root"] }) : null;
    blocks[blockId] = root && next !== root ? { ...block, props: { ...block.props, root: next } } : block;
  }
  const pages = content.pages.map((page, pageIndex) => ({
    ...page,
    sections: page.sections.map((entry, index) => mapEntryTree(entry, ["pages", pageIndex, "sections", index], holdsTree(entry), change)),
  }));
  const unassigned = content.unassigned.map((entry, index) => mapEntryTree(entry, ["unassigned", index], holdsTree(entry), change));
  return { ...content, blocks, pages, unassigned };
}

/** The props that name a media file (`content/media/…` or a site path `/…`): images, icons, a video file, its
 *  poster and captions, and an own list's pictures. */
const MEDIA_PROP_KEYS = new Set(["src", "poster", "captions", "url", "icon", "image"]);

/** `value` (a part's props) with every media file replaced by what `visit` answers for it; never a link. */
function forEachMediaValue(value: unknown, visit: (path: string) => string): unknown {
  if (Array.isArray(value)) return value.map((item) => forEachMediaValue(item, visit));
  if (typeof value !== "object" || value === null) return value;
  const next: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(value)) {
    // A link target is never a media file, even when it is a site path (`/contact`).
    if (key === "target" || key === "link") next[key] = inner;
    else if (typeof inner === "string" && MEDIA_PROP_KEYS.has(key) && isMediaFilePath(inner)) next[key] = visit(inner);
    else next[key] = forEachMediaValue(inner, visit);
  }
  return next;
}

/** Every media file a tree draws, in document order, each once. */
export function mediaFilesIn(root: Part): string[] {
  const found = new Set<string>();
  mapPartTree(root, (part) => {
    forEachMediaValue(part.props, (path) => {
      found.add(path);
      return path;
    });
    return part;
  });
  return [...found];
}

/** The tree with each media path `renames` names replaced (a file put elsewhere in another site). */
export function withMediaRenamed(root: Part, renames: ReadonlyMap<string, string>): Part {
  if (renames.size === 0) return root;
  return mapPartTree(root, (part) => (part.props === undefined ? part : ({ ...part, props: forEachMediaValue(part.props, (path) => renames.get(path) ?? path) } as Part)));
}

// ---------------------------------------------------------------------------------------------------------------
// The Owner's library

/** What a library version carries for a site: its tree and details (`data/library/components/<id>/v<n>.json`). */
export interface LibraryTree {
  id: string;
  version: number;
  name: string;
  category: ComponentCategory;
  root: Part;
}

/**
 * Why a site component cannot go to the library as it is, or null — the library copy must stand alone in any
 * site: `uses-component` (it places another component), `popup` (it opens a pop-up block of its site),
 * `site-file` (it draws a site file `/…` that is not in the media library).
 */
export type LibraryProblem = "uses-component" | "popup" | "site-file";

export function libraryProblem(root: Part): LibraryProblem | null {
  let problem: LibraryProblem | null = null;
  forEachPart(root, ({ part }) => {
    if (problem !== null) return;
    if (part.kind === "use") problem = "uses-component";
    const target = part.kind === "button" ? part.props.target : part.kind === "box" ? part.props?.link : undefined;
    if (target && "type" in target && target.type === "popup") problem = "popup";
  });
  if (problem !== null) return problem;
  return mediaFilesIn(root).some((path) => path.startsWith("/")) ? "site-file" : null;
}

/** The block a library version becomes in a site: a copy that remembers where it came from. */
function libraryBlock(entry: LibraryTree): Block {
  const from = { id: entry.id, version: entry.version };
  return componentBlock(entry.root, { name: entry.name, category: entry.category, version: entry.version, from });
}

/** Insert a library version into the site's `blocks` under a new id (the editor then places it). */
export function insertLibraryComponent(content: Content, entry: LibraryTree): DocumentChange<{ blockId: string }> {
  if (componentCount(content) >= PARTS_LIMITS.maxSavedComponents) return { ok: false, problem: LIMIT_PROBLEM };
  const blockId = uniqueId(normalizeBlockId(entry.name) || entry.id, (id) => id in content.blocks);
  return { ok: true, blockId, content: { ...content, blocks: { ...content.blocks, [blockId]: libraryBlock(entry) } } };
}

/** A site component now linked to the library version it was just published as (its tree unchanged). */
export function linkToLibrary(content: Content, blockId: string, entry: Pick<LibraryTree, "id" | "version" | "name" | "category">): Content {
  const block = content.blocks[blockId];
  const info: ComponentInfo = { name: entry.name, category: entry.category, version: entry.version, from: { id: entry.id, version: entry.version } };
  return { ...content, blocks: { ...content.blocks, [blockId]: { ...block, props: { ...block.props, component: info } } } };
}

/** What an «Ενημέρωση» changes, part by part (by id): parts added, removed, and changed in content or style. */
interface PartDiff {
  added: string[];
  removed: string[];
  changed: string[];
}

/** A part without its children, as text, to compare one part of two trees. */
function partText(part: Part): string {
  if (part.kind !== "box" && part.kind !== "list") return JSON.stringify(part);
  const { children: _children, ...own } = part;
  return JSON.stringify(own);
}

/** What changes from `before` to `after`, part by part, in document order. */
export function diffPartTrees(before: Part, after: Part): PartDiff {
  const old = new Map<string, string>();
  forEachPart(before, ({ part }) => old.set(part.id, partText(part)));
  const diff: PartDiff = { added: [], removed: [], changed: [] };
  const seen = new Set<string>();
  forEachPart(after, ({ part }) => {
    seen.add(part.id);
    const previous = old.get(part.id);
    if (previous === undefined) diff.added.push(part.id);
    else if (previous !== partText(part)) diff.changed.push(part.id);
  });
  for (const id of old.keys()) if (!seen.has(id)) diff.removed.push(id);
  return diff;
}

/** An instance override an update would drop, and the `use` part that holds it. */
export interface DroppedOverride extends OverrideProblem {
  /** The `use` part's path in the document. */
  path: IssuePath;
}

/** The overrides of every instance of block `blockId` that would not fit the tree `nextRoot`. */
export function droppedOverrides(content: Content, blockId: string, nextRoot: Part): DroppedOverride[] {
  const dropped: DroppedOverride[] = [];
  mapDocumentTrees(content, ({ root, path }) => {
    forEachPart(
      root,
      ({ part, path: partPath }) => {
        if (part.kind !== "use" || part.props.component !== blockId || !part.props.overrides) return;
        for (const problem of overrideProblems(part.props.overrides, nextRoot)) dropped.push({ ...problem, path: partPath });
      },
      path,
    );
    return root;
  });
  return dropped;
}

/** The «Ενημέρωση» of one site component: what the newer library version changes, before anything is applied. */
export interface ComponentUpdatePreview extends PartDiff {
  blockId: string;
  fromVersion: number;
  toVersion: number;
  /** The site's tree differs from the library version it copied (a change made here, which the update replaces). */
  changedHere: boolean;
  dropped: DroppedOverride[];
}

/**
 * The preview of updating site component `blockId` to library version `next`; `copied` is the library version the
 * site copied (to tell a change made here), null when it is gone. Null when the block is no library component.
 */
export function previewComponentUpdate(content: Content, blockId: string, next: LibraryTree, copied: Part | null): ComponentUpdatePreview | null {
  const block = content.blocks[blockId];
  const info = block ? componentInfoOf(block.props) : null;
  const root = block ? parsedPartTree(block.props) : null;
  if (!info?.from || !root) return null;
  return {
    blockId,
    fromVersion: info.from.version,
    toVersion: next.version,
    ...diffPartTrees(root, next.root),
    changedHere: copied !== null && JSON.stringify(copied) !== JSON.stringify(root),
    dropped: droppedOverrides(content, blockId, next.root),
  };
}

/** What an applied update answers: the new document, or why not (with the overrides awaiting a confirmation). */
type ComponentUpdateResult =
  | { ok: true; content: Content; dropped: DroppedOverride[] }
  | { ok: false; problem: string; dropped: DroppedOverride[] };

/**
 * Apply library version `next` to site component `blockId` (DESIGN §4.3, D11 a): its tree replaced, its name and
 * category kept, `version`/`from` moved on; every instance keeps its overrides (same ids). An override that no
 * longer fits is dropped only with `confirmDrop`; without it nothing changes and the answer lists them.
 */
export function applyComponentUpdate(content: Content, blockId: string, next: LibraryTree, confirmDrop: boolean): ComponentUpdateResult {
  const block = content.blocks[blockId];
  const info = block ? componentInfoOf(block.props) : null;
  if (!block || !info?.from) return { ok: false, problem: `"${blockId}" is no component copied from the library`, dropped: [] };
  if (info.from.id !== next.id) return { ok: false, problem: `"${blockId}" came from library component "${info.from.id}", not "${next.id}"`, dropped: [] };
  const dropped = droppedOverrides(content, blockId, next.root);
  if (dropped.length > 0 && !confirmDrop) return { ok: false, problem: "some instance changes no longer fit: confirm to drop them", dropped };

  const nextInfo: ComponentInfo = { ...info, version: next.version, from: { id: next.id, version: next.version } };
  const updated: Content = { ...content, blocks: { ...content.blocks, [blockId]: { ...block, props: { ...block.props, partsVersion: PARTS_VERSION, root: next.root, component: nextInfo } } } };
  const cleaned = mapDocumentTrees(updated, ({ root }) =>
    mapPartTree(root, (part) => {
      if (part.kind !== "use" || part.props.component !== blockId || !part.props.overrides) return part;
      const problems = overrideProblems(part.props.overrides, next.root);
      if (problems.length === 0) return part;
      const { overrides, ...props } = part.props;
      const kept: UseOverrides | undefined = withoutOverrides(overrides, problems);
      return { ...part, props: kept ? { ...props, overrides: kept } : props };
    }),
  );
  return { ok: true, content: cleaned, dropped };
}
