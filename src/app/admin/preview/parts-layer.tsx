"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { isApplePlatform } from "@/lib/editor-shortcuts";
import { DRAG_START_DISTANCE } from "@/lib/freeform-canvas";
import { breakpointForWidth } from "@/lib/layout-breakpoints";
import { builderKey, dropRefusal, isPartKind, isSamePlace } from "@/lib/parts/builder-edits";
import { newPart } from "@/lib/parts/new-part";
import { PART_TARGET_PREFIX } from "@/lib/parts/preview-targets";
import type { Part } from "@/lib/parts/schema";
import type { PartKind } from "@/lib/parts/tokens";
import { ancestorIds, childrenOf, findPart, isContainer, isFreeGrid, treeRows, type TreeRefusal } from "@/lib/parts/tree-edit";
import { ui } from "@/lib/ui-text";
import { EDITOR_CHROME, placeBox, scaleOf, slotElement, toParent, unionBox, useMeasureLoop, type Box } from "./preview-overlay";
import { PartsLayerChip, PartsLayerDrop, PartsLayerGhost, type DropView, type GhostView } from "./parts-layer-parts";
import { PART_DRAG_TYPE, PREVIEW_PARTS, PREVIEW_PICK, type PreviewPartsMessage } from "./protocol";

/**
 * The «Σύνθεση» builder in the preview (plan 42 phase 4, DESIGN §4.2). On the selected section:
 * - the chosen part has an outline and a chip with its path «Ενότητα › Κουτί › Κείμενο» (a step chooses that part);
 *   the part under the pointer has a dashed outline;
 * - with the builder on (the Owner's editor), a part is dragged to another place — inside its box or into another,
 *   also as the last part of a box inside a box — and a tile of «Δομικά στοιχεία» is dragged in from the side panel:
 *   a blue line shows where it lands, and a box that would break a limit is outlined red with the short reason;
 * - Ctrl+D, Del, Ctrl+C and Ctrl+V act on the chosen part, Esc chooses the box around it.
 * The editor applies every change (`PREVIEW_PARTS`, one undo step) and sends the content back. Every part is found by
 * its mark (`data-part`, drawn only in the preview: `render-part.tsx`); the root box is the section's slot itself.
 */

/** A «Σύνθεση» of the page the builder may change, with its stored tree. */
export interface PartsSection {
  index: number;
  root: Part;
}

/** The selected «Σύνθεση» and its chosen part. */
export interface PartsSelection extends PartsSection {
  part: string;
}

/** Asked by the frame's key listener after the canvas: `true` when the builder used the key. */
export type PartsKeyHandler = (event: KeyboardEvent) => boolean;

const PART_ATTRIBUTE = "data-part";
/** On the chosen part's mark: a finger drags it instead of scrolling the page. */
const SELECTED_ATTRIBUTE = "data-editor-part-selected";
/** On `<html>` while a part is dragged: no text is selected meanwhile. */
const DRAGGING_ATTRIBUTE = "data-editor-part-dragging";
/** How near a box's edge (screen px) a drop goes next to the box instead of into it. */
const EDGE_PX = 10;
/** How near the frame's top or bottom (px) a held drag scrolls the page, and by how much per move. */
const SCROLL_ZONE_PX = 48;
const SCROLL_STEP_PX = 24;
/** How long the drop line stays after the last `dragover` of a tile (the drag left the frame or ended). */
const TILE_LINGER_MS = 300;

/** A part being moved, or a new part of a kind being dropped. */
type Moving = { id: string } | { kind: PartKind };

/** Where a drag would land: the box, the place in it, and what to draw. */
interface Drop {
  section: number;
  parent: string;
  at: number;
  /** The line between parts; null where the box itself is outlined (an empty box, a free grid). */
  line: Box | null;
  area: Box;
  refusal: TreeRefusal | null;
  /** The part would stay where it is: nothing is drawn or sent. */
  noop: boolean;
}

/** One mark on the way from a pressed element up to the section: a part's mark, or the slot (the root, `id` null). */
interface MarkLink {
  mark: Element;
  id: string | null;
}

