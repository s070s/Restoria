import { boundedNumber, boundsNote, outsideRangeWarning, parseDecimalText } from "@/lib/editor-values";
import { ui } from "@/lib/ui-text";

/**
 * The one set of rules every number box of the editor follows while it is typed in and when it is left (UXF-35 review M1),
 * so a typed «62» behaves the same in the veil box, the crop boxes, the rating and the layout boxes. Pure: `use-number-draft.ts`
 * holds the text and calls these.
 */

export interface NumberDraftOptions {
  min?: number;
  max?: number;
  /** A whole-number step (1, 50) makes the box whole-number only, and on a multiple of the step when it is more than 1; a decimal step or none allows decimals. */
  step?: number;
  /** The text is read with a Greek decimal comma («4,7»). */
  decimal?: boolean;
  /** The range only advises: a number outside it is kept and said under the box (a year, a duration), never moved. */
  advisory?: boolean;
}

/** What typing `text` into a number box does. */
type NumberTyping =
  /** The box was emptied. */
  | { kind: "empty" }
  /** Nothing to store yet (half-typed, between two steps, or outside the range); `note` says why when there is something to say. */
  | { kind: "wait"; note: string | null }
  /** A usable number: store it. */
  | { kind: "store"; value: number };

/** What leaving a number box does: `store` is the number the box moves to (null: nothing to store), `note` says what was kept. */
interface NumberLeaving {
  store: number | null;
  note: string | null;
}

const WHOLE_STEP = 1;

function wholeOnly(step: number | undefined): boolean {
  return step !== undefined && Number.isInteger(step) && step >= WHOLE_STEP;
}

function isOnStep(number: number, step: number | undefined): boolean {
  return step === undefined || !wholeOnly(step) || number % step === 0;
}

function isInRange(number: number, options: NumberDraftOptions): boolean {
  return (options.min === undefined || number >= options.min) && (options.max === undefined || number <= options.max);
}

/** A Greek thousands grouping, with a point or a space («1.234», «12 500»); in a whole-number box it is read as its digits (AUD-09-e-003), while a decimal box keeps «4.7» as 4,7. */
const GROUPED_THOUSANDS = /^\d{1,3}([.\s]\d{3})+$/;

function readNumber(text: string, decimal: boolean | undefined): number {
  if (decimal) return parseDecimalText(text);
  const trimmed = text.trim();
  return GROUPED_THOUSANDS.test(trimmed) ? Number(trimmed.replace(/[.\s]/g, "")) : Number(trimmed);
}

/** `number` moved to the nearest multiple of `step` (kept inside the range). */
function snapped(number: number, options: NumberDraftOptions): number {
  const step = options.step ?? WHOLE_STEP;
  return boundedNumber(Math.round(number / step) * step, options);
}

export function typingNumber(text: string, badInput: boolean, options: NumberDraftOptions = {}): NumberTyping {
  if (badInput) return { kind: "wait", note: ui("Γράψτε έναν αριθμό.") };
  if (text.trim() === "") return { kind: "empty" };
  const number = readNumber(text, options.decimal);
  if (!Number.isFinite(number)) {
    // A lone «-» is only waiting for its digits.
    const unreadable = options.decimal && text.trim() !== "-";
    return { kind: "wait", note: unreadable ? ui("Γράψτε έναν αριθμό, π.χ. 4,7.") : null };
  }
  if (options.advisory) return { kind: "store", value: wholeOnly(options.step) ? Math.trunc(number) : number };
  if (!isInRange(number, options)) return { kind: "wait", note: outsideRangeWarning(number, options) };
  // A fraction in a whole-number box, or a number between two steps (a «35» on its way to «350»): wait for the rest.
  if ((wholeOnly(options.step) && !Number.isInteger(number)) || !isOnStep(number, options.step)) return { kind: "wait", note: null };
  return { kind: "store", value: number };
}

export function leavingNumber(text: string | null, badInput: boolean, options: NumberDraftOptions = {}): NumberLeaving {
  if (text === null || badInput || options.advisory) return { store: null, note: null };
  const number = readNumber(text, options.decimal);
  if (text.trim() === "" || !Number.isFinite(number)) return { store: null, note: null };
  const step = options.step ?? WHOLE_STEP;
  const kept = wholeOnly(options.step) && step > WHOLE_STEP ? snapped(number, options) : boundedNumber(number, options);
  if (kept === number) return { store: null, note: null };
  const outside = !isInRange(number, options);
  if (!outside && step > WHOLE_STEP) {
    return { store: kept, note: ui("Η τιμή {typed} μπαίνει ανά {step}· κρατήθηκε το {kept}.", { typed: text.trim(), step, kept }) };
  }
  return { store: kept, note: boundsNote(number, kept, options) };
}

/** What a number box remembers between keystrokes: the text typed and the stored value it was typed against, and the line under the box with the value it belongs to. */
export interface NumberDraftState {
  draft: { text: string; base: number | undefined } | null;
  note: { text: string; base: number | undefined } | null;
}

export const NO_NUMBER_DRAFT: NumberDraftState = { draft: null, note: null };

export interface NumberBoxSetup extends NumberDraftOptions {
  /** What the document holds (`undefined` when nothing usable is stored). */
  value: number | undefined;
  /** An emptied box means something (`onEmpty` is wired): the stored value goes. */
  emptiable: boolean;
  /** Store only when the box is left or Enter is pressed. */
  commitOnLeave: boolean;
}

/** What one event does: the next state, the number to store (null: none) and whether the emptied box means «not set». */
export interface NumberBoxEffect {
  state: NumberDraftState;
  store: number | null;
  emptied: boolean;
}

/** The text a box shows: what is being typed while it still belongs to the stored value, else the stored text. */
export function shownNumberText(state: NumberDraftState, value: number | undefined, storedText: string): string {
  return state.draft !== null && state.draft.base === value ? state.draft.text : storedText;
}

/** The line under a box, while it still belongs to the stored value. */
export function shownNumberNote(state: NumberDraftState, value: number | undefined): string | null {
  return state.note !== null && state.note.base === value ? state.note.text : null;
}

/** A keystroke (the box's text changed). */
export function changeNumberBox(setup: NumberBoxSetup, text: string, badInput: boolean): NumberBoxEffect {
  const typing = typingNumber(text, badInput, setup);
  if (typing.kind === "empty") {
    const emptied = setup.emptiable;
    return { state: { draft: { text, base: emptied ? undefined : setup.value }, note: null }, store: null, emptied };
  }
  if (typing.kind === "store" && !setup.commitOnLeave) {
    return { state: { draft: { text, base: typing.value }, note: null }, store: typing.value, emptied: false };
  }
  const note = typing.kind === "wait" && typing.note !== null ? { text: typing.note, base: setup.value } : null;
  return { state: { draft: { text, base: setup.value }, note }, store: null, emptied: false };
}

/** The box is left (or Enter in a box that stores on leaving): a usable number is stored, one outside the range moves inside it and the line says so. */
export function settleNumberBox(setup: NumberBoxSetup, text: string, badInput: boolean): NumberBoxEffect {
  const typing = typingNumber(text, badInput, setup);
  const leaving = leavingNumber(text, badInput, setup);
  if (typing.kind === "store") return { state: NO_NUMBER_DRAFT, store: typing.value, emptied: false };
  if (leaving.store !== null) {
    const note = leaving.note === null ? null : { text: leaving.note, base: leaving.store };
    return { state: { draft: null, note }, store: leaving.store, emptied: false };
  }
  return { state: NO_NUMBER_DRAFT, store: null, emptied: false };
}
