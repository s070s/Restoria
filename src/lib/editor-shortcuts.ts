import type { EditorShortcut } from "@/app/admin/preview/protocol";
import { shortcutLetter, undoRedoAction, type ShortcutKeyEvent } from "@/lib/undo-shortcut";

/**
 * The editor's keyboard shortcuts (plan 34, DESIGN §4.2): which command a key press means, and whether it may
 * act where the focus is. The same pure function runs in the editor window and inside the preview frame
 * (which forwards a match to the parent as `PREVIEW_KEY`, so Ctrl+S there never opens the browser's «Save
 * page as…»).
 *
 * Letters are recognised on a Greek layout too (Ctrl+S types «σ» there): `shortcutLetter` from
 * `undo-shortcut.ts` reads the Latin letter a key stands for, by `key` on Latin layouts and by the physical
 * `code` otherwise; undo/redo are `undoRedoAction` itself, unchanged. A press with Alt is never a shortcut —
 * on Windows AltGr arrives as Ctrl+Alt, and AltGr+letter types a character.
 *
 * Two kinds of command:
 * - **Global** — save, undo, redo, «Αναζήτηση…» (Ctrl+K, task 36-3) and the shortcuts list — work anywhere, text fields included, exactly as
 *   undo/redo always have — except in a dialog. A modal dialog's keys are its own: Ctrl+Z in the rename or the
 *   insert picker's search box undoes that typing (the browser's own undo), never the site behind the dialog,
 *   and Ctrl+/ opens nothing over it. Only Ctrl+S acts there (it saves, changes nothing on screen, and keeps
 *   the browser's «Save page as…» shut). One exception, the settings sheet (`SHEET_ATTRIBUTE`, `modalContext`): its
 *   changes are the document's and its notice offers «Αναίρεση», so Ctrl+Z / Ctrl+Y act there too while the focus is
 *   not in a text field. A written deviation from DESIGN §4.2's «anywhere», which predates the
 *   in-page dialogs with text inputs (plan 34 review round 3). Only a *modal* dialog counts (`DIALOG_SELECTOR`):
 *   a panel of the page that merely has `role="dialog"` — the image picker that opens inside a field — hides
 *   nothing, and undo, redo and the shortcuts list work in it like anywhere else in the sidebar.
 * - **Structural** — duplicate, move up/down, hide/show, delete and deselect — act only while the focus is in
 *   the section outline, in the preview, or nowhere in particular (`body`). Never in a text field, a menu, a
 *   dialog or another tab's panel: there Ctrl+Shift+↑ keeps selecting text, Esc does not close the section a
 *   field belongs to, and Delete on a media thumbnail does not delete a section the operator cannot see.
 * The caller prevents the browser default only for a command it actually carries out (Ctrl+D with no section
 * selected still bookmarks the page).
 */

/** A key press as the shortcuts read it: `undo-shortcut.ts`'s event plus Alt. */
export interface EditorKeyEvent extends ShortcutKeyEvent {
  altKey?: boolean;
}

/** Where the focus is, as far as the shortcuts care (see `shortcutContext`). */
export type ShortcutContext = "field" | "menu" | "dialog" | "sheet" | "outline" | "preview" | "body" | "panel" | "other";

/** In help order. */
export const EDITOR_SHORTCUTS: readonly EditorShortcut[] = [
  "save",
  "undo",
  "redo",
  "duplicate",
  "move-up",
  "move-down",
  "toggle-hidden",
  "delete",
  "deselect",
  "finder",
  "shortcuts",
  "next-area",
  "previous-area",
];

/** The Greek name of each command, for the «Συντομεύσεις πληκτρολογίου» list (DESIGN §4.7 wording). */
export const SHORTCUT_NAMES: Readonly<Record<EditorShortcut, string>> = {
  save: "Αποθήκευση",
  undo: "Αναίρεση",
  redo: "Επανάληψη",
  duplicate: "Διπλότυπο ενότητας",
  "move-up": "Μετακίνηση πάνω",
  "move-down": "Μετακίνηση κάτω",
  "toggle-hidden": "Απόκρυψη / Εμφάνιση",
  delete: "Διαγραφή ενότητας",
  deselect: "Ακύρωση επιλογής",
  finder: "Αναζήτηση",
  shortcuts: "Συντομεύσεις πληκτρολογίου",
  "next-area": "Επόμενη περιοχή",
  "previous-area": "Προηγούμενη περιοχή",
};

