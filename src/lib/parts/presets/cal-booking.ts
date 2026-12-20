import type { CalcomAccount } from "../parts-data";
import { CAL_BOOKING_SECTION_CLASS, type PresetTree } from "../recipes";

/*
 * `cal-booking` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2 and §3.6): the section's box around today's
 * Cal.com island, which the part only places (`IslandName`). Drawn byte for byte like the section's old markup
 * (`parts-equivalence-wave-c.test.ts` proves it).
 */

/** The section as a part tree, or null while Cal.com is not set up (no placeholder, no partial widget, as today). */
export function calBookingPreset({ username, eventType }: CalcomAccount): PresetTree | null {
  if (!username || !eventType) return null;
  return {
    tree: { id: "cal-booking", kind: "box", children: [{ id: "cal-booking-slot", kind: "box" }] },
    recipes: {
      "cal-booking": CAL_BOOKING_SECTION_CLASS,
      "cal-booking-slot": { className: "", island: "cal-booking" },
    },
  };
}
