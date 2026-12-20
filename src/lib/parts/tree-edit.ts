import { PARTS_LIMITS } from "./limits";
import type { BoxPart, Part } from "./schema";
import { CONTAINER_KINDS, PARTS_VERSION, type PartKind } from "./tokens";

/*
 * The «Σύνθεση» editor's tree operations (plan 42 phase 2, DESIGN-PHASES-2-5 §2.9): find, add, move, copy and
 * remove parts, and read or write a style value for one device (D2). Pure and immutable — every function returns
 * a new tree and leaves the one it was given alone — so the editor makes each change one undo step, and the unit
 * tests walk every rule. A change that would break a limit (`limits.ts`) is refused with a reason code; the editor
 * turns the code into its own plain sentence.
 */

/** Why a change is refused (`PARTS_LIMITS`, or the shape of the tree). */
export type TreeRefusal = "too-many-parts" | "too-deep" | "too-many-lists" | "list-full" | "not-a-container" | "into-itself";

/** One row of the tree as the editor lists it: the part, how deep it is (root = 0) and where it sits. */
export interface TreeRow {
  part: Part;
  depth: number;
  parentId: string | null;
  /** Its place among its parent's children (0 for the root). */
  index: number;
}

/** The devices a style value can be stored for: the desktop base and the two overrides (D2). */
export type StyleDevice = "desktop" | "tablet" | "phone";

/** The children of a container part, or an empty list for any other part. */
export function childrenOf(part: Part): Part[] {
  if (part.kind !== "box" && part.kind !== "list") return [];
  return part.children ?? [];
}

/** Whether a kind holds children (a box, a list). */
export function isContainer(kind: PartKind): boolean {
  return CONTAINER_KINDS.includes(kind);
}

/** Every part of the tree in document order, with its depth and its place: the rows of the «Δομή» list. */
export function treeRows(root: Part): TreeRow[] {
  const rows: TreeRow[] = [];
  const walk = (part: Part, depth: number, parentId: string | null, index: number) => {
    rows.push({ part, depth, parentId, index });
    childrenOf(part).forEach((child, childIndex) => walk(child, depth + 1, part.id, childIndex));
  };
  walk(root, 0, null, 0);
  return rows;
}

/** The part with `id`, or null. */
export function findPart(root: Part, id: string): Part | null {
  return treeRows(root).find((row) => row.part.id === id)?.part ?? null;
}

/** The row of the part with `id`, or null. */
export function findRow(root: Part, id: string): TreeRow | null {
  return treeRows(root).find((row) => row.part.id === id) ?? null;
}

/** The ids of the part's ancestors, the root first. */
export function ancestorIds(root: Part, id: string): string[] {
  const rows = treeRows(root);
  const chain: string[] = [];
  let current = rows.find((row) => row.part.id === id) ?? null;
  while (current && current.parentId !== null) {
    chain.unshift(current.parentId);
    const parentId: string = current.parentId;
    current = rows.find((row) => row.part.id === parentId) ?? null;
  }
  return chain;
}

/** How many parts a subtree holds (itself included). */
function countParts(part: Part): number {
  return treeRows(part).length;
}

function countLists(part: Part): number {
  return treeRows(part).filter((row) => row.part.kind === "list").length;
}

/** The levels a subtree spans: 1 for a part with no children. */
function subtreeHeight(part: Part): number {
  return Math.max(...treeRows(part).map((row) => row.depth)) + 1;
}

/** The saved components' trees, by block id: what a `use` part draws in its place. */
export type ComponentTrees = Readonly<Record<string, Part>>;

/**
 * The levels a subtree spans once every `use` part is drawn as its component's tree, which takes the `use` part's
 * level (sale audit D9: a component brings its own levels where it is placed). A component met again on the way
 * counts as one level: the document check reports the loop.
 */
export function drawnHeight(part: Part, components: ComponentTrees, walked: ReadonlySet<string> = new Set()): number {
  if (part.kind === "use") {
    const id = part.props.component;
    const tree = Object.hasOwn(components, id) && !walked.has(id) ? components[id] : null;
    return tree ? drawnHeight(tree, components, new Set([...walked, id])) : 1;
  }
  const children = childrenOf(part);
  if (children.length === 0) return 1;
  return 1 + Math.max(...children.map((child) => drawnHeight(child, components, walked)));
}

/**
 * Whether a change from `before` to `after` takes the drawn tree past `maxDepth` levels through its components (a
 * tree already that deep may still change elsewhere; the change that made it so is the one refused). `levelsAbove`:
 * for a component's own tree, the levels above its deepest place (`placedLevels`).
 */
