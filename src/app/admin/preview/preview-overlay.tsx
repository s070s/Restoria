"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { SectionSlotProps } from "@/components/sections";
import { isApplePlatform } from "@/lib/editor-shortcuts";
import { createShowOnce, NARROW_EDIT_NOTE } from "@/lib/frame-hints";
import { INLINE_EDIT_MIN_WIDTH } from "@/lib/layout-breakpoints";
import type { ChildMessage } from "@/lib/preview-messages";
import { sectionTypeLabel } from "@/lib/section-types";
import { ui } from "@/lib/ui-text";
import { KitStyles } from "../ui-kit/kit-styles";
import { CanvasOverlayToolbar, InsertLine, type SelectedToolbar } from "./preview-overlay-parts";
import type { SectionAction } from "./protocol";

export { TOOLBAR_WORDS, type SelectedToolbar } from "./preview-overlay-parts";

/**
 * The canvas chrome of `/admin/preview` (plan 34, DESIGN §3.5): the wrapper the section renderer puts around
 * every section in editor mode (`SectionSlot`), the placeholder card of a section that renders nothing yet,
 * the hover and selection outlines, the selected section's toolbar and the link notice. Editor-only markup:
 * nothing here is imported by a public route.
 *
 * The outlines, the toolbar and the placeholder card live in the frame, which the editor scales down by `k`
 * (`--k` on `<html>`), so every size of theirs is `calc(<px> / var(--k))` — text the editor's own size on
 * screen, buttons at least 32 CSS px, 44 under a coarse pointer — whatever the scale does to the site around
 * them. The outlines and the toolbar are absolutely positioned in document coordinates and measured
 * imperatively (no state, no re-render per scroll): after every render, on resize, on scroll and whenever the
 * page's size changes.
 */

/** What every `SectionSlot` reads: the selected raw index, the editor's per-type empty hints, and whether the site can be edited. */
export interface CanvasState {
  selected: number | null;
  emptyHints: Readonly<Record<string, string>>;
  /** false on a read-only site: the empty card says where the content goes but offers no command. */
  editable: boolean;
}

export const CanvasContext = createContext<CanvasState>({ selected: null, emptyHints: {}, editable: false });

/** Marks editor chrome inside a slot, which the frame's click handling and the field marks skip. */
export const EDITOR_CHROME = "data-editor-chrome";

/**
 * The editor-mode wrapper of one rendered section: `display: contents`, so the page lays out exactly as
 * without it, and tagged with the section's raw index and type (click-to-select, outlines, scroll target).
 *
 * It always carries the section's placeholder card as its last child; CSS (`:has`) hides the card whenever
 * the section drew anything, so a section that renders nothing without data (services, cv, map, …) shows
 * «Η ενότητα «…» δεν έχει ακόμη περιεχόμενο.» instead of vanishing — without an effect or a second render.
 */