let partDragEnded = false;

/** Whether this click only ends a part's drag (asked once per click by the frame's click handler). */
export function clickEndsPartDrag(): boolean {
  const ended = partDragEnded;
  partDragEnded = false;
  return ended;
}

function markSelector(id: string): string {
  return `[${PART_ATTRIBUTE}="${CSS.escape(id)}"]`;
}

function isSlot(element: Element): boolean {
  return element.hasAttribute("data-section-index");
}

/** What a mark draws: a part's mark is `display: contents` (its children have the boxes); the slot's, but its card. */
function drawnElements(mark: Element): Element[] {
  const children = [...mark.children];
  return isSlot(mark) ? children.filter((child) => !child.hasAttribute("data-editor-empty")) : children;
}

function markBox(mark: Element): Box | null {
  return unionBox(drawnElements(mark));
}

/**
 * The marks from `target` up to the section's slot, innermost first. The marks of one part's own drawing (a placed
 * component draws all its parts as its `use` part) count once, as the outermost of them.
 */
function markChain(slot: Element, target: Element): MarkLink[] {
  const chain: MarkLink[] = [];
  let mark = target.closest(`[${PART_ATTRIBUTE}]`);
  while (mark && slot.contains(mark)) {
    const id = mark.getAttribute(PART_ATTRIBUTE) ?? "";
    const last = chain[chain.length - 1];
    if (last && last.id === id) last.mark = mark;
    else chain.push({ mark, id });
    mark = mark.parentElement?.closest(`[${PART_ATTRIBUTE}]`) ?? null;
  }
  chain.push({ mark: slot, id: null });
  return chain;
}

/** The stored part a click on `target` inside `slot` chooses: the innermost one, the root box outside every mark. */
export function partAt(slot: Element, target: Element, root: Part): string {
  return markChain(slot, target)[0].id ?? root.id;
}

/** The mark of the part `id` that holds `target` (one list item's copy of a template part), else its first. */
function partMark(slot: Element, id: string, target: Element | null, root: Part): Element | null {
  if (id === root.id) return slot;
  const marks = [...slot.querySelectorAll(markSelector(id))];
  return marks.find((mark) => target !== null && mark.contains(target)) ?? marks[0] ?? null;
}

/**
 * The element whose words a double-click on `target` edits in place: the one holding only the words of part `id`
 * (a text's paragraph or heading, its link inside a clickable box, a button without an icon); null when there is
 * none (a rich text, a button with an icon), whose field then opens in the settings.
 */
export function wordsElement(slot: Element, id: string, target: Element, root: Part): HTMLElement | null {
  const mark = partMark(slot, id, target, root);
  if (!mark || mark === slot) return null;
  const holdsWords = (element: Element) => element.childNodes.length === 1 && element.firstChild?.nodeType === Node.TEXT_NODE;
  for (let element: Element | null = target; element && element !== mark; element = element.parentElement) {
    if (element instanceof HTMLElement && holdsWords(element)) return element;
  }
  // Pressed beside the words (a heading's padding): the part's only element of words.
  const candidates = [...mark.querySelectorAll("*")].filter(holdsWords);
  return candidates.length === 1 && candidates[0] instanceof HTMLElement ? candidates[0] : null;
}

/** The marks of a container's own children (not of their children's), in document order. */
function childMarks(container: Element): Element[] {
  return [...container.querySelectorAll(`[${PART_ATTRIBUTE}]`)].filter(
    (mark) => mark.parentElement?.closest(`[${PART_ATTRIBUTE}], [data-section-index]`) === container,
  );
}

/** The layout a box shows at the frame's width (the phone and tablet keep their own when set). */
function shownLayout(box: Part): string | undefined {
  if (box.kind !== "box") return undefined;
  const width = breakpointForWidth(window.innerWidth);
  if (width === "mobile") return box.phone?.layout ?? box.tablet?.layout ?? box.props?.layout;
  if (width === "tablet") return box.tablet?.layout ?? box.props?.layout;
  return box.props?.layout;
}

