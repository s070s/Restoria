"use client";

import { type FocusEvent, useCallback, useEffect, useRef, useState } from "react";
import type { Content } from "@/lib/schema";
import { TOAST_SUCCESS_MS } from "@/lib/toast-time";
import type { CommitOptions } from "../editor-context";
import type { Notice } from "./shell-types";

interface NoticeOptions {
  content: Content;
  readOnly: boolean;
  /** The working document is a version only looked at (`PersistenceSnapshot.previewing`). */
  previewing: boolean;
  setContentStep: (next: Content) => void;
  undo: () => void;
  announce: (text: string) => void;
}

/**
 * The notice to draw: the last one while the document is still the one it is about. The bar of a looked-at version
 * goes once that version is no longer only looked at (a save keeps it), as it would offer «Επαναφορά» for nothing.
 */
export function visibleNotice(notice: Notice | null, content: Content, previewing: boolean): Notice | null {
  if (!notice || notice.doc !== content) return null;
  if (notice.previewedVersion !== undefined && !previewing) return null;
  return notice;
}

/**
 * How long a floating notice without an action stays: the toast's time. A notice with an action («Αναίρεση» or other)
 * stays until it is closed (RS-UI-E01; WCAG 2.2.1), see `noticeStays`.
 */
export const NOTICE_VISIBLE_MS = TOAST_SUCCESS_MS;
/** How often the timer of a floating notice looks at the clock. */
const NOTICE_TICK_MS = 500;

/** Whether a notice stays until it is closed: any notice with an action. */
export function noticeStays(notice: Notice): boolean {
  return notice.action !== undefined || notice.secondAction !== undefined;
}

/** Whether a floating notice has been shown long enough to go; never while it is hovered or holds the keyboard. */
export function noticeExpired(shownAt: number, now: number, held: boolean): boolean {
  return !held && now - shownAt >= NOTICE_VISIBLE_MS;
}

/**
 * Whether a notice is drawn over the page (the commit line with «Αναίρεση», the restored-version line) instead of in
 * the sticky bar's flow: it then adds nothing to the bar's height, so the preview does not jump (B3-14). Warnings,
 * the bar of a version only looked at and lines with two buttons stay in the flow: they must not vanish.
 */
export function noticeFloats(notice: Notice): boolean {
  if (notice.kind === "warn") return false;
  return notice.previewedVersion === undefined && notice.secondAction === undefined;
}

/**
 * The layers docked at the bottom of the screen that a floating notice must stand above, never in front of: the docked
 * «Τι λείπει» bar, the activity tray, the inspector's bottom sheet (beside the preview on a wide screen, so it is left
 * out there by its place) and the phone's save strip above that sheet. The publish trays' stack is one of them: on a
 * phone it is folded to its one-line summary, with every `.kit-tray` in it hidden.
 */
export const BOTTOM_LAYERS_SELECTOR = ".cp-missing-dock:not([hidden]), .kit-tray, .cp-tray-stack, .editor-inspector, .kit-save-strip";
/**
 * The preview page's own controls at its bottom centre, read inside its frame while its controls are not at its top
 * (`data-editor-controls-top`, under 900 px): the «Διάταξη» bar of a freeform section and the page's notice line.
 */
export const PREVIEW_BOTTOM_LAYERS_SELECTOR = ".canvas-toolbar, .editor-notice";
/** The room between the floating notice and the preview's sides, the screen's bottom or the layer it stands on, in px. */
export const FLOAT_NOTICE_MARGIN = 12;

/** A box on the screen in CSS px from the viewport's top left (the sides of a `DOMRect`). */
export interface ScreenBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Where the floating notice goes: the centre of its line, its widest, and how far its bottom is from the screen's bottom. */
interface FloatingNoticePlace {
  center: number;
  maxWidth: number;
  bottom: number;
}

/**
 * The floating notice's place (UXF2 E2E gate): at the bottom of the preview's visible part, inside its width, and above
 * every bottom layer that lies over the preview there. Hung over the top of the preview it covered the selected section's
 * toolbar, the very buttons the Owner needs after a move («Ρυθμίσεις ενότητας», «Μετακίνηση πάνω»). A layer that starts
 * at or above the preview's top is beside it, not under the notice.
 */
export function floatingNoticePlace(preview: ScreenBox, layers: readonly ScreenBox[], viewportHeight: number): FloatingNoticePlace {
  const visibleBottom = Math.min(preview.bottom, viewportHeight);
  const overPreview = layers.filter(
    (layer) => layer.left < preview.right && layer.right > preview.left && layer.top > preview.top && layer.top < visibleBottom,
  );
  const floor = Math.min(visibleBottom, ...overPreview.map((layer) => layer.top));
  return {
    center: (preview.left + preview.right) / 2,
    maxWidth: Math.max(0, preview.right - preview.left - 2 * FLOAT_NOTICE_MARGIN),
    bottom: viewportHeight - floor + FLOAT_NOTICE_MARGIN,
  };
}

/**
 * Whether a floating notice `noticeHeight` tall fits between the preview's visible top and its `place`. When it does not
 * (a bottom sheet taller than the preview's room), it is hidden: a notice under a layer must not keep buttons the
 * keyboard can reach unseen (WCAG 2.4.11). Its undo stays on ↶ and Ctrl+Z.
 */
export function floatingNoticeFits(place: Pick<FloatingNoticePlace, "bottom">, preview: ScreenBox, noticeHeight: number, viewportHeight: number): boolean {
  const floor = viewportHeight - place.bottom + FLOAT_NOTICE_MARGIN;
  const visibleTop = Math.max(preview.top, 0);
  return floor - FLOAT_NOTICE_MARGIN - noticeHeight >= visibleTop;
}

