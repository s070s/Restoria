import { refusalReason } from "@/lib/field-checks";
import { isRecord } from "@/lib/is-record";
import { formatTimeOfDay } from "@/lib/publish-status";
import { ui } from "@/lib/ui-text";

/**
 * When the editor saves and warns before leaving, and what it says about it (plan 34, DESIGN §4.6) — every number
 * and rule of the saving state machine, pure, so `src/app/admin/use-persistence.ts` is a thin hook over it and a
 * node test can walk the timing table.
 *
 * Dirtiness itself is a reference comparison: the document is dirty when it is not the object the server last
 * acknowledged, so an edit made while a save is in flight is simply still dirty when the answer arrives, and the
 * follow-up save runs by the same rule.
 *
 * The local host (a site of the workspace): autosave 2 s after the last edit, Ctrl+S saves at once, no lock (the
 * `If-Match: <siteId>:<revision>` header stops a second tab from overwriting the first).
 */

/** clean · dirty · saving · error · readonly. */
export type SaveState = "clean" | "dirty" | "saving" | "error" | "readonly";

/**
 * Why the last save did not go through. `stale` (another tab saved first) and `read_only` are conditions of the
 * site that persist until something else changes; the rest belong to one attempt (the next edit clears them).
 */
export type SaveFailure = "network" | "server" | "invalid" | "denied" | "stale" | "read_only";

export const LOCAL_AUTOSAVE_IDLE_MS = 2_000;
/** The first automatic retry after a failed save (network or server trouble only). */
export const SAVE_RETRY_MS = 10_000;
/**
 * The waits before each automatic retry while the failure lasts: 10 s, 30 s, 1 min, 2 min, then every 5 min. A
 * local server that was restarting, or a laptop back on Wi‑Fi, gets the unsaved work saved without a new edit.
 */
export const SAVE_RETRY_BACKOFF_MS: readonly number[] = [SAVE_RETRY_MS, 30_000, 60_000, 120_000, 300_000];
/**
 * How long a request may go unanswered before it counts as «no answer» (`network`): a hung request (a sleeping
 * laptop) would otherwise keep «Αποθήκευση…» on for good and hold every later save in the queue.
 */
export const LOCAL_REQUEST_TIMEOUT_MS = 30_000;

/**
 * The failure a finished save request reports: `status` is `null` when `fetch` itself rejected (no answer, or no
 * answer within `LOCAL_REQUEST_TIMEOUT_MS`), `error` the JSON body's `error` code when there was one. The code wins
 * where it is specific (`stale`, `read_only`); otherwise the status class decides — a refused request (400, 413,
 * 415, 422) would be refused again unchanged, so it is `invalid`, never retried.
 */
export function classifySaveFailure(status: number | null, error?: string | null): SaveFailure {
  if (status === null) return "network";
  if (error === "stale" || error === "read_only") return error;
  if (status === 409) return "stale";
  if (status === 401 || status === 403) return "denied";
  if (status >= 400 && status < 500) return "invalid";
  return "server";
}

const STICKY_FAILURES: ReadonlySet<SaveFailure> = new Set(["stale", "read_only"]);
const RETRYABLE_FAILURES: ReadonlySet<SaveFailure> = new Set(["network", "server"]);

/** Whether a failure is a condition of the site (`stale`, `read_only`) that an edit or an autosave does not clear. */
export function isStickyFailure(failure: SaveFailure | null): boolean {
  return failure !== null && STICKY_FAILURES.has(failure);
}

/**
 * The state the status area shows. A read-only site is `readonly`; an answer in flight is `saving`; a failure is
 * `error` — a one-off failure only while there is still something unsaved, `stale` always (this tab's copy is
 * behind the server's until it reloads); otherwise `dirty` or `clean`.
 */
export function resolveSaveState(input: { dirty: boolean; saving: boolean; failure: SaveFailure | null; readOnly: boolean }): SaveState {
  const { dirty, saving, failure, readOnly } = input;
  if (readOnly || failure === "read_only") return "readonly";
  if (saving) return "saving";
  if (failure === "stale" || (failure !== null && dirty)) return "error";
  return dirty ? "dirty" : "clean";
}

