import type { MobileMenuStyle } from "@/lib/mobile-layout";

/*
 * RS-UI-HDR-OVER (`site.header.overHero`): the names the header and the first screen carry so that
 * `header-over-hero-css.ts` can make the menu bar see-through. The navbar (a client component) imports this file, so it
 * stays tiny and imports types only.
 */

/** On the header while the site switched the option on; its value says at which widths it is see-through. */
export const HEADER_OVER_HERO_ATTRIBUTE = "data-over-hero";
/** On that header after a scroll: it is the usual solid bar again. */
export const HEADER_SCROLLED_ATTRIBUTE = "data-header-scrolled";
/** On a first screen whose colour needs light header text over it. */
export const HERO_INK_ATTRIBUTE = "data-hero-ink";

export type OverHeroReach = "all" | "wide";

/** The bar and the top bar draw rows of pages under the header that must stay solid on a phone: computer widths only. */
export function overHeroReach(mobileMenu: MobileMenuStyle): OverHeroReach {
  return mobileMenu === "bar" || mobileMenu === "top" ? "wide" : "all";
}
