"use client";

import { fieldSizeClass } from "./field-size";
import { useNumberDraft } from "./use-number-draft";

interface Bounds {
  min?: number;
  max?: number;
  step?: number;
}

/**
 * A bare number box (no label of its own) that can be emptied and retyped, on `useNumberDraft` like every number box. The typed
 * text stays on screen while it is not a usable number yet («», «-», «4.»), and the stored value is left alone meanwhile; leaving the
 * box shows the stored value again. A number outside `bounds` (or not whole, for `step: 1`) is moved inside them when the box is
 * left, and a plain line under the box names the allowed range.
 *
 * - `onCommit` gets each usable number: as it is typed, or with `commitOnLeave` only when the box is left or
 *   Enter is pressed (the crop boxes: typing «50» must not jump the box to 5 % first).
 * - `onEmpty`, when given, is what an emptied box means (an optional value goes); without it an emptied box
 *   keeps the stored value.
 */
export function DraftNumberInput({
  value,
  bounds,
  onCommit,
  onEmpty,
  commitOnLeave = false,
  label,
  step,
  placeholder,
  className = `field-input ${fieldSizeClass("", "number")}`,
}: {
  value: number | undefined;
  bounds: Bounds;
  onCommit: (next: number) => void;
  onEmpty?: () => void;
  commitOnLeave?: boolean;
  label: string;
  step?: number;
  /** Shown in an empty box: e.g. the size a phone follows while its own is not set. */
  placeholder?: string;
  className?: string;
}) {
  const draft = useNumberDraft({
    ...bounds,
    value,
    storedText: value === undefined ? "" : String(value),
    onSet: onCommit,
    onEmpty,
    commitOnLeave,
  });
  return (
    <>
      <input
        type="number"
        className={className}
        aria-label={label}
        aria-invalid={draft.note ? true : undefined}
        min={bounds.min}
        max={bounds.max}
        step={step ?? bounds.step}
        placeholder={placeholder}
        value={draft.text}
        onChange={draft.onChange}
        onBlur={draft.onBlur}
        onKeyDown={draft.onKeyDown}
      />
      {draft.note ? (
        <p role="status" className="save-status save-status-warn">
          {draft.note}
        </p>
      ) : null}
    </>
  );
}