/** Whether a box's parts sit side by side: as drawn when it has two, else by its layout. */
function sideBySide(box: Part, boxes: readonly Box[]): boolean {
  if (boxes.length >= 2) {
    const [first, second] = boxes;
    return second.top < first.top + first.height - 1 && second.left >= first.left + first.width - 1;
  }
  const layout = shownLayout(box);
  return layout === "stack-h" || layout === "grid";
}

/** How far a document point is from a box (0 inside it). */
function distance(box: Box, x: number, y: number): number {
  const dx = Math.max(box.left - x, 0, x - (box.left + box.width));
  const dy = Math.max(box.top - y, 0, y - (box.top + box.height));
  return Math.hypot(dx, dy);
}

/** Whether a document point is within the edge zone of a box. */
function nearEdge(box: Box, x: number, y: number): boolean {
  const edge = EDGE_PX / scaleOf();
  return x - box.left < edge || box.left + box.width - x < edge || y - box.top < edge || box.top + box.height - y < edge;
}

/** The line before or after a part's box, across its box (side by side: a vertical line). */
function lineAt(child: Box, before: boolean, horizontal: boolean, area: Box): Box {
  const thickness = 3 / scaleOf();
  if (horizontal) {
    const x = before ? child.left : child.left + child.width;
    return { left: x - thickness / 2, top: child.top, width: thickness, height: child.height };
  }
  const y = before ? child.top : child.top + child.height;
  return { left: area.left, top: y - thickness / 2, width: area.width, height: thickness };
}

/** The ids the tree uses, for a new part's id while its refusal is asked. */
function idsOf(root: Part): Set<string> {
  return new Set(treeRows(root).map((row) => row.part.id));
}

/** The page's element at a client point, under the editor's chrome (the path chip may sit over a part). */
function pageElementAt(x: number, y: number): Element | null {
  return document.elementsFromPoint(x, y).find((element) => element.closest(`[${EDITOR_CHROME}]`) === null) ?? null;
}

/** Where a drag held at client point (x, y) over section `section` would land, or null outside its parts. */
function computeDrop(section: PartsSection, slot: Element, x: number, y: number, moving: Moving): Drop | null {
  const hit = pageElementAt(x, y);
  if (!hit || !slot.contains(hit)) return null;
  const { root } = section;
  const docX = x + window.scrollX;
  const docY = y + window.scrollY;
  const chain = markChain(slot, hit);
  const partOf = (link: MarkLink) => (link.id === null ? root : findPart(root, link.id));
  let level = chain.findIndex((link) => {
    const part = partOf(link);
    return part !== null && isContainer(part.kind);
  });
  if (level < 0) level = chain.length - 1;
  // Held over a box's own edge (not over one of its parts), the drop goes next to the box, in the box around it;
  // over a part of the box it stays in the box, so its last part's lower half drops as the box's last part.
  const box = markBox(chain[level].mark);
  if (level === 0 && chain.length > 1 && box && nearEdge(box, docX, docY)) level += 1;
  // A part held over itself lands beside itself (in its own box), never inside.
  const own = "id" in moving ? chain.findIndex((link) => link.id === moving.id) : -1;
  if (own >= 0 && level <= own) level = Math.min(own + 1, chain.length - 1);
  const container = chain[level];
  const containerPart = partOf(container);
  const area = markBox(container.mark);
  if (!containerPart || !area) return null;
  const parent = containerPart.id;
  const refusal = "id" in moving ? dropRefusal(root, parent, { id: moving.id }) : dropRefusal(root, parent, { part: newPart(moving.kind, idsOf(root)) });
  const sourceChildren = childrenOf(containerPart);
  const kids = childMarks(container.mark)
    .map((mark) => ({ id: mark.getAttribute(PART_ATTRIBUTE) ?? "", box: markBox(mark) }))
    .filter((kid): kid is { id: string; box: Box } => kid.box !== null);
  let at = sourceChildren.length;
  let line: Box | null = null;
  // A free grid takes a new part at its end (placed with the canvas afterwards); an empty box at its start.
  if (!isFreeGrid(containerPart) && kids.length > 0) {
    const horizontal = sideBySide(containerPart, kids.map((kid) => kid.box));
    const nearest = kids.reduce((best, kid) => (distance(kid.box, docX, docY) < distance(best.box, docX, docY) ? kid : best));
    const middle = horizontal ? nearest.box.left + nearest.box.width / 2 : nearest.box.top + nearest.box.height / 2;
    const before = (horizontal ? docX : docY) < middle;
    const index = Math.max(0, sourceChildren.findIndex((child) => child.id === nearest.id));
    at = before ? index : index + 1;
    line = lineAt(nearest.box, before, horizontal, area);
  }
  const noop = "id" in moving && isSamePlace(root, moving.id, parent, at);
  return { section: section.index, parent, at, line, area, refusal, noop };
}