export function SectionSlot({ index, type, motion, animation, children }: SectionSlotProps) {
  const canvas = useContext(CanvasContext);
  const hint = canvas.emptyHints[type];
  return (
    <div
      data-section-index={index}
      data-section-type={type}
      data-editor-selected={canvas.selected === index ? "" : undefined}
      // A section that opted out of motion carries the mark the stylesheet and `Reveal` read (`InlineSection.motion`).
      data-motion={motion}
      // A section with its own entrance carries the attributes the site's wrapper does (`sectionWrapperMotion`).
      {...animation?.attributes}
      style={animation ? { display: "contents", ...animation.style } : { display: "contents" }}
    >
      {children}
      <div data-editor-empty="" className="editor-empty-card">
        <p>
          {ui("Η ενότητα «{name}» δεν έχει ακόμη περιεχόμενο.", { name: ui(sectionTypeLabel(type)) })}
          {hint ? ` ${ui(hint)}` : ""}
        </p>
        {hint && canvas.editable ? (
          <button type="button" data-editor-action="edit-data" {...{ [EDITOR_CHROME]: "" }}>
            {ui("Επεξεργασία στοιχείων")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** The page has nothing to draw (UXF3-I, C2-14): the frame says so instead of showing a bare site. */
const EMPTY_PAGE_TEXT = "Η σελίδα δεν έχει ακόμη ενότητες.";
/** The same card when the page has sections but hides every one: «δεν έχει» would be untrue (UXF3-E2 review F4). */
const ALL_HIDDEN_TEXT = "Όλες οι ενότητες της σελίδας είναι κρυφές.";

/**
 * The card of a page with no section to draw. Its button sends what the insert line above a first section sends
 * (`insert-before` at 0): the section catalogue opens at the page's first place. A read-only site gets the line only.
 */
export function EmptyPageCard({
  editable,
  allHidden = false,
  onAction,
}: {
  editable: boolean;
  allHidden?: boolean;
  onAction: (index: number, action: SectionAction) => void;
}) {
  return (
    <div className="editor-empty-card" role="note" {...{ [EDITOR_CHROME]: "" }}>
      <p>{ui(allHidden ? ALL_HIDDEN_TEXT : EMPTY_PAGE_TEXT)}</p>
      {editable ? (
        <button type="button" onClick={() => onAction(0, "insert-before")}>
          <span aria-hidden="true">+ </span>
          {ui("Προσθήκη ενότητας")}
        </button>
      ) : null}
    </div>
  );
}

/** The line's accessible name: the same words as the outline's insert points, so both lead to one place. */
const INSERT_LINE_NAME = "Προσθήκη ενότητας στη θέση {position}";
/** The least room (px) between a line and the page's top edge. */
const LINE_EDGE_GAP = 4;

/**
 * Shows line `button` at the top edge `top` (document px) of `box`, for position `at` (0-based) of the page, or hides
 * it (no `box`, or not `shown`: the pointer is not at this edge). A shown line stays clear of `toolbarBox`. Its name and
 * the action it sends are set here, outside React (the chrome is measured, never re-rendered).
 */
function placeInsertLine(button: HTMLButtonElement | null, box: Box | null, top: number, at: number, action: SectionAction, index: number, shown: boolean, toolbarBox: Box | null) {
  if (!button) return;
  button.hidden = box === null || !shown;
  if (!box || !shown) return;
  // The line is centred on the edge; on the page's very top that would cut its upper half off, so it stays below.
  const lowest = button.offsetHeight / 2 + LINE_EDGE_GAP;
  const lineTop = Math.max(top, lowest);
  button.style.top = `${lineTop}px`;
  button.style.left = `${lineCentreX({ width: button.offsetWidth, height: button.offsetHeight }, lineTop, box, toolbarBox)}px`;
  button.setAttribute("aria-label", ui(INSERT_LINE_NAME, { position: at + 1 }));
  button.dataset.action = action;
  button.dataset.index = String(index);
}

/** Shown once per session, on the first selected section (`createShowOnce`): the Enter key does not save, it ends the edit. */
export const INLINE_HINT = "Πατήστε ένα κείμενο για να το αλλάξετε· Enter: τέλος επεξεργασίας, Esc: ακύρωση.";
/** How long the inline-edit hint stays on screen (V3-10): it hid the site's own menu for as long as the section stayed selected. */
export const INLINE_HINT_SHOWN_MS = 6000;
/** After `INLINE_HINT_SHOWN_MS`, a pointer resting on the hint keeps it: checked again this often until the pointer leaves. */
export const INLINE_HINT_RECHECK_MS = 1000;

/**
 * Whether the inline-edit hint is still drawn: until it has been up for `INLINE_HINT_SHOWN_MS` (longer while the pointer
 * rests on it: someone is reading it) or the first edit.
 */
export function inlineHintStillShown({ shownAt, now, edited, pointerOnHint = false }: { shownAt: number | null; now: number; edited: boolean; pointerOnHint?: boolean }): boolean {
  if (edited) return false;
  if (pointerOnHint) return true;
  return shownAt === null || now - shownAt < INLINE_HINT_SHOWN_MS;
}

/**
 * Where the once-only `NARROW_EDIT_NOTE` is drawn (V3-10). Where the inspector is a bottom sheet over the lower part of
 * the preview (the editor's window under 900 px: `data-editor-controls-top` on the frame's `<html>`), the sheet hid the
 * note drawn under the toolbar, so it is the first line of the sheet's body (`InspectorFrame`, `sheetCarriesEditNote`,
 * which claims the same once-per-session key); the preview draws it where no sheet takes it (a computer's window with
 * the «Κινητό» device).
 */
export function narrowNotePlace(bottomSheet: boolean): "sheet" | "preview" {
  return bottomSheet ? "sheet" : "preview";
}

/** Whether point (x, y) of the viewport lies in `box` (a `DOMRect` of the same viewport). */
function pointInBox(point: { x: number; y: number } | null, box: DOMRect | null): boolean {
  if (!point || !box) return false;
  return point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
}
export const LINK_NOTICE = "Οι σύνδεσμοι προς τηλέφωνο, email ή άλλους ιστότοπους δεν ανοίγουν στην προεπισκόπηση.";
/** Said when an in-place edit is too long to send: the old text stays and the field opens in the settings. */
export const INLINE_TOO_LONG_NOTICE =
  "Το κείμενο είναι πολύ μεγάλο για αλλαγή μέσα στην προεπισκόπηση (πάνω από 20.000 χαρακτήρες). Γράψτε το στο πεδίο της ενότητας, που άνοιξε στις ρυθμίσεις.";

/** Set on `<html>` by `PreviewApp` while inline text editing is possible (an editable site, a browser with
 *  `contentEditable="plaintext-only"`); the width rule (≥ 768 px) is applied where it is read. */
export const INLINE_ATTRIBUTE = "data-editor-inline";

/** The frame's `sessionStorage`, or null where the browser refuses it. */
function frameSessionStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

type HelpKind = "inline" | "narrow";

interface HelpState {
  /** `createShowOnce` on the frame's session storage, made when first needed. */
  claim: ((key: string) => boolean) | null;
  /** The section each help was first shown for (`null`: claimed earlier in this session, never shown here). */
  owners: Partial<Record<HelpKind, number | null>>;
}

/**
 * Whether the help `kind` shows for section `index` now: it is claimed once per session by the first section it is
 * wanted for and stays on that section while it is selected; no later section gets it.
 */
export function showHelpOnce(state: HelpState, kind: HelpKind, index: number, wanted: boolean): boolean {
  // Leaving the owner's section (to another, to none, or to one without the help) retires the help for the session:
  // the same index on another page gets none.
  const owner = state.owners[kind];
  if (typeof owner === "number" && owner !== index) state.owners[kind] = null;
  if (!wanted || index < 0) return false;
  if (state.owners[kind] === index) return true;
  if (state.owners[kind] !== undefined) return false;
  state.claim ??= createShowOnce(frameSessionStorage());
  state.owners[kind] = state.claim(kind) ? index : null;
  return state.owners[kind] === index;
}

/** Sends a message to the editor around the frame (same origin only). */
export function toParent(message: ChildMessage) {
  window.parent.postMessage(message, window.location.origin);
}

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function slotElement(index: number): Element | null {
  return document.querySelector(`[data-section-index="${index}"]`);
}

/** The document-coordinate box around everything a slot drew (its children; the slot itself has no box). */
export function unionBox(elements: Iterable<Element>): Box | null {
  let top = Infinity;
  let left = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const element of elements) {
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    top = Math.min(top, rect.top);
    left = Math.min(left, rect.left);
    right = Math.max(right, rect.right);
    bottom = Math.max(bottom, rect.bottom);
  }
  if (top === Infinity) return null;
  return { top: top + window.scrollY, left: left + window.scrollX, width: right - left, height: bottom - top };
}

export function placeBox(element: HTMLElement | null, box: Box | null) {
  if (!element) return;
  element.hidden = box === null;
  if (!box) return;
  element.style.top = `${box.top}px`;
  element.style.left = `${box.left}px`;
  element.style.width = `${box.width}px`;
  element.style.height = `${box.height}px`;
}

/** How close (CSS px at scale 1) the pointer must be to a section's edge for that edge's «+ Ενότητα εδώ» line to show. */
export const GAP_REACH_PX = 24;
/** The least room (px) between a line moved aside and the section's left end. */
const LINE_TOOLBAR_GAP = 8;

/** The edge of `box` within `reach` of the pointer (`pointerY` in document px, `null` with no pointer), else `null`. */
export function gapUnderPointer(pointerY: number | null, box: Box, reach: number): "above" | "below" | null {
  if (pointerY === null) return null;
  if (Math.abs(pointerY - box.top) <= reach) return "above";
  if (Math.abs(pointerY - (box.top + box.height)) <= reach) return "below";
  return null;
}

/** Whether two boxes share some area. */
function boxesMeet(first: Box, second: Box): boolean {
  const acrossMeet = first.left < second.left + second.width && second.left < first.left + first.width;
  const downMeet = first.top < second.top + second.height && second.top < first.top + first.height;
  return acrossMeet && downMeet;
}

/**
 * The x a line is centred on, at the height `top` (the line is drawn centred on both): the middle of `box`, or, when
 * the line would cover the toolbar there, its left end — the toolbar sits at the section's right end.
 */
export function lineCentreX(line: { width: number; height: number }, top: number, box: Box, toolbar: Box | null): number {
  const centre = box.left + box.width / 2;
  if (toolbar === null) return centre;
  const drawn = { top: top - line.height / 2, left: centre - line.width / 2, width: line.width, height: line.height };
  return boxesMeet(drawn, toolbar) ? box.left + line.width / 2 + LINE_TOOLBAR_GAP : centre;
}

/** The refs of the boxes, the toolbar, the two lines and the two helps that the measure loop places. */
interface OverlayElementRefs {
  hover: RefObject<HTMLDivElement | null>;
  selected: RefObject<HTMLDivElement | null>;
  field: RefObject<HTMLDivElement | null>;
  toolbar: RefObject<HTMLDivElement | null>;
  hint: RefObject<HTMLParagraphElement | null>;
  note: RefObject<HTMLParagraphElement | null>;
  above: RefObject<HTMLButtonElement | null>;
  below: RefObject<HTMLButtonElement | null>;
}

/** When the inline hint was first drawn (ms), or null. */
type HintMoment = number | null;
/** A `setTimeout` handle of the window. */
type TimerId = number | undefined;
/** Whether an edit began. */
type EditedFlag = boolean;

/** The inline hint's clock and the pointer's last places, kept in refs so the measure loop never re-renders the page. */
interface HelpClock {
  helpState: RefObject<HelpState>;
  helpShownAt: RefObject<HintMoment>;
  hintTimer: RefObject<TimerId>;
  edited: RefObject<EditedFlag>;
  remeasure: RefObject<() => void>;
  lastPointer: RefObject<{ x: number; y: number } | null>;
  hintBox: RefObject<DOMRect | null>;
}

/** Cancels the inline hint's pending look-again timer (a function, so the cleanup of the overlay's effect reads the timer as it is then). */
function stopHintTimer(timer: RefObject<TimerId>) {
  window.clearTimeout(timer.current);
}

/** Where the toolbar was drawn (document px) and the numbers the helps under it are placed by. */
interface ToolbarPlace {
  top: number;
  left: number;
  width: number;
  height: number;
  gap: number;
  maxLeft: number;
}

/**
 * Puts the toolbar above `box` (the section's box) when there is room on the page, else just inside its top edge,
 * at the section's right end and kept inside the frame.
 */
function placeToolbar(toolbar: HTMLDivElement, box: Box): ToolbarPlace {
  const gap = 4 / scaleOf();
  const height = toolbar.offsetHeight;
  const width = toolbar.offsetWidth;
  // Above the section when there is room on the page, else just inside its top edge.
  let top = box.top - height - gap >= 0 ? box.top - height - gap : box.top + gap;
  // Controls at the top (a phone or tablet): the canvas toolbar is fixed there at the same layer, so a section that
  // starts at the top of the frame would have its toolbar under it. This one goes just below instead.
  const maxLeft = window.scrollX + document.documentElement.clientWidth - width - gap;
  const left = Math.max(window.scrollX + gap, Math.min(box.left + box.width - width, maxLeft));
  const canvasBar = document.documentElement.hasAttribute("data-editor-controls-top") ? document.querySelector(".canvas-toolbar") : null;
  if (canvasBar) {
    const bar = canvasBar.getBoundingClientRect();
    const viewTop = top - window.scrollY;
    const viewLeft = left - window.scrollX;
    const overlapsDown = viewTop < bar.bottom + gap && viewTop + height > bar.top;
    const overlapsAcross = viewLeft < bar.right && viewLeft + width > bar.left;
    if (overlapsDown && overlapsAcross) top = window.scrollY + bar.bottom + gap;
  }
  toolbar.style.top = `${top}px`;
  toolbar.style.left = `${left}px`;
  return { top, left, width, height, gap, maxLeft };
}

/**
 * Draws the one help (inline hint or narrow note) that applies to the selected section, under its toolbar, and keeps
 * the hint's clock: it goes after a few seconds (later while the pointer rests on it) or at the first edit.
 */
function placeHelp(clock: HelpClock, hint: HTMLParagraphElement, note: HTMLParagraphElement, slot: Element, box: Box, selected: SelectedToolbar | null, place: ToolbarPlace) {
  const { top, width, height, gap, maxLeft } = place;
  const textHere =
    document.documentElement.hasAttribute(INLINE_ATTRIBUTE) && slot.querySelector('[data-field]:not([data-field-inline="false"])') !== null;
  const wideEnough = window.innerWidth >= INLINE_EDIT_MIN_WIDTH;
  // One of the two helps at most: how to edit where text edits in place, what to do where it does not (UXF-15).
  const sectionIndex = selected?.index ?? -1;
  const claimedInline = showHelpOnce(clock.helpState.current, "inline", sectionIndex, textHere && wideEnough);
  // Where the editor's inspector is a bottom sheet over the preview, the sheet carries the note, not this frame.
  const notePlace = narrowNotePlace(document.documentElement.hasAttribute("data-editor-controls-top"));
  const showNarrow = !claimedInline && notePlace === "preview" && showHelpOnce(clock.helpState.current, "narrow", sectionIndex, textHere && !wideEnough);
  // The hint goes after a few seconds (later while the pointer rests on it) or at the first edit, and stays gone for this section.
  if (claimedInline && clock.helpShownAt.current === null) {
    clock.helpShownAt.current = Date.now();
    window.clearTimeout(clock.hintTimer.current);
    clock.hintTimer.current = window.setTimeout(() => clock.remeasure.current(), INLINE_HINT_SHOWN_MS);
  }
  if (!claimedInline) clock.helpShownAt.current = null;
  const pointerOnHint = pointInBox(clock.lastPointer.current, clock.hintBox.current);
  const showInline =
    claimedInline && inlineHintStillShown({ shownAt: clock.helpShownAt.current, now: Date.now(), edited: clock.edited.current, pointerOnHint });
  // Still drawn only because the pointer is on it: look again shortly, so it goes once the pointer leaves.
  if (showInline && pointerOnHint && Date.now() - (clock.helpShownAt.current ?? 0) >= INLINE_HINT_SHOWN_MS) {
    window.clearTimeout(clock.hintTimer.current);
    clock.hintTimer.current = window.setTimeout(() => clock.remeasure.current(), INLINE_HINT_RECHECK_MS);
  }
  clock.hintBox.current = null;
  const help = showInline ? hint : showNarrow ? note : null;
  if (help) {
    help.hidden = false;
    help.style.top = `${top + height + gap}px`;
    help.style.left = `${Math.max(window.scrollX + gap, Math.min(box.left + box.width - help.offsetWidth, maxLeft + width - help.offsetWidth))}px`;
    if (help === hint) clock.hintBox.current = hint.getBoundingClientRect();
  }
}

/**
 * Measures the page and places the canvas chrome: the hover, selection and field outlines, the toolbar, the two
 * «+ Ενότητα εδώ» lines and the help under the toolbar.
 */
function measureOverlay(
  refs: OverlayElementRefs,
  clock: HelpClock,
  hovered: RefObject<Element | null>,
  selected: SelectedToolbar | null,
  field: string | undefined,
  editable: boolean,
) {
  const hoverSlot = hovered.current?.isConnected ? hovered.current : null;
  const hoverIndex = hoverSlot ? Number(hoverSlot.getAttribute("data-section-index")) : null;
  placeBox(refs.hover.current, hoverSlot && hoverIndex !== selected?.index ? unionBox(hoverSlot.children) : null);

  const slot = selected ? slotElement(selected.index) : null;
  const box = slot ? unionBox(slot.children) : null;
  placeBox(refs.selected.current, box);
  const fieldElement = slot && field ? slot.querySelector(`[data-field="${CSS.escape(field)}"]`) : null;
  placeBox(refs.field.current, fieldElement ? unionBox([fieldElement]) : null);

  // «+ Ενότητα εδώ» at the edge of the hovered section (else the selected one) that the pointer is near, on a site that
  // can be written; a line that has the keyboard focus stays. Placed after the toolbar, so it can stay clear of it.
  const lineSlot = editable ? (hoverSlot ?? slot) : null;
  const lineIndex = lineSlot ? Number(lineSlot.getAttribute("data-section-index")) : -1;
  const lineBox = lineSlot ? unionBox(lineSlot.children) : null;
  const pointerY = clock.lastPointer.current ? clock.lastPointer.current.y + window.scrollY : null;
  const nearEdge = lineBox ? gapUnderPointer(pointerY, lineBox, GAP_REACH_PX / scaleOf()) : null;
  const placeLines = (toolbarBox: Box | null) => {
    const above = refs.above.current;
    const below = refs.below.current;
    placeInsertLine(above, lineBox, lineBox?.top ?? 0, lineIndex, "insert-before", lineIndex, nearEdge === "above" || document.activeElement === above, toolbarBox);
    placeInsertLine(below, lineBox, lineBox ? lineBox.top + lineBox.height : 0, lineIndex + 1, "insert-after", lineIndex, nearEdge === "below" || document.activeElement === below, toolbarBox);
  };

  const toolbar = refs.toolbar.current;
  const hint = refs.hint.current;
  const note = refs.note.current;
  if (!toolbar || !hint || !note) return;
  toolbar.hidden = box === null;
  hint.hidden = true;
  note.hidden = true;
  if (!selected) {
    showHelpOnce(clock.helpState.current, "inline", -1, false);
    showHelpOnce(clock.helpState.current, "narrow", -1, false);
  }
  if (!box || !slot) {
    placeLines(null);
    return;
  }
  const place = placeToolbar(toolbar, box);
  placeLines({ top: place.top, left: place.left, width: place.width, height: place.height });
  placeHelp(clock, hint, note, slot, box, selected, place);
}

/**
 * Hover outline (dashed), selection outline (solid), the selected field's outline (dotted), the toolbar and
 * the inline-editing hint. `selected` null = nothing selected (or the selection is not drawn on this page).
 * The hovered section is tracked here, outside React state, so moving the pointer never re-renders the page.
 */
export function CanvasOverlay({
  selected,
  field,
  onAction,
}: {
  selected: SelectedToolbar | null;
  field: string | undefined;
  onAction: (index: number, action: SectionAction) => void;
}) {
  // The shortcuts name the Command key on an Apple platform; a server render has no platform and draws the PC ones.
  const mac = isApplePlatform(typeof navigator === "undefined" ? "" : navigator.platform || navigator.userAgent);
  const hoverRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);
  const noteRef = useRef<HTMLParagraphElement>(null);
  const helpState = useRef<HelpState>({ claim: null, owners: {} });
  const aboveRef = useRef<HTMLButtonElement>(null);
  const belowRef = useRef<HTMLButtonElement>(null);
  const hovered = useRef<Element | null>(null);
  // The inline hint's clock (V3-10): when it was first drawn for the selected section, its timer, and whether an edit began.
  const helpShownAt = useRef<number | null>(null);
  const hintTimer = useRef<number | undefined>(undefined);
  const edited = useRef(false);
  const remeasure = useRef<() => void>(() => undefined);
  // Where the pointer last was and where the hint was last drawn (viewport coordinates): a pointer resting on it keeps it.
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  const hintBox = useRef<DOMRect | null>(null);
  const { editable } = useContext(CanvasContext);

  // Rebuilt with every render, so the page's moves are always measured with the current props.
  const schedule = useMeasureLoop(() => {
    const refs = { hover: hoverRef, selected: selectedRef, field: fieldRef, toolbar: toolbarRef, hint: hintRef, note: noteRef, above: aboveRef, below: belowRef };
    const clock = { helpState, helpShownAt, hintTimer, edited, remeasure, lastPointer, hintBox };
    measureOverlay(refs, clock, hovered, selected, field, editable);
  });

  useEffect(() => {
    remeasure.current = schedule;
  }, [schedule]);

  // The first edit in the page (a typed character in an in-place text) ends the hint for good; its timer ends with the overlay.
  useEffect(() => {
    const onFirstEdit = () => {
      edited.current = true;
      remeasure.current();
    };
    document.addEventListener("input", onFirstEdit, { capture: true, once: true });
    return () => {
      document.removeEventListener("input", onFirstEdit, { capture: true });
      stopHintTimer(hintTimer);
    };
  }, []);

  useEffect(() => {
    const onPointerOver = (e: PointerEvent) => {
      // On a «+ Ενότητα εδώ» line the section it belongs to stays the hovered one (the line must not vanish under the pointer).
      if (e.target instanceof Element && e.target.closest("[data-editor-insert]")) return;
      const slot = e.target instanceof Element ? e.target.closest("[data-section-index]") : null;
      if (slot === hovered.current) return;
      hovered.current = slot;
      schedule();
    };
    const onPointerLeave = () => {
      hovered.current = null;
      lastPointer.current = null;
      schedule();
    };
    // The pointer's place decides which «+ Ενότητα εδώ» line shows. A mouse or pen resting on the inline hint keeps it (a
    // finger does not rest: its last point would hold it for good).
    const onPointerMove = (e: PointerEvent) => {
      // On a line the last place stays: a line held below the page's top reaches past its edge and must not vanish there.
      if (e.target instanceof Element && e.target.closest("[data-editor-insert]")) return;
      lastPointer.current = e.pointerType === "touch" ? null : { x: e.clientX, y: e.clientY };
      schedule();
    };
    const root = document.documentElement;
    window.addEventListener("pointerover", onPointerOver, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    root.addEventListener("pointerleave", onPointerLeave);
    return () => {
      window.removeEventListener("pointerover", onPointerOver);
      window.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [schedule]);

  return (
    <div {...{ [EDITOR_CHROME]: "" }}>
      <style href="admin-canvas" precedence="default">
        {CANVAS_STYLES}
      </style>
      <KitStyles />
      <div ref={hoverRef} className="editor-box editor-box-hover" hidden />
      <div ref={selectedRef} className="editor-box editor-box-selected" hidden />
      <div ref={fieldRef} className="editor-box editor-box-field" hidden />
      <CanvasOverlayToolbar toolbarRef={toolbarRef} selected={selected} mac={mac} onAction={onAction} />
      {/* A site that cannot be written gets no line at all (its toolbar offers no command either). */}
      {editable ? (
        <>
          <InsertLine buttonRef={aboveRef} onAction={onAction} />
          <InsertLine buttonRef={belowRef} onAction={onAction} />
        </>
      ) : null}
      <p ref={hintRef} className="editor-hint" hidden>
        {ui(INLINE_HINT)}
      </p>
      <p ref={noteRef} className="editor-hint" hidden>
        {ui(NARROW_EDIT_NOTE)}
      </p>
    </div>
  );
}

/**
 * Runs `measure` after every render of the caller, and again (at most once a frame) whenever the page may have moved
 * under the canvas chrome: a resize, a scroll anywhere, the page's size changing. Returns `schedule`, for the caller's
 * own triggers. The chrome is measured imperatively: no state, no re-render per scroll.
 */
export function useMeasureLoop(measure: () => void): () => void {
  const measureRef = useRef(measure);
  const frame = useRef(0);
  useLayoutEffect(() => {
    measureRef.current = measure;
    measure();
  });
  const schedule = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      measureRef.current();
    });
  }, []);
  useEffect(() => {
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    // The frame's scale (`--k` in the root's style) and the controls' place are set by the preview after this chrome has
    // measured, and a new scale resizes the toolbar: without this it kept the old place and stuck out on the right.
    const rootMarks = new MutationObserver(schedule);
    rootMarks.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-editor-controls-top"] });
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      observer.disconnect();
      rootMarks.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, { capture: true });
    };
  }, [schedule]);
  return schedule;
}

