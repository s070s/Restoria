import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { PREVIEW_KEY, type EditorShortcut } from "@/app/admin/preview/protocol";
import { readChildMessage } from "./preview-messages";
import {
  ariaKeyShortcuts,
  areaOfFocus,
  areaShortcut,
  PREVIEW_AREA_SELECTOR,
  SETTINGS_AREA_SELECTOR,
  nextEditorArea,
  DIALOG_SELECTOR,
  EDITOR_SHORTCUTS,
  editorShortcut,
  isApplePlatform,
  isGlobalShortcut,
  MENU_SELECTOR,
  modalContext,
  OUTLINE_SELECTOR,
  SHEET_SELECTOR,
  SHORTCUT_NAMES,
  shortcutAction,
  shortcutContext,
  shortcutKeys,
  shortcutLabel,
  shortcutWaitsForInlineCommit,
  shortcutWhenFrameBroken,
  TABPANEL_SELECTOR,
  type EditorKeyEvent,
  type FocusTarget,
  type ShortcutContext,
  windowShortcut,
} from "./editor-shortcuts";

/** A key press: `mods` is any of "ctrl", "meta", "shift", "alt". */
function press(key: string, code: string, ...mods: string[]): EditorKeyEvent {
  return {
    key,
    code,
    ctrlKey: mods.includes("ctrl"),
    metaKey: mods.includes("meta"),
    shiftKey: mods.includes("shift"),
    altKey: mods.includes("alt"),
  };
}

/** A focused element: its tag, and the selectors `closest()` finds an ancestor for. */
function focused(tagName: string, inside: string[] = [], isContentEditable = false): FocusTarget {
  return { tagName, isContentEditable, closest: (selector) => (inside.includes(selector) ? {} : null) };
}

const STRUCTURAL: EditorShortcut[] = ["duplicate", "move-up", "move-down", "toggle-hidden", "delete", "deselect"];
const GLOBAL: EditorShortcut[] = ["save", "undo", "redo", "finder", "shortcuts", "next-area", "previous-area"];
const ALL_CONTEXTS: ShortcutContext[] = ["field", "menu", "dialog", "outline", "preview", "body", "panel", "other"];

/** One press for each command, on a Latin layout. */
const PRESSES: Record<EditorShortcut, EditorKeyEvent> = {
  save: press("s", "KeyS", "ctrl"),
  undo: press("z", "KeyZ", "ctrl"),
  redo: press("Z", "KeyZ", "ctrl", "shift"),
  duplicate: press("d", "KeyD", "ctrl"),
  "move-up": press("ArrowUp", "ArrowUp", "ctrl", "shift"),
  "move-down": press("ArrowDown", "ArrowDown", "ctrl", "shift"),
  "toggle-hidden": press("H", "KeyH", "ctrl", "shift"),
  delete: press("Delete", "Delete"),
  deselect: press("Escape", "Escape"),
  finder: press("k", "KeyK", "ctrl"),
  shortcuts: press("/", "Slash", "ctrl"),
  "next-area": press("F6", "F6"),
  "previous-area": press("F6", "F6", "shift"),
};

test("every command has its key, with Ctrl or Cmd", () => {
  for (const action of EDITOR_SHORTCUTS) assert.equal(shortcutAction(PRESSES[action]), action, action);
  assert.equal(shortcutAction(press("s", "KeyS", "meta")), "save");
  assert.equal(shortcutAction(press("d", "KeyD", "meta")), "duplicate");
  assert.equal(shortcutAction(press("ArrowUp", "ArrowUp", "meta", "shift")), "move-up");
  assert.equal(shortcutAction(press("y", "KeyY", "ctrl")), "redo");
  assert.equal(shortcutAction(press("z", "KeyZ", "meta", "shift")), "redo");
});

test("the letters are recognised on a Greek layout, by the physical key", () => {
  assert.equal(shortcutAction(press("σ", "KeyS", "ctrl")), "save");
  assert.equal(shortcutAction(press("δ", "KeyD", "ctrl")), "duplicate");
  assert.equal(shortcutAction(press("Η", "KeyH", "ctrl", "shift")), "toggle-hidden");
  assert.equal(shortcutAction(press("ζ", "KeyZ", "ctrl")), "undo");
  assert.equal(shortcutAction(press("υ", "KeyY", "ctrl")), "redo");
  assert.equal(shortcutAction(press("α", "KeyA", "ctrl")), null);
});