/** The kind a held tile carries, read from its drag types (`partDragType`), or null for any other drag. */
function tileKind(types: readonly string[]): PartKind | null {
  const prefix = `${PART_DRAG_TYPE}-`;
  const type = types.find((candidate) => candidate.startsWith(prefix));
  const kind = type?.slice(prefix.length);
  return isPartKind(kind) ? kind : null;
}

function sendParts(message: Omit<PreviewPartsMessage, "source">) {
  toParent({ source: PREVIEW_PARTS, ...message });
}

/** Choose part `id` of section `index` (the side panel follows; the keyboard stays in the frame). */
export function pickPart(index: number, id: string) {
  toParent({ source: PREVIEW_PICK, index, field: PART_TARGET_PREFIX + id, keepPane: true });
}

/** A press that may become a part's drag. */
interface PartGesture {
  pointerId: number;
  section: PartsSection;
  slot: Element;
  part: string;
  name: string;
  startX: number;
  startY: number;
  started: boolean;
  drop: Drop | null;
}

/** What the window listeners of the layer read and set: its refs, its latest values and the state setters. */
interface LiveValues {
  sections: readonly PartsSection[];
  selected: PartsSelection | null;
  builder: boolean;
  names: Readonly<Record<string, string>>;
}

interface LayerContext {
  live: RefObject<LiveValues>;
  gesture: RefObject<PartGesture | null>;
  hovered: RefObject<Element | null>;
  marked: RefObject<Element | null>;
  pressed: RefObject<Element | null>;
  hoverRef: RefObject<HTMLDivElement | null>;
  tileTimer: RefObject<ReturnType<typeof setTimeout> | undefined>;
  setDrop: (drop: DropView | null) => unknown;
  setGhost: (ghost: GhostView | null) => unknown;
}

/** The slot of the selected «Σύνθεση», or null. */
function selectedSlot(live: LayerContext["live"]): Element | null {
  const current = live.current.selected;
  return current ? slotElement(current.index) : null;
}

function onPointerOver(context: LayerContext, event: PointerEvent) {
  const { live, hovered } = context;
  const slot = selectedSlot(live);
  const target = event.target instanceof Element ? event.target : null;
  const next = slot && target && slot.contains(target) ? target.closest(`[${PART_ATTRIBUTE}]`) : null;
  if (next === hovered.current) return;
  hovered.current = next;
  placeHover(context);
}

function placeHover(context: LayerContext) {
  const { live, hovered, marked, gesture, hoverRef } = context;
  const mark = hovered.current;
  const slot = selectedSlot(live);
  const show = mark !== null && slot !== null && mark !== marked.current && !gesture.current?.started;
  placeBox(hoverRef.current, show ? markBox(mark) : null);
}

function endGesture(context: LayerContext) {
  const { gesture, setDrop, setGhost } = context;
  gesture.current = null;
  document.documentElement.removeAttribute(DRAGGING_ATTRIBUTE);
  setDrop(null);
  setGhost(null);
}

