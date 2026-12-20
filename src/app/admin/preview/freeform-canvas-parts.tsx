import { BringToFront, ChevronDown, Grid3x3, LayoutGrid, Magnet, Move, SendToBack, type LucideIcon } from "lucide-react";
import type { RefObject } from "react";
import { RESIZE_HANDLES, SNAP_MODES, type GuideLines, type LayoutPatch, type SnapMode } from "@/lib/freeform-canvas";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "../field-size";
import type { Box } from "./preview-overlay";

/** The pieces the freeform canvas draws (`freeform-canvas.tsx` keeps the state, the effects and the handlers). */

export const HANDLE_ATTRIBUTE = "data-canvas-handle";

const SNAP_LABELS: Readonly<Record<SnapMode, string>> = { grid: "Πλέγμα", guides: "Οδηγοί", free: "Ελεύθερο" };
const SNAP_ICONS: Readonly<Record<SnapMode, LucideIcon>> = { grid: Grid3x3, guides: Magnet, free: Move };
const SNAP_HINTS: Readonly<Record<SnapMode, string>> = {
  grid: "Τα στοιχεία κουμπώνουν στα κελιά του πλέγματος.",
  guides: "Τα στοιχεία κουμπώνουν στο πλέγμα και στις άκρες και στα κέντρα των άλλων στοιχείων.",
  free: "Το περίγραμμα ακολουθεί τον δείκτη· η θέση αποθηκεύεται στο πλησιέστερο κελί.",
};

/** What is drawn while dragging, in document coordinates. */
export interface DragView {
  ghost: Box;
  area: Box;
  columns: Box[];
  rows: number[];
  guides: GuideLines;
}

function boxStyle(box: Box) {
  return { left: box.left, top: box.top, width: box.width, height: box.height };
}

/** The drag's grid columns, row lines, guides and the outline of the element. */
export function FreeformCanvasDrag({ drag }: { drag: DragView }) {
  return (
    <>
      {drag.columns.map((column, position) => (
        <div key={`c${position}`} className="canvas-column" style={boxStyle(column)} />
      ))}
      {drag.rows.map((top, position) => (
        <div key={`r${position}`} className="canvas-row" style={{ left: drag.area.left, top, width: drag.area.width }} />
      ))}
      {drag.guides.vertical.map((left) => (
        <div key={`v${left}`} className="canvas-guide canvas-guide-vertical" style={{ left, top: drag.area.top, height: drag.area.height }} />
      ))}
      {drag.guides.horizontal.map((top) => (
        <div key={`h${top}`} className="canvas-guide canvas-guide-horizontal" style={{ left: drag.area.left, top, width: drag.area.width }} />
      ))}
      <div className="canvas-ghost" style={boxStyle(drag.ghost)} />
    </>
  );
}

/** The selection frame with its 8 handles (the parent places it around the selected cell). */
export function FreeformCanvasFrame({ frameRef, selected }: { frameRef: RefObject<HTMLDivElement | null>; selected: number | null }) {
  return (
    <div ref={frameRef} className="canvas-frame" hidden>
      {selected !== null
        ? RESIZE_HANDLES.map((handle) => <div key={handle} className="canvas-handle" {...{ [HANDLE_ATTRIBUTE]: handle }} />)
        : null}
    </div>
  );
}

/** The «Στοιχείο» list: chooses the element by name. */
export function FreeformCanvasElementList({
  elements,
  selected,
  elementName,
  chooseFromList,
}: {
  elements: readonly unknown[];
  selected: number | null;
  elementName: (element: unknown, position: number) => string;
  chooseFromList: (value: string) => unknown;
}) {
  return (
    <select
      className={fieldSizeClass("", "select")}
      aria-label={ui("Στοιχείο")}
      value={selected ?? ""}
      onChange={(event) => chooseFromList(event.target.value)}
    >
      <option value="">{ui("— επιλέξτε στοιχείο —")}</option>
      {elements.map((element, position) => (
        <option key={position} value={position}>
          {elementName(element, position)}
        </option>
      ))}
    </select>
  );
}