export function tooDeepWithComponents(before: Part, after: Part, components: ComponentTrees, levelsAbove = 0): boolean {
  const height = drawnHeight(after, components);
  return levelsAbove + height > PARTS_LIMITS.maxDepth && height > drawnHeight(before, components);
}

/** Every id of the tree. */
function idsOf(root: Part): Set<string> {
  return new Set(treeRows(root).map((row) => row.part.id));
}

/** A new id for a part of `kind`: the kind and the smallest number no part of the tree uses («text2»). */
export function freshId(kind: PartKind, taken: ReadonlySet<string>): string {
  let number = 1;
  while (taken.has(`${kind}${number}`)) number += 1;
  return `${kind}${number}`;
}

/** The same part with `update` applied to the one part with `id` (anywhere in the tree). */
export function updatePart(root: Part, id: string, update: (part: Part) => Part): Part {
  if (root.id === id) return update(root);
  if (root.kind !== "box" && root.kind !== "list") return root;
  if (!root.children) return root;
  return { ...root, children: root.children.map((child) => updatePart(child, id, update)) } as Part;
}

function withChildren(part: Part, children: Part[]): Part {
  return { ...part, children } as Part;
}

/** Why `part` cannot go into container `parentId` of `root` (the limits), or null when it can. */
export function placeRefusal(root: Part, parentId: string, part: Part, movingId: string | null = null): TreeRefusal | null {
  const parentRow = findRow(root, parentId);
  if (!parentRow || !isContainer(parentRow.part.kind)) return "not-a-container";
  if (movingId !== null && (parentId === movingId || ancestorIds(root, parentId).includes(movingId))) return "into-itself";
  // A list draws one part for every item: it holds exactly one (`checks.ts`).
  const otherChildren = childrenOf(parentRow.part).filter((child) => child.id !== movingId);
  if (parentRow.part.kind === "list" && otherChildren.length >= 1) return "list-full";
  // A moved part is already counted; only a new one adds parts and lists.
  if (movingId === null) {
    if (countParts(root) + countParts(part) > PARTS_LIMITS.maxPartsPerTree) return "too-many-parts";
    if (countLists(root) + countLists(part) > PARTS_LIMITS.maxListsPerTree) return "too-many-lists";
  }
  // The root is level 1, so a child of the part at depth d is at level d + 2.
  if (parentRow.depth + 1 + subtreeHeight(part) > PARTS_LIMITS.maxDepth) return "too-deep";
  return null;
}

/** The tree with `part` placed into container `parentId` at `index` (clamped), or the refusal. */
export function insertPart(root: Part, parentId: string, index: number, part: Part): Part | TreeRefusal {
  const refusal = placeRefusal(root, parentId, part);
  if (refusal) return refusal;
  return tidyTree(insertUnchecked(root, parentId, index, part));
}

function insertUnchecked(root: Part, parentId: string, index: number, part: Part): Part {
  return updatePart(root, parentId, (parent) => {
    const children = [...childrenOf(parent)];
    const at = Math.max(0, Math.min(index, children.length));
    children.splice(at, 0, part);
    return withChildren(parent, children);
  });
}

/** The tree without the part `id` and its children (the root itself is never removed). */
export function removePart(root: Part, id: string): Part {
  if (root.id === id) return root;
  return tidyTree(removeUnchecked(root, id));
}

function removeUnchecked(root: Part, id: string): Part {
  if (root.kind !== "box" && root.kind !== "list") return root;
  if (!root.children) return root;
  const kept = root.children.filter((child) => child.id !== id).map((child) => removeUnchecked(child, id));
  return withChildren(root, kept);
}

/** The tree with part `id` moved into container `parentId` at `index` (counted without the part), or the refusal. */
export function movePart(root: Part, id: string, parentId: string, index: number): Part | TreeRefusal {
  const moving = findPart(root, id);
  if (!moving || root.id === id) return "not-a-container";
  const refusal = placeRefusal(root, parentId, moving, id);
  if (refusal) return refusal;
  return tidyTree(insertUnchecked(removeUnchecked(root, id), parentId, index, moving));
}

/** The tree with part `id` one place up or down among its siblings; the same tree at either end. */
export function stepPart(root: Part, id: string, step: "up" | "down"): Part {
  const row = findRow(root, id);
  if (!row || row.parentId === null) return root;
  const siblings = childrenOf(findPart(root, row.parentId) as Part);
  const to = step === "up" ? row.index - 1 : row.index + 1;
  if (to < 0 || to >= siblings.length) return root;
  const moved = movePart(root, id, row.parentId, to);
  return typeof moved === "string" ? root : moved;
}

