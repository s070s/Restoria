/**
 * The split hero's background that ends before the text (`doctor-hero` `backdropBehindText: "clear"`, RS-SECTION-LOOK-2): the
 * CSS of the one box (`data-hero-backdrop`) the hero draws its photo, veil and header scrim in (`parts/presets/doctor-hero.ts`).
 *
 * - Below `md` (stacked: name, specialty, portrait, buttons, then the short bio) the box covers the first three rows and ends
 *   `HERO_BACKDROP_FADE` below them, exactly the room the bio's top margin leaves; its bottom edge eases out to nothing over that
 *   room (the same smoothstep as the band blends), so the photo is behind the name, the portrait and the buttons and the bio sits
 *   on the clean page colour.
 * - From `md` (text left, portrait right) the box covers the portrait's column and the page's right edge; its left edge eases in
 *   sideways over `HERO_BACKDROP_SIDE_FADE`, so every text of the left column is on the clean page colour.
 *
 * The hero's bottom edge. The photo and the veil keep the band's top blend and, from `md`, fade out at the bottom along the band's
 * whole curve straight into the colour of the NEXT band (a flat layer of that colour under them, `::before`, which has the box's
 * sideways fade too). Its clean part (the whole width below `md`, the left column from `md`) eases from the band's colour to the
 * same colour over the same reach (`BLEND_BOTTOM_WHOLE_LAYER`), and the next band starts flat in it: the hero's bottom edge is one
 * colour from side to side, and the profile through it falls (or rises) in one move, with no lighter band of the page's own
 * colour between the photo and a darker next band. A site that uses none gets `""`: nothing is emitted.
 */
import type { Content } from "@/lib/schema";
import { BAND_LAST_ATTRIBUTE, BLEND_BOTTOM_WHOLE_LAYER, BLEND_FRACTIONS, blendMask, blendReach, HERO_BACKDROP_ATTRIBUTE, SECTION_BAND_CLASS, shortNumber, smoothstep } from "@/lib/section-look";

/** The attribute on the layer group inside the box (photo, veil, scrim; the box's own, `HERO_BACKDROP_ATTRIBUTE`, is in section-look.ts), and the one of a box whose hero has no bio (`recipes.ts`' `HERO_BACKDROP_BOX_CLASS` places the box). */
export const HERO_BACKDROP_LAYERS_ATTRIBUTE = "data-hero-backdrop-layers";
export const HERO_BACKDROP_NO_BIO_ATTRIBUTE = "data-hero-backdrop-no-bio";
/** How far the photo fades out below the buttons: the bio's top margin below `md` (`mt-20` in `recipes.ts`' `HERO_SPLIT_TRUST_CLEAR_CLASS`). */
export const HERO_BACKDROP_FADE = "5rem";
/** With no bio the box ends at the section's own bottom padding (`pb-12`, `-bottom-12`), so it fades over that much instead. */
export const HERO_BACKDROP_FADE_NO_BIO = "3rem";
/** The variable the stacked mask reads its fade length from (`HERO_BACKDROP_FADE` when unset). */
const FADE_VARIABLE = "--hero-backdrop-fade";
/** How far the photo's left edge fades in from `md`: 180 px, never more than a fifth of the window's width (a narrow tablet's portrait column is only about 290 px). */
export const HERO_BACKDROP_SIDE_FADE = "min(11.25rem,20vw)";
/** Tailwind's `md`: where the hero puts its text on the left and the portrait on the right. */
const WIDE_MEDIA = "(min-width:768px)";

const PROP = "backdropBehindText";
const CLEAR = "clear";
const ROOT = ":root:root";
const BAND = `${ROOT} .${SECTION_BAND_CLASS}`;
const HAS_BACKDROP = `:has([${HERO_BACKDROP_ATTRIBUTE}])`;


/** Opaque mask stops across `BLEND_FRACTIONS`: the alpha and the position come from the fraction. */
function maskGradient(direction: string, alphaAt: (fraction: number) => number, positionAt: (fraction: number) => string): string {
  const stops = BLEND_FRACTIONS.map((fraction) => `rgba(0,0,0,${shortNumber(alphaAt(fraction), 3)}) ${positionAt(fraction)}`);
  return `linear-gradient(${direction},${stops.join(",")})`;
}

