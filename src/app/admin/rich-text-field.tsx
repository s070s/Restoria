"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type ComponentProps, type CSSProperties, type KeyboardEvent } from "react";
import { linkFromTyped, parseRichText, serializeRichText } from "@/lib/rich-text";
import { blocksFromDom, richHtml, richInlineHtml } from "@/lib/rich-text-dom";
import { ui } from "@/lib/ui-text";
import { shortcutLetter } from "@/lib/undo-shortcut";
import { settleTyping } from "./undo-stack";
import { fieldSizeClass } from "./field-size";

/*
 * The rich text field of the long texts (plan 42 phase 1): what you see is what the site shows — bold, italic,
 * links, bullet and numbered lists and one sub-heading level — and what it stores is the plain string with the
 * small Markdown subset of `rich-text.ts`. No dependency: an editable `<div>` and the browser's own editing
 * commands. The field reads its markup back after every change (`blocksFromDom`), which keeps only that subset,
 * so a paste or a browser quirk can never store anything else.
 *
 * Undo is the editor's own: Ctrl+Z reaches the editor's history (the field is a typing source, `undo-stack.ts`,
 * so one burst of typing is one step, and each toolbar action is a step of its own: `settleTyping`), and the field
 * redraws itself from the restored text.
 */

type Command = "bold" | "italic" | "link" | "bullets" | "numbered" | "subheading" | "note";

type ActiveFormats = Readonly<Record<Command, boolean>>;

const NO_FORMATS: ActiveFormats = { bold: false, italic: false, link: false, bullets: false, numbered: false, subheading: false, note: false };

interface ToolbarButton {
  command: Command;
  label: string;
  /** The keyboard shortcut, in ARIA key names, when the command has one. */
  keys?: string;
  /** How the button's own word looks, so the toolbar reads like the text it makes. */
  look?: CSSProperties;
}

const TOOLBAR: readonly ToolbarButton[] = [
  { command: "bold", label: "Έντονα", keys: "Control+B", look: { fontWeight: 700 } },
  { command: "italic", label: "Πλάγια", keys: "Control+I", look: { fontStyle: "italic" } },
  { command: "link", label: "Σύνδεσμος", keys: "Control+K", look: { textDecoration: "underline" } },
  { command: "bullets", label: "Λίστα" },
  { command: "numbered", label: "Αρίθμηση" },
  { command: "subheading", label: "Υπότιτλος" },
  { command: "note", label: "Πληροφορία" },
];

/** Ctrl/⌘ + letter in the field (on a Greek layout too, `shortcutLetter`). Ctrl+K here is a link, not «Αναζήτηση». */
const SHORTCUTS: Readonly<Record<string, Command>> = { b: "bold", i: "italic", k: "link" };

/** The browser's editing command of each simple button (a link and a sub-heading need more than one). */
const EDIT_COMMANDS: Readonly<Record<"bold" | "italic" | "bullets" | "numbered", string>> = {
  bold: "bold",
  italic: "italic",
  bullets: "insertUnorderedList",
  numbered: "insertOrderedList",
};

/** Tags (`<b>`, `<p>`, not inline styles) and a new paragraph on Enter: markup `blocksFromDom` reads best. */
function prepareEditing(): void {
  document.execCommand("styleWithCSS", false, "false");
  document.execCommand("defaultParagraphSeparator", false, "p");
}

/** The element the caret is in, when it is inside `editable`. */
function caretElement(editable: HTMLElement): Element | null {
  const anchor = document.getSelection()?.anchorNode ?? null;
  const element = anchor instanceof Element ? anchor : (anchor?.parentElement ?? null);
  return element && editable.contains(element) ? element : null;
}

/** The nearest `selector` around the caret, never `editable` itself or anything outside it. */
function aroundCaret(editable: HTMLElement, selector: string): Element | null {
  const found = caretElement(editable)?.closest(selector) ?? null;
  return found && found !== editable && editable.contains(found) ? found : null;
}

function currentFormats(editable: HTMLElement): ActiveFormats {
  return {
    bold: document.queryCommandState("bold"),
    italic: document.queryCommandState("italic"),
    link: aroundCaret(editable, "a") !== null,
    bullets: aroundCaret(editable, "ul") !== null,
    numbered: aroundCaret(editable, "ol") !== null,
    subheading: aroundCaret(editable, "h1, h2, h3, h4, h5, h6") !== null,
    note: aroundCaret(editable, "blockquote") !== null,
  };
}

