import type { SchematicBox } from "@/lib/field-spec";
import type { Part } from "./schema";

/*
 * A saved component's small picture (plan 42 phase 4, DESIGN §4.2): the parts it shows, one row each from top to
 * bottom, in the same boxes the variant cards draw (`SchematicSvg`). Pure and zod-free, for the editor's
 * «Στοιχεία» cards and the «Ενημέρωση» side-by-side view.
 */

/** Rows the picture draws at most: a larger component shows its first ones. */
const MAX_ROWS = 7;
/** The frame's inner margin and width (the picture is 100 × 100). */
const MARGIN = 8;
const INNER = 100 - 2 * MARGIN;

type Shape = SchematicBox[4];

/** How one leaf part looks in the picture, and how wide it is (a share of the inner width); null draws nothing. */
function leafShape(part: Part): { shape: Shape; width: number; tall: boolean } | null {
  switch (part.kind) {
    case "text":
      return { shape: "text", width: part.props.role === "title" ? 0.7 : 1, tall: false };
    case "rich":
      return { shape: "text", width: 1, tall: false };
    case "image":
    case "video":
    case "map":
      return { shape: "image", width: 1, tall: true };
    case "button":
    case "icon":
      return { shape: "block", width: 0.4, tall: false };
    case "form":
    case "use":
      return { shape: "block", width: 1, tall: true };
    case "divider":
      return { shape: "line", width: 1, tall: false };
    default:
      return null;
  }
}

/** The leaf parts in reading order; a list shows its one template part. */
function leaves(part: Part, found: Part[]): Part[] {
  if (part.kind === "box" || part.kind === "list") {
    for (const child of part.children ?? []) leaves(child, found);
    return found;
  }
  found.push(part);
  return found;
}

/** The picture of a tree: one box per part it shows, stacked; tall rows (pictures, forms) take twice the height. */
export function treeSchematic(root: Part): SchematicBox[] {
  const rows = leaves(root, [])
    .map(leafShape)
    .filter((row) => row !== null)
    .slice(0, MAX_ROWS);
  if (rows.length === 0) return [];
  const units = rows.reduce((sum, row) => sum + (row.tall ? 2 : 1), 0);
  const unit = INNER / units;
  const boxes: SchematicBox[] = [];
  let top = MARGIN;
  for (const row of rows) {
    const height = unit * (row.tall ? 2 : 1);
    // A gap of a quarter row between parts keeps them apart in a small card.
    boxes.push([MARGIN, top + unit * 0.125, INNER * row.width, height - unit * 0.25, row.shape]);
    top += height;
  }
  return boxes;
}

/** The words a tree shows, in reading order (texts, rich texts without their tags, button labels), at most `max`. */
export function treeTextLines(root: Part, max = MAX_ROWS): string[] {
  const lines: string[] = [];
  for (const part of leaves(root, [])) {
    const value = part.kind === "text" || part.kind === "rich" ? part.props.text : part.kind === "button" ? part.props.label : undefined;
    const text = typeof value === "string" ? value : value && "el" in value ? value.el : "";
    const plain = text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (plain !== "") lines.push(plain);
    if (lines.length >= max) break;
  }
  return lines;
}