test("near misses are not shortcuts: other modifiers, Alt (AltGr), plain letters, modified Delete/Esc", () => {
  assert.equal(shortcutAction(press("s", "KeyS")), null);
  assert.equal(shortcutAction(press("S", "KeyS", "ctrl", "shift")), null, "Ctrl+Shift+S is the browser's");
  assert.equal(shortcutAction(press("D", "KeyD", "ctrl", "shift")), null);
  assert.equal(shortcutAction(press("h", "KeyH", "ctrl")), null, "Ctrl+H without Shift is the browser's history");
  assert.equal(shortcutAction(press("ArrowUp", "ArrowUp", "ctrl")), null, "without Shift");
  assert.equal(shortcutAction(press("ArrowUp", "ArrowUp", "shift")), null, "without Ctrl");
  assert.equal(shortcutAction(press("s", "KeyS", "ctrl", "alt")), null, "AltGr+S types a character on some layouts");
  assert.equal(shortcutAction(press("z", "KeyZ", "ctrl", "alt")), null);
  assert.equal(shortcutAction(press("Delete", "Delete", "shift")), null);
  assert.equal(shortcutAction(press("Delete", "Delete", "ctrl")), null);
  assert.equal(shortcutAction(press("Escape", "Escape", "ctrl")), null);
  assert.equal(shortcutAction(press("Backspace", "Backspace", "shift")), null);
  assert.equal(shortcutAction(press("Backspace", "Backspace", "meta")), null, "⌘⌫ is a Mac's chord only; the Windows key is not ⌘");
  assert.equal(shortcutAction(press("Backspace", "Backspace", "ctrl")), null, "Ctrl+Backspace erases a word");
  assert.equal(shortcutAction(press("Backspace", "Backspace", "ctrl"), true), null);
  assert.equal(shortcutAction(press("Backspace", "Backspace", "meta", "shift"), true), null);
  assert.equal(shortcutAction(press("Backspace", "Backspace", "meta", "alt"), true), null);
});

test("plain Backspace is never a shortcut, on any platform, in the outline, the preview or on body", () => {
  // It is the key people press to erase a character, also right after the caret left a field.
  for (const mac of [false, true]) {
    assert.equal(shortcutAction(press("Backspace", "Backspace"), mac), null);
    for (const context of ALL_CONTEXTS) assert.equal(editorShortcut(press("Backspace", "Backspace"), context, mac), null, `${context}, mac=${mac}`);
  }
});

test("on a Mac ⌘⌫ deletes a section too: a MacBook has no Delete key, its «delete» key sends Backspace", () => {
  const cmdBackspace = press("Backspace", "Backspace", "meta");
  assert.equal(shortcutAction(cmdBackspace, true), "delete");
  const outlineRow = focused("BUTTON", [OUTLINE_SELECTOR, TABPANEL_SELECTOR]);
  assert.equal(editorShortcut(cmdBackspace, shortcutContext(outlineRow), true), "delete");
  assert.equal(editorShortcut(cmdBackspace, shortcutContext(null, "frame"), true), "delete", "in the preview");
  assert.equal(editorShortcut(cmdBackspace, "body", true), "delete");
  assert.equal(editorShortcut(PRESSES.delete, "body", true), "delete", "an external keyboard's Delete key still works");
  // Never where ⌘⌫ edits text (it erases the line there) or means something else.
  for (const target of [focused("INPUT", [TABPANEL_SELECTOR]), focused("SPAN", [], true), focused("BUTTON", [MENU_SELECTOR]), focused("INPUT", [DIALOG_SELECTOR]), focused("BUTTON", [TABPANEL_SELECTOR])]) {
    assert.equal(editorShortcut(cmdBackspace, shortcutContext(target), true), null, target.tagName);
  }
  assert.equal(shortcutLabel("delete", true), "⌘⌫", "the keys a Mac has, not ⌦");
  assert.equal(shortcutLabel("delete", false), "Delete");
  assert.equal(ariaKeyShortcuts("delete", true), "Meta+Backspace Delete");
});

