"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { dialogStack } from "@/lib/dialog-stack";
import { ui } from "@/lib/ui-text";
import { KitStyles } from "./kit-styles";
import { useEscapeLayer } from "./use-escape-layer";

/** The gap between the anchor and the popover, and the popover and the window's edge, in CSS pixels. */
const ANCHOR_GAP = 6;
const EDGE_GAP = 8;

const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

interface PopoverProps {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  /** The popover's accessible name (Greek). */
  label: string;
  children?: ReactNode;
}

/** Where the popover goes: under the anchor, its left edge on the anchor's, kept inside the window. */
export function placeUnder(anchor: HTMLElement, popover: HTMLElement): { top: number; left: number } {
  const anchorBox = anchor.getBoundingClientRect();
  const width = popover.offsetWidth;
  const largestLeft = window.innerWidth - width - EDGE_GAP;
  return { top: anchorBox.bottom + ANCHOR_GAP, left: Math.max(EDGE_GAP, Math.min(anchorBox.left, largestLeft)) };
}

/**
 * Whether the window just lost focus to a frame inside it (the preview): a press in an iframe never reaches the page's
 * own listeners, but the window blurs and the iframe becomes the active element. Another tab or window leaves the
 * active element as it was.
 */
export function focusIsInFrame(active: { tagName?: string } | null): boolean {
  return active?.tagName === "IFRAME";
}

/**
 * A non-modal panel under a button (plan 62 Phase 5: «Ενότητες», row menus): the rest of the page stays usable.
 * When it opens, focus moves to its first control; Esc closes it and returns focus to the anchor; a press outside
 * it (and outside the anchor, which toggles it itself) closes it too (a press in the preview frame included).
 */
export function Popover(props: PopoverProps) {
  if (!props.open) return null;
  return <PopoverPanel {...props} />;
}

function PopoverPanel({ anchorRef, onClose, label, children }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const panel = ref.current;
    if (!anchor || !panel) return;
    const place = () => setPosition(placeUnder(anchor, panel));
    // The bars can scroll away (a phone, a short window) while the popover is fixed: it follows its anchor. A scroll
    // inside the popover itself moves nothing.
    const follow = (event: Event) => {
      if (event.target instanceof Node && panel.contains(event.target)) return;
      place();
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", follow, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", follow, true);
    };
  }, [anchorRef]);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  }, []);

  // The latest `onClose` for the press outside, so a new callback each render does not re-add the listener.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  // Esc is the dialog stack's (`src/lib/dialog-stack.ts`): it reaches this popover only while it is the top layer,
  // so a dialog or a row menu opened over it keeps its own Esc.
  const layer = useEscapeLayer(() => {
    closeRef.current();
    anchorRef.current?.focus();
  });

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target || ref.current?.contains(target) || anchorRef.current?.contains(target)) return;
      // A press inside a dialog opened over the popover is that dialog's, not a press outside the popover.
      if (!dialogStack.isTop(layer)) return;
      closeRef.current();
    };
    // A press in the preview frame is the same «outside» press, which the page never sees.
    const onWindowBlur = () => {
      if (focusIsInFrame(document.activeElement) && dialogStack.isTop(layer)) closeRef.current();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [anchorRef, layer]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={ui(label)}
      className="kit-popover"
      data-popover=""
      // Hidden until measured, so it never flashes at the window's corner.
      style={position ? { top: position.top, left: position.left } : { top: 0, left: 0, visibility: "hidden" }}
    >
      <KitStyles />
      {children}
    </div>
  );
}
