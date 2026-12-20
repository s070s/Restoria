import type { ReactNode } from "react";
import { CalBookingSlot } from "@/components/sections/cal-booking-slot";
import type { IslandName } from "@/lib/parts/recipes";
import type { RenderContext } from "./context";

/*
 * The client islands a preset's box may be (plan 42 phase 3, DESIGN-PHASES-2-5 §3.6): today's own client component,
 * placed by the part and fed from the site's data (`PartsData`), never redrawn. Engine-only: a stored tree has none.
 */

/** One island, by name. */
export function renderIsland(name: IslandName, key: string, context: RenderContext): ReactNode {
  switch (name) {
    case "cal-booking":
      // `later` is sent only when true: the page's own slot keeps exactly the props (and RSC payload) it always had.
      return <CalBookingSlot key={key} calcom={context.data.calcom} {...(context.data.laterBookingSlot ? { later: true } : {})} />;
  }
}
