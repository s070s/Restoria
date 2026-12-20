import assert from "node:assert/strict";
import { test } from "node:test";
import { undoRedoAction, type ShortcutKeyEvent } from "@/lib/undo-shortcut";

/** A key press: `mods` is any of "ctrl", "meta", "shift". */
function press(key: string, code: string, ...mods: string[]): ShortcutKeyEvent {
  return { key, code, ctrlKey: mods.includes("ctrl"), metaKey: mods.includes("meta"), shiftKey: mods.includes("shift") };
}

test("Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z and Ctrl/Cmd+Y redo, on a Latin layout", () => {
  assert.equal(undoRedoAction(press("z", "KeyZ", "ctrl")), "undo");
  assert.equal(undoRedoAction(press("z", "KeyZ", "meta")), "undo");
  assert.equal(undoRedoAction(press("Z", "KeyZ", "ctrl", "shift")), "redo");
  assert.equal(undoRedoAction(press("z", "KeyZ", "meta", "shift")), "redo");
  assert.equal(undoRedoAction(press("y", "KeyY", "ctrl")), "redo");
  assert.equal(undoRedoAction(press("Y", "KeyY", "meta")), "redo");
});

test("the shortcuts work on a Greek layout, where the Z key types «ζ» and the Y key «υ»", () => {
  // What the handler compared before, `e.key.toLowerCase() === "z"`: never true for this key.
  assert.notEqual(press("ζ", "KeyZ", "ctrl").key.toLowerCase(), "z");
  assert.equal(undoRedoAction(press("ζ", "KeyZ", "ctrl")), "undo");
  assert.equal(undoRedoAction(press("Ζ", "KeyZ", "ctrl", "shift")), "redo");
  assert.equal(undoRedoAction(press("υ", "KeyY", "ctrl")), "redo");
  // Other Greek letters are still other shortcuts.
  assert.equal(undoRedoAction(press("α", "KeyA", "ctrl")), null);
  assert.equal(undoRedoAction(press("σ", "KeyS", "ctrl")), null);
});

test("on a remapped Latin layout the letter printed on the key decides, not its position", () => {
  // AZERTY: the physical Z position types «w», the physical W position types «z».
  assert.equal(undoRedoAction(press("z", "KeyW", "ctrl")), "undo");
  assert.equal(undoRedoAction(press("w", "KeyZ", "ctrl")), null, "Ctrl+W is not undo just because the key sits where Z does on QWERTY");
  // Dvorak: the physical Y position types «f», the physical F position types «y».
  assert.equal(undoRedoAction(press("y", "KeyF", "ctrl")), "redo");
  assert.equal(undoRedoAction(press("f", "KeyY", "ctrl")), null);
});

test("nothing happens without Ctrl or Cmd, or on any other key", () => {
  assert.equal(undoRedoAction(press("z", "KeyZ")), null);
  assert.equal(undoRedoAction(press("ζ", "KeyZ", "shift")), null);
  assert.equal(undoRedoAction(press("a", "KeyA", "ctrl")), null);
  assert.equal(undoRedoAction(press("Enter", "Enter", "ctrl")), null);
  assert.equal(undoRedoAction(press("Control", "ControlLeft", "ctrl")), null);
});
