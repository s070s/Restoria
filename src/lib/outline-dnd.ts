import { quoted, ui } from "./ui-text";

/**
 * The arithmetic and the words of reordering sections in the outline (plan 34, DESIGN §4.4), shared by the
 * pointer drag (`src/app/admin/pointer-reorder.ts`), the handle menu, the canvas toolbar and the shortcuts:
 * where a dragged row would land, which index a drop or a «Μετακίνηση …» command moves it to, and the
 * sentence the live region announces afterwards. Pure: the hook measures the rows, this decides.
 *
 * Two kinds of number meet here. A GAP (`insertion`) is a position between rows: 0 above the first row,
 * `rows.length` below the last. An INDEX is a row's own position, what `moveSection(page, from, to)` takes.
 * Announcements count from 1, as people do.
 */

/** Pointer travel (px, either axis) below which a press on the handle is a click that opens its menu, not a drag. */
export const DRAG_THRESHOLD_PX = 4;

/**
 * The same for a finger or a pen. A steady tap still drifts 4–10 px, and the platforms' own tap tolerance is
 * about 8–15 px, so with the mouse's 4 px a slightly unsteady tap on the ⋮⋮ handle became a drag that dropped
 * nothing and swallowed the click: the menu, the drag's WCAG 2.5.7 alternative, did not open.
 */
export const TOUCH_DRAG_THRESHOLD_PX = 10;

/** The drag threshold of a pointer of `pointerType` (`PointerEvent.pointerType`: "mouse", "touch", "pen"). */
export function dragThreshold(pointerType: string): number {
  return pointerType === "touch" || pointerType === "pen" ? TOUCH_DRAG_THRESHOLD_PX : DRAG_THRESHOLD_PX;
}

/** Whether a pointer that moved by (`dx`, `dy`) since it was pressed has started a drag (`threshold`: `dragThreshold`). */
export function isDrag(dx: number, dy: number, threshold = DRAG_THRESHOLD_PX): boolean {
  return Math.abs(dx) >= threshold || Math.abs(dy) >= threshold;
}

/** A row's vertical extent, top to bottom in document order (a `DOMRect` qualifies). */
export interface RowBox {
  top: number;
  height: number;
}

/** The gap a pointer at `y` points at: before the first row whose middle is below it, else after the last row. */
export function insertionIndex(y: number, rows: readonly RowBox[]): number {
  for (let i = 0; i < rows.length; i++) {
    if (y < rows[i].top + rows[i].height / 2) return i;
  }
  return rows.length;
}

/** Where the insertion line is drawn for gap `insertion`: the top of the row below it, or the bottom of the last row. */
export function insertionLineY(insertion: number, rows: readonly RowBox[]): number {
  if (rows.length === 0) return 0;
  if (insertion < rows.length) return rows[Math.max(0, insertion)].top;
  const last = rows[rows.length - 1];
  return last.top + last.height;
}

/**
 * The index a row at `from` moves to when dropped into gap `insertion`, or `null` when the drop leaves it
 * where it is (the gaps just above and just below the row itself).
 */
export function moveTarget(from: number, insertion: number): number | null {
  if (insertion === from || insertion === from + 1) return null;
  return insertion > from ? insertion - 1 : insertion;
}

export type StepMove = "up" | "down" | "start" | "end";

/** The index a «Μετακίνηση πάνω/κάτω/στην αρχή/στο τέλος» command moves row `index` of `count` to, or `null` at that end already. */
export function stepTarget(index: number, count: number, step: StepMove): number | null {
  if (!Number.isInteger(index) || index < 0 || index >= count) return null;
  const to = step === "up" ? index - 1 : step === "down" ? index + 1 : step === "start" ? 0 : count - 1;
  return to < 0 || to >= count || to === index ? null : to;
}

/**
 * The raw index a «Μετακίνηση πάνω/κάτω» from the preview moves section `index` to: the neighbour the preview DRAWS
 * (`visible`: `visibleSectionIndices`), so a hidden section in between is passed and the move shows. `null` when
 * nothing drawn lies that way. A hidden section chosen in the outline still counts among its own neighbours.
 */
export function visibleStepTarget(index: number, visible: readonly number[], step: "up" | "down"): number | null {
  const drawn = visible.includes(index) ? visible : [...visible, index].sort((first, second) => first - second);
  const neighbour = drawn[drawn.indexOf(index) + (step === "up" ? -1 : 1)];
  return neighbour ?? null;
}

/**
 * `quoted` (`ui-text`) moved there so every shown name follows the interface language's quotes; it is still the one
 * every sentence that names a section quotes through: a block row's label already quotes the block's name
 * («Κοινή ενότητα «cta» …»), and quotes nested two or three deep read badly, aloud and on screen.
 */
export { quoted };

/** `label` without any «…»: the sentences below put their own quotes around it. */
function withoutQuotes(label: string): string {
  return label.replace(/[«»]/g, "");
}

/** «Η ενότητα «{label}» μετακινήθηκε από τη θέση {from} στη θέση {to}.» — `from`/`to` are indices; the sentence counts from 1. */
export function moveAnnouncement(label: string, from: number, to: number): string {
  return ui("Η ενότητα «{label}» μετακινήθηκε από τη θέση {from} στη θέση {to}.", { label: withoutQuotes(label), from: from + 1, to: to + 1 });
}

type SectionChange = "duplicated" | "hidden" | "shown" | "deleted" | "inserted" | "motionOff" | "motionOn";

/**
 * The sentence announced (and shown in the notice slot with «Αναίρεση») after a structural change other than
 * a move. `at` is the new section's index, used for `inserted` only. It never names a key combination.
 */
export function sectionAnnouncement(change: SectionChange, label: string, at?: number): string {
  const name = withoutQuotes(label);
  switch (change) {
    case "duplicated":
      return ui("Η ενότητα «{name}» αντιγράφηκε.", { name });
    case "hidden":
      return ui("Η ενότητα «{name}» κρύφτηκε.", { name });
    case "shown":
      return ui("Η ενότητα «{name}» εμφανίζεται ξανά.", { name });
    case "deleted":
      return ui("Η ενότητα «{name}» διαγράφηκε.", { name });
    case "motionOff":
      return ui("Η ενότητα «{name}» δεν έχει πια κίνηση.", { name });
    case "motionOn":
      return ui("Η ενότητα «{name}» ακολουθεί ξανά την κίνηση του ιστότοπου.", { name });
    case "inserted":
      return at === undefined
        ? ui("Η ενότητα «{name}» προστέθηκε.", { name })
        : ui("Η ενότητα «{name}» προστέθηκε στη θέση {position}.", { name, position: at + 1 });
  }
}