const GLOBAL_SHORTCUTS: ReadonlySet<EditorShortcut> = new Set(["save", "undo", "redo", "finder", "shortcuts", "next-area", "previous-area"]);
/** The global commands that also act while the focus is in a dialog (see the module comment). */
const DIALOG_SHORTCUTS: ReadonlySet<EditorShortcut> = new Set(["save"]);
/** What also acts in a sheet that edits the site's document (`SHEET_SELECTOR`) while the focus is not in a text field. */
const SHEET_SHORTCUTS: ReadonlySet<EditorShortcut> = new Set(["save", "undo", "redo"]);
const STRUCTURAL_CONTEXTS: ReadonlySet<ShortcutContext> = new Set(["outline", "preview", "body"]);

/** Whether a command works anywhere but a dialog (true) or only in the outline, the preview or on `body` (false). */
export function isGlobalShortcut(action: EditorShortcut): boolean {
  return GLOBAL_SHORTCUTS.has(action);
}

/**
 * The command a key press means, wherever the focus is; `null` for any other press. `mac` (from
 * `isApplePlatform`) adds ⌘⌫ for «Διαγραφή ενότητας», because a MacBook has no Delete key: its «delete» key
 * sends Backspace, and ⌘⌫ is the Finder's own «Move to Trash». Plain Backspace is never a shortcut on any
 * platform — it is the key people press to erase a character, even when the caret has just left a field.
 */
export function shortcutAction(e: EditorKeyEvent, mac = false): EditorShortcut | null {
  if (e.altKey) return null;
  // F6 / Shift+F6: the next / previous area (bar, preview, settings), as in a desktop app. Ctrl+F6 stays the browser's.
  if (e.key === "F6" && !e.ctrlKey && !e.metaKey) return e.shiftKey ? "previous-area" : "next-area";
  if (mac && e.metaKey && !e.ctrlKey && !e.shiftKey && e.key === "Backspace") return "delete";
  if (e.ctrlKey || e.metaKey) {
    const undoRedo = undoRedoAction(e);
    if (undoRedo) return undoRedo;
    if (e.key === "/" || (e.code === "Slash" && !e.shiftKey)) return "shortcuts";
    if (e.shiftKey && (e.key === "ArrowUp" || e.code === "ArrowUp")) return "move-up";
    if (e.shiftKey && (e.key === "ArrowDown" || e.code === "ArrowDown")) return "move-down";
    const letter = shortcutLetter(e);
    if (!e.shiftKey && letter === "s") return "save";
    if (!e.shiftKey && letter === "d") return "duplicate";
    if (!e.shiftKey && letter === "k") return "finder";
    if (e.shiftKey && letter === "h") return "toggle-hidden";
    return null;
  }
  if (e.shiftKey) return null;
  if (e.key === "Delete") return "delete";
  if (e.key === "Escape") return "deselect";
  return null;
}

/**
 * The command a key press means where the focus is (`context`), or `null` when it must not act there. Pass
 * `mac` as for `shortcutAction` (the editor window and the preview frame both read `isApplePlatform`).
 */
export function editorShortcut(e: EditorKeyEvent, context: ShortcutContext, mac = false): EditorShortcut | null {
  const action = shortcutAction(e, mac);
  if (action === null) return null;
  if (context === "dialog") return DIALOG_SHORTCUTS.has(action) ? action : null;
  if (context === "sheet") return SHEET_SHORTCUTS.has(action) ? action : null;
  return isGlobalShortcut(action) || STRUCTURAL_CONTEXTS.has(context) ? action : null;
}

/**
 * The command to run once the frame has broken (`FrameErrorBoundary`, REGRESSION2-05): the window's keys outlive the
 * panels, but Ctrl+Z, Ctrl+Y and the rest would change a document the operator can no longer see, and the autosave
 * would write it. Only «Αποθήκευση» still runs, which changes nothing on screen.
 */