/** The box just before part `id` among its siblings — where «Στο κουτί» puts it — or null. */
export function previousBox(root: Part, id: string): Part | null {
  const row = findRow(root, id);
  if (!row || row.parentId === null || row.index === 0) return null;
  const before = childrenOf(findPart(root, row.parentId) as Part)[row.index - 1];
  return before.kind === "box" ? before : null;
}

/** The tree with part `id` moved to the end of the box just before it, or the refusal. */
export function moveIntoPreviousBox(root: Part, id: string): Part | TreeRefusal {
  const box = previousBox(root, id);
  if (!box) return "not-a-container";
  return movePart(root, id, box.id, childrenOf(box).length);
}

/** The tree with part `id` moved out of its box, just after it; refused for a child of the root. */
export function moveOutOfBox(root: Part, id: string): Part | TreeRefusal {
  const row = findRow(root, id);
  if (!row || row.parentId === null) return "not-a-container";
  const parentRow = findRow(root, row.parentId);
  if (!parentRow || parentRow.parentId === null) return "not-a-container";
  return movePart(root, id, parentRow.parentId, parentRow.index + 1);
}

/** A copy of `part` and its children with new ids, none of them in `taken` (which it fills). */
function copyWithNewIds(part: Part, taken: Set<string>): Part {
  const id = freshId(part.kind, taken);
  taken.add(id);
  const copy = { ...structuredClone(part), id } as Part;
  if (copy.kind !== "box" && copy.kind !== "list") return copy;
  if (!copy.children) return copy;
  return withChildren(copy, copy.children.map((child) => copyWithNewIds(child, taken)));
}

/** A copy of `part` and its children whose ids no part of `root` uses: what «Επικόλληση» places (Ctrl+V). */
export function freshCopy(part: Part, root: Part): Part {
  return copyWithNewIds(part, idsOf(root));
}

/**
 * Where a part added next to the chosen one goes («Προσθήκη», a tile of «Δομικά στοιχεία», Ctrl+V): into the chosen
 * box (or empty list) at its end, else right after the chosen part.
 */
export function addPlace(root: Part, selected: Part): { parentId: string; index: number } {
  const isOpenContainer = selected.kind === "box" || (selected.kind === "list" && childrenOf(selected).length === 0);
  if (isOpenContainer) return { parentId: selected.id, index: childrenOf(selected).length };
  const row = findRow(root, selected.id);
  if (!row || row.parentId === null) return { parentId: root.id, index: childrenOf(root).length };
  return { parentId: row.parentId, index: row.index + 1 };
}

/** The tree with a copy of part `id` right after it, and the copy's id; or the refusal. */
export function duplicatePart(root: Part, id: string): { root: Part; id: string } | TreeRefusal {
  const row = findRow(root, id);
  if (!row || row.parentId === null) return "not-a-container";
  const copy = copyWithNewIds(row.part, idsOf(root));
  const parent = findPart(root, row.parentId) as Part;
  // A list holds one part only; the copy of its part has nowhere to go.
  if (parent.kind === "list") return "list-full";
  const refusal = placeRefusal(root, row.parentId, copy);
  if (refusal) return refusal;
  return { root: tidyTree(insertUnchecked(root, row.parentId, row.index + 1, copy)), id: copy.id };
}

/**
 * The tree with the values a change has made meaningless taken out, so it stays one the schema accepts
 * (`checks.ts`): a part keeps a free-grid place only inside a free grid box, and «reverse on the phone» stays only
 * on a row or column of exactly two parts.
 */
export function tidyTree(root: Part): Part {
  if (root.kind !== "box" && root.kind !== "list") return root;
  let part: Part = root;
  if (part.kind === "box") part = tidyBox(part);
  const children = childrenOf(part);
  if (children.length === 0) return part;
  const isFree = part.kind === "box" && part.props?.layout === "free";
  const tidied = children.map((child) => tidyTree(isFree || !child.place ? child : withoutKey(child, "place")));
  return withChildren(part, tidied);
}

function tidyBox(box: BoxPart): BoxPart {
  if (!box.phone?.reverse) return box;
  const phoneLayout = box.phone.layout ?? box.tablet?.layout ?? box.props?.layout ?? "stack-v";
  const twoParts = (box.children?.length ?? 0) === 2;
  if (twoParts && phoneLayout !== "grid" && phoneLayout !== "free") return box;
  return { ...box, phone: emptyToUndefined(withoutKey(box.phone, "reverse")) } as BoxPart;
}

function withoutKey<T extends object>(value: T, key: string): T {
  const copy = { ...value } as Record<string, unknown>;
  delete copy[key];
  return copy as T;
}

