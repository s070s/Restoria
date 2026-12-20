import { PART_SPECS } from "@/lib/field-specs/parts";
import { isRecord } from "@/lib/is-record";
import { ui } from "@/lib/ui-text";
import { PART_KINDS, type PartKind } from "./tokens";

/*
 * The part a refused save names (sale audit D1): a save the schema refuses inside a «Σύνθεση» tree points at
 * `…props.root.children.2…`, which the field labels can only call «Ρυθμίσεις ενότητας». Read from the document that
 * was sent, the refusal names the part instead: «Σύνθεση → Εικόνα». Zod-free, for the editor.
 */

/** Where a part tree starts in a refused path. */
const TREE_ROOT_KEY = "root";

function isPartKind(value: unknown): value is PartKind {
  return typeof value === "string" && (PART_KINDS as readonly string[]).includes(value);
}

/** The kind of the deepest part on `path` inside a «Σύνθεση» tree of `doc`, or null for a path outside every tree. */
function partKindAt(doc: unknown, path: readonly (string | number)[]): PartKind | null {
  const treeStart = path.indexOf(TREE_ROOT_KEY);
  if (treeStart < 0) return null;
  let node: unknown = doc;
  let kind: PartKind | null = null;
  for (const [index, key] of path.entries()) {
    if (!isRecord(node) && !Array.isArray(node)) break;
    node = (node as Record<string | number, unknown>)[key];
    if (index >= treeStart && isRecord(node) && isPartKind(node.kind)) kind = node.kind;
  }
  return kind;
}

/** «Εικόνα»: the label of the part `path` names in `doc`, or null when it names none. */
export function partLabelAt(doc: unknown, path: readonly (string | number)[]): string | null {
  const kind = partKindAt(doc, path);
  return kind ? ui(PART_SPECS[kind].label) : null;
}

/** «Σύνθεση → Εικόνα»: the part a refused path names in `doc`, or null when it names none. */
export function refusedPartLabel(doc: unknown, path: readonly (string | number)[] | null): string | null {
  if (!path) return null;
  const label = partLabelAt(doc, path);
  return label ? `${ui("Σύνθεση")} → ${label}` : null;
}
