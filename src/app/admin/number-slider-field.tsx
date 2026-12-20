"use client";

import { useId, type ReactNode } from "react";
import { clampToRange, type NumberRange } from "@/lib/section-look";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import { useNumberDraft } from "./use-number-draft";

/** The step of a number box that has none of its own: whole numbers. */
const WHOLE_NUMBER_STEP = 1;

/** `number` moved to the nearest multiple of `step` inside `range`. */
function snapToStep(number: number, range: Readonly<NumberRange>, step: number): number {
  return clampToRange(Math.round(number / step) * step, range);
}

/** The unit with the allowed range, and the step when the box has one: «ms, από 0 έως 1000, ανά 50». */
export function unitWithRange(unit: string, range: Readonly<NumberRange>, step: number): string {
  const values = { unit, min: range.min, max: range.max, step };
  return step > WHOLE_NUMBER_STEP ? ui("{unit}, από {min} έως {max}, ανά {step}", values) : ui("{unit}, από {min} έως {max}", values);
}

type NumberSliderFieldProps = {
  /** The data attribute that names this field for tests and the panel's scripts (`data-anim-field`, `data-section-look-slider`). */
  attribute: { name: string; value: string };
  label: string;
  unit: string;
  /** The slider's accessible name. */
  sliderName: string;
  /** Plain text, or a node when the hint has a «Περισσότερα» part (`MoreHint`). */
  hint: ReactNode;
  /** The id of the part of `hint` that describes the slider and the box (the short line); the whole hint when left out. */
  describedBy?: string;
  range: Readonly<NumberRange>;
  /** The distance between two numbers the slider and the box accept (the extra entrance time: 50); whole numbers (1) when left out. */
  step?: number;
  /** The number the slider and the box show while the box is not being typed in. */
  shown: number;
  /** The end of the field's head: the «Επαναφορά» button or the note of where the number comes from; it gets a function that clears the box's warning. */
  headExtra: (clearNote: () => void) => ReactNode;
  onSet: (next: number) => void;
};

/**
 * A slider paired with a number box of one range (the pair of the «Κίνηση» panel and of the «Όψη ενοτήτων» look). Moving the slider
 * stores its whole number (`onSet`). The box is `useNumberDraft` like every number box: while it is typed in it keeps the typed text and
 * stores only a whole number inside `range` (on a step when the box has one), so a half-typed «1» is never turned into the range's
 * minimum under the cursor; an empty box stores nothing. Leaving the box moves a number outside the range, or between two steps, to the
 * nearest allowed one, stores it and says why; the box then shows the stored number again.
 */
export function NumberSliderField({ attribute, label, unit, sliderName, hint, describedBy, range, step = WHOLE_NUMBER_STEP, shown, headExtra, onSet }: NumberSliderFieldProps) {
  const id = useId();
  const draft = useNumberDraft({ value: shown, storedText: String(shown), min: range.min, max: range.max, step, onSet });
  const attributes = { [attribute.name]: attribute.value };
  return (
    <div className="field admin-anim-field" {...attributes}>
      <div className="admin-anim-field-head">
        <label className="field-label" htmlFor={`${id}-number`}>
          {label}
        </label>
        <span className="field-desc">{unitWithRange(unit, range, step)}</span>
        {headExtra(draft.clearNote)}
      </div>
      <div className="admin-anim-pair">
        <input
          type="range"
          className="admin-anim-slider"
          min={range.min}
          max={range.max}
          step={step}
          value={shown}
          aria-label={sliderName}
          aria-describedby={describedBy ?? `${id}-desc`}
          onChange={(event) => {
            draft.clearNote();
            onSet(snapToStep(Number(event.target.value), range, step));
          }}
        />
        <input
          id={`${id}-number`}
          type="number"
          className={`field-input admin-anim-number ${fieldSizeClass("", "number")}`}
          min={range.min}
          max={range.max}
          step={step}
          value={draft.text}
          aria-describedby={describedBy ?? `${id}-desc`}
          aria-invalid={draft.note !== null ? true : undefined}
          onChange={draft.onChange}
          onBlur={draft.onBlur}
        />
      </div>
      <p id={`${id}-desc`} className="field-desc">
        {hint}
      </p>
      {draft.note ? (
        <p role="status" className="save-status save-status-warn">
          {draft.note}
        </p>
      ) : null}
    </div>
  );
}
