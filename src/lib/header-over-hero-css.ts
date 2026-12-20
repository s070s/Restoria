import { HERO_COLOR_LAYOUT, HERO_PHOTO_LAYOUT } from "@/lib/doctor-hero";
import { HEADER_OVER_HERO_ATTRIBUTE, HEADER_SCROLLED_ATTRIBUTE, HERO_INK_ATTRIBUTE, type OverHeroReach } from "@/lib/header-over-hero";

/*
 * RS-UI-HDR-OVER: the stylesheet that lets the menu bar sit see-through on top of a first screen that fills the width,
 * until the visitor scrolls. It sets colours only (and the logo's filter), so nothing moves when the bar turns solid.
 * Written only for a site with `site.header.overHero`; every other site gets "". The rules are unlayered, so they win
 * over Tailwind's layered utilities.
 */

/** The first-screen looks that fill the width. */
export const OVER_HERO_LAYOUTS = ["full-bleed", HERO_COLOR_LAYOUT, HERO_PHOTO_LAYOUT] as const;

const LAYOUT_SELECTORS = OVER_HERO_LAYOUTS.map((layout) => `[data-hero-layout="${layout}"]`).join(",");
/**
 * The hero's name is an h1 only when the hero opens the page. It reaches up under the header only in a bare `<main>`
 * (`pageFrameClass`): any other page's frame keeps it below the header, where a see-through bar would show the plain page.
 */
const UNDER_THE_HEADER = "main:not([class])";
const FIRST_FILLS_WIDTH = `body:has(${UNDER_THE_HEADER} section:is(${LAYOUT_SELECTORS}) h1)`;
const FIRST_NEEDS_LIGHT_INK = `body:has(${UNDER_THE_HEADER} section[${HERO_INK_ATTRIBUTE}="light"] h1)`;
/** The menu's words are drawn a little faded; over a colour that carries white text at barely 4.5:1 they are solid. */
const FADED_WORDS = ".text-foreground\\/85";

/** The phone's menu button sets no colour class, so it would keep the page's own text colour over the strong colour. */
const MENU_BUTTON = '[data-slot="sheet-trigger"]';

/** The site's own page colours, kept at the root (light and dark) so the parts with their own background get them back. */
const SAVED_COLORS =
  ":root{--over-hero-foreground:var(--foreground);--over-hero-gold:var(--gold);--over-hero-muted:var(--muted-foreground)}";
const RESTORED_COLORS =
  "--foreground:var(--over-hero-foreground);--gold:var(--over-hero-gold);--muted-foreground:var(--over-hero-muted)";
/** Parts inside the header that draw their own background: the drop-down panels and the announcement bar. */
const OWN_BACKGROUND = ":is(.bg-popover,.bg-gold)";

/** The header of one reach while the page is not scrolled, on a body that matches `body`. */
function openHeader(body: string, reach: OverHeroReach): string {
  return `${body} header[${HEADER_OVER_HERO_ATTRIBUTE}="${reach}"]:not([${HEADER_SCROLLED_ATTRIBUTE}])`;
}

/**
 * `site.header.logoBacking` (Owner 2026-11-30): the logo keeps its own colours on a small white circle instead of being
 * painted white, so a filled logo does not turn into a blank disc. The ring is a shadow, so nothing moves.
 */
const LOGO_ON_WHITE = "background-color:#fff;border-radius:9999px;box-shadow:0 0 0 4px #fff";

/** The logo's rule over a light-ink first screen: painted white, or (with the backing) its own colours on white. */
function logoRule(lightHeader: string, logoBacking: boolean): string {
  if (!logoBacking) return `${lightHeader} img{filter:brightness(0) invert(1)}`;
  return `${lightHeader} img:not(${OWN_BACKGROUND} *){${LOGO_ON_WHITE}}`;
}

/** Every rule of one reach: see-through, the light ink, and the saved colours back where a part has its own background. */
function rulesFor(reach: OverHeroReach, logoBacking: boolean): string {
  const header = openHeader(FIRST_FILLS_WIDTH, reach);
  const lightHeader = openHeader(FIRST_NEEDS_LIGHT_INK, reach);
  return (
    `${header}{background-color:transparent;border-bottom-color:transparent;box-shadow:none}` +
    `${lightHeader}{--foreground:#fff;--gold:#fff;--muted-foreground:#fff}` +
    logoRule(lightHeader, logoBacking) +
    `${lightHeader} ${MENU_BUTTON}{color:#fff}` +
    // The filled button can be the very colour it lies on: a white edge keeps its shape.
    `${lightHeader} .bg-primary:not(${OWN_BACKGROUND} *){border-color:#fff}` +
    `${lightHeader} ${FADED_WORDS}:not(${OWN_BACKGROUND} *){color:#fff}` +
    `${header} ${OWN_BACKGROUND}{${RESTORED_COLORS}}` +
    `${header} ${OWN_BACKGROUND} img{filter:none}`
  );
}

export function headerOverHeroStyleSheet(on: boolean, logoBacking = false): string {
  if (!on) return "";
  return `${SAVED_COLORS}${rulesFor("all", logoBacking)}@media (min-width:1024px){${rulesFor("wide", logoBacking)}}`;
}
