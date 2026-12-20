/**
 * The row commands of the editor's lists of objects (services, titles, CV entries, a section's list rows, a
 * form's fields) and the «Αναίρεση» of a removal (audit 37 B-5, B-6, B-7). Pure, so `npm test` pins them; the
 * hooks that hold them are in `src/app/admin/field-kit.tsx` (`useObjectList`, `useRemovedRow`).
 */
import { listMove, listRemove, listUpdate } from "@/lib/field-spec-helpers";
import { ui } from "@/lib/ui-text";

/** `rows` with `row` put back at `index` (kept inside the list): what «Αναίρεση» of a removal writes. */
export function listInsert<T>(rows: readonly T[], index: number, row: T): T[] {
  const at = Math.min(Math.max(0, index), rows.length);
  return [...rows.slice(0, at), row, ...rows.slice(at)];
}

/**
 * A list's last removal. «Αναίρεση» is offered while the list is still exactly the one the removal left
 * (`after`): once anything in it changes — another edit, or the editor's own undo, which may already have brought
 * the row back — the offer goes, so it can never put a row in twice.
 */
export interface RemovedRow<T> {
  row: T;
  index: number;
  /** The row's name as its buttons said it («Υπηρεσία 3»). */
  label: string;
  after: readonly T[];
}

/** The sentence beside «Αναίρεση». */
export function removedRowSentence(label: string): string {
  return ui("Αφαιρέθηκε: {label}.", { label });
}

/** Whether two stored values hold the same data (texts, numbers, flags, lists and objects of them), key order aside. */
function sameData(first: unknown, second: unknown): boolean {
  if (first === second) return true;
  if (typeof first !== "object" || typeof second !== "object" || first === null || second === null) return false;
  if (Array.isArray(first) !== Array.isArray(second)) return false;
  const firstKeys = Object.keys(first);
  if (firstKeys.length !== Object.keys(second).length) return false;
  const secondBag = second as Record<string, unknown>;
  return firstKeys.every((key) => sameData((first as Record<string, unknown>)[key], secondBag[key]));
}

/** Whether `rows` hold the same rows as `other`, row by row: a rebuilt array with the same content counts. */
function sameRows(rows: readonly unknown[], other: readonly unknown[]): boolean {
  return rows === other || (rows.length === other.length && rows.every((row, index) => sameData(row, other[index])));
}

/**
 * The removal still offered for `rows`, or `null` (see `RemovedRow`). The list is compared by what it holds, not
 * by being the same array: a writer that rebuilds the array on every edit (the redirects, the menu groups) would
 * otherwise never show the offer (audit 38 SITE-04).
 */
export function offeredRemoval<T>(removed: RemovedRow<T> | null, rows: readonly T[]): RemovedRow<T> | null {
  return removed !== null && sameRows(removed.after, rows) ? removed : null;
}

/** A list as its commands read it when they run. */
interface ListState<T> {
  rows: readonly T[];
  onChange: (next: T[]) => void;
}

/** What a row of a list can do; `index` is the row's position when the command runs. */
export interface RowCommands<T> {
  update: (index: number, next: T) => void;
  move: (index: number, to: number) => void;
  remove: (index: number) => void;
}

/** What the list does after a move or a removal (the keyboard, the «Αναίρεση» offer). */
interface RowEvents<T> {
  moved?: (from: number, to: number) => void;
  removed?: (index: number, row: T, next: T[]) => void;
}

/** Row `index` of `list` replaced by `next`, keeping its key (`listUpdate`), so the row keeps its DOM and focus (B-5). */
export function updateRow<T>(list: ListState<T>, index: number, next: T): void {
  if (index < 0 || index >= list.rows.length) return;
  list.onChange(listUpdate(list.rows, index, next));
}

/** Row `index` of `list` moved to `to`; `false` (nothing written) for a move outside the list or onto itself. */
export function moveRow<T>(list: ListState<T>, index: number, to: number): boolean {
  if (to < 0 || to >= list.rows.length || index === to) return false;
  list.onChange(listMove(list.rows, index, to));
  return true;
}

/** Row `index` of `list` removed: the row and the list it left, or `null` (nothing written) for a row that is gone. */
export function removeRow<T>(list: ListState<T>, index: number): { row: T; next: T[] } | null {
  if (index < 0 || index >= list.rows.length) return null;
  const next = listRemove(list.rows, index);
  list.onChange(next);
  return { row: list.rows[index], next };
}

/**
 * Test seam: a list's body is called as a plain function in a test (`list-rows.test.ts`, `practice-form.test.ts`).
 * Commands for the rows of a list that read the list as it is when one runs (`read`), so one set serves every
 * render and a memo'd row keeps its memo (B-7). The editor's lists build the same from `updateRow`, `moveRow` and
 * `removeRow` in their hook (`useObjectList`).
 */
export function listRowCommands<T>(read: () => ListState<T>, events: RowEvents<T> = {}): RowCommands<T> {
  return {
    update: (index, next) => updateRow(read(), index, next),
    move(index, to) {
      if (moveRow(read(), index, to)) events.moved?.(index, to);
    },
    remove(index) {
      const done = removeRow(read(), index);
      if (done) events.removed?.(index, done.row, done.next);
    },
  };
}