/** How many screen px one CSS px of the preview's frame takes (the page is scaled down to fit a narrow pane). */
export function frameScale(screenWidth: number, cssWidth: number): number {
  if (cssWidth <= 0 || screenWidth <= 0) return 1;
  return screenWidth / cssWidth;
}

/** A box inside the preview's frame (frame px from the frame's viewport) as a box on the screen. */
export function frameBoxToScreen(frame: ScreenBox, scale: number, inner: ScreenBox): ScreenBox {
  return {
    left: frame.left + inner.left * scale,
    right: frame.left + inner.right * scale,
    top: frame.top + inner.top * scale,
    bottom: frame.top + inner.bottom * scale,
  };
}

/** Whether the point (`x`, `y`) on the screen is inside `box` (a point that is not a number is nowhere). */
export function boxContainsPoint(box: ScreenBox, x: number, y: number): boolean {
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

/** What keeps a notice from going: the pointer over it, the keyboard in it, apart, so one leaving does not free it. */
export type NoticeHoldSource = "pointer" | "focus";
interface NoticeHold {
  notice: Notice | null;
  pointer: boolean;
  focus: boolean;
}
export const NO_NOTICE_HOLD: NoticeHold = { notice: null, pointer: false, focus: false };

/** The hold after the pointer or the keyboard came onto (`held`) or left a notice; a new notice starts free. */
export function nextNoticeHold(hold: NoticeHold, notice: Notice | null, source: NoticeHoldSource, held: boolean): NoticeHold {
  const start = hold.notice === notice ? hold : { ...NO_NOTICE_HOLD, notice };
  return { ...start, [source]: held };
}

/**
 * The pointer and focus handlers of an element that draws the notice (the bar's floating line, the settings sheet's
 * copy): its wait holds while either is on it. Focus moving between its own buttons does not let it go.
 */
export function noticeHoldHandlers(onHoldNotice: (source: NoticeHoldSource, held: boolean) => void) {
  return {
    onMouseEnter: () => onHoldNotice("pointer", true),
    onMouseLeave: () => onHoldNotice("pointer", false),
    ...noticeFocusHoldHandlers(onHoldNotice),
  };
}

/**
 * The focus half of `noticeHoldHandlers`: the floating notice's sentence lets the pointer through, so its own mouse
 * events would fire over its buttons only; the pointer over it is followed on the windows instead.
 */
export function noticeFocusHoldHandlers(onHoldNotice: (source: NoticeHoldSource, held: boolean) => void) {
  return {
    onFocus: () => onHoldNotice("focus", true),
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      onHoldNotice("focus", false);
    },
  };
}

/** Whether `notice` waits: the pointer is over it or the keyboard is in it. */
export function noticeIsHeld(hold: NoticeHold, notice: Notice | null): boolean {
  if (notice === null || hold.notice !== notice) return false;
  return hold.pointer || hold.focus;
}

/**
 * The notice line under the bar (DESIGN §4.6): the last action's notice, shown while the document is still the one
 * it is about, a way to put the keyboard on its action («Αναίρεση») once it is drawn, and `commit`, which makes a
 * changed document the document with that notice.
 */
export function useNotice({ content, readOnly, previewing, setContentStep, undo, announce }: NoticeOptions) {
  const [notice, setNotice] = useState<Notice | null>(null);
  // The notice the Owner closed, or that ran out its time, and the one the pointer or keyboard is on (the timer waits).
  const [goneNotice, setGoneNotice] = useState<Notice | null>(null);
  const [hold, setHold] = useState<NoticeHold>(NO_NOTICE_HOLD);
  const currentNotice = visibleNotice(notice, content, previewing);
  const shownNotice = currentNotice !== null && currentNotice === goneNotice ? null : currentNotice;
  const timedNotice = shownNotice !== null && noticeFloats(shownNotice) && !noticeStays(shownNotice) ? shownNotice : null;
  const held = noticeIsHeld(hold, timedNotice);
  useEffect(() => {
    if (timedNotice === null || held) return;
    // A fresh 6 s each time the notice is let go of.
    const shownAt = Date.now();
    const timer = window.setInterval(() => {
      if (noticeExpired(shownAt, Date.now(), false)) setGoneNotice(timedNotice);
    }, NOTICE_TICK_MS);
    return () => window.clearInterval(timer);
  }, [timedNotice, held]);
  const dismissNotice = useCallback(() => setGoneNotice(shownNotice), [shownNotice]);
  const holdNotice = useCallback(
    (source: NoticeHoldSource, isHeld: boolean) => setHold((current) => nextNoticeHold(current, shownNotice, source, isHeld)),
    [shownNotice],
  );
  // Bumped when keyboard focus should go to the notice's action («Αναίρεση»): see `onAction`.
  const noticeActionRef = useRef<HTMLButtonElement>(null);
  const [noticeFocus, setNoticeFocus] = useState(0);
  useEffect(() => {
    if (noticeFocus > 0) noticeActionRef.current?.focus();
  }, [noticeFocus]);

  /** `EditorContextValue.commit`: makes a changed document the document, says what happened and offers «Αναίρεση». */
  const commit = useCallback(
    (doc: Content, text: string, options?: CommitOptions) => {
      if (readOnly) return;
      setContentStep(doc);
      announce(text);
      setNotice({ kind: "info", text, action: { label: "Αναίρεση", run: undo }, doc });
      if (options?.focusUndo) setNoticeFocus((n) => n + 1);
    },
    [readOnly, setContentStep, announce, setNotice, undo],
  );

  return { setNotice, shownNotice, noticeActionRef, setNoticeFocus, commit, dismissNotice, holdNotice };
}
