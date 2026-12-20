/**
 * The logic behind the run view and the human-step card of «Λογαριασμοί και κλειδιά…» (RS-AUTO-01-f): which buttons a
 * state shows, whether a pasted value may be sent, the double ask before a secret box is closed, and the labels of a
 * run's steps. Pure (no disk, no network, no React), so the components stay thin and the rules are tested here.
 * Imports only types from server modules (`control-plane-gate.test.ts`).
 */
import { stepStateLabel, type StepReport } from "../publish/types";
import { DEEP_LINKS, templatePlaceholders } from "./deep-links";
import { DESTRUCTIVE_CONFIRM_WORD, type CopyValue, type HumanCard, type PasteField, type StepRunState, type WorkflowState } from "./workflow-model";

/** The longest value a paste box takes (the server holds the same bound). */
export const MAX_PASTE_LENGTH = 2000;

// ---------------------------------------------------------------------------------------------------------
// Paste box

export type PasteProblem = "empty" | "too_long" | "shape";

export type PasteCheck = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly problem: PasteProblem };

/** The pasted text, trimmed and checked against the card's pattern; nothing is sent when it is not `ok`. */
export function checkPaste(paste: PasteField, text: string): PasteCheck {
  const value = text.trim();
  if (value === "") return { ok: false, problem: "empty" };
  if (value.length > MAX_PASTE_LENGTH) return { ok: false, problem: "too_long" };
  try {
    return new RegExp(paste.pattern).test(value) ? { ok: true, value } : { ok: false, problem: "shape" };
  } catch {
    return { ok: false, problem: "shape" };
  }
}

export const PASTE_PROBLEM_SENTENCES: Readonly<Record<PasteProblem, string>> = {
  empty: "Επικολλήστε πρώτα την τιμή.",
  too_long: "Η τιμή είναι πολύ μεγάλη· ελέγξτε ότι αντιγράψατε μόνο ό,τι χρειάζεται.",
  shape: "Η τιμή δεν έχει τη μορφή που περιμένει η υπηρεσία. Ελέγξτε ότι την αντιγράψατε ολόκληρη.",
};

// ---------------------------------------------------------------------------------------------------------
// Closing the dialog over a secret

/** `idle`: nothing asked; `first`: «Το κλειδί δεν αποθηκεύτηκε. Κλείσιμο;»; `second`: the last confirm. */
export type CloseGuardState = "idle" | "first" | "second";
export type CloseGuardEvent = "close" | "yes" | "no";

export interface CloseGuardStep {
  readonly state: CloseGuardState;
  /** The dialog may close now. */
  readonly close: boolean;
}

/**
 * A close (Esc, «X», a click away) with a secret in a box asks twice, both in the dialog: `close` → first ask, `yes` →
 * second ask, `yes` → closes; `no` goes back to idle at any point. With the box empty a close closes at once.
 */
export function closeGuardStep(state: CloseGuardState, event: CloseGuardEvent, secretFilled: boolean): CloseGuardStep {
  if (event === "no") return { state: "idle", close: false };
  if (!secretFilled) return { state: "idle", close: event === "close" };
  if (event === "close") return { state: state === "idle" ? "first" : state, close: false };
  if (state === "first") return { state: "second", close: false };
  if (state === "second") return { state: "idle", close: true };
  return { state, close: false };
}

export const CLOSE_GUARD_SENTENCES: Readonly<Record<Exclude<CloseGuardState, "idle">, string>> = {
  first: "Το κλειδί δεν αποθηκεύτηκε. Κλείσιμο;",
  second: "Σίγουρα; Αν κλείσετε τώρα, το κλειδί που επικολλήσατε χάνεται και θα πρέπει να το επικολλήσετε ξανά.",
};

// ---------------------------------------------------------------------------------------------------------
// Which buttons show

export type RunAction = "check" | "execute" | "retry" | "park" | "unpark";

/**
 * The buttons of the run view for a workflow's state: «Έλεγχος» and, once a plan is in, the confirm (named by the
 * workflow's title) to start a new run, offered in every state, since a run can always be started over; «Επανάληψη
 * βήματος» for a failed step and for one left «running» (the editor stopped during it); «Για αργότερα» to park,
 * «Συνέχεια» to take it out. A waiting step has its own card.
 */