/** The failure left after the operator edits again: a one-off failure is forgotten (the edit is a new attempt), a condition of the site stays. */
export function failureAfterEdit(failure: SaveFailure | null): SaveFailure | null {
  return isStickyFailure(failure) ? failure : null;
}

/** Whether autosave may run in `state`: only for unsaved edits nothing else is holding back. */
export function canAutosave(state: SaveState): boolean {
  return state === "dirty";
}

/** Milliseconds until the autosave is due (0 = now), measured from `now`. Only meaningful while `canAutosave`. */
export function autosaveDelay(t: { now: number; lastEditAt: number }): number {
  return Math.max(0, t.lastEditAt + LOCAL_AUTOSAVE_IDLE_MS - t.now);
}

/** Whole seconds the notice counts down to the next automatic retry (UXF-18): never 0, a retry due now reads «1». */
export function retryCountdownSeconds(retryAt: number, now: number): number {
  return Math.max(1, Math.ceil((retryAt - now) / 1000));
}

/** Whether the retry line («Νέα προσπάθεια σε…», «Δοκιμή τώρα») shows: while the failed save is retried, also while that try runs, so the button the keyboard is on does not vanish (UXF-18). */
export function showsRetryLine(failure: SaveFailure | null, state: SaveState): boolean {
  return isRetriedFailure(failure) && (state === "error" || state === "saving");
}

/** Whether a failed save is one the editor retries by itself, so «Δοκιμή τώρα» is honest (UXF-18). */
export function isRetriedFailure(failure: SaveFailure | null): boolean {
  return failure !== null && RETRYABLE_FAILURES.has(failure);
}

/**
 * Milliseconds until the next automatic retry of a failed save — `retries` is how many already ran since the last
 * edit or successful save — or `null` when retrying would not help (a refusal, a condition of the site).
 */
export function retryDelay(failure: SaveFailure | null, retries: number): number | null {
  if (failure === null || !RETRYABLE_FAILURES.has(failure)) return null;
  const step = Math.min(Math.max(0, retries), SAVE_RETRY_BACKOFF_MS.length - 1);
  return SAVE_RETRY_BACKOFF_MS[step];
}

/** Whether closing the tab must ask first (`beforeunload`): unsaved edits, a save in flight, or a failed save. */
export function shouldGuardUnload(state: SaveState, dirty: boolean): boolean {
  if (state === "readonly") return false;
  return dirty || state === "saving" || state === "error";
}

/** Whether a tab going hidden (`visibilitychange`) saves at once. */
export function shouldFlushOnHide(state: SaveState): boolean {
  return state === "dirty";
}

/**
 * The status area's text (plain text, no live region). `savedAt` is the last successful save (ms), `failure` the
 * save failure behind the state, `previewing` a version from the history looked at (UXF-17): its unsaved state is
 * not the Owner's work, and autosave is paused on purpose.
 */
export function saveStatusLabel(state: SaveState, info: { savedAt?: number | null; failure?: SaveFailure | null; previewing?: boolean } = {}): string {
  switch (state) {
    case "clean": {
      const time = info.savedAt == null ? null : formatTimeOfDay(new Date(info.savedAt).toISOString());
      return time ? ui("Αποθηκεύτηκε στις {time}", { time }) : ui("Αποθηκεύτηκε");
    }
    case "dirty":
      return info.previewing ? ui("Προβολή έκδοσης") : ui("Θα αποθηκευτεί σε λίγο…");
    case "saving":
      return ui("Αποθήκευση…");
    case "error":
      // A refused value (an address the schema rejects) says what to do; the field itself shows the reason.
      return info.failure === "invalid" ? ui("Δεν αποθηκεύτηκε — διορθώστε το πεδίο με την προειδοποίηση") : ui("Η αποθήκευση απέτυχε");
    case "readonly":
      return ui("Μόνο για ανάγνωση");
  }
}

