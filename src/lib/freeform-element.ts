import { Animation } from "@/lib/animation/schema";
import { isRecord } from "@/lib/is-record";
import type { FreeformElement } from "@/lib/schema";

/*
 * One stored «Ελεύθερη διάταξη» element read defensively (plan 15 task 9): a section's `props` is
 * `Record<string, unknown>`, so `props.elements` has no fixed shape in `schema.ts`. A pure module, so the public
 * renderer (the freeform preset) never imports the `/admin` editor's own copy (`animations-behaviors.tsx`).
 */

const NULL_LAYOUT_OVERRIDE = { x: null, y: null, w: null, h: null, order: null, hidden: false } as const;

/** One device's stored placement, or null when the element has none for it. */
function devicePlacement(layout: Record<string, unknown>, key: "desktop" | "tablet" | "mobile"): FreeformElement["layout"]["desktop"] | null {
  const stored = isRecord(layout[key]) ? layout[key] : null;
  if (!stored) return null;
  return {
    x: typeof stored.x === "number" ? stored.x : null,
    y: typeof stored.y === "number" ? stored.y : null,
    w: typeof stored.w === "number" ? stored.w : null,
    h: typeof stored.h === "number" ? stored.h : null,
    order: typeof stored.order === "number" ? stored.order : null,
    hidden: stored.hidden === true,
  };
}

/** `unknown` -> a `FreeformElement`: anything missing or of the wrong type takes its plain default. */
export function normalizeFreeformElement(raw: unknown): FreeformElement {
  const element = isRecord(raw) ? raw : {};
  const layout = isRecord(element.layout) ? element.layout : {};
  const animations = isRecord(layout.animations) ? layout.animations : {};
  // RS-ANIM-02: the element's `animation` passes through when it parses; an invalid one is dropped (the editor's check reports it).
  const animation = Animation.safeParse(layout.animation);
  return {
    id: typeof element.id === "string" && element.id ? element.id : "el",
    type: typeof element.type === "string" ? (element.type as FreeformElement["type"]) : "text",
    props: isRecord(element.props) ? element.props : {},
    layout: {
      desktop: devicePlacement(layout, "desktop") ?? NULL_LAYOUT_OVERRIDE,
      tablet: devicePlacement(layout, "tablet") ?? NULL_LAYOUT_OVERRIDE,
      mobile: devicePlacement(layout, "mobile") ?? NULL_LAYOUT_OVERRIDE,
      animations: {
        hover: animations.hover === "lift" || animations.hover === "glow" ? animations.hover : "none",
        entrance: animations.entrance === "fade" || animations.entrance === "slide-up" ? animations.entrance : "none",
        scroll: animations.scroll === "fade-in" ? "fade-in" : "none",
      },
      ...(animation.success ? { animation: animation.data } : {}),
    },
    modalBlockId: typeof element.modalBlockId === "string" ? element.modalBlockId : null,
  };
}
