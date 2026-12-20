"use client";

import { CircleAlert, CircleCheck, Info, type LucideIcon } from "lucide-react";
import { useEffect, type RefObject } from "react";
import { toastPlace, type ToastTone } from "@/lib/toast-rules";
import { BOTTOM_LAYERS_SELECTOR, type ScreenBox } from "../shell/use-notice";

/** The screen boxes of the docked bottom layers that have a size (a hidden one has none). */
function bottomLayerBoxes(): ScreenBox[] {
  return [...document.querySelectorAll(BOTTOM_LAYERS_SELECTOR)].map((layer) => layer.getBoundingClientRect()).filter((box) => box.width > 0 && box.height > 0);
}

/** Writes the toast's place; `area` null means the whole window. */
function placeToast(toast: HTMLElement | null, area: ScreenBox | null): void {
  if (toast === null) return;
  const windowBox = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  const place = toastPlace(area ?? windowBox, bottomLayerBoxes(), window.innerWidth, window.innerHeight);
  toast.style.right = `${place.right}px`;
  toast.style.bottom = `${place.bottom}px`;
  toast.style.maxWidth = `${place.maxWidth}px`;
}

/**
 * While `active`, keeps the fixed `element` at the lower right of the area `areaOf` gives (null: the window), above the
 * docked trays and sheets that stand at the same corner. It places on mount, on a window resize and when the page's size
 * changes (a tray or a sheet opening); there is no timer.
 */
export function useToastPlace(element: RefObject<HTMLElement | null>, areaOf: () => ScreenBox | null, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const place = () => placeToast(element.current, areaOf());
    place();
    window.addEventListener("resize", place);
    const observer = new ResizeObserver(place);
    observer.observe(document.body);
    return () => {
      window.removeEventListener("resize", place);
      observer.disconnect();
    };
  }, [element, areaOf, active]);
}

const TOAST_ICONS: Record<ToastTone, LucideIcon> = { ok: CircleCheck, error: CircleAlert, info: Info };

/** A toast's status icon, for a screen that draws the toast's look around its own always-mounted live regions. */
export function ToastIcon({ tone }: { tone: ToastTone }) {
  const Icon = TOAST_ICONS[tone];
  return <Icon className="kit-toast-icon" aria-hidden="true" size={20} />;
}