export function shortcutWhenFrameBroken(action: EditorShortcut | null, frameBroken: boolean): EditorShortcut | null {
  return frameBroken && action !== "save" ? null : action;
}

/**
 * Whether a shortcut pressed in the preview frame waits for the editor's answer to an inline edit sent just before
 * it. The edit reaches the editor's saved document a moment after its message (the editor renders it, then tells the
 * saver), and a «Αποθήκευση» that arrives in between finds nothing unsaved: it would save nothing, and the edit
 * would be left to the autosave 2 s later, which keeps no history version. So it waits, as the Ctrl+S that ends
 * the edit does (`pending.save` in `PreviewApp`), and goes out with the answer.
 */
export function shortcutWaitsForInlineCommit(action: EditorShortcut, pendingCommits: number): boolean {
  return action === "save" && pendingCommits > 0;
}

/**
 * The command a key press on the editor window runs: the focus and the top modal decide where it may act
 * (`modalContext`, `editorShortcut`), a broken frame keeps only «Αποθήκευση» (`shortcutWhenFrameBroken`).
 */
export function windowShortcut(
  event: EditorKeyEvent,
  focus: { active: FocusTarget | null | undefined; topModal: ModalTarget | null },
  mac: boolean,
  frameBroken: boolean,
): EditorShortcut | null {
  return shortcutWhenFrameBroken(editorShortcut(event, modalContext(focus.active, focus.topModal), mac), frameBroken);
}

/** The attribute a modal sheet carries when it edits the site's document: undo and redo act in it (`modalContext`). */
export const SHEET_ATTRIBUTE = "data-undo-sheet";
export const SHEET_SELECTOR = `[${SHEET_ATTRIBUTE}]`;

/** The part of a modal `<dialog>` `modalContext` reads. */
interface ModalTarget {
  matches(selectors: string): boolean;
}

/**
 * The context while a modal dialog is open: `topModal` is the last open one in page order (the one on top). Its keys
 * are its own (`"dialog"`), except in the settings sheet: its changes (a removed colour, form or block) are the
 * document's, and its notice offers «Αναίρεση», so Ctrl+Z and Ctrl+Y act there too (`"sheet"`) — unless the focus
 * is in a text field, where they undo the typing, as in any dialog. A rich text field (editable text) is the
 * exception to that: it cancels the browser's own undo (`rich-text-field.tsx`) because only the editor undoes its
 * text, so there the editor's undo and redo must act (`"sheet"`). `null` = no modal open: `shortcutContext`.
 */
export function modalContext(active: FocusTarget | null | undefined, topModal: ModalTarget | null): ShortcutContext {
  if (!topModal) return shortcutContext(active);
  if (!topModal.matches(SHEET_SELECTOR)) return "dialog";
  if (active?.isContentEditable === true) return "sheet";
  return takesTyping(active) ? "dialog" : "sheet";
}

/** Input types that take no typed text: a switch or a button focused in a sheet leaves undo to the editor. */
const NON_TEXT_INPUT_TYPES: ReadonlySet<string> = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"]);

/** Whether the focused element takes typed text (the browser's own undo then belongs to it). */
function takesTyping(active: FocusTarget | null | undefined): boolean {
  if (!active) return false;
  if (active.isContentEditable === true) return true;
  const tag = active.tagName.toUpperCase();
  if (tag === "INPUT") return !NON_TEXT_INPUT_TYPES.has((active.type ?? "text").toLowerCase());
  return FIELD_TAGS.has(tag);
}

/** The selectors `shortcutContext` asks `closest()` about (exported for the tests and the markup). */
export const MENU_SELECTOR = '[role="menu"], [role="menubar"]';
/** A modal dialog: the native `<dialog>` (every editor dialog is opened with `showModal()`), an alert dialog, or
 *  anything marked `aria-modal`. Not a non-modal `role="dialog"` panel inside the page. */
export const DIALOG_SELECTOR = 'dialog, [role="alertdialog"], [aria-modal="true"]';
/** The attribute the section outline's container carries. */
export const OUTLINE_ATTRIBUTE = "data-editor-outline";
export const OUTLINE_SELECTOR = `[${OUTLINE_ATTRIBUTE}]`;
export const TABPANEL_SELECTOR = '[role="tabpanel"]';

