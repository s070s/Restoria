/**
 * Stable identities for a page's section entries (plan 34, DESIGN §3.8), so the outline rows, the section
 * settings, the selection and the preview's section wrappers are keyed by the section, not by its position:
 * moving a section does not hand its open field or its carousel state to the one that took its place.
 *
 * A key lives in a module `WeakMap` keyed by the entry OBJECT and is assigned lazily (`s1`, `s2`, …). Nothing
 * is persisted — no schema change, no save churn, the saved JSON never sees a key. It works because the
 * editor never mutates an entry: every write replaces it through `section-ops.ts`, which `carryKey`s the key
 * to the replacement; and undo/redo restore the very objects that were there before
 * (`src/app/admin/undo-stack.ts`), so their keys — and the selection — come back with them. A document
 * loaded from the server (a history version, another site) brings new objects and therefore fresh keys.
 *
 * The same registry keys the rows of a list field (`listRowKeys` in `field-spec-helpers.ts`), for the same
 * reason and by the same rule: any object gets one key, and an edited copy inherits it (`carryKey`).
 */

const keys = new WeakMap<object, string>();
let counter = 0;

/** The entry's key, assigned on first use. */
export function sectionKey(entry: object): string {
  let key = keys.get(entry);
  if (key === undefined) {
    counter += 1;
    key = `s${counter}`;
    keys.set(entry, key);
  }
  return key;
}

/** Gives `to` (the replacement of `from`) `from`'s key, and returns `to`. */
export function carryKey<T extends object>(from: object, to: T): T {
  if (from !== to) keys.set(to, sectionKey(from));
  return to;
}