/** The «Κούμπωμα» buttons: how a drag snaps. */
export function FreeformCanvasSnapButtons({ mode, setMode }: { mode: SnapMode; setMode: (mode: SnapMode) => unknown }) {
  return (
    <div role="group" aria-label={ui("Κούμπωμα")}>
      {SNAP_MODES.map((option) => {
        const Icon = SNAP_ICONS[option];
        return (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            aria-label={ui(SNAP_LABELS[option])}
            title={`${ui(SNAP_LABELS[option])}: ${ui(SNAP_HINTS[option])}`}
            onClick={() => setMode(option)}
          >
            <Icon aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

/** The «Επικάλυψη» buttons: the selected element in front of or behind the others. */
export function FreeformCanvasStackButtons({
  front,
  back,
  selected,
  sendStep,
}: {
  front: number | null;
  back: number | null;
  selected: number | null;
  sendStep: (element: number, patch: LayoutPatch) => unknown;
}) {
  return (
    <div role="group" aria-label={ui("Επικάλυψη")}>
      <button
        type="button"
        disabled={front === null}
        aria-label={ui("Μπροστά")}
        title={`${ui("Μπροστά")}: ${ui("Το στοιχείο εμφανίζεται πάνω από τα άλλα όπου επικαλύπτονται.")}`}
        onClick={() => selected !== null && front !== null && sendStep(selected, { order: front })}
      >
        <BringToFront aria-hidden="true" />
      </button>
      <button
        type="button"
        disabled={back === null}
        aria-label={ui("Πίσω")}
        title={`${ui("Πίσω")}: ${ui("Το στοιχείο εμφανίζεται κάτω από τα άλλα όπου επικαλύπτονται.")}`}
        onClick={() => selected !== null && back !== null && sendStep(selected, { order: back })}
      >
        <SendToBack aria-hidden="true" />
      </button>
    </div>
  );
}

/** The toolbar: the fold button, the list, the snap and stack buttons, and the status said aloud. */
export function FreeformCanvasToolbar({
  toolbarOpen,
  setToolbarOpen,
  hasBox,
  elements,
  selected,
  elementName,
  chooseFromList,
  mode,
  setMode,
  front,
  back,
  sendStep,
  status,
}: {
  toolbarOpen: boolean;
  setToolbarOpen: (open: boolean) => unknown;
  /** A «Σύνθεση» box's canvas: its parts have no stacking of their own. */
  hasBox: boolean;
  elements: readonly unknown[];
  selected: number | null;
  elementName: (element: unknown, position: number) => string;
  chooseFromList: (value: string) => unknown;
  mode: SnapMode;
  setMode: (mode: SnapMode) => unknown;
  front: number | null;
  back: number | null;
  sendStep: (element: number, patch: LayoutPatch) => unknown;
  status: string;
}) {
  return (
    <div className="canvas-toolbar" role="toolbar" aria-label={ui("Διάταξη")}>
      <button type="button" aria-label={ui("Διάταξη")} title={ui("Διάταξη")} aria-expanded={toolbarOpen} onClick={() => setToolbarOpen(!toolbarOpen)}>
        {toolbarOpen ? <ChevronDown aria-hidden="true" /> : <LayoutGrid aria-hidden="true" />}
      </button>
      {toolbarOpen ? (
        <>
          <FreeformCanvasElementList elements={elements} selected={selected} elementName={elementName} chooseFromList={chooseFromList} />
          <FreeformCanvasSnapButtons mode={mode} setMode={setMode} />
          {/* The parts of a «Σύνθεση» keep the reading order of their box: no stacking of their own. */}
          {hasBox ? null : <FreeformCanvasStackButtons front={front} back={back} selected={selected} sendStep={sendStep} />}
        </>
      ) : null}
      <p role="status" className="canvas-status">
        {status}
      </p>
    </div>
  );
}