test("Ctrl+/ is found by the character on layouts where / needs Shift", () => {
  assert.equal(shortcutAction(press("/", "Digit7", "ctrl", "shift")), "shortcuts", "German layout");
  assert.equal(shortcutAction(press("-", "Slash", "ctrl")), "shortcuts", "the physical key on a layout that prints another character");
});

test("global commands act everywhere, text fields included — but not in a dialog", () => {
  for (const action of GLOBAL) {
    assert.equal(isGlobalShortcut(action), true);
    for (const context of ALL_CONTEXTS) {
      if (context === "dialog") continue;
      assert.equal(editorShortcut(PRESSES[action], context), action, `${action} in ${context}`);
    }
  }
});

test("in a dialog only Ctrl+S acts: Ctrl+Z / Ctrl+Y undo the dialog's own typing, never the site behind it", () => {
  // The rename prompt, the delete confirmation, the insert picker's search, the new-site and copy dialogs.
  const inDialog = shortcutContext(focused("INPUT", [DIALOG_SELECTOR]));
  assert.equal(inDialog, "dialog", "a text field inside a dialog is the dialog");
  assert.equal(editorShortcut(PRESSES.undo, inDialog), null);
  assert.equal(editorShortcut(PRESSES.redo, inDialog), null);
  assert.equal(editorShortcut(press("y", "KeyY", "ctrl"), inDialog), null);
  assert.equal(editorShortcut(press("ζ", "KeyZ", "ctrl"), inDialog), null, "on a Greek layout too");
  assert.equal(editorShortcut(PRESSES.shortcuts, inDialog), null, "no second dialog over it");
  assert.equal(editorShortcut(PRESSES.finder, inDialog), null, "nor the finder over it");
  assert.equal(editorShortcut(PRESSES.save, inDialog), "save", "Ctrl+S still saves, and the browser's «Save page as…» stays shut");
  for (const action of STRUCTURAL) assert.equal(editorShortcut(PRESSES[action], inDialog), null, action);
  // Outside a dialog a field keeps the editor's undo: its keystrokes are the document's own edits.
  assert.equal(editorShortcut(PRESSES.undo, shortcutContext(focused("INPUT", [TABPANEL_SELECTOR]))), "undo");
});

/** The top modal as `modalContext` reads it: it matches the selectors in `markers`. */
function modal(...markers: string[]) {
  return { matches: (selector: string) => markers.includes(selector) };
}

test("in the settings sheet Ctrl+Z / Ctrl+Y undo the site's document, unless the focus is in a text field", () => {
  const sheet = modal(SHEET_SELECTOR);
  // A switch, a button or nothing (focus fell to <body>) in the sheet: undo takes back the removed colour or form.
  for (const active of [focused("BUTTON", [DIALOG_SELECTOR]), focused("BODY"), null]) {
    const context = modalContext(active, sheet);
    assert.equal(context, "sheet");
    assert.equal(editorShortcut(PRESSES.undo, context), "undo");
    assert.equal(editorShortcut(PRESSES.redo, context), "redo");
    assert.equal(editorShortcut(press("y", "KeyY", "ctrl"), context), "redo");
    assert.equal(editorShortcut(PRESSES.save, context), "save");
  }
  // A checkbox is an <input> that takes no typing: `type` tells it from a text box.
  assert.equal(modalContext({ ...focused("INPUT", [DIALOG_SELECTOR]), type: "checkbox" }, sheet), "sheet");
  // A text box, a text area or a select: the browser's own undo of the typing.
  for (const active of [{ ...focused("INPUT", [DIALOG_SELECTOR]), type: "text" }, focused("INPUT", [DIALOG_SELECTOR]), focused("TEXTAREA"), focused("SELECT")]) {
    const context = modalContext(active, sheet);
    assert.equal(context, "dialog", active.tagName);
    assert.equal(editorShortcut(PRESSES.undo, context), null);
  }
});