/**
 * The status in one short word, for a narrow bar (a phone's task bar, which has room for about a dozen letters): the
 * full sentence stays the status's tooltip and its text for a screen reader.
 */
export function saveStatusShortLabel(state: SaveState, info: { previewing?: boolean } = {}): string {
  switch (state) {
    case "clean":
      return ui("Αποθηκεύτηκε");
    case "dirty":
      return info.previewing ? ui("Προβολή έκδοσης") : ui("Σε αναμονή");
    case "saving":
      return ui("Αποθήκευση…");
    case "error":
      return ui("Δεν αποθηκεύτηκε");
    case "readonly":
      return ui("Μόνο για ανάγνωση");
  }
}

/** A value the schema refuses that a save left out: where it is in the document, its check's path, and why. */
interface RefusedField {
  path: (string | number)[];
  /** The path the field's label and check are keyed by: the document path without its list positions. */
  labelPath: string;
  reason: string;
}

/** Marks a value with nothing saved to fall back on: its key, or the whole list, cannot be put back to a saved one. */
const LEFT_OUT = Symbol("left out");

/**
 * The document to send when some value in `doc` is one the schema refuses (UXF-16): that value is put back to the one
 * in `saved` (the document the server last took) so every other change still saves. A value inside a list takes the
 * WHOLE list back to `saved`'s: rows may have been moved, added or deleted, so no row of the edited list can be matched
 * to a saved one (a per-row fallback sent another row's address, or dropped a row). A value whose key `saved` does not
 * have (a form recipient never typed) is left out of what is sent, as before the edit. `doc` itself is never changed
 * — what the Owner typed stays in the editor — and a document with nothing refused comes back as the same object.
 * The checks are the field checks' own (`refusalReason`), the schema's rules and never stricter.
 */
export function leaveOutRefusedFields<T>(doc: T, saved: T): { doc: T; refused: RefusedField[] } {
  const refused: RefusedField[] = [];
  const result = leaveOut(doc, saved, [], refused);
  // The document itself has nothing to fall back on: it goes out as it is, and the server's refusal is said as before.
  return { doc: result === LEFT_OUT ? doc : (result as T), refused };
}

function leaveOut(node: unknown, saved: unknown, path: (string | number)[], refused: RefusedField[]): unknown {
  if (typeof node === "string") return leaveOutText(node, saved, path, refused);
  if (Array.isArray(node)) return leaveOutList(node, saved, path, refused);
  if (isRecord(node)) return leaveOutObject(node, isRecord(saved) ? saved : {}, path, refused);
  return node;
}

function leaveOutText(text: string, saved: unknown, path: (string | number)[], refused: RefusedField[]): unknown {
  const labelPath = path.filter((part) => typeof part === "string").join(".");
  const reason = refusalReason(labelPath, text);
  if (reason === null) return text;
  refused.push({ path, labelPath, reason });
  return saved === undefined ? LEFT_OUT : saved;
}

function leaveOutList(list: unknown[], saved: unknown, path: (string | number)[], refused: RefusedField[]): unknown {
  const refusedBefore = refused.length;
  const savedRows = Array.isArray(saved) ? saved : [];
  list.forEach((item, index) => leaveOut(item, savedRows[index], [...path, index], refused));
  if (refused.length === refusedBefore) return list;
  return Array.isArray(saved) ? saved : LEFT_OUT;
}

function leaveOutObject(
  object: Record<string, unknown>,
  saved: Record<string, unknown>,
  path: (string | number)[],
  refused: RefusedField[],
): unknown {
  let copy: Record<string, unknown> | null = null;
  for (const [key, value] of Object.entries(object)) {
    const next = leaveOut(value, saved[key], [...path, key], refused);
    if (next === LEFT_OUT) {
      // A key the saved document lacks is optional: it is simply not sent, as before it was typed.
      if (Object.hasOwn(saved, key)) return LEFT_OUT;
      copy ??= { ...object };
      delete copy[key];
      continue;
    }
    if (next === value) continue;
    copy ??= { ...object };
    copy[key] = next;
  }
  return copy ?? object;
}

