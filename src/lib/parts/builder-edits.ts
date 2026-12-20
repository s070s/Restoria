import { shortcutAction, type EditorKeyEvent } from "@/lib/editor-shortcuts";
import { shortcutLetter } from "@/lib/undo-shortcut";
import { partProblem } from "./editor-checks";
import { newPart, PART_NEEDS, type PartChoice } from "./new-part";
import type { Part, Place } from "./schema";
import { PART_KINDS, type PartKind } from "./tokens";
import {
  addPlace,
  duplicatePart,
  findPart,
  findRow,
  freshCopy,
  insertPart,
  movePart,
  placeRefusal,
  removePart,
  tooDeepWithComponents,
  treeRows,
  updatePart,
  type ComponentTrees,
  type StyleDevice,
  type TreeRefusal,
} from "./tree-edit";

/*
 * The changes the «Σύνθεση» builder makes with the mouse and the everyday keys (plan 42 phase 4, DESIGN §4.2): a
 * tile of «Δομικά στοιχεία» dropped into a box, a part dragged to another place, Ctrl+D, Del and Ctrl+V, a part's
 * cell in an «Ελεύθερο πλέγμα» and a text typed in place. Pure and zod-free (the editor and the preview both use
 * it): every function returns a new tree, and a change the limits forbid is refused with its reason code, which the
 * editor words (`src/app/admin/preview/parts-refusals.ts`). The preview asks `dropRefusal` while a drag is held, so a box that would break a
 * limit refuses before anything is let go.
 */

/** Why the builder refuses: a limit or the tree's shape (`tree-edit.ts`), nothing copied, a new part with no
 * picture, form or address to start from, or a value the site could not draw. */
export type BuilderRefusal = TreeRefusal | "nothing-copied" | "needs-choice" | "invalid-value";

/** The builder's changes of the tree (Ctrl+C only fills the clipboard, so it is not one of them). */
type BuilderOp = "insert" | "move" | "duplicate" | "delete" | "paste";

export interface BuilderEdit {
  op: BuilderOp;
  /** The part moved, copied, deleted, or pasted after. */
  part?: string;
  /** «insert»: the new part's kind. */
  kind?: string;
  /** «insert», «move»: the box it goes into, and its place there. */
  parent?: string;
  at?: number;
}

/** What a change did: the new tree, the part left chosen, and the kind the sentence names. */
export interface BuilderResult {
  root: Part;
  selected: string;
  kind: PartKind;
  done: "added" | "moved" | "copied" | "deleted" | "pasted";
}

/** What a change needs besides the tree: the choice a new part of a kind starts with, and the clipboard. */
export interface BuilderContext {
  /** The first picture, form or component of the site, for a kind that needs one (`PART_NEEDS`). */
  choice: (kind: PartKind) => PartChoice;
  clipboard: Part | null;
  /** The site's saved components' trees: a component placed counts its own levels (D9). */
  components?: ComponentTrees;
}

/** The everyday keys of a chosen part: Ctrl+D a copy, Del away, Ctrl+C to the clipboard, Ctrl+V a copy of it. */
type BuilderKey = "duplicate" | "delete" | "copy" | "paste";

/** The builder's key for a key press, or null (the platform's own modifier: ⌘ on a Mac). */
export function builderKey(event: EditorKeyEvent, mac: boolean): BuilderKey | null {
  const action = shortcutAction(event, mac);
  if (action === "duplicate" || action === "delete") return action;
  const modifier = mac ? event.metaKey : event.ctrlKey;
  if (!modifier || event.shiftKey || event.altKey) return null;
  const letter = shortcutLetter(event);
  if (letter === "c") return "copy";
  if (letter === "v") return "paste";
  return null;
}

/** Whether a name is one of the 13 part kinds. */
export function isPartKind(value: unknown): value is PartKind {
  return typeof value === "string" && (PART_KINDS as readonly string[]).includes(value);
}

/** The ids of every part of the tree, for a new part's own. */
function takenIds(root: Part): Set<string> {
  return new Set(treeRows(root).map((row) => row.part.id));
}

/**
 * A new part of `kind`, made with the site's first choice where the kind needs one; null when the site has none
 * (no picture in the library, no form, no saved component — or a video, whose address is typed in the panel).
 */
function builderPart(root: Part, kind: PartKind, context: BuilderContext): Part | null {
  const choice = PART_NEEDS[kind] ? context.choice(kind) : {};
  if (PART_NEEDS[kind] && !choice.value) return null;
  return newPart(kind, takenIds(root), choice);
}

/** Why part `movingId` (or a new part `adding`) cannot go into box `parentId`, or null when it can. */
export function dropRefusal(root: Part, parentId: string, moving: { id: string } | { part: Part }): TreeRefusal | null {
  if ("part" in moving) return placeRefusal(root, parentId, moving.part);
  const part = findPart(root, moving.id);
  if (!part || part.id === root.id) return "not-a-container";
  return placeRefusal(root, parentId, part, part.id);
}

/** Whether moving part `id` into `parentId` at `at` leaves it where it is (its own place, or the gap after it). */
export function isSamePlace(root: Part, id: string, parentId: string, at: number): boolean {
  const row = findRow(root, id);
  return row !== null && row.parentId === parentId && (at === row.index || at === row.index + 1);
}

/** The place counted without the moving part: a later gap of the same box moves one up once the part is out. */
function placeWithout(root: Part, id: string, parentId: string, at: number): number {
  const row = findRow(root, id);
  return row && row.parentId === parentId && row.index < at ? at - 1 : at;
}

function kindOf(root: Part, id: string | undefined): PartKind | null {
  return id === undefined ? null : (findPart(root, id)?.kind ?? null);
}

