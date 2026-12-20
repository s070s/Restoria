import type { RefObject } from "react";
import type { Part } from "@/lib/parts/schema";
import { findPart, type TreeRefusal } from "@/lib/parts/tree-edit";
import { ui } from "@/lib/ui-text";
import type { Box } from "./preview-overlay";
import { REFUSAL_NAMES, REFUSAL_SENTENCES } from "./parts-refusals";

/** The pieces the «Σύνθεση» builder layer draws (`parts-layer.tsx` keeps the state, the effects and the handlers). */

/** What the layer draws while a drag is held. */
export interface DropView {
  line: Box | null;
  area: Box;
  refusal: TreeRefusal | null;
}

/** The name that follows the pointer while a part is dragged, in document coordinates. */
export interface GhostView {
  x: number;
  y: number;
  name: string;
}

/** The selected «Σύνθεση» as the path chip needs it. */
interface ChipSelection {
  index: number;
  root: Part;
}

function boxStyle(box: Box) {
  return { left: box.left, top: box.top, width: box.width, height: box.height };
}

/** The drop's outline, its line between parts and the short reason of a refusal. */
export function PartsLayerDrop({ drop }: { drop: DropView }) {
  return (
    <>
      <div className={drop.refusal ? "parts-drop-area parts-drop-refused" : "parts-drop-area"} style={boxStyle(drop.area)} />
      {drop.line && !drop.refusal ? <div className="parts-drop-line" style={boxStyle(drop.line)} /> : null}
      {drop.refusal ? (
        <p className="parts-drop-reason" style={{ left: drop.area.left, top: drop.area.top }} title={ui(REFUSAL_SENTENCES[drop.refusal])}>
          {ui(REFUSAL_NAMES[drop.refusal])}
        </p>
      ) : null}
    </>
  );
}

/** The part's name beside the pointer while it is dragged. */
export function PartsLayerGhost({ ghost }: { ghost: GhostView }) {
  return (
    <p className="parts-ghost" style={{ left: ghost.x, top: ghost.y }}>
      {ghost.name}
    </p>
  );
}

/** The chip with the chosen part's path «Ενότητα › Κουτί › Κείμενο»: a step chooses that part. */
export function PartsLayerChip({
  chipRef,
  selected,
  path,
  nameOf,
  onPick,
}: {
  chipRef: RefObject<HTMLDivElement | null>;
  selected: ChipSelection | null;
  path: readonly string[];
  nameOf: (part: Part | null, root: Part) => string;
  onPick: (index: number, id: string) => unknown;
}) {
  return (
    <div ref={chipRef} className="parts-chip" role="group" aria-label={ui("Διαδρομή")} hidden>
      {selected
        ? path.map((id, position) => {
            const part = findPart(selected.root, id);
            const name = nameOf(part, selected.root);
            const last = position === path.length - 1;
            return (
              <span key={id} className="parts-chip-step">
                {position > 0 ? <span aria-hidden="true">›</span> : null}
                {last ? (
                  <span className="parts-chip-current" aria-current="true">
                    {name}
                  </span>
                ) : (
                  <button type="button" onClick={() => onPick(selected.index, id)}>
                    {name}
                  </button>
                )}
              </span>
            );
          })
        : null}
    </div>
  );
}