test("a rich text field in the settings sheet gets the editor's undo and redo (EDITOR2-01)", () => {
  const context = modalContext(focused("DIV", [DIALOG_SELECTOR], true), modal(SHEET_SELECTOR));
  assert.equal(context, "sheet");
  assert.equal(editorShortcut(PRESSES.undo, context), "undo");
  assert.equal(editorShortcut(PRESSES.redo, context), "redo");
  // In any other modal the editable text keeps the dialog's keys.
  assert.equal(modalContext(focused("DIV", [DIALOG_SELECTOR], true), modal()), "dialog");
});

test("REGRESSION2-05: once the frame has broken only Ctrl+S still runs; Ctrl+Z, Ctrl+Y and the rest change nothing behind the error screen", () => {
  for (const action of EDITOR_SHORTCUTS) {
    const pressed = editorShortcut(PRESSES[action], "field") ?? editorShortcut(PRESSES[action], "body");
    assert.equal(pressed, action, `${action} is a shortcut while the frame works`);
    assert.equal(shortcutWhenFrameBroken(pressed, false), action, `${action} runs while the frame works`);
    assert.equal(shortcutWhenFrameBroken(pressed, true), action === "save" ? "save" : null, action);
  }
  assert.equal(shortcutWhenFrameBroken(null, true), null);
});

test("REGRESSION2-05: the window's key press, the modal and a broken frame decide together (windowShortcut)", () => {
  const body = { active: null, topModal: null };
  assert.equal(windowShortcut(PRESSES.undo, body, false, false), "undo", "a working frame: the key acts");
  assert.equal(windowShortcut(PRESSES.undo, body, false, true), null, "a broken frame: undo would change a document nobody sees");
  assert.equal(windowShortcut(PRESSES.save, body, false, true), "save", "a broken frame still saves");
  const confirm = { active: null, topModal: modal() };
  assert.equal(windowShortcut(PRESSES.undo, confirm, false, false), null, "a modal dialog keeps its keys");
  assert.equal(windowShortcut(PRESSES.save, confirm, false, true), "save", "and Ctrl+S still saves with the frame broken");
});