/** Below `md`: opaque down to the fade length (`HERO_BACKDROP_FADE`, or the no-bio box's) above the box's bottom edge, then smoothly to nothing at the edge. */
const STACKED_MASK = /*#__PURE__*/ maskGradient(
  "to bottom",
  (fraction) => 1 - smoothstep(fraction),
  (fraction) => (fraction === 1 ? "100%" : `calc(100% - var(${FADE_VARIABLE},${HERO_BACKDROP_FADE})${fraction === 0 ? "" : `*${shortNumber(1 - fraction, 3)}`})`),
);

/** From `md`: nothing at the box's left edge, then smoothly to opaque over `HERO_BACKDROP_SIDE_FADE`. */
const SIDE_MASK = /*#__PURE__*/ maskGradient(
  "to right",
  (fraction) => smoothstep(fraction),
  (fraction) => (fraction === 0 ? "0" : fraction === 1 ? HERO_BACKDROP_SIDE_FADE : `calc(${HERO_BACKDROP_SIDE_FADE}*${shortNumber(fraction, 3)})`),
);

function maskDeclarations(mask: string): string {
  return `-webkit-mask-image:${mask};mask-image:${mask}`;
}

/**
 * The CSS for the sites that use the option; `""` for the others (`usesClearBackdrop`). `blendLength` is the site's own blend length in
 * px (`resolveBlendLength`, section-look.ts), which replaces the 180 px of the band's reach here too; absent = today's CSS.
 */
export function heroBackdropStyleSheet(used: boolean, blendLength?: number): string {
  if (!used) return "";
  const reach = blendReach(blendLength);
  const box = `${ROOT} [${HERO_BACKDROP_ATTRIBUTE}]`;
  const group = `${ROOT} [${HERO_BACKDROP_LAYERS_ATTRIBUTE}]`;
  // The band's blends are on the layer GROUP (photo, veil and scrim together): faded one by one, the white veil would fade as the photo
  // does and the pixel would dip on the way. Below `md` the group has the band's top blend only (the box's own mask ends it above the
  // bio). Without a soft band these variables are undefined and the declarations drop out: the group is then not masked.
  const bandMask = `${BAND}{--blend-mask-top:${blendMask(null, false, reach)}}`;
  const stacked = `${box}{${maskDeclarations(STACKED_MASK)}}${box}[${HERO_BACKDROP_NO_BIO_ATTRIBUTE}]{${FADE_VARIABLE}:${HERO_BACKDROP_FADE_NO_BIO}}${group}{${maskDeclarations("var(--blend-mask-top)")}}`;
  // From `md` the group takes the band's whole mask (top blend, and the bottom fade straight into the next band's colour) over a flat layer of that colour (the box's ::before).
  const foot = `${box}::before{content:"";position:absolute;inset:auto 0 0;height:${reach};background:var(--blend-bottom)}`;
  const wide = `@media ${WIDE_MEDIA}{${box}{${maskDeclarations(SIDE_MASK)}}${group}{${maskDeclarations("var(--blend-mask)")}}${foot}}`;
  // The band that holds the box: its clean part eases the whole way into the next band's colour, and the next band starts flat in its own.
  const band = `${BAND}${HAS_BACKDROP}{--blend-bottom-layer:${BLEND_BOTTOM_WHOLE_LAYER}}`;
  const next = `${BAND}${HAS_BACKDROP}+.${SECTION_BAND_CLASS}{--blend-top:var(--blend-own)}`;
  const footer = `body:has(.${SECTION_BAND_CLASS}[${BAND_LAST_ATTRIBUTE}] [${HERO_BACKDROP_ATTRIBUTE}]) footer.bg-surface::before{background-image:none}`;
  return `${bandMask}${stacked}${wide}${band}${next}${footer}`;
}

/** Whether any hero stored under `value` (a page's or a shared block's sections) asks for the photo to end before the text. */
function holdsClearBackdrop(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(holdsClearBackdrop);
  if (value === null || typeof value !== "object") return false;
  return Object.entries(value).some(([key, inner]) => (key === PROP && inner === CLEAR) || holdsClearBackdrop(inner));
}

/** Whether the site's pages or shared blocks hold the option (read from the stored values, whatever the section holding it). */
export function usesClearBackdrop(content: Pick<Content, "pages" | "blocks">): boolean {
  return holdsClearBackdrop(content.pages) || holdsClearBackdrop(content.blocks);
}