function emptyToUndefined<T extends object>(value: T): T | undefined {
  return Object.keys(value).length === 0 ? undefined : value;
}

/** A «Σύνθεση» section's stored tree, or null for one with none yet (read without the schema: the editor's side). */
export function storedRoot(props: Record<string, unknown>): Part | null {
  const root = props.root;
  return typeof root === "object" && root !== null && typeof (root as { kind?: unknown }).kind === "string" ? (root as Part) : null;
}

/** A «Σύνθεση» section's props with `root` as its tree (the format version always written with it). */
export function propsWithRoot(props: Record<string, unknown>, root: Part): Record<string, unknown> {
  return { ...props, partsVersion: PARTS_VERSION, root };
}

// ---- style values per device (D2) -------------------------------------------------------------------------------

/** Where a style token's desktop value is stored: most in `style`, a few layout values in `props`. */
type StyleHome = "style" | "props";

/** The bag of the part that holds `key`: `props`, `style`, `tablet` or `phone`. */
function bagOf(part: Part, key: "props" | "style" | "tablet" | "phone"): Record<string, unknown> {
  const bag = (part as Record<string, unknown>)[key];
  return typeof bag === "object" && bag !== null ? (bag as Record<string, unknown>) : {};
}

/** The part with `token` set to `value` in bag `key` (`undefined` removes it, and an emptied bag goes too). */
function withBagValue(part: Part, key: "props" | "style" | "tablet" | "phone", token: string, value: unknown): Part {
  const bag = { ...bagOf(part, key) };
  if (value === undefined) delete bag[token];
  else bag[token] = value;
  const next = { ...part } as Record<string, unknown>;
  // `props` stays even when empty where the kind requires it; the optional bags go once emptied.
  if (Object.keys(bag).length === 0 && key !== "props") delete next[key];
  else next[key] = bag;
  return next as unknown as Part;
}

/** A token's value on `device`, and whether that device stores it itself (the dot of an override). */
interface DeviceValue {
  value: unknown;
  /** Stored for this very device: on tablet and phone, an override; on the desktop, any stored value. */
  own: boolean;
}

/** What `device` shows for `token`: its own value, else the one it inherits (phone ← tablet ← desktop). */
export function deviceValue(part: Part, token: string, home: StyleHome, device: StyleDevice): DeviceValue {
  const base = bagOf(part, home)[token];
  if (device === "desktop") return { value: base, own: base !== undefined };
  const tablet = bagOf(part, "tablet")[token];
  if (device === "tablet") return { value: tablet ?? base, own: tablet !== undefined };
  const phone = bagOf(part, "phone")[token];
  return { value: phone ?? tablet ?? base, own: phone !== undefined };
}

/** The value `device` inherits for `token` when it stores none of its own. */
function inheritedValue(part: Part, token: string, home: StyleHome, device: StyleDevice): unknown {
  if (device === "desktop") return undefined;
  if (device === "tablet") return bagOf(part, home)[token];
  return deviceValue(part, token, home, "tablet").value;
}

/**
 * The part with `token` set to `value` for `device`. The desktop writes the base; tablet and phone store an
 * override only while it differs from what they would inherit, so only what differs is kept (D2).
 */
export function setDeviceValue(part: Part, token: string, home: StyleHome, device: StyleDevice, value: unknown): Part {
  if (device === "desktop") return withBagValue(part, home, token, value);
  const inherited = inheritedValue(part, token, home, device);
  const stored = value === inherited ? undefined : value;
  return withBagValue(part, device, token, stored);
}

/** The part without `device`'s own value of `token` («Επαναφορά»): it inherits again. */
export function resetDeviceValue(part: Part, token: string, device: Exclude<StyleDevice, "desktop">): Part {
  return withBagValue(part, device, token, undefined);
}

/** Whether a box is a free grid on the desktop (its layout then never changes per device, `checks.ts`). */
export function isFreeGrid(part: Part): boolean {
  return part.kind === "box" && part.props?.layout === "free";
}

/**
 * A box's layout set for `device`. A free grid keeps one layout on every device, so choosing it (or leaving it)
 * writes the base and drops the per-device layouts (`checks.ts`); the parts' places go with the free grid.
 */
export function setBoxLayout(box: Part, device: StyleDevice, layout: string): Part {
  if (box.kind !== "box") return box;
  const touchesFree = layout === "free" || isFreeGrid(box);
  if (!touchesFree) return tidyTree(setDeviceValue(box, "layout", "props", device, layout));
  let next = withBagValue(box, "props", "layout", layout);
  next = withBagValue(next, "tablet", "layout", undefined);
  next = withBagValue(next, "phone", "layout", undefined);
  return tidyTree(next);
}