/** What a save that left a field out sends and says: the document, the first refused field's path and the sentence. */
export interface PartialSave<T> {
  doc: T;
  path: (string | number)[];
  message: string;
}

/**
 * The answer of a save for a document holding a refused value, or `null` when there is none. `prepare` is what the
 * save drops before it sends (the blank rows a form appends): the check runs on that, so a row the save drops anyway
 * is never reported, and blocks nothing (UXF-16 review). `labelOf` turns a field's label path into its label.
 */
export function partialSaveOf<T>(doc: T, saved: T, options: { prepare: (doc: T) => T; labelOf: (labelPath: string) => string }): PartialSave<T> | null {
  const prepared = options.prepare(doc);
  const { doc: toSend, refused } = leaveOutRefusedFields(prepared, options.prepare(saved));
  if (refused.length === 0) return null;
  const [first] = refused;
  const message = refusedFieldNotice(options.labelOf(first.labelPath), first.reason, {
    insideList: first.path.some((part) => typeof part === "number"),
    more: refused.length - 1,
  });
  return { doc: toSend, path: pathInDocument(doc, prepared, first.path), message };
}

/**
 * A path found on the prepared document, as the same field's path in the editor's own document: `prepare` drops rows
 * (blank ones) but keeps the rest as the same objects, so each list index is looked up by the row itself (UXF-16
 * re-review: «Μετάβαση στο πεδίο» must not land one row too high).
 */
function pathInDocument(original: unknown, prepared: unknown, path: (string | number)[]): (string | number)[] {
  const result: (string | number)[] = [];
  let originalNode = original;
  let preparedNode = prepared;
  for (const part of path) {
    const preparedChild = (preparedNode as Record<string | number, unknown> | null | undefined)?.[part];
    let originalIndex: string | number = part;
    if (typeof part === "number" && Array.isArray(originalNode)) {
      const found = originalNode.indexOf(preparedChild);
      if (found >= 0) originalIndex = found;
    }
    result.push(originalIndex);
    originalNode = (originalNode as Record<string | number, unknown> | null | undefined)?.[originalIndex];
    preparedNode = preparedChild;
  }
  return result;
}

/**
 * What a save that left a field out says (the field's label is the editor's, in the interface language): inside a
 * list the whole list waits, `more` other refused fields are counted in a closing sentence.
 */
export function refusedFieldNotice(label: string, reason: string, options: { insideList?: boolean; more?: number } = {}): string {
  const { insideList = false, more = 0 } = options;
  const notice = insideList
    ? ui("Το πεδίο «{label}» δεν αποθηκεύτηκε ακόμη: {reason} Οι αλλαγές της ίδιας λίστας περιμένουν μαζί του· οι υπόλοιπες αποθηκεύτηκαν.", { label, reason })
    : ui("Το πεδίο «{label}» δεν αποθηκεύτηκε ακόμη: {reason} Οι υπόλοιπες αλλαγές αποθηκεύτηκαν.", { label, reason });
  if (more <= 0) return notice;
  const others = more === 1 ? ui("Και ένα ακόμη πεδίο περιμένει διόρθωση.") : ui("Και {count} ακόμη πεδία περιμένουν διόρθωση.", { count: more });
  return `${notice} ${others}`;
}

/** Announced (`announce()`) after an explicit save — Ctrl+S or a button — never after an autosave. */
export const SAVED_ANNOUNCEMENT = "Αποθηκεύτηκε.";

/**
 * What Ctrl+S or the save button announces once the save finished. Only when nothing was pending before it: then the
 * status line («Αποθηκεύτηκε στις 14:32») does not change, so this is the only word. After unsaved changes the status
 * line, a live region, already says it (UXF2 B7-21): saying «Αποθηκεύτηκε.» as well would be heard twice.
 */
export function manualSaveAnnouncement(before: SaveState, after: SaveState): string | null {
  if (after !== "clean") return null;
  return before === "clean" ? SAVED_ANNOUNCEMENT : null;
}