function onPointerDown(context: LayerContext, event: PointerEvent) {
  const { live, pressed, gesture } = context;
  const { selected: current, builder: on } = live.current;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("[data-section-index]")) pressed.current = target;
  if (!on || !current || !event.isPrimary || event.button !== 0) return;
  const slot = slotElement(current.index);
  if (!target || !slot || !slot.contains(target)) return;
  // The free grid's canvas moves its own parts; a text being typed in keeps its caret.
  if (target.closest("[data-editor-canvas]") || (target instanceof HTMLElement && target.isContentEditable)) return;
  // A press inside the chosen part drags it (a box is dragged by any point of it); else the part pressed.
  const chosenMark = current.part === current.root.id ? null : partMark(slot, current.part, target, current.root);
  const id = chosenMark?.contains(target) ? current.part : partAt(slot, target, current.root);
  if (id === current.root.id) return;
  const part = findPart(current.root, id);
  gesture.current = {
    pointerId: event.pointerId,
    section: { index: current.index, root: current.root },
    slot,
    part: id,
    name: part ? ui(live.current.names[part.kind] ?? part.kind) : "",
    startX: event.clientX,
    startY: event.clientY,
    started: false,
    drop: null,
  };
}

function onPointerMove(context: LayerContext, event: PointerEvent) {
  const { live, gesture, hoverRef, setDrop, setGhost } = context;
  const current = gesture.current;
  if (!current || event.pointerId !== current.pointerId) return;
  const dx = event.clientX - current.startX;
  const dy = event.clientY - current.startY;
  if (!current.started && Math.hypot(dx, dy) < DRAG_START_DISTANCE) return;
  if (!current.started) {
    current.started = true;
    document.documentElement.setAttribute(DRAGGING_ATTRIBUTE, "");
    window.getSelection()?.removeAllRanges();
    if (event.target instanceof Element) {
      try {
        event.target.setPointerCapture(event.pointerId);
      } catch {
        // The pointer is already gone: the drag ends with it.
      }
    }
    if (live.current.selected?.part !== current.part) pickPart(current.section.index, current.part);
    placeBox(hoverRef.current, null);
  }
  event.preventDefault();
  if (event.clientY < SCROLL_ZONE_PX) window.scrollBy(0, -SCROLL_STEP_PX);
  else if (event.clientY > window.innerHeight - SCROLL_ZONE_PX) window.scrollBy(0, SCROLL_STEP_PX);
  current.drop = computeDrop(current.section, current.slot, event.clientX, event.clientY, { id: current.part });
  setGhost({ x: event.clientX + window.scrollX, y: event.clientY + window.scrollY, name: current.name });
  setDrop(current.drop && !current.drop.noop ? { line: current.drop.line, area: current.drop.area, refusal: current.drop.refusal } : null);
}

function onPointerUp(context: LayerContext, event: PointerEvent) {
  const { gesture } = context;
  const current = gesture.current;
  if (!current || event.pointerId !== current.pointerId) return;
  const target = current.drop;
  partDragEnded = current.started;
  endGesture(context);
  if (!current.started || !target || target.noop || target.refusal) return;
  sendParts({ index: target.section, op: "move", part: current.part, parent: target.parent, at: target.at });
}

function onPointerCancel(context: LayerContext, event: PointerEvent) {
  const { gesture } = context;
  if (gesture.current && event.pointerId === gesture.current.pointerId) endGesture(context);
}

function onDragStart(context: LayerContext, event: DragEvent) {
  const { live } = context;
  // A picture or link of the selected «Σύνθεση» is moved by the builder, not by the browser's drag and drop.
  const slot = live.current.builder ? selectedSlot(live) : null;
  if (slot && event.target instanceof Node && slot.contains(event.target)) event.preventDefault();
}

/** A tile of «Δομικά στοιχεία» held over the frame: the drop it would make, or null. */
function tileDrop(context: LayerContext, event: DragEvent): Drop | null {
  const { live } = context;
  if (!live.current.builder || !event.dataTransfer) return null;
  const kind = tileKind([...event.dataTransfer.types]);
  if (!kind) return null;
  const hit = pageElementAt(event.clientX, event.clientY);
  const slot = hit?.closest("[data-section-index]");
  const index = slot ? Number(slot.getAttribute("data-section-index")) : -1;
  const section = live.current.sections.find((candidate) => candidate.index === index);
  return slot && section ? computeDrop(section, slot, event.clientX, event.clientY, { kind }) : null;
}

