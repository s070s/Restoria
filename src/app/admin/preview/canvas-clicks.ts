import type { RefObject } from "react";
import { openPopup, popupForLink } from "@/components/shared/popup-links";
import { areaShortcut, editorShortcut, shortcutAction, shortcutContext, shortcutWaitsForInlineCommit } from "@/lib/editor-shortcuts";
import { isCarouselControl, pickedItemIndex } from "@/lib/preview-items";
import { editorLinkAction, leavesClickToPage, type EditorLinkAction } from "@/lib/preview-links";
import { clickPick } from "@/lib/preview-post";
import { editableWords } from "@/lib/parts/builder-edits";
import { PART_TARGET_PREFIX } from "@/lib/parts/preview-targets";
import type { Part } from "@/lib/parts/schema";
import { CANVAS_ATTRIBUTE, clickEndsDrag, type CanvasKeyHandler } from "./freeform-canvas";
import { clickEndsPartDrag, partAt, wordsElement, type PartsKeyHandler } from "./parts-layer";
import type { InlineEdit, LiveState, PendingInlineCommits } from "./PreviewApp";
import { toParent } from "./preview-overlay";
import { PREVIEW_KEY, PREVIEW_PICK, type SectionAction } from "./protocol";

/** What the click handler reads: the canvas's refs and the helpers of the listeners hook. */
interface ClickContext {
  live: RefObject<LiveState>;
  editing: RefObject<InlineEdit | null>;
  flashNotice: (text?: string, ms?: number) => void;
  navigate: (place: { slug: string; hash?: string; service?: string }) => void;
  postAction: (index: number, action: SectionAction) => void;
  partsRootAt: (index: number) => Part | null;
  canEditInline: (index: number, element: Element) => element is HTMLElement;
  startInlineEdit: (element: HTMLElement, index: number, field: string, x: number, y: number) => void;
}

/** What the key handler reads: the canvas's refs and the helpers of the listeners hook. */
interface KeyContext {
  editing: RefObject<InlineEdit | null>;
  pending: RefObject<PendingInlineCommits>;
  canvasKeys: RefObject<CanvasKeyHandler | null>;
  partsKeys: RefObject<PartsKeyHandler | null>;
  mac: boolean;
  sitePopupOpen: () => boolean;
  endInlineEdit: (commit: boolean, save: boolean) => void;
}

/** A click outside every section (the site's chrome): its own controls work, links follow the rule. */
function clickInChrome(context: ClickContext, e: MouseEvent, link: EditorLinkAction | null) {
  if (!link || link.kind === "fragment") return;
  e.preventDefault();
  if (link.kind === "navigate") {
    context.navigate(link);
  } else {
    e.stopPropagation();
    context.flashNotice();
  }
}

/**
 * A click inside a section that is the editor's: a pop-up button opens its pop-up, a link goes on or is
 * refused, a «Σύνθεση» part, a text (edited in place) or the section itself is picked.
 */
function pickInSection(
  context: ClickContext,
  e: MouseEvent,
  target: Element,
  slot: Element,
  anchor: Element | null,
  link: EditorLinkAction | null,
) {
  const index = Number(slot.getAttribute("data-section-index"));
  // A pop-up button opens its pop-up here, so it can be tried (FREE-1). It selects nothing: a pick moves the
  // keyboard to the sidebar (on a phone it switches to «Ρυθμίσεις»), and the pop-up could not be used
  // (live test plan 41). Alt+click, or the outline, still selects the button — and so does the canvas's
  // «Στοιχείο» list (plan 42): the canvas leaves a plain press on such a button alone (`opensPopup`).
  const popup = anchor instanceof HTMLElement && !e.altKey ? popupForLink(anchor) : null;
  // The click that ends a drag of the button on the canvas only drops it there.
  const endsDrag = clickEndsDrag();
  if (popup && !endsDrag) {
    openPopup(popup, anchor as HTMLElement);
    return;
  }
  // The «Ελεύθερη σύνθεση» being arranged: its presses select and drag elements (FreeformCanvas); the section
  // stays selected and the keyboard stays here, for the arrow keys (plan 42).
  if (target.closest(`[${CANVAS_ATTRIBUTE}]`)) return;
  if (target.closest("[data-editor-action]")?.getAttribute("data-editor-action") === "edit-data") {
    context.postAction(index, "edit-data");
    return;
  }
  if (link?.kind === "navigate" && (e.ctrlKey || e.metaKey)) {
    context.navigate(link);
    return;
  }
  // A «Σύνθεση»: the click chooses the part under it (plan 42 phase 4). With the builder on, the keyboard stays
  // here for its keys; on the Doctor's `/admin` the part's fields take it, as a field's click does elsewhere.
  const partsRoot = context.partsRootAt(index);
  if (partsRoot) {
    const builder = context.live.current.message?.editor.builder === true;
    toParent({ source: PREVIEW_PICK, index, field: PART_TARGET_PREFIX + partAt(slot, target, partsRoot), ...(builder ? { keepPane: true as const } : {}) });
    return;
  }
  const fieldElement = target.closest("[data-field]");
  const field = fieldElement && slot.contains(fieldElement) ? fieldElement.getAttribute("data-field") : null;
  if (fieldElement && field && context.canEditInline(index, fieldElement)) {
    context.startInlineEdit(fieldElement, index, field, e.clientX, e.clientY);
    // The first click on an unselected section selects it as well, with its settings left closed so the
    // preview keeps its size under the pointer; the toolbar's «Ρυθμίσεις» opens them.
    if (context.live.current.selection?.index !== index) toParent({ source: PREVIEW_PICK, ...clickPick({ index, field, startsInlineEdit: true }) });
    return;
  }
  if (link?.kind === "block") context.flashNotice();
  const item = pickedItemIndex(slot, target);
  toParent({
    source: PREVIEW_PICK,
    index,
    ...(field ? { field } : {}),
    ...(item !== undefined ? { item } : {}),
  });
}