test("REGRESSION2-05: the shell marks the frame broken from the boundary's onCatch, before it rescues the unsaved work", () => {
  const shell = readFileSync(resolve(process.cwd(), "src/app/admin/editor-shell.tsx"), "utf8");
  assert.match(shell, /onCatch=\{\(\) => \{\s+stable\.onFrameBroken\(\);\s+saveProblems\.rescueUnsaved\(\);/);
});

test("the sheet takes no other command: the finder, the shortcuts list and every structural key stay shut", () => {
  const context = modalContext(focused("BUTTON", [DIALOG_SELECTOR]), modal(SHEET_SELECTOR));
  assert.equal(editorShortcut(PRESSES.finder, context), null);
  assert.equal(editorShortcut(PRESSES.shortcuts, context), null);
  for (const action of STRUCTURAL) assert.equal(editorShortcut(PRESSES[action], context), null, action);
});

test("any other modal dialog, even over the sheet, keeps its keys: only Ctrl+S acts", () => {
  const confirmOverSheet = modalContext(focused("BUTTON", [DIALOG_SELECTOR]), modal());
  assert.equal(confirmOverSheet, "dialog");
  assert.equal(editorShortcut(PRESSES.undo, confirmOverSheet), null);
  assert.equal(editorShortcut(PRESSES.save, confirmOverSheet), "save");
});

test("with no modal open the focus decides, as before", () => {
  assert.equal(modalContext(focused("INPUT", [TABPANEL_SELECTOR]), null), "field");
  assert.equal(modalContext(null, null), "body");
});

/** A focused element inside a real ancestor: `closest()` answers for a selector list when one of its parts names it. */
function focusedInside(tagName: string, ancestors: string[]): FocusTarget {
  return { tagName, closest: (selector) => (selector.split(",").some((part) => ancestors.includes(part.trim())) ? {} : null) };
}

test("only a modal dialog keeps its keys: a non-modal role=\"dialog\" panel of the page has the editor's undo, redo and Ctrl+/", () => {
  // The image picker that opens inside a field of the sidebar: `role="dialog"`, not modal, nothing hidden behind it.
  const search = shortcutContext(focusedInside("INPUT", ['[role="dialog"]', '[role="tabpanel"]']));
  const tile = shortcutContext(focusedInside("BUTTON", ['[role="dialog"]', '[role="tabpanel"]']));
  assert.equal(search, "field");
  assert.equal(tile, "panel");
  for (const context of [search, tile]) {
    for (const action of GLOBAL) assert.equal(editorShortcut(PRESSES[action], context), action, `${action} in ${context}`);
    for (const action of STRUCTURAL) assert.equal(editorShortcut(PRESSES[action], context), null, `${action} in ${context}`);
  }
  // The modal ones: the native element, an alert dialog, anything marked aria-modal.
  for (const modal of ["dialog", '[role="alertdialog"]', '[aria-modal="true"]']) {
    assert.equal(shortcutContext(focusedInside("INPUT", [modal, '[role="tabpanel"]'])), "dialog", modal);
  }
});

test("structural commands act only in the outline, the preview or on body", () => {
  for (const action of STRUCTURAL) {
    assert.equal(isGlobalShortcut(action), false);
    for (const context of ALL_CONTEXTS) {
      const expected = context === "outline" || context === "preview" || context === "body" ? action : null;
      assert.equal(editorShortcut(PRESSES[action], context), expected, `${action} in ${context}`);
    }
  }
});

test("shortcutContext: fields, menus, dialogs and other panels are recognised before the outline", () => {
  assert.equal(shortcutContext(null), "body");
  assert.equal(shortcutContext(focused("BODY")), "body");
  assert.equal(shortcutContext(focused("html")), "body");
  for (const tag of ["INPUT", "TEXTAREA", "SELECT", "input"]) assert.equal(shortcutContext(focused(tag, [OUTLINE_SELECTOR])), "field", tag);
  assert.equal(shortcutContext(focused("DIV", [TABPANEL_SELECTOR], true)), "field", "contenteditable");
  assert.equal(shortcutContext(focused("BUTTON", [MENU_SELECTOR, OUTLINE_SELECTOR])), "menu", "a handle's open menu, inside the outline");
  assert.equal(shortcutContext(focused("BUTTON", [MENU_SELECTOR])), "menu", "the menubar");
  assert.equal(shortcutContext(focused("BUTTON", [DIALOG_SELECTOR, TABPANEL_SELECTOR])), "dialog");
  assert.equal(shortcutContext(focused("BUTTON", [OUTLINE_SELECTOR, TABPANEL_SELECTOR])), "outline", "a row's select button or handle");
  assert.equal(shortcutContext(focused("IFRAME")), "preview");
  assert.equal(shortcutContext(focused("BUTTON", [TABPANEL_SELECTOR])), "panel", "a media thumbnail in «Πολυμέσα»");
  assert.equal(shortcutContext(focused("BUTTON")), "other", "a button of the editor bar");
});

test("inside the preview frame everything but a field, a menu or a dialog is the preview", () => {
  assert.equal(shortcutContext(null, "frame"), "preview");
  assert.equal(shortcutContext(focused("BODY"), "frame"), "preview");
  assert.equal(shortcutContext(focused("A"), "frame"), "preview");
  assert.equal(shortcutContext(focused("SPAN", [], true), "frame"), "field", "an inline text edit");
  assert.equal(shortcutContext(focused("INPUT"), "frame"), "field");
});

test("the acceptance cases: Delete, Ctrl+Shift+↑/↓ and Esc are ignored in fields, menus, dialogs and other panels", () => {
  const ignoredIn: FocusTarget[] = [
    focused("INPUT", [TABPANEL_SELECTOR]),
    focused("TEXTAREA", [TABPANEL_SELECTOR]),
    focused("SELECT", [TABPANEL_SELECTOR]),
    focused("DIV", [TABPANEL_SELECTOR], true),
    focused("BUTTON", [MENU_SELECTOR]),
    focused("INPUT", [DIALOG_SELECTOR]),
    focused("BUTTON", [TABPANEL_SELECTOR]),
  ];
  for (const target of ignoredIn) {
    for (const action of ["delete", "move-up", "move-down", "deselect"] as const) {
      assert.equal(editorShortcut(PRESSES[action], shortcutContext(target)), null, `${action} in ${target.tagName}`);
    }
  }
  const outlineRow = focused("BUTTON", [OUTLINE_SELECTOR, TABPANEL_SELECTOR]);
  assert.equal(editorShortcut(PRESSES.delete, shortcutContext(outlineRow)), "delete");
  assert.equal(editorShortcut(PRESSES["move-up"], shortcutContext(focused("IFRAME"))), "move-up");
});

test("aria-keyshortcuts use ARIA key names; the visible text uses Ctrl or the Mac symbols", () => {
  assert.equal(ariaKeyShortcuts("save", false), "Control+S");
  assert.equal(ariaKeyShortcuts("save", true), "Meta+S");
  assert.equal(ariaKeyShortcuts("redo", false), "Control+Shift+Z Control+Y");
  assert.equal(ariaKeyShortcuts("move-up", false), "Control+Shift+ArrowUp");
  assert.equal(ariaKeyShortcuts("move-down", true), "Meta+Shift+ArrowDown");
  assert.equal(ariaKeyShortcuts("toggle-hidden", false), "Control+Shift+H");
  assert.equal(ariaKeyShortcuts("duplicate", false), "Control+D");
  assert.equal(ariaKeyShortcuts("delete", false), "Delete");
  assert.equal(ariaKeyShortcuts("deselect", false), "Escape");
  assert.equal(ariaKeyShortcuts("shortcuts", false), "Control+/");
  assert.equal(ariaKeyShortcuts("finder", false), "Control+K");
  assert.equal(ariaKeyShortcuts("finder", true), "Meta+K");
  for (const action of EDITOR_SHORTCUTS) {
    for (const mac of [false, true]) {
      assert.match(ariaKeyShortcuts(action, mac), /^((Control|Meta|Shift)\+)*[A-Z/]\w*( ((Control|Meta|Shift)\+)*[A-Z/]\w*)*$/, action);
    }
  }
  assert.equal(shortcutLabel("save", false), "Ctrl+S");
  assert.equal(shortcutLabel("save", true), "⌘S");
  assert.equal(shortcutLabel("redo", false), "Ctrl+Shift+Z, Ctrl+Y");
  assert.equal(shortcutLabel("move-up", false), "Ctrl+Shift+↑");
  assert.equal(shortcutLabel("move-down", true), "⇧⌘↓");
  assert.equal(shortcutLabel("shortcuts", false), "Ctrl+/");
  assert.equal(shortcutLabel("finder", false), "Ctrl+K");
  assert.equal(shortcutLabel("finder", true), "⌘K");
});

test("RS-UI-E02-a: shortcutKeys splits a label into its alternatives of single keys", () => {
  assert.deepEqual(shortcutKeys("Ctrl+S"), [["Ctrl", "S"]]);
  assert.deepEqual(shortcutKeys("Ctrl+Shift+Z, Ctrl+Y"), [["Ctrl", "Shift", "Z"], ["Ctrl", "Y"]]);
  assert.deepEqual(shortcutKeys("Ctrl K"), [["Ctrl", "K"]]);
  assert.deepEqual(shortcutKeys("⇧⌘↓"), [["⇧", "⌘", "↓"]]);
  assert.deepEqual(shortcutKeys("⌘⌫"), [["⌘", "⌫"]]);
  assert.deepEqual(shortcutKeys("⇧F6"), [["⇧", "F6"]]);
  assert.deepEqual(shortcutKeys("Shift+F6"), [["Shift", "F6"]]);
  assert.deepEqual(shortcutKeys("Esc"), [["Esc"]]);
  assert.deepEqual(shortcutKeys("Delete"), [["Delete"]]);
  assert.deepEqual(shortcutKeys("Ctrl+/"), [["Ctrl", "/"]]);
  assert.deepEqual(shortcutKeys(""), []);
});

test("RS-UI-E02-a: every shortcut label, on both platforms, loses no key when it is split", () => {
  for (const action of EDITOR_SHORTCUTS) {
    for (const mac of [false, true]) {
      const label = shortcutLabel(action, mac);
      const keys = shortcutKeys(label).flat();
      assert.ok(keys.length > 0, `${action}, mac=${mac}`);
      // Every character of the label is in some key, apart from the separators the split drops.
      assert.equal(keys.join(""), label.replace(/[+,\s]/g, ""), `${action}, mac=${mac}`);
    }
  }
});

test("every command has a Greek name; Apple platforms are recognised", () => {
  assert.deepEqual(Object.keys(SHORTCUT_NAMES).sort(), [...EDITOR_SHORTCUTS].sort());
  assert.equal(SHORTCUT_NAMES.duplicate, "Διπλότυπο ενότητας");
  assert.equal(SHORTCUT_NAMES.shortcuts, "Συντομεύσεις πληκτρολογίου");
  assert.equal(isApplePlatform("MacIntel"), true);
  assert.equal(isApplePlatform("iPad"), true);
  assert.equal(isApplePlatform("Win32"), false);
  assert.equal(isApplePlatform("Linux x86_64"), false);
});

test("a save pressed in the frame right after an inline edit waits for the editor's answer to it; nothing else does", () => {
  assert.equal(shortcutWaitsForInlineCommit("save", 1), true, "the edit is not yet in the editor's saved document: a save now would save nothing");
  assert.equal(shortcutWaitsForInlineCommit("save", 0), false, "no edit waiting: the save goes out at once");
  for (const action of EDITOR_SHORTCUTS.filter((name) => name !== "save")) {
    assert.equal(shortcutWaitsForInlineCommit(action, 1), false, `${action} is not held back`);
  }
  // The frame holds the key in the same place as the Ctrl+S that ends the edit, and sends it from `settle`.
  const frame = readFileSync(resolve(process.cwd(), "src/app/admin/preview/PreviewApp.tsx"), "utf8").replace(/\s+/g, " ");
  // The key handler moved to canvas-clicks.ts (it reaches the frame's `pending` through its context); `settle` stays in PreviewApp.tsx.
  const clicks = readFileSync(resolve(process.cwd(), "src/app/admin/preview/canvas-clicks.ts"), "utf8").replace(/\s+/g, " ");
  assert.match(clicks, /if \(shortcutWaitsForInlineCommit\(action, context\.pending\.current\.commits\.length\)\) \{ context\.pending\.current\.save = true; return; \} toParent\(\{ source: PREVIEW_KEY, action \}\);/);
  assert.match(frame, /createKeyHandler\(\{ editing, pending, canvasKeys,/, "the frame hands its own `pending` to the key handler");
  assert.match(frame, /if \(save\) toParent\(\{ source: PREVIEW_KEY, action: "save" \}\);/);
});

test("Ctrl+K / ⌘K opens «Αναζήτηση…» from anywhere but a dialog, on a Greek layout too, and never with Shift or Alt", () => {
  assert.equal(shortcutAction(press("k", "KeyK", "meta")), "finder");
  assert.equal(shortcutAction(press("κ", "KeyK", "ctrl")), "finder", "Greek layout");
  assert.equal(shortcutAction(press("K", "KeyK", "ctrl", "shift")), null);
  assert.equal(shortcutAction(press("k", "KeyK", "ctrl", "alt")), null);
  assert.equal(shortcutAction(press("k", "KeyK")), null, "a plain k types a letter");
  assert.equal(editorShortcut(PRESSES.finder, shortcutContext(focused("TEXTAREA", [TABPANEL_SELECTOR]))), "finder", "also from inside a field");
  assert.equal(SHORTCUT_NAMES.finder, "Αναζήτηση");
});

test("UXF2-B7-D (B7-02): F6 / Shift+F6 move between the bar, the preview and the settings; no modifier, no clash, listed with a name and a label", () => {
  assert.equal(shortcutAction(press("F6", "F6")), "next-area");
  assert.equal(shortcutAction(press("F6", "F6", "shift")), "previous-area");
  assert.equal(shortcutAction(press("F6", "F6", "ctrl")), null, "Ctrl+F6 is the browser's own");
  assert.equal(shortcutAction(press("F6", "F6", "alt")), null);
  assert.equal(shortcutAction(press("F6", "F6", "meta")), null);
  // Everywhere but a dialog, text fields included (a key that types nothing); a dialog keeps its own keys.
  for (const context of ["field", "menu", "outline", "preview", "body", "panel", "other"] as const) {
    assert.equal(editorShortcut(PRESSES["next-area"], context), "next-area", context);
  }
  assert.equal(editorShortcut(PRESSES["next-area"], "dialog"), null);
  assert.equal(editorShortcut(PRESSES["previous-area"], "sheet"), null);
  assert.equal(SHORTCUT_NAMES["next-area"], "Επόμενη περιοχή");
  assert.equal(SHORTCUT_NAMES["previous-area"], "Προηγούμενη περιοχή");
  assert.equal(shortcutLabel("next-area", false), "F6");
  assert.equal(shortcutLabel("previous-area", false), "Shift+F6");
  assert.equal(shortcutLabel("previous-area", true), "⇧F6");
  assert.equal(ariaKeyShortcuts("next-area", false), "F6");
  assert.equal(ariaKeyShortcuts("previous-area", true), "Shift+F6");
});

test("UXF2-B7-D (B7-02): the next area goes bar -> preview -> settings (only while they are open) and wraps; the focus tells where it is", () => {
  assert.equal(nextEditorArea("bar", 1, true), "preview");
  assert.equal(nextEditorArea("preview", 1, true), "settings");
  assert.equal(nextEditorArea("settings", 1, true), "bar");
  assert.equal(nextEditorArea("preview", 1, false), "bar", "no settings open: the preview is followed by the bar");
  assert.equal(nextEditorArea("bar", -1, true), "settings");
  assert.equal(nextEditorArea("bar", -1, false), "preview");
  assert.equal(nextEditorArea("settings", -1, true), "preview");
  assert.equal(areaOfFocus(focused("BUTTON", [".editor-top"])), "bar");
  assert.equal(areaOfFocus(focused("IFRAME")), "preview");
  assert.equal(areaOfFocus(focused("INPUT", ['[data-editor-panel="inspector"]'])), "settings");
  assert.equal(areaOfFocus(focused("BODY")), "bar", "nothing in particular: the next press goes to the preview");
  assert.equal(areaOfFocus(null), "bar");
});

test("UXF2-B7-D review: a frame inside the settings is theirs, the preview's own region is the preview; F6 from the frame reaches the editor, a text being edited in it included", () => {
  assert.equal(areaOfFocus(focused("IFRAME", [SETTINGS_AREA_SELECTOR])), "settings", "a map's frame in the settings");
  assert.equal(areaOfFocus(focused("SECTION", [PREVIEW_AREA_SELECTOR])), "preview", "where «Μετάβαση στο περιεχόμενο» puts the focus");
  assert.equal(nextEditorArea(areaOfFocus(focused("SECTION", [PREVIEW_AREA_SELECTOR])), -1, true), "bar", "Shift+F6 from there goes to the bar");
  assert.equal(areaShortcut(press("F6", "F6")), "next-area");
  assert.equal(areaShortcut(press("F6", "F6", "shift")), "previous-area");
  assert.equal(areaShortcut(press("s", "KeyS", "ctrl")), null);
  // The frame's own context: a link, a text being edited (a field there) — the key goes out and the editor reads it.
  assert.equal(editorShortcut(PRESSES["next-area"], shortcutContext(focused("A"), "frame")), "next-area");
  assert.equal(editorShortcut(PRESSES["previous-area"], shortcutContext(focused("P", [], true), "frame")), "previous-area");
  for (const action of ["next-area", "previous-area"] as const) {
    assert.deepEqual(readChildMessage({ source: PREVIEW_KEY, action }), { source: PREVIEW_KEY, action }, `${action} is a key message the editor accepts`);
  }
  const frame = readFileSync(resolve(process.cwd(), "src/app/admin/preview/PreviewApp.tsx"), "utf8").replace(/\s+/g, " ");
  // The key handler moved to canvas-clicks.ts: the platform flag reaches it through its context.
  const clicks = readFileSync(resolve(process.cwd(), "src/app/admin/preview/canvas-clicks.ts"), "utf8").replace(/\s+/g, " ");
  assert.match(clicks, /const areaKey = areaShortcut\(e, context\.mac\);/);
  assert.match(frame, /createKeyHandler\(\{[^}]*\bmac\b/, "the frame hands the platform flag it read to the key handler");
  assert.match(clicks, /\} else if \(areaKey\) \{ \/\/ [^\n]*? e\.preventDefault\(\); toParent\(\{ source: PREVIEW_KEY, action: areaKey \}\); \}/, "an inline edit lets F6 go to the editor");
});