function onDragOver(context: LayerContext, event: DragEvent) {
  const { tileTimer, setDrop } = context;
  const found = tileDrop(context, event);
  clearTimeout(tileTimer.current);
  tileTimer.current = setTimeout(() => setDrop(null), TILE_LINGER_MS);
  setDrop(found ? { line: found.line, area: found.area, refusal: found.refusal } : null);
  // Only a place that takes the part lets the tile go (the pointer shows «no drop» elsewhere).
  if (!found || found.refusal) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
}

function onDrop(context: LayerContext, event: DragEvent) {
  const { tileTimer, setDrop } = context;
  const found = tileDrop(context, event);
  const kind = event.dataTransfer ? tileKind([...event.dataTransfer.types]) : null;
  clearTimeout(tileTimer.current);
  setDrop(null);
  if (!found || !kind) return;
  event.preventDefault();
  if (found.refusal) return;
  sendParts({ index: found.section, op: "insert", kind, parent: found.parent, at: found.at });
}

/** The window listeners of the layer, registered once: the pointer over parts, a part's drag, and a tile dragged in. */
function usePartsListeners({ live, gesture, hovered, marked, pressed, hoverRef, tileTimer, setDrop, setGhost }: LayerContext) {
  useEffect(() => {
    const context = { live, gesture, hovered, marked, pressed, hoverRef, tileTimer, setDrop, setGhost };
    const onOver = (event: PointerEvent) => onPointerOver(context, event);
    const onDown = (event: PointerEvent) => onPointerDown(context, event);
    const onMove = (event: PointerEvent) => onPointerMove(context, event);
    const onUp = (event: PointerEvent) => onPointerUp(context, event);
    const onCancel = (event: PointerEvent) => onPointerCancel(context, event);
    const onStart = (event: DragEvent) => onDragStart(context, event);
    const onOverTile = (event: DragEvent) => onDragOver(context, event);
    const onDropTile = (event: DragEvent) => onDrop(context, event);
    window.addEventListener("pointerover", onOver, { passive: true });
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onCancel, true);
    window.addEventListener("dragstart", onStart, true);
    window.addEventListener("dragover", onOverTile);
    window.addEventListener("drop", onDropTile);
    const timer = tileTimer;
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("pointerover", onOver);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onCancel, true);
      window.removeEventListener("dragstart", onStart, true);
      window.removeEventListener("dragover", onOverTile);
      window.removeEventListener("drop", onDropTile);
      document.documentElement.removeAttribute(DRAGGING_ATTRIBUTE);
    };
  }, [live, gesture, hovered, marked, pressed, hoverRef, tileTimer, setDrop, setGhost]);
}