function sameFormats(left: ActiveFormats, right: ActiveFormats): boolean {
  return TOOLBAR.every(({ command }) => left[command] === right[command]);
}

function placeCaretAtEnd(editable: HTMLElement): void {
  const range = document.createRange();
  range.selectNodeContents(editable);
  range.collapse(false);
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** How many characters of text come before a collapsed caret inside `editable`, or null (no caret / a selection). */
function caretTextOffset(editable: HTMLElement): number | null {
  const selection = document.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return null;
  const caret = selection.getRangeAt(0);
  if (!editable.contains(caret.startContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(editable);
  before.setEnd(caret.startContainer, caret.startOffset);
  return before.toString().length;
}

/** Puts the caret after `offset` characters of the text (the end when the text is shorter). */
function placeCaretAtTextOffset(editable: HTMLElement, offset: number): void {
  const walker = document.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
  let remaining = offset;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (remaining > length) {
      remaining -= length;
      continue;
    }
    const range = document.createRange();
    range.setStart(node, remaining);
    range.collapse(true);
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return;
  }
  placeCaretAtEnd(editable);
}

interface RichTextInputProps {
  /** The editable area's id (the field's description and problem lines point at it). */
  id: string;
  /** The stored text (the Markdown subset). */
  value: string;
  onChange: (next: string) => void;
  /** The id of the visible label, or… */
  labelledBy?: string;
  /** …the accessible name when there is no visible label (a list row). */
  ariaLabel?: string;
  /** The language of the text (`el` / `en`), for a screen reader's voice. */
  lang?: string;
  describedBy?: string;
  invalid?: boolean;
}

/** A long text's rich text field: the toolbar, the editable text and, while a link is being set, its address line. */
export function RichTextInput({ id, value, onChange, labelledBy, ariaLabel, lang, describedBy, invalid = false }: RichTextInputProps) {
  const editableRef = useRef<HTMLDivElement>(null);
  /** The stored text the editable area shows now: a `value` that differs came from outside (undo, ΕΛ/EN). */
  const shownRef = useRef<string | null>(null);
  /** Where the caret was in the text, for a button pressed from the keyboard (the focus has left the text). */
  const rangeRef = useRef<Range | null>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const [formats, setFormats] = useState<ActiveFormats>(NO_FORMATS);
  /** The address being typed for a link; null while the link line is closed. */
  const [linkDraft, setLinkDraft] = useState<string | null>(null);
  const [linkRefused, setLinkRefused] = useState(false);
  const linkInputId = useId();
  const linkHintId = useId();
  const linkOpen = linkDraft !== null;

  // Draw the text whenever it changes from outside; the field's own edits come back equal and are left alone.
  useLayoutEffect(() => {
    const editable = editableRef.current;
    if (!editable || value === shownRef.current) return;
    const hadFocus = document.activeElement === editable;
    editable.innerHTML = richHtml(parseRichText(value));
    shownRef.current = value;
    if (hadFocus) placeCaretAtEnd(editable);
  }, [value]);

  // The caret's place and the toolbar's pressed buttons follow the selection inside the text.
  useEffect(() => {
    function onSelectionChange() {
      const editable = editableRef.current;
      const selection = document.getSelection();
      if (!editable || !selection || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      if (!editable.contains(range.commonAncestorContainer)) return;
      rangeRef.current = range.cloneRange();
      const next = currentFormats(editable);
      setFormats((previous) => (sameFormats(previous, next) ? previous : next));
    }
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, []);

  // The browser's own undo (its context menu) would fight the editor's history: only the editor undoes.
  useEffect(() => {
    const editable = editableRef.current;
    if (!editable) return;
    function onBeforeInput(event: InputEvent) {
      if (event.inputType === "historyUndo" || event.inputType === "historyRedo") event.preventDefault();
    }
    editable.addEventListener("beforeinput", onBeforeInput);
    return () => editable.removeEventListener("beforeinput", onBeforeInput);
  }, []);

  useEffect(() => {
    if (linkOpen) linkInputRef.current?.focus();
  }, [linkOpen]);

  /** Reads the text back and stores it when it changed. */
  function emit() {
    const editable = editableRef.current;
    if (!editable) return;
    const next = serializeRichText(blocksFromDom(editable));
    shownRef.current = next;
    if (next !== value) onChange(next);
  }

  /** The keyboard back in the text, with the caret where it was. */
  function restoreSelection() {
    const editable = editableRef.current;
    if (!editable) return;
    editable.focus();
    const range = rangeRef.current;
    const selection = document.getSelection();
    if (!range || !selection || !editable.contains(range.commonAncestorContainer)) return;
    selection.removeAllRanges();
    selection.addRange(range);
  }

  /** A caret inside a link (nothing selected) means that whole link. */
  function selectLinkAroundCaret(editable: HTMLElement) {
    const selection = document.getSelection();
    const anchor = aroundCaret(editable, "a");
    if (!selection || !selection.isCollapsed || !anchor) return;
    const range = document.createRange();
    range.selectNodeContents(anchor);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function runCommand(command: Command) {
    const editable = editableRef.current;
    if (!editable) return;
    if (command === "link") {
      setLinkDraft(aroundCaret(editable, "a")?.getAttribute("href") ?? "");
      setLinkRefused(false);
      return;
    }
    restoreSelection();
    prepareEditing();
    emitAsOwnStep(() => {
      if (command === "subheading") document.execCommand("formatBlock", false, formats.subheading ? "p" : "h3");
      else if (command === "note") document.execCommand("formatBlock", false, formats.note ? "p" : "blockquote");
      else document.execCommand(EDIT_COMMANDS[command]);
    });
    setFormats(currentFormats(editable));
  }

  /** A toolbar action is one undo step: the typing before it and after it are steps of their own. */
  function emitAsOwnStep(change: () => void) {
    const editable = editableRef.current;
    if (!editable) return;
    settleTyping(editable);
    // The field rewrites its markup after a change, which drops the caret to the start; put it back where it was.
    const caret = caretTextOffset(editable);
    change();
    emit();
    settleTyping(editable);
    if (caret === null) return;
    // Now, so typing right away lands in place, and again after the next paint, after the field's (and React's) redraw.
    placeCaretAtTextOffset(editable, caret);
    requestAnimationFrame(() => placeCaretAtTextOffset(editable, caret));
  }

  function closeLink() {
    setLinkDraft(null);
    setLinkRefused(false);
    restoreSelection();
  }

  function applyLink() {
    const editable = editableRef.current;
    const typed = (linkDraft ?? "").trim();
    if (!editable) return;
    const href = typed === "" ? null : linkFromTyped(typed);
    if (href === undefined) {
      setLinkRefused(true);
      return;
    }
    setLinkDraft(null);
    setLinkRefused(false);
    restoreSelection();
    prepareEditing();
    selectLinkAroundCaret(editable);
    const selection = document.getSelection();
    emitAsOwnStep(() => {
      if (href === null) {
        // An emptied address takes the link away and keeps its words.
        document.execCommand("unlink");
      } else if (selection?.isCollapsed) {
        // Nothing chosen: the address itself becomes the link's words.
        document.execCommand("insertHTML", false, richInlineHtml([{ kind: "link", href, children: [{ kind: "text", text: typed }] }]));
      } else {
        document.execCommand("createLink", false, href);
      }
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    const command = SHORTCUTS[shortcutLetter(event)];
    if (!command) return;
    // Handled here, so the editor's own Ctrl+K («Αναζήτηση») and the browser's defaults stay out of it.
    event.preventDefault();
    runCommand(command);
  }

  /** A paste keeps only what the site can show: formatted words from a page, plain text as typed. */
  function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const html = event.clipboardData.getData("text/html");
    const plain = event.clipboardData.getData("text/plain");
    prepareEditing();
    const blocks = html ? blocksFromDom(new DOMParser().parseFromString(html, "text/html").body) : [];
    const first = blocks[0];
    if (blocks.length === 0) document.execCommand("insertText", false, plain);
    else if (blocks.length === 1 && first.kind === "paragraph") document.execCommand("insertHTML", false, richInlineHtml(first.inlines));
    else document.execCommand("insertHTML", false, richHtml(blocks));
    emit();
  }

  function onLinkKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      applyLink();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeLink();
    }
  }

  return (
    <div className="rich-field">
      <RichTextInputToolbar id={id} formats={formats} linkOpen={linkOpen} onRunCommand={runCommand} />
      <RichTextInputEditable
        id={id}
        editableRef={editableRef}
        lang={lang}
        labelledBy={labelledBy}
        ariaLabel={ariaLabel}
        describedBy={describedBy}
        invalid={invalid}
        onInput={emit}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onFocus={prepareEditing}
      />
      <RichTextInputLinkRow
        linkOpen={linkOpen}
        linkInputId={linkInputId}
        linkHintId={linkHintId}
        linkInputRef={linkInputRef}
        linkDraft={linkDraft ?? ""}
        linkRefused={linkRefused}
        onDraftChange={setLinkDraft}
        onKeyDown={onLinkKeyDown}
        onApply={applyLink}
        onClose={closeLink}
      />
    </div>
  );
}

/** The row of formatting buttons above the text. */
function RichTextInputToolbar({
  id,
  formats,
  linkOpen,
  onRunCommand,
}: {
  id: RichTextInputProps["id"];
  formats: ActiveFormats;
  linkOpen: boolean;
  onRunCommand: (command: Command) => unknown;
}) {
  return (
    <div className="rich-toolbar" role="toolbar" aria-label={ui("Μορφοποίηση")} aria-controls={id}>
      {TOOLBAR.map((button) => (
        <button
          key={button.command}
          type="button"
          className="button-ghost"
          style={button.look}
          aria-pressed={button.command === "link" ? undefined : formats[button.command]}
          aria-expanded={button.command === "link" ? linkOpen : undefined}
          aria-keyshortcuts={button.keys}
          title={button.keys?.replace("Control", "Ctrl")}
          // The text keeps its selection: a mouse press on the button does not take the focus.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onRunCommand(button.command)}
        >
          {ui(button.label)}
        </button>
      ))}
    </div>
  );
}

/** The editable text itself. */
function RichTextInputEditable({
  id,
  editableRef,
  lang,
  labelledBy,
  ariaLabel,
  describedBy,
  invalid,
  onInput,
  onKeyDown,
  onPaste,
  onFocus,
}: {
  id: RichTextInputProps["id"];
  editableRef: ComponentProps<"div">["ref"];
  lang: RichTextInputProps["lang"];
  labelledBy: RichTextInputProps["labelledBy"];
  ariaLabel: RichTextInputProps["ariaLabel"];
  describedBy: RichTextInputProps["describedBy"];
  invalid: RichTextInputProps["invalid"];
  onInput: ComponentProps<"div">["onInput"];
  onKeyDown: ComponentProps<"div">["onKeyDown"];
  onPaste: ComponentProps<"div">["onPaste"];
  onFocus: ComponentProps<"div">["onFocus"];
}) {
  return (
    <div
      ref={editableRef}
      id={id}
      className={`field-input rich-input ${fieldSizeClass("", "rich")}`}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      lang={lang}
      aria-multiline="true"
      aria-labelledby={labelledBy}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      tabIndex={0}
      onInput={onInput}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onFocus={onFocus}
    />
  );
}

/** The address line shown while a link is being set. */
function RichTextInputLinkRow({
  linkOpen,
  linkInputId,
  linkHintId,
  linkInputRef,
  linkDraft,
  linkRefused,
  onDraftChange,
  onKeyDown,
  onApply,
  onClose,
}: {
  linkOpen: boolean;
  linkInputId: string;
  linkHintId: string;
  linkInputRef: ComponentProps<"input">["ref"];
  linkDraft: string;
  linkRefused: boolean;
  onDraftChange: (draft: string) => unknown;
  onKeyDown: ComponentProps<"input">["onKeyDown"];
  onApply: () => unknown;
  onClose: () => unknown;
}) {
  return (
    <>
      {linkOpen ? (
        <div className="rich-link-row">
          <label className="field-label" htmlFor={linkInputId}>
            {ui("Διεύθυνση")}
          </label>
          <input
            ref={linkInputRef}
            id={linkInputId}
            className={`field-input ${fieldSizeClass("", "url")}`}
            value={linkDraft}
            inputMode="url"
            aria-describedby={linkHintId}
            aria-invalid={linkRefused || undefined}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type="button" className="button-ghost" onClick={onApply}>
            {ui("Εφαρμογή")}
          </button>
          <button type="button" className="button-ghost" onClick={onClose}>
            {ui("Άκυρο")}
          </button>
          <p id={linkHintId} role="status" className={linkRefused ? "save-status save-status-error" : "field-desc"}>
            {linkRefused
              ? ui("Αυτή η διεύθυνση δεν γίνεται σύνδεσμος. Γράψτε π.χ. www.example.gr, /contact, ένα email ή ένα τηλέφωνο.")
              : ui("Μια σελίδα του ιστότοπου (/contact), μια διεύθυνση (www.example.gr), ένα email ή ένα τηλέφωνο. Κενό: ο σύνδεσμος αφαιρείται.")}
          </p>
        </div>
      ) : null}
    </>
  );
}