export function runActions(state: WorkflowState, hasPlan: boolean): readonly RunAction[] {
  const start: RunAction[] = hasPlan ? ["check", "execute"] : ["check"];
  if (state === "parked") return ["unpark", ...start];
  if (state === "never_run" || state === "done") return start;
  // A waiting step with no card (a non-human step the plan said needs you) goes on by «Επανάληψη βήματος».
  if (state === "failed" || state === "running" || state === "waiting_for_you") return ["retry", ...start, "park"];
  return [...start, "park"];
}

export const RUN_ACTION_LABELS: Readonly<Record<Exclude<RunAction, "execute">, string>> = {
  check: "Έλεγχος",
  retry: "Επανάληψη βήματος",
  park: "Για αργότερα",
  unpark: "Συνέχεια",
};

/** A button's label: the fixed ones, and the confirm, which names its own action: the workflow's title (UXF-22). */
export function runActionLabel(action: RunAction, workflowTitle: string): string {
  return action === "execute" ? workflowTitle : RUN_ACTION_LABELS[action];
}

/** The run's polling: only while something works (a request in flight, or a saved state of running). */
export function shouldPoll(state: WorkflowState | null, requestInFlight: boolean): boolean {
  return requestInFlight || state === "running";
}

/** Whether a plan holds a destructive step, so the Owner types the word before the confirm. */
export function needsTypedWord(steps: readonly Pick<StepReport, "destructive">[]): boolean {
  return steps.some((step) => step.destructive === true);
}

/** The confirm is allowed: always when no step is destructive, else only with exactly the word typed. */
export function mayExecute(steps: readonly Pick<StepReport, "destructive">[], typed: string): boolean {
  return !needsTypedWord(steps) || typed === DESTRUCTIVE_CONFIRM_WORD;
}

/** The Greek label of a run's step state (the same words as a plan's: waiting is «χρειάζεται εσάς»). */
export function runStepLabel(state: StepRunState): string {
  if (state === "pending") return "επόμενο";
  return stepStateLabel(state === "waiting_for_you" ? "needs_you" : state, null);
}

// ---------------------------------------------------------------------------------------------------------
// The human-step card

export interface HumanCardControls {
  /** «Άνοιγμα σελίδας» (the card names a page). */
  readonly openPage: boolean;
  /** One «Αντιγραφή» button per copy value. */
  readonly copyCount: number;
  /** The pages to choose from (`choiceLinkIds`), each with its own button. */
  readonly choicePages: readonly string[];
  /** The paste box. */
  readonly pasteBox: boolean;
  /** «Έλεγχος» (submits the step; with a paste box it sends the pasted value). */
  readonly submit: boolean;
}

/** What a card shows: the page, the copy buttons and the paste box only while the step waits for the Owner. */
export function humanCardControls(card: HumanCard, state: StepRunState): HumanCardControls {
  const waiting = state === "waiting_for_you";
  return {
    openPage: waiting && card.linkId !== undefined,
    choicePages: waiting ? (card.choiceLinkIds ?? []) : [],
    copyCount: waiting ? card.copyValues.length : 0,
    pasteBox: waiting && card.paste !== undefined,
    submit: waiting,
  };
}

const VALUE_PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_-]*)\}/g;

/** The copy rows with the run's inputs filled in; a row naming an input the run does not have yet is left out. */
export function filledCopyValues(copyValues: readonly CopyValue[], inputs: Readonly<Record<string, string>>): CopyValue[] {
  const filled: CopyValue[] = [];
  for (const copy of copyValues) {
    const names = [...copy.value.matchAll(VALUE_PLACEHOLDER)].map((match) => match[1]);
    if (names.some((name) => typeof inputs[name] !== "string" || inputs[name] === "")) continue;
    filled.push({ label: copy.label, value: copy.value.replace(VALUE_PLACEHOLDER, (_whole, name: string) => inputs[name]) });
  }
  return filled;
}

/** The parameters of a card's page: the run's non-secret values the address template names, and no others. */
export function linkParamsFor(linkId: string, inputs: Readonly<Record<string, string>>): Record<string, string> {
  const definition = (DEEP_LINKS as Readonly<Record<string, { template: string }>>)[linkId];
  const params: Record<string, string> = {};
  if (!definition) return params;
  for (const name of templatePlaceholders(definition.template)) {
    if (typeof inputs[name] === "string") params[name] = inputs[name];
  }
  return params;
}

/** What the link check said, as the card words it: only a page that is gone gets a warning. */
export const LINK_MISSING_SENTENCE = "Η σελίδα μπορεί να έχει μετακινηθεί. Μπορείτε να την ανοίξετε και παρ' όλα αυτά.";