export function PartsLayer({
  sections,
  selected,
  builder,
  names,
  keyHandlerRef,
}: {
  /** Every «Σύνθεση» of the page the builder may change (a tile may land in any). */
  sections: readonly PartsSection[];
  selected: PartsSelection | null;
  builder: boolean;
  /** Part kind → Greek name (`PreviewEditorState.partNames`). */
  names: Readonly<Record<string, string>>;
  keyHandlerRef: RefObject<PartsKeyHandler | null>;
}) {
  const hoverRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLDivElement>(null);
  const hovered = useRef<Element | null>(null);
  /** The element last pressed in the section: of a list's template part, the item's copy it was pressed on. */
  const pressed = useRef<Element | null>(null);
  const marked = useRef<Element | null>(null);
  const gesture = useRef<PartGesture | null>(null);
  const tileTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [drop, setDrop] = useState<DropView | null>(null);
  const [ghost, setGhost] = useState<GhostView | null>(null);

  const live = useRef({ sections, selected, builder, names });
  useLayoutEffect(() => {
    live.current = { sections, selected, builder, names };
  });

  const nameOf = (part: Part | null, root: Part) => {
    if (!part) return "";
    return part.id === root.id ? ui("Ενότητα") : ui(names[part.kind] ?? part.kind);
  };

  // The chosen part's outline, its chip and mark, and the part under the pointer.
  useMeasureLoop(() => {
    const slot = selected ? slotElement(selected.index) : null;
    const isRoot = selected !== null && selected.part === selected.root.id;
    const mark = slot && selected && !isRoot ? partMark(slot, selected.part, pressed.current, selected.root) : null;
    if (marked.current !== mark) {
      marked.current?.removeAttribute(SELECTED_ATTRIBUTE);
      mark?.setAttribute(SELECTED_ATTRIBUTE, "");
      marked.current = mark;
    }
    const box = slot && selected ? markBox(isRoot ? slot : (mark ?? slot)) : null;
    placeBox(selectedRef.current, isRoot ? null : box);
    const chip = chipRef.current;
    if (chip) {
      chip.hidden = box === null;
      if (box) {
        const gap = 4 / scaleOf();
        const height = chip.offsetHeight;
        // Under the section's own toolbar row when the root is chosen; else just above the part.
        const top = isRoot ? box.top + gap : box.top - height - gap >= 0 ? box.top - height - gap : box.top + gap;
        const maxLeft = window.scrollX + document.documentElement.clientWidth - chip.offsetWidth - gap;
        chip.style.top = `${top}px`;
        chip.style.left = `${Math.max(window.scrollX + gap, Math.min(box.left, maxLeft))}px`;
      }
    }
    const hoverMark = hovered.current?.isConnected && slot?.contains(hovered.current) ? hovered.current : null;
    const showHover = hoverMark !== null && hoverMark !== mark && !gesture.current?.started;
    placeBox(hoverRef.current, showHover ? markBox(hoverMark) : null);
  });

  usePartsListeners({ live, gesture, hovered, marked, pressed, hoverRef, tileTimer, setDrop, setGhost });

  // Unmount: the chosen part is no longer marked.
  useEffect(() => {
    const current = marked;
    return () => current.current?.removeAttribute(SELECTED_ATTRIBUTE);
  }, []);

  // The frame asks the builder about every key after the canvas (`PreviewApp`'s listener).
  useLayoutEffect(() => {
    keyHandlerRef.current = (event) => {
      if (!selected) return false;
      const isRoot = selected.part === selected.root.id;
      if (event.key === "Escape" && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
        // Esc chooses the box around; on the root box it leaves the section to the editor (deselect).
        if (gesture.current) {
          gesture.current = null;
          document.documentElement.removeAttribute(DRAGGING_ATTRIBUTE);
          setDrop(null);
          setGhost(null);
          return true;
        }
        if (isRoot) return false;
        const parents = ancestorIds(selected.root, selected.part);
        pickPart(selected.index, parents[parents.length - 1] ?? selected.root.id);
        return true;
      }
      if (!builder) return false;
      const key = builderKey(event, isApplePlatform(navigator.platform || navigator.userAgent));
      if (!key || (isRoot && key !== "paste")) return false;
      sendParts({ index: selected.index, op: key, part: selected.part });
      return true;
    };
    return () => {
      keyHandlerRef.current = null;
    };
  });

  const path = selected ? [...ancestorIds(selected.root, selected.part), selected.part] : [];
  return (
    <div {...{ [EDITOR_CHROME]: "" }}>
      <style href="admin-parts-layer" precedence="default">
        {LAYER_STYLES}
      </style>
      <div ref={hoverRef} className="parts-box parts-box-hover" hidden />
      <div ref={selectedRef} className="parts-box parts-box-selected" hidden />
      {drop ? <PartsLayerDrop drop={drop} /> : null}
      {ghost ? <PartsLayerGhost ghost={ghost} /> : null}
      <PartsLayerChip chipRef={chipRef} selected={selected} path={path} nameOf={nameOf} onPick={pickPart} />
    </div>
  );
}

