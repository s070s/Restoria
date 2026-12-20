"use client";

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  CURVE_STEP,
  CURVE_X_RANGE,
  CURVE_Y_RANGE,
  clampCurveValue,
  curveCss,
  isCurveKey,
  nudgeCurve,
  type Curve,
} from "@/lib/animation/edit";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import { useNumberDraft } from "./use-number-draft";

/**
 * «Δική μου καμπύλη» (design 10): a cubic-bezier editor with two handles you drag, four number inputs (x1 y1 x2 y2, 0.01 a step), the
 * arrow keys on a handle (0.01 a step, 0.1 with Shift), and a ball that runs the curve, with a replay. The graph's x runs 0..1 and its
 * y -1..2, the ranges the schema stores, so every curve the editor makes is one the document accepts. Pure markup and pointer maths:
 * the keys and the numbers come from `src/lib/animation/edit.ts`.
 */

/** The graph's size in its own units (the SVG scales to its box). The y range is three tall, so the unit square sits in the middle third. */
const SIZE = 100;
const Y_SPAN = CURVE_Y_RANGE.max - CURVE_Y_RANGE.min;

const toX = (x: number) => (x - CURVE_X_RANGE.min) * SIZE;
/** y as a share of the graph's height: the three units of y fill it, so one unit is a third. */
const yUnits = (y: number) => ((CURVE_Y_RANGE.max - y) / Y_SPAN) * SIZE;

/** The curve's path: from (0, 0) to (1, 1) through the two control points. */
function curvePath(curve: Curve): string {
  return `M ${toX(0)} ${yUnits(0)} C ${toX(curve.x1)} ${yUnits(curve.y1)}, ${toX(curve.x2)} ${yUnits(curve.y2)}, ${toX(1)} ${yUnits(1)}`;
}

/** The handle's position in percent of the graph box (the handles are buttons laid over the SVG). */
function place(curve: Curve, handle: 1 | 2): { left: string; top: string } {
  const x = handle === 1 ? curve.x1 : curve.x2;
  const y = handle === 1 ? curve.y1 : curve.y2;
  return { left: `${toX(x)}%`, top: `${yUnits(y)}%` };
}

const FIELDS: readonly { name: keyof Curve; handle: 1 | 2; axis: "x" | "y" }[] = [
  { name: "x1", handle: 1, axis: "x" },
  { name: "y1", handle: 1, axis: "y" },
  { name: "x2", handle: 2, axis: "x" },
  { name: "y2", handle: 2, axis: "y" },
];

/** One of the four number boxes of the curve (x1 y1 x2 y2), typed in like every number box (`useNumberDraft`): a number outside the stored range waits, and leaving moves it inside with a line naming the range. */
function CurveNumberBox({ name, curve, onChange }: { name: keyof Curve; curve: Curve; onChange: (next: Curve) => void }) {
  const range = name.startsWith("x") ? CURVE_X_RANGE : CURVE_Y_RANGE;
  const draft = useNumberDraft({
    value: curve[name],
    storedText: String(curve[name]),
    min: range.min,
    max: range.max,
    step: CURVE_STEP,
    onSet: (value) => onChange({ ...curve, [name]: clampCurveValue(name, value) }),
  });
  return (
    <label className="admin-anim-number-label">
      <span className="field-label">{name}</span>
      <input
        type="number"
        className={`field-input ${fieldSizeClass("", "number")}`}
        value={draft.text}
        min={range.min}
        max={range.max}
        step={CURVE_STEP}
        aria-invalid={draft.note !== null ? true : undefined}
        onChange={draft.onChange}
        onBlur={draft.onBlur}
      />
      {draft.note ? (
        <span role="status" className="save-status save-status-warn">
          {draft.note}
        </span>
      ) : null}
    </label>
  );
}

export function CurveEditor({ curve, onChange }: { curve: Curve; onChange: (next: Curve) => void }) {
  const id = useId();
  const graph = useRef<HTMLDivElement>(null);
  const [replays, setReplays] = useState(0);
  const text = `${curve.x1},${curve.y1},${curve.x2},${curve.y2}`;

  function keyDown(event: KeyboardEvent<HTMLButtonElement>, handle: 1 | 2) {
    if (!isCurveKey(event.key)) return;
    event.preventDefault();
    onChange(nudgeCurve(curve, handle, event.key, event.shiftKey));
  }

  /** The curve with `handle` at the pointer's place in the graph, rounded to two decimals and held inside the stored ranges. */
  function drag(event: PointerEvent<HTMLButtonElement>, handle: 1 | 2) {
    const box = graph.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0 || event.buttons === 0) return;
    const x = CURVE_X_RANGE.min + ((event.clientX - box.left) / box.width) * (CURVE_X_RANGE.max - CURVE_X_RANGE.min);
    const y = CURVE_Y_RANGE.max - ((event.clientY - box.top) / box.height) * Y_SPAN;
    onChange({ ...curve, [`x${handle}`]: clampCurveValue(`x${handle}` as keyof Curve, x), [`y${handle}`]: clampCurveValue(`y${handle}` as keyof Curve, y) });
  }

  return (
    <div className="admin-anim-curve" role="group" aria-labelledby={`${id}-title`}>
      <span id={`${id}-title`} className="field-label">
        {ui("Δική μου καμπύλη")}
      </span>
      <p id={`${id}-help`} className="field-desc">
        {ui("Σύρετε τις δύο λαβές ή επιλέξτε μία και πατήστε τα βέλη: 0,01 ανά βήμα, ή 0,1 με πατημένο το Shift.")}
      </p>
      <div className="admin-anim-curve-graph" ref={graph}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <rect className="admin-anim-curve-unit" x={toX(0)} y={yUnits(1)} width={toX(1) - toX(0)} height={yUnits(0) - yUnits(1)} />
          <line className="admin-anim-curve-guide" x1={toX(0)} y1={yUnits(0)} x2={toX(curve.x1)} y2={yUnits(curve.y1)} />
          <line className="admin-anim-curve-guide" x1={toX(1)} y1={yUnits(1)} x2={toX(curve.x2)} y2={yUnits(curve.y2)} />
          <path className="admin-anim-curve-line" d={curvePath(curve)} />
        </svg>
        {([1, 2] as const).map((handle) => (
          <button
            key={handle}
            type="button"
            className="admin-anim-handle"
            style={place(curve, handle)}
            aria-label={ui("Λαβή {number}: x {x}, y {y}", {
              number: handle,
              x: (handle === 1 ? curve.x1 : curve.x2).toFixed(2),
              y: (handle === 1 ? curve.y1 : curve.y2).toFixed(2),
            })}
            aria-describedby={`${id}-help`}
            onKeyDown={(event) => keyDown(event, handle)}
            onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
            onPointerMove={(event) => drag(event, handle)}
          />
        ))}
      </div>
      <div className="admin-anim-curve-numbers">
        {FIELDS.map(({ name }) => (
          <CurveNumberBox key={name} name={name} curve={curve} onChange={onChange} />
        ))}
      </div>
      <div className="admin-anim-ball-row">
        <div className="admin-anim-ball-track" aria-hidden="true">
          <span key={`${text}-${replays}`} className="admin-anim-ball" style={{ animationTimingFunction: curveCss(curve) }} />
        </div>
        <button type="button" className="button-ghost" onClick={() => setReplays(replays + 1)}>
          {ui("Αναπαραγωγή ξανά")}
        </button>
      </div>
    </div>
  );
}
