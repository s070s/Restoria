import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { NO_SITE_DATA, withSiteMotion, type CalcomAccount } from "@/lib/parts/parts-data";
import { calBookingPreset } from "@/lib/parts/presets/cal-booking";

/**
 * Cal.com's inline booking widget as a section (plan 18 §2 task 1): the section's box, drawn from its preset tree
 * (plan 42 phase 3, `calBookingPreset`), around the client island that loads the widget (`CalBookingSlot`). Nothing at
 * all while `integrations.calcom` lacks either half; in the editor's preview the island shows a placeholder instead.
 */
export function CalBooking({ calcom, later = false, components, section }: { calcom: CalcomAccount; later?: boolean } & SiteMotion) {
  // The section has no heading of its own. `later`: not the page's first booking slot, so it gives up the link-target id.
  return drawPreset(calBookingPreset(calcom), "h2", withSiteMotion({ ...NO_SITE_DATA, calcom, laterBookingSlot: later }, { components, section }));
}