/** The canvas's click listener, bound to `context`: link clicks, section and part picking, notices. */
export function createClickHandler(context: ClickContext) {
  return function onClick(e: MouseEvent) {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const edit = context.editing.current;
    if (edit?.element.contains(target)) {
      // Inside the text being edited: the caret moves, the link or button around it does nothing.
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    // The click that ends a part's drag in a «Σύνθεση» only drops it (plan 42 phase 4).
    if (clickEndsPartDrag()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const slot = target.closest("[data-section-index]");
    const anchor = target.closest("a[href]");
    const link = anchor instanceof HTMLAnchorElement ? editorLinkAction(anchor, window.location.href) : null;
    if (!slot) {
      clickInChrome(context, e, link);
      return;
    }
    // A carousel's own controls keep working, so its slides can be looked through here; the click selects the
    // section as well (live test 2026-10-04: arrows and thumbnails did nothing in the editor), but leaves the
    // editor's panes alone: on a phone it must not switch to «Ρυθμίσεις» and lose the slide (audit 38 SECTB-01).
    if (isCarouselControl(slot, target)) {
      toParent({ source: PREVIEW_PICK, index: Number(slot.getAttribute("data-section-index")), keepPane: true });
      return;
    }
    // The read-only view has no editor around it: a click that is no link, or a link to a place on this page, is the page's own (a click play hears it).
    const opensPopup = anchor instanceof HTMLElement && popupForLink(anchor) !== null;
    if (leavesClickToPage(window.parent === window, link, opensPopup)) return;
    // Inside a section every other click is the editor's: no button, link or form action of the page runs.
    e.preventDefault();
    e.stopPropagation();
    pickInSection(context, e, target, slot, anchor, link);
  };
}

/** What the double-click handler reads: the canvas's refs and the inline-edit functions. */
interface DoubleClickContext {
  live: RefObject<LiveState>;
  editing: RefObject<InlineEdit | null>;
  partsRootAt: (index: number) => Part | null;
  inlineAllowed: (index: number) => boolean;
  startInlineEdit: (element: HTMLElement, index: number, field: string, x: number, y: number) => void;
}

/**
 * The canvas's double-click listener, bound to `context`: a double-click on a «Σύνθεση» part edits its own words
 * in place (as a field's click does elsewhere); a part without words of its own, a rich text or a phone-sized
 * frame opens the part's fields in the settings.
 */
export function createDoubleClickHandler(context: DoubleClickContext) {
  return function onDoubleClick(e: MouseEvent) {
    const target = e.target instanceof Element ? e.target : null;
    const slot = target?.closest("[data-section-index]");
    if (!target || !slot || context.editing.current || !context.live.current.message?.editor.editable) return;
    const index = Number(slot.getAttribute("data-section-index"));
    const root = context.partsRootAt(index);
    if (!root) return;
    e.preventDefault();
    const id = partAt(slot, target, root);
    const field = PART_TARGET_PREFIX + id;
    const element = editableWords(root, id) ? wordsElement(slot, id, target, root) : null;
    if (element && context.inlineAllowed(index)) {
      context.startInlineEdit(element, index, field, e.clientX, e.clientY);
      return;
    }
    toParent({ source: PREVIEW_PICK, index, field });
  };
}

/** A key pressed while a text is edited in place: Enter, Esc and Ctrl+S end the edit, F6 moves the area. */
function keyWhileEditing(context: KeyContext, e: KeyboardEvent) {
  const areaKey = areaShortcut(e, context.mac);
  if (e.key === "Enter" && !e.isComposing) {
    e.preventDefault();
    context.endInlineEdit(true, false);
  } else if (e.key === "Escape") {
    e.preventDefault();
    context.endInlineEdit(false, false);
  } else if (shortcutAction(e, context.mac) === "save") {
    e.preventDefault();
    context.endInlineEdit(true, true);
  } else if (areaKey) {
    // F6 / Shift+F6 types nothing: the editor moves the keyboard to the next area, and the text's blur keeps it (UXF2-B7-D).
    e.preventDefault();
    toParent({ source: PREVIEW_KEY, action: areaKey });
  }
  // Every other key edits the text; the page's own key handlers (a carousel's arrows) stay out of it.
  e.stopPropagation();
}

/** The canvas's key listener, bound to `context`: the edit's keys, the canvas's and builder's keys, the editor's shortcuts. */
export function createKeyHandler(context: KeyContext) {
  return function onKeyDown(e: KeyboardEvent) {
    if (context.editing.current) {
      keyWhileEditing(context, e);
      return;
    }
    // Esc closes an open pop-up or the site's phone menu (their own handling), not the editor's selection.
    const popupOpen = context.sitePopupOpen();
    if (e.key === "Escape" && popupOpen) return;
    // The freeform canvas first: the arrows move or resize its selected element, Esc takes a drag back (plan 42).
    if (!popupOpen && context.canvasKeys.current?.(e)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    // Then the «Σύνθεση» builder: Ctrl+D, Del, Ctrl+C / V on the chosen part, Esc to the box around (plan 42 phase 4).
    if (!popupOpen && context.partsKeys.current?.(e)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const action = editorShortcut(e, shortcutContext(document.activeElement, "frame"), context.mac);
    if (!action) return;
    e.preventDefault();
    // A save right after an inline edit's Enter: it goes out with the editor's answer to that edit (`settle`).
    if (shortcutWaitsForInlineCommit(action, context.pending.current.commits.length)) {
      context.pending.current.save = true;
      return;
    }
    toParent({ source: PREVIEW_KEY, action });
  };
}