// The editor's accent (`#4f46e5`) for the outlines and the drop line, its danger red for a refusing box. Every size
// is divided by the frame's scale `--k` (see `preview-overlay.tsx`).
const LAYER_STYLES = `
li.flex-col > [data-part] > * { flex: 1 1 0%; }
/* A box with nothing in it yet has no height on the site: the editor gives it a striped box, so a part can be
   dropped into it and it can be chosen. Editor only: the site is unchanged. */
[data-part] > div:empty:not([aria-hidden]) { min-height: calc(48px / var(--k, 1)); min-width: min(100%, calc(160px / var(--k, 1))); outline: calc(1px / var(--k, 1)) dashed rgba(37, 99, 235, 0.6); outline-offset: -1px; background: repeating-linear-gradient(135deg, rgba(37, 99, 235, 0.1) 0 calc(6px / var(--k, 1)), transparent 0 calc(12px / var(--k, 1))); }
[data-editor-canvas] [data-editor-editing] { -webkit-user-select: text; user-select: text; cursor: text; }
[data-editor-part-selected] > * { touch-action: none; }
:root[data-editor-part-dragging], :root[data-editor-part-dragging] * { -webkit-user-select: none; user-select: none; cursor: grabbing; }
.parts-box, .parts-drop-area, .parts-drop-line, .parts-drop-reason, .parts-ghost { position: absolute; z-index: 2147483000; box-sizing: border-box; pointer-events: none; margin: 0; }
.parts-box[hidden], .parts-chip[hidden] { display: none; }
/* While a part is dragged the chip steps aside: the drop line is what matters. */
:root[data-editor-part-dragging] .parts-chip { visibility: hidden; }
.parts-box-hover { border: calc(1px / var(--k, 1)) dashed #4f46e5; }
.parts-box-selected { border: calc(2px / var(--k, 1)) solid #4f46e5; box-shadow: 0 0 0 calc(1px / var(--k, 1)) #fff; }
.parts-drop-area { border: calc(2px / var(--k, 1)) dashed #4f46e5; background: rgba(79, 70, 229, 0.06); }
.parts-drop-refused { border-color: #b91c1c; background: rgba(185, 28, 28, 0.08); }
.parts-drop-line { background: #4f46e5; border-radius: calc(2px / var(--k, 1)); box-shadow: 0 0 0 calc(1px / var(--k, 1)) #fff; }
.parts-drop-reason { transform: translateY(-100%); padding: calc(2px / var(--k, 1)) calc(8px / var(--k, 1)); border-radius: calc(4px / var(--k, 1)); background: #b91c1c; color: #fff; font: 600 calc(12px / var(--k, 1)) / 1.4 system-ui, sans-serif; white-space: nowrap; }
.parts-ghost { transform: translate(calc(12px / var(--k, 1)), calc(12px / var(--k, 1))); padding: calc(4px / var(--k, 1)) calc(10px / var(--k, 1)); border-radius: 999px; background: #4f46e5; color: #fff; font: 600 calc(12px / var(--k, 1)) / 1.4 system-ui, sans-serif; white-space: nowrap; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); }
.parts-chip { position: absolute; z-index: 2147483001; display: flex; flex-wrap: wrap; align-items: center; gap: calc(2px / var(--k, 1)); max-width: calc(100vw - 24px / var(--k, 1)); padding: calc(2px / var(--k, 1)) calc(4px / var(--k, 1)); border-radius: calc(6px / var(--k, 1)); background: #1e3a8a; color: #fff; font: 500 calc(12px / var(--k, 1)) / 1.2 system-ui, sans-serif; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); }
.parts-chip-step { display: inline-flex; align-items: center; gap: calc(2px / var(--k, 1)); }
.parts-chip button { min-height: calc(28px / var(--k, 1)); padding: 0 calc(6px / var(--k, 1)); border: 0; border-radius: calc(4px / var(--k, 1)); background: transparent; color: inherit; font: inherit; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
.parts-chip button:hover, .parts-chip button:focus-visible { background: rgba(255, 255, 255, 0.2); }
.parts-chip button:focus-visible { outline: calc(2px / var(--k, 1)) solid #fff; outline-offset: calc(-2px / var(--k, 1)); }
.parts-chip-current { padding: 0 calc(6px / var(--k, 1)); font-weight: 700; }
@media (pointer: coarse) { .parts-chip button { min-height: calc(44px / var(--k, 1)); } }
`;