/** The part of a DOM element `shortcutContext` reads (`document.activeElement` qualifies). */
export interface FocusTarget {
  tagName: string;
  isContentEditable?: boolean;
  /** An `<input>`'s type (`HTMLInputElement.type`). */
  type?: string;
  closest(selectors: string): unknown;
}

const FIELD_TAGS: ReadonlySet<string> = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/**
 * Where the focus is, from `document.activeElement` (`null` = nothing focused). In the editor window
 * (`where = "shell"`) the preview's `<iframe>` counts as the preview; inside the preview frame (`"frame"`)
 * everything that is not a field, a menu or a dialog does — an inline text edit is a field, so Delete and Esc
 * go to the text there. Anything inside a modal dialog, its text fields included, is the dialog.
 */
export function shortcutContext(active: FocusTarget | null | undefined, where: "shell" | "frame" = "shell"): ShortcutContext {
  if (!active) return where === "frame" ? "preview" : "body";
  const tag = active.tagName.toUpperCase();
  if (active.closest(DIALOG_SELECTOR)) return "dialog";
  if (FIELD_TAGS.has(tag) || active.isContentEditable === true) return "field";
  if (active.closest(MENU_SELECTOR)) return "menu";
  if (where === "frame") return "preview";
  if (tag === "IFRAME") return "preview";
  if (active.closest(OUTLINE_SELECTOR)) return "outline";
  if (tag === "BODY" || tag === "HTML") return "body";
  if (active.closest(TABPANEL_SELECTOR)) return "panel";
  return "other";
}

/** Whether the platform names the Command key (macOS, iOS, iPadOS): pass `navigator.platform` or the user agent. */
export function isApplePlatform(platform: string): boolean {
  return /Mac|iPhone|iPad|iPod/i.test(platform);
}

const ARIA_KEYS: Readonly<Record<EditorShortcut, (mod: string) => string>> = {
  save: (mod) => `${mod}+S`,
  undo: (mod) => `${mod}+Z`,
  redo: (mod) => `${mod}+Shift+Z ${mod}+Y`,
  duplicate: (mod) => `${mod}+D`,
  "move-up": (mod) => `${mod}+Shift+ArrowUp`,
  "move-down": (mod) => `${mod}+Shift+ArrowDown`,
  "toggle-hidden": (mod) => `${mod}+Shift+H`,
  // A Mac's ⌘⌫ first (the key it has), then the Delete key of an external keyboard.
  delete: (mod) => (mod === "Meta" ? "Meta+Backspace Delete" : "Delete"),
  deselect: () => "Escape",
  finder: (mod) => `${mod}+K`,
  shortcuts: (mod) => `${mod}+/`,
  "next-area": () => "F6",
  "previous-area": () => "Shift+F6",
};

/** The `aria-keyshortcuts` value of a command, in ARIA key names (`Control+S`; `Meta+S` on Apple platforms). */
export function ariaKeyShortcuts(action: EditorShortcut, mac: boolean): string {
  return ARIA_KEYS[action](mac ? "Meta" : "Control");
}

const PC_LABELS: Readonly<Record<EditorShortcut, string>> = {
  save: "Ctrl+S",
  undo: "Ctrl+Z",
  redo: "Ctrl+Shift+Z, Ctrl+Y",
  duplicate: "Ctrl+D",
  "move-up": "Ctrl+Shift+↑",
  "move-down": "Ctrl+Shift+↓",
  "toggle-hidden": "Ctrl+Shift+H",
  delete: "Delete",
  deselect: "Esc",
  finder: "Ctrl+K",
  shortcuts: "Ctrl+/",
  "next-area": "F6",
  "previous-area": "Shift+F6",
};

const MAC_LABELS: Readonly<Record<EditorShortcut, string>> = {
  save: "⌘S",
  undo: "⌘Z",
  redo: "⇧⌘Z",
  duplicate: "⌘D",
  "move-up": "⇧⌘↑",
  "move-down": "⇧⌘↓",
  "toggle-hidden": "⇧⌘H",
  delete: "⌘⌫",
  deselect: "Esc",
  finder: "⌘K",
  shortcuts: "⌘/",
  "next-area": "F6",
  "previous-area": "⇧F6",
};

