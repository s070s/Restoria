"use client";

import { useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from "react";
import { changeNumberBox, NO_NUMBER_DRAFT, settleNumberBox, shownNumberNote, shownNumberText, type NumberBoxEffect, type NumberBoxSetup, type NumberDraftOptions, type NumberDraftState } from "@/lib/number-draft";

interface UseNumberDraftArgs extends NumberDraftOptions {
  /** What the document holds (`undefined` when nothing usable is stored): the typed text is only trusted while this is still the value it was typed against, so an undo falls back to showing the document. */
  value: number | undefined;
  /** What the box shows while it is not being typed in. */
  storedText: string;
  /** Called with each number to store. */
  onSet: (next: number) => void;
  /** What an emptied box means (an optional value goes, a rating returns to «not filled in»); without it an emptied box stores nothing and the stored value comes back when the box is left. */
  onEmpty?: () => void;
  /** Store only when the box is left or Enter is pressed (the crop boxes: typing «50» must not jump to 5 first). */
  commitOnLeave?: boolean;
}

/**
 * The one typing behaviour of every number box (UXF-35 review M1): while typing, only a number inside the range (and on the step) is stored,
 * so a «6» on the way to «62» in a 50–95 box stores nothing; an out-of-range number waits and a plain line names the allowed range; on
 * leaving, the number moves inside the range (or onto the step) and the line says what was kept. An empty box stores nothing unless
 * `onEmpty` says what it means. The rules are pure functions in `src/lib/number-draft.ts`; this hook only keeps their state.
 */
export function useNumberDraft(args: UseNumberDraftArgs) {
  const { value, storedText, onSet, onEmpty, commitOnLeave = false } = args;
  const [state, setState] = useState<NumberDraftState>(NO_NUMBER_DRAFT);
  const setup: NumberBoxSetup = {
    min: args.min,
    max: args.max,
    step: args.step,
    decimal: args.decimal,
    advisory: args.advisory,
    value,
    emptiable: onEmpty !== undefined,
    commitOnLeave,
  };

  function apply(effect: NumberBoxEffect) {
    setState(effect.state);
    if (effect.store !== null && effect.store !== value) onSet(effect.store);
    if (effect.emptied && value !== undefined) onEmpty?.();
  }

  function settle(input: HTMLInputElement) {
    const badInput = input.validity.badInput;
    apply(settleNumberBox(setup, input.value, badInput));
    // A text the browser could not read leaves the controlled value unchanged, so React would keep the unreadable text on screen.
    if (badInput) input.value = storedText;
  }

  return {
    text: shownNumberText(state, value, storedText),
    note: shownNumberNote(state, value),
    clearNote: () => setState((current) => ({ ...current, note: null })),
    onChange: (event: ChangeEvent<HTMLInputElement>) => apply(changeNumberBox(setup, event.target.value, event.target.validity.badInput)),
    onBlur: (event: FocusEvent<HTMLInputElement>) => settle(event.currentTarget),
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter" && commitOnLeave) settle(event.currentTarget);
    },
  };
}
