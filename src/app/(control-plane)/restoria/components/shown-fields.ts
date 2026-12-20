"use client";

import { useCallback, useRef, useState } from "react";

/**
 * When a form shows a field's problem (plan 62 H4): once the field was left (so nothing is red while the person is
 * still typing it or has not reached it), and for every field after a refused submit. The problems themselves are
 * the forms' pure rules; this only decides which of them are on show.
 */

/** `left` with `field` added; the same set when it was there already (so React does not render again). */
export function withLeftField<Field extends string>(left: ReadonlySet<Field>, field: Field): ReadonlySet<Field> {
  if (left.has(field)) return left;
  return new Set([...left, field]);
}

/**
 * `left` with `field` added, but only when the person typed in it (`typed`): a field that was only passed through, such
 * as the name the sheet focuses by itself, is never «left» and so never turns red on a blur (UXF-01).
 */
export function withLeftFieldAfterTyping<Field extends string>(left: ReadonlySet<Field>, typed: ReadonlySet<Field>, field: Field): ReadonlySet<Field> {
  if (!typed.has(field)) return left;
  return withLeftField(left, field);
}

/** Whether `field`'s problem is shown: after a submit, or once the field was left. */
export function isProblemShown<Field extends string>(left: ReadonlySet<Field>, submitted: boolean, field: Field): boolean {
  return submitted || left.has(field);
}

interface ShownFields<Field extends string> {
  /** Call when a field loses the focus. */
  readonly leave: (field: Field) => void;
  /** Call when the person changes a field: with `onlyAfterTyping`, only such a field counts as left. */
  readonly type: (field: Field) => void;
  /** Call when «Αποθήκευση» or «Δημιουργία» was pressed, whatever it found. */
  readonly submit: () => void;
  /** Whether the form was submitted since it was last reset. */
  readonly submitted: boolean;
  /** Whether the field's problem is on show. */
  readonly isShown: (field: Field) => boolean;
  /** Back to nothing shown (a form that was loaded again or saved). */
  readonly reset: () => void;
}

/**
 * `shownAtStart`: fields whose problem is on show from the first draw (a form opened from a record that already lacks them).
 * `onlyAfterTyping`: a field counts as left only once `type` was called for it (UXF-01); the other forms count every blur.
 */
export function useShownFields<Field extends string>(shownAtStart: readonly Field[] = [], options: { onlyAfterTyping?: boolean } = {}): ShownFields<Field> {
  const [left, setLeft] = useState<ReadonlySet<Field>>(() => new Set(shownAtStart));
  const [submitted, setSubmitted] = useState(false);
  const typed = useRef<Set<Field>>(new Set());
  const onlyAfterTyping = options.onlyAfterTyping === true;
  const leave = useCallback(
    (field: Field) => setLeft((current) => (onlyAfterTyping ? withLeftFieldAfterTyping(current, typed.current, field) : withLeftField(current, field))),
    [onlyAfterTyping],
  );
  const type = useCallback((field: Field) => void typed.current.add(field), []);
  const submit = useCallback(() => setSubmitted(true), []);
  const reset = useCallback(() => {
    setLeft(new Set());
    setSubmitted(false);
    typed.current = new Set();
  }, []);
  return { leave, type, submit, reset, submitted, isShown: (field) => isProblemShown(left, submitted, field) };
}