/** The shortcut as the menus and the shortcuts list print it: «Ctrl+S», or «⌘S» on Apple platforms. */
export function shortcutLabel(action: EditorShortcut, mac: boolean): string {
  return (mac ? MAC_LABELS : PC_LABELS)[action];
}

/** A Mac label writes its modifier keys as glyphs with nothing between them («⇧⌘↓»), so they are peeled off one by one. */
const MAC_MODIFIER_GLYPHS = "⌘⇧⌥⌃";

/** «⇧⌘↓» → ["⇧", "⌘", "↓"]; «⌘⌫» → ["⌘", "⌫"]; «Esc» → ["Esc"]. */
function splitMacKeys(text: string): string[] {
  const keys: string[] = [];
  let rest = text;
  while (rest.length > 0 && MAC_MODIFIER_GLYPHS.includes(rest[0])) {
    keys.push(rest[0]);
    rest = rest.slice(1);
  }
  if (rest.length > 0) keys.push(rest);
  return keys;
}

/**
 * A shortcut label split into its alternatives, each a list of single keys, for drawing key caps:
 * «Ctrl+Shift+Z, Ctrl+Y» → [["Ctrl", "Shift", "Z"], ["Ctrl", "Y"]]; «Ctrl K» → [["Ctrl", "K"]]; «⇧⌘↓» → [["⇧", "⌘", "↓"]].
 */
export function shortcutKeys(label: string): string[][] {
  const alternatives = label
    .split(",")
    .map((alternative) => alternative.trim())
    .filter(Boolean);
  return alternatives.map((alternative) => {
    if (alternative.includes("+")) return alternative.split("+").map((key) => key.trim());
    if (/\s/.test(alternative)) return alternative.split(/\s+/);
    return splitMacKeys(alternative);
  });
}

/** The three areas F6 cycles (UXF2-B7-D): the bars at the top, the preview, the settings panel or sheet. */
export type EditorArea = "bar" | "preview" | "settings";
const AREA_ORDER: readonly EditorArea[] = ["bar", "preview", "settings"];
export const BAR_AREA_SELECTOR = ".editor-top";
export const SETTINGS_AREA_SELECTOR = '[data-editor-panel="inspector"]';
/** The preview's region (`EDITOR_CONTENT_ID`, where «Μετάβαση στο περιεχόμενο» puts the focus) and its frame. */
export const PREVIEW_AREA_SELECTOR = ".editor-preview";
/** How many areas F6 may try before it gives up (one that cannot take the focus is passed over). */
export const EDITOR_AREA_COUNT = 3;

/** F6 / Shift+F6, or `null`: the area keys, which also leave a text being edited in the preview (they type nothing). */
export function areaShortcut(e: EditorKeyEvent, mac = false): "next-area" | "previous-area" | null {
  const action = shortcutAction(e, mac);
  return action === "next-area" || action === "previous-area" ? action : null;
}

/** The area after (`step` 1) or before (`step` -1) `current`; the settings are skipped while they are not open. */
export function nextEditorArea(current: EditorArea, step: 1 | -1, settingsOpen: boolean): EditorArea {
  const areas = settingsOpen ? AREA_ORDER : AREA_ORDER.filter((area) => area !== "settings");
  const at = areas.indexOf(current);
  // A current area that is not in the cycle (the settings just closed) counts as the bar.
  const from = at < 0 ? 0 : at;
  return areas[(from + step + areas.length) % areas.length];
}

/** The area the focus is in; `null` or nowhere in particular (`body`) counts as the bar, so the first F6 reaches the preview. */
export function areaOfFocus(active: FocusTarget | null | undefined): EditorArea {
  if (!active) return "bar";
  // The settings first: a frame inside them (a map's preview) is theirs, not the preview's.
  if (active.closest(SETTINGS_AREA_SELECTOR)) return "settings";
  if (active.tagName.toUpperCase() === "IFRAME" || active.closest(PREVIEW_AREA_SELECTOR)) return "preview";
  return "bar";
}
