/**
 * What a key press means to the editor's global undo/redo shortcuts
 * (`editor-shortcuts.ts`, used by `editor-shell.tsx`): Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y redoes.
 *
 * The handler used to test `e.key === "z"`, and `key` is the character the
 * *layout* prints: on a Greek keyboard the physical Z key types «ζ», so Ctrl+Z
 * never matched and the editor's own undo silently did nothing (the browser's
 * per-field undo fought it instead) — for the very people the editor is for.
 * `code` names the physical key (`KeyZ`) whatever the layout, but it cannot be
 * used alone: on an AZERTY keyboard the key at the `KeyZ` position types «w»,
 * and Ctrl+W there is not undo. So the rule is: when `key` is a Latin letter it
 * is the answer (every Latin layout, remapped or not), and only when it is not —
 * a Greek or other non-Latin layout, where Ctrl+letter is still the shortcut of
 * the Latin letter printed on the key — the physical key decides.
 */

/** The parts of a `KeyboardEvent` the shortcuts look at. */
export interface ShortcutKeyEvent {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  key: string;
  code: string;
}

/** The Latin letter, lower-case, a key press stands for — see the file comment. Shared with `editor-shortcuts.ts`. */
export function shortcutLetter(e: Pick<ShortcutKeyEvent, "key" | "code">): string {
  const key = e.key.toLowerCase();
  if (/^[a-z]$/.test(key)) return key;
  const physical = /^Key([A-Z])$/.exec(e.code);
  return physical ? physical[1].toLowerCase() : key;
}

/** `"undo"`, `"redo"`, or `null` for a key press that is neither (nothing to prevent or run). */
export function undoRedoAction(e: ShortcutKeyEvent): "undo" | "redo" | null {
  if (!(e.ctrlKey || e.metaKey)) return null;
  const letter = shortcutLetter(e);
  if (letter === "z") return e.shiftKey ? "redo" : "undo";
  if (letter === "y") return "redo";
  return null;
}
