import type { Dispatch, RefObject, SetStateAction } from "react";
import { INLINE_EDIT_MIN_WIDTH } from "@/lib/layout-breakpoints";
import { inlineValue } from "@/lib/inline-fields";
import { inlineTextFits } from "@/lib/preview-messages";
import type { Content } from "@/lib/schema";
import type { Part } from "@/lib/parts/schema";
import type { InlineEdit, LiveState, PendingInlineCommits } from "./PreviewApp";
import { INLINE_ATTRIBUTE, INLINE_TOO_LONG_NOTICE, toParent } from "./preview-overlay";
import { PREVIEW_INLINE_COMMIT, PREVIEW_KEY, PREVIEW_PICK, type PreviewContentMessage } from "./protocol";

/** How long an inline edit waits for the editor's content echo before it restores the section anyway. */
const COMMIT_ECHO_MS = 1000;
/** How long the notice of an in-place edit too long to send stays. */
const LONG_NOTICE_MS = 10_000;

type RawEntry = Content["pages"][number]["sections"][number];

/** What the inline-edit functions read: the canvas's refs, its setters and the helpers of the preview. */
interface InlineEditingContext {
  live: RefObject<LiveState>;
  editing: RefObject<InlineEdit | null>;
  pending: RefObject<PendingInlineCommits>;
  setEpochs: Dispatch<SetStateAction<Readonly<Record<string, number>>>>;
  settle: (echo: boolean) => void;
  flashNotice: (text?: string, ms?: number) => void;
  bumped: (prev: Readonly<Record<string, number>>, keys: Iterable<string>) => Record<string, number>;
  placeCaret: (element: HTMLElement, x: number, y: number) => void;
  activeSlug: (message: PreviewContentMessage) => string | null;
  builderRoot: (content: Content, entry: RawEntry | undefined) => Part | null;
}

function keyOf(context: InlineEditingContext, index: number): string {
  return context.live.current.message?.editor.keys[index] ?? `r${index}`;
}

/** Whether a text of section `index` may be edited in place now (the site, the browser and the width allow). */
function inlineAllowed(context: InlineEditingContext, index: number): boolean {
  const key = keyOf(context, index);
  return (
    document.documentElement.hasAttribute(INLINE_ATTRIBUTE) &&
    window.innerWidth >= INLINE_EDIT_MIN_WIDTH &&
    // A section about to remount would take a new edit's text with it.
    !context.pending.current.commits.some((commit) => commit.remount && commit.key === key)
  );
}

/** A text edits in place on the first click, selected section or not (UXF-15); the selection follows the click. */
function canEditInline(context: InlineEditingContext, index: number, element: Element): element is HTMLElement {
  return (
    element instanceof HTMLElement &&
    element.getAttribute("data-field-inline") !== "false" &&
    inlineAllowed(context, index)
  );
}

/** The stored tree of section `index` when it is a «Σύνθεση» the editor changes here (not a synced block). */
function partsRootAt(context: InlineEditingContext, index: number): Part | null {
  const message = context.live.current.message;
  const slug = message ? context.activeSlug(message) : null;
  const entry = message?.content.pages.find((page) => page.slug === slug)?.sections[index];
  return message && entry ? context.builderRoot(message.content, entry) : null;
}

function startInlineEdit(
  context: InlineEditingContext,
  onEditBlur: () => void,
  element: HTMLElement,
  index: number,
  field: string,
  x: number,
  y: number,
) {
  const locale = context.live.current.message?.locale ?? "el";
  context.editing.current = {
    element,
    index,
    field,
    key: keyOf(context, index),
    locale,
    original: element.textContent ?? "",
    node: element.firstChild,
  };
  element.contentEditable = "plaintext-only";
  element.spellcheck = true;
  element.setAttribute("data-editor-editing", "");
  element.addEventListener("blur", onEditBlur);
  element.focus({ preventScroll: true });
  context.placeCaret(element, x, y);
}

function endInlineEdit(context: InlineEditingContext, onEditBlur: () => void, commit: boolean, save: boolean) {
  const { editing, pending, setEpochs, settle, flashNotice, bumped } = context;
  const edit = editing.current;
  if (!edit) return;
  editing.current = null;
  const { element } = edit;
  element.removeEventListener("blur", onEditBlur);
  const value = inlineValue(element.textContent);
  element.removeAttribute("contenteditable");
  element.removeAttribute("spellcheck");
  element.removeAttribute("data-editor-editing");
  if (document.activeElement === element) element.blur();
  // Whether the text node React rendered is still the element's only child (typing inside it keeps it;
  // clearing the text and typing anew makes the browser create another one).
  const nodeKept = element.childNodes.length === 1 && element.firstChild === edit.node;
  const changed = commit && value !== inlineValue(edit.original);
  if (changed && !inlineTextFits(value)) {
    // Too long for one message: the old text comes back, the frame says why, and the field opens in the
    // settings, where a text of any length can be pasted (A-12).
    if (nodeKept && edit.node) edit.node.nodeValue = edit.original;
    else setEpochs((prev) => bumped(prev, [edit.key]));
    flashNotice(INLINE_TOO_LONG_NOTICE, LONG_NOTICE_MS);
    toParent({ source: PREVIEW_PICK, index: edit.index, field: edit.field });
    return;
  }
  if (changed) {
    toParent({ source: PREVIEW_INLINE_COMMIT, index: edit.index, field: edit.field, locale: edit.locale, value });
    pending.current.commits.push({ key: edit.key, node: edit.node, original: edit.original, remount: !nodeKept });
    pending.current.save ||= save;
    clearTimeout(pending.current.timer);
    pending.current.timer = setTimeout(() => settle(false), COMMIT_ECHO_MS);
    return;
  }
  // Nothing to commit (Esc, or the same text): put React's text back, or remount where the browser replaced it.
  if (nodeKept && edit.node) edit.node.nodeValue = edit.original;
  else setEpochs((prev) => bumped(prev, [edit.key]));
  if (save) toParent({ source: PREVIEW_KEY, action: "save" });
}

/**
 * The inline text editing of the canvas, bound to `context`: one blur listener shared by every edit, so a
 * started edit can remove exactly the listener it added.
 */
export function createInlineEditing(context: InlineEditingContext) {
  function onEditBlur() {
    endEdit(true, false);
  }
  function endEdit(commit: boolean, save: boolean) {
    endInlineEdit(context, onEditBlur, commit, save);
  }
  return {
    keyOf: (index: number) => keyOf(context, index),
    inlineAllowed: (index: number) => inlineAllowed(context, index),
    canEditInline: (index: number, element: Element): element is HTMLElement => canEditInline(context, index, element),
    partsRootAt: (index: number) => partsRootAt(context, index),
    onEditBlur,
    startInlineEdit: (element: HTMLElement, index: number, field: string, x: number, y: number) =>
      startInlineEdit(context, onEditBlur, element, index, field, x, y),
    endInlineEdit: endEdit,
  };
}