/**
 * A change made with the mouse or a key; null when it names nothing (an old part, a missing place). A change that
 * would take the drawn tree past the depth limit through a component it places is refused as «too-deep» too.
 */
export function applyBuilderEdit(root: Part, edit: BuilderEdit, context: BuilderContext): BuilderResult | BuilderRefusal | null {
  const result = builderChange(root, edit, context);
  if (result === null || typeof result === "string" || !context.components) return result;
  return tooDeepWithComponents(root, result.root, context.components) ? "too-deep" : result;
}

function builderChange(root: Part, edit: BuilderEdit, context: BuilderContext): BuilderResult | BuilderRefusal | null {
  switch (edit.op) {
    case "insert":
      return insertNew(root, edit, context);
    case "move":
      return moveTo(root, edit);
    case "duplicate":
      return duplicate(root, edit.part);
    case "delete":
      return remove(root, edit.part);
    case "paste":
      return paste(root, edit.part, context.clipboard);
  }
}

function insertNew(root: Part, edit: BuilderEdit, context: BuilderContext): BuilderResult | BuilderRefusal | null {
  if (!isPartKind(edit.kind) || edit.parent === undefined || edit.at === undefined) return null;
  const part = builderPart(root, edit.kind, context);
  if (!part) return "needs-choice";
  if (partProblem(part) !== null) return "invalid-value";
  const result = insertPart(root, edit.parent, edit.at, part);
  if (typeof result === "string") return result;
  return { root: result, selected: part.id, kind: part.kind, done: "added" };
}

function moveTo(root: Part, edit: BuilderEdit): BuilderResult | BuilderRefusal | null {
  const kind = kindOf(root, edit.part);
  if (!kind || edit.part === undefined || edit.parent === undefined || edit.at === undefined) return null;
  if (isSamePlace(root, edit.part, edit.parent, edit.at)) return null;
  const result = movePart(root, edit.part, edit.parent, placeWithout(root, edit.part, edit.parent, edit.at));
  if (typeof result === "string") return result;
  return { root: result, selected: edit.part, kind, done: "moved" };
}

function duplicate(root: Part, id: string | undefined): BuilderResult | BuilderRefusal | null {
  const kind = kindOf(root, id);
  if (!kind || id === undefined || id === root.id) return null;
  const result = duplicatePart(root, id);
  if (typeof result === "string") return result;
  return { root: result.root, selected: result.id, kind, done: "copied" };
}

function remove(root: Part, id: string | undefined): BuilderResult | null {
  const row = id === undefined ? null : findRow(root, id);
  if (!row || row.parentId === null) return null;
  return { root: removePart(root, row.part.id), selected: row.parentId, kind: row.part.kind, done: "deleted" };
}

function paste(root: Part, id: string | undefined, clipboard: Part | null): BuilderResult | BuilderRefusal | null {
  if (!clipboard) return "nothing-copied";
  const selected = (id === undefined ? null : findPart(root, id)) ?? root;
  const copy = freshCopy(clipboard, root);
  const place = addPlace(root, selected);
  const result = insertPart(root, place.parentId, place.index, copy);
  if (typeof result === "string") return result;
  return { root: result, selected: copy.id, kind: copy.kind, done: "pasted" };
}

/** A whole grid cell, or null for a patch that clears it (a drag taken back to «no place of its own»). */
function cellOf(patch: Partial<Record<"x" | "y" | "w" | "h", number | null>>): NonNullable<Place["desktop"]> | null {
  const { x, y, w, h } = patch;
  if (typeof x !== "number" || typeof y !== "number" || typeof w !== "number" || typeof h !== "number") return null;
  return { x, y, w, h };
}

/**
 * The tree with part `id`'s cell in its «Ελεύθερο πλέγμα» set for `device` (the canvas's drag, a key), or cleared
 * when `patch` is not a whole cell. The same tree when nothing changes, so the editor records no undo step.
 */
export function withPartPlace(root: Part, id: string, device: StyleDevice, patch: Partial<Record<"x" | "y" | "w" | "h", number | null>>): Part {
  const part = findPart(root, id);
  if (!part || part.id === root.id) return root;
  const cell = cellOf(patch);
  const current = part.place?.[device];
  const same = cell && current ? cell.x === current.x && cell.y === current.y && cell.w === current.w && cell.h === current.h : !cell && !current;
  if (same) return root;
  const place: Place = { ...part.place };
  if (cell) place[device] = cell;
  else delete place[device];
  return updatePart(root, id, (found) => {
    const next = { ...found, place } as Part;
    if (Object.keys(place).length === 0) delete next.place;
    return next;
  });
}

/** The prop a part shows its own words in: a text's `text`, a button's `label`. */
const WORDS_PROP: Partial<Record<PartKind, "text" | "label">> = { text: "text", button: "label" };

/** Whether part `id` shows words of its own that may be typed in place (not taken from the data). */
export function editableWords(root: Part, id: string): "text" | "label" | null {
  const part = findPart(root, id);
  const prop = part ? WORDS_PROP[part.kind] : undefined;
  if (!part || !prop) return null;
  const value = (part.props as Record<string, unknown> | undefined)?.[prop];
  return typeof value === "object" && value !== null && !("bind" in value) ? prop : null;
}

/** The tree with part `id`'s words in `locale` typed in place; the same tree for a part with none of its own. */
export function withPartWords(root: Part, id: string, locale: "el" | "en", value: string): Part {
  const prop = editableWords(root, id);
  if (!prop) return root;
  return updatePart(root, id, (part) => {
    const props = { ...(part.props as Record<string, unknown>) };
    const pair = props[prop] as Record<string, string>;
    if (pair[locale] === value) return part;
    props[prop] = { ...pair, [locale]: value };
    return { ...part, props } as Part;
  });
}