/** The frame's scale `k` (`--k` on `<html>`): chrome sizes are divided by it. */
export function scaleOf(): number {
  const k = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--k"));
  return Number.isFinite(k) && k > 0 ? k : 1;
}

/**
 * The frame's one notice line (a blocked link, an in-place edit too long to send), `null` between notices: a live
 * region that stays in the page (empty and invisible between notices), so a screen reader hears each sentence as it
 * appears.
 */
export function FrameNotice({ text }: { text: string | null }) {
  return (
    <p role="status" className="editor-notice" {...{ [EDITOR_CHROME]: "" }}>
      {text === null ? "" : ui(text)}
    </p>
  );
}

// The selection's blue is the editor's accent (`ADMIN_PALETTE.accent`, `#4f46e5`): the outline row and the canvas box
// of the selected section share it (task 36-3). A literal, so the preview's bundle carries no editor palette.
const CANVAS_STYLES = `
[data-section-index] > * { scroll-margin-top: 6rem; }
[data-section-index]:has(> :not([data-editor-empty])) > [data-editor-empty] { display: none; }
.editor-empty-card { box-sizing: border-box; max-width: min(calc(768px / var(--k, 1)), calc(100% - 32px / var(--k, 1))); margin: calc(24px / var(--k, 1)) auto; padding: calc(24px / var(--k, 1)); border: calc(2px / var(--k, 1)) dashed var(--border, #9ca3af); border-radius: calc(12px / var(--k, 1)); background: var(--background, #fff); color: var(--muted-foreground, #4b5563); font-size: calc(15px / var(--k, 1)); line-height: 1.5; text-align: center; }
.editor-empty-card p { margin: 0; }
.editor-empty-card button { margin-top: calc(12px / var(--k, 1)); min-height: calc(32px / var(--k, 1)); padding: calc(5px / var(--k, 1)) calc(16px / var(--k, 1)); border: calc(1px / var(--k, 1)) solid currentColor; border-radius: 999px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
:root[data-editor-outlines] [data-section-index] > :not([data-editor-empty]) { outline: 1px dashed rgba(37, 99, 235, 0.45); outline-offset: -1px; }
@media (min-width: 768px) {
  :root[data-editor-inline] [data-field]:not([data-field-inline="false"]):hover { cursor: text; text-decoration: underline dotted; text-underline-offset: 3px; }
}
/* A «Ελεύθερη σύνθεση» element with nothing in it yet (a new text, a picture not chosen) has no height on the site:
   the editor gives it a striped box, so it can be seen, selected and dragged. Editor only: the site is unchanged.
   Empty = nothing inside, or only empty paragraphs (an empty text draws one). */
.freeform-section > [data-el]:not(:has(> :not(p:empty))) { min-height: calc(48px / var(--k, 1)); border-radius: calc(6px / var(--k, 1)); outline: calc(1px / var(--k, 1)) dashed rgba(37, 99, 235, 0.6); outline-offset: -1px; background: repeating-linear-gradient(135deg, rgba(37, 99, 235, 0.1) 0 calc(6px / var(--k, 1)), transparent 0 calc(12px / var(--k, 1))); }
[data-editor-editing] { outline: calc(2px / var(--k, 1)) solid #4f46e5; outline-offset: 2px; cursor: text; }
.editor-box { position: absolute; z-index: 2147483000; box-sizing: border-box; pointer-events: none; }
.editor-box[hidden], .editor-toolbar[hidden], .editor-hint[hidden], .editor-insert-line[hidden] { display: none; }
.editor-insert-line { position: absolute; z-index: 2147483000; transform: translate(-50%, -50%); min-height: calc(28px / var(--k, 1)); padding: calc(3px / var(--k, 1)) calc(12px / var(--k, 1)); border: calc(1px / var(--k, 1)) solid #4f46e5; border-radius: 999px; background: #ffffff; color: #3730a3; font: 600 calc(13px / var(--k, 1)) / 1.4 system-ui, sans-serif; white-space: nowrap; cursor: pointer; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15); }
.editor-insert-line:hover, .editor-insert-line:focus-visible { background: #ecebfd; }
.editor-insert-line:focus-visible { outline: calc(2px / var(--k, 1)) solid #4338ca; outline-offset: calc(2px / var(--k, 1)); }
.editor-notice:empty { padding: 0; background: none; box-shadow: none; }
/* Two tones (UXF-15): the indigo line has a white halo outside and a thin one inside, so it shows on a dark photo and on a blue one. */
.editor-box-hover { border: calc(1px / var(--k, 1)) dashed #4f46e5; box-shadow: 0 0 0 calc(1px / var(--k, 1)) #ffffff, inset 0 0 0 calc(1px / var(--k, 1)) rgba(255, 255, 255, 0.85); }
.editor-box-selected { border: calc(2px / var(--k, 1)) solid #4f46e5; box-shadow: 0 0 0 calc(2px / var(--k, 1)) #ffffff, inset 0 0 0 calc(1px / var(--k, 1)) rgba(255, 255, 255, 0.85); }
.editor-box-field { border: calc(1px / var(--k, 1)) dotted #1d4ed8; box-shadow: 0 0 0 calc(1px / var(--k, 1)) #ffffff, inset 0 0 0 calc(1px / var(--k, 1)) rgba(255, 255, 255, 0.85); }
/* The toolbar lies above the hint under it, so the hint never covers a button's tooltip. */
/* A long section name is never cut: when it and the buttons do not fit one row, the buttons go to a second row.
   max-content: its width never depends on where the previous frame placed it. */
.editor-toolbar { position: absolute; z-index: 2147483002; display: flex; flex-wrap: wrap; width: max-content; align-items: center; gap: calc(4px / var(--k, 1)); padding: calc(4px / var(--k, 1)); border-radius: calc(6px / var(--k, 1)); background: #4f46e5; color: #fff; font: 500 calc(13px / var(--k, 1)) / 1.2 system-ui, sans-serif; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); max-width: calc(100vw - 24px / var(--k, 1)); }
.editor-toolbar-label { min-width: 0; flex: 0 1 auto; max-width: 100%; line-height: calc(28px / var(--k, 1)); font-weight: 600; padding: 0 calc(8px / var(--k, 1)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.editor-toolbar button { position: relative; flex: none; display: inline-grid; place-items: center; width: calc(28px / var(--k, 1)); height: calc(28px / var(--k, 1)); padding: 0; border: 0; border-radius: calc(4px / var(--k, 1)); background: transparent; color: inherit; cursor: pointer; }
.editor-toolbar button:hover, .editor-toolbar button:focus-visible { background: rgba(255, 255, 255, 0.2); }
.editor-toolbar button:focus-visible { outline: calc(2px / var(--k, 1)) solid #fff; outline-offset: calc(-2px / var(--k, 1)); }
.editor-toolbar button:disabled { opacity: 0.4; cursor: default; }
.editor-toolbar button svg { width: calc(16px / var(--k, 1)); height: calc(16px / var(--k, 1)); }
/* The kit tooltip of a toolbar button (RS-UI-E03-c): the frame is scaled and has no editor tokens, so its sizes divide by --k and its colours are the notice's. */
.editor-toolbar .kit-tooltip { top: calc(100% + 6px / var(--k, 1)); gap: calc(8px / var(--k, 1)); padding: calc(4px / var(--k, 1)) calc(8px / var(--k, 1)); border-radius: calc(6px / var(--k, 1)); background: #111827; color: #fff; font: 400 calc(13px / var(--k, 1)) / 1.2 system-ui, sans-serif; }
/* The bubble hangs from the toolbar itself (its anchors are not positioned), starts at the toolbar's start edge and is
   never wider than the toolbar. The toolbar is kept inside the frame, so the bubble is too, also on «Κινητό» where the
   toolbar wraps onto two rows (AUD-01-e-001, AUD-01-z1-001). */
.editor-toolbar .kit-tip-anchor { position: static; }
.editor-toolbar .kit-tooltip { inset-inline-start: 0; white-space: normal; max-width: min(calc(260px / var(--k, 1)), 100%); }
.editor-toolbar .kit-keycaps { gap: calc(4px / var(--k, 1)); }
.editor-toolbar .kit-keycap { min-width: calc(18px / var(--k, 1)); min-height: calc(18px / var(--k, 1)); padding: 0 calc(4px / var(--k, 1)); border-radius: calc(4px / var(--k, 1)); font-size: calc(11px / var(--k, 1)); }
/* The settings button carries its word beside the icon (V3-10); more specific than the square size above and its touch size. */
.editor-toolbar button.editor-toolbar-with-word { display: inline-flex; align-items: center; gap: calc(4px / var(--k, 1)); width: auto; padding: 0 calc(8px / var(--k, 1)); white-space: nowrap; font-weight: 600; }
@media (pointer: coarse) {
  .editor-toolbar button { width: calc(44px / var(--k, 1)); height: calc(44px / var(--k, 1)); }
  .editor-empty-card button { min-height: calc(44px / var(--k, 1)); }
  .editor-insert-line { min-height: calc(44px / var(--k, 1)); }
}
.editor-hint { position: absolute; z-index: 2147483001; max-width: calc(360px / var(--k, 1)); margin: 0; padding: calc(6px / var(--k, 1)) calc(10px / var(--k, 1)); border: calc(1px / var(--k, 1)) solid #c7d2fe; border-radius: calc(6px / var(--k, 1)); background: #ffffff; color: #1f2937; font: calc(12px / var(--k, 1)) / 1.4 system-ui, sans-serif; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.18); pointer-events: none; }
:root[data-editor-controls-top] .editor-notice { top: calc(16px / var(--k, 1)); bottom: auto; }
.editor-notice { position: fixed; bottom: calc(16px / var(--k, 1)); left: 50%; z-index: 2147483002; max-width: min(90vw, calc(520px / var(--k, 1))); margin: 0; padding: calc(10px / var(--k, 1)) calc(14px / var(--k, 1)); border-radius: calc(8px / var(--k, 1)); background: #111827; color: #fff; font: calc(14px / var(--k, 1)) / 1.4 system-ui, sans-serif; text-align: center; transform: translateX(-50%); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3); }
`;
