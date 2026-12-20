import { HERO_COLOR_LAYOUT } from "@/lib/doctor-hero";
import type { Content } from "@/lib/schema";
import { GRAIN_PROP } from "@/lib/tone";

/*
 * RS-UI-GRAIN: a faint fabric-like grain over a section's flat color background, for the sections that store
 * `grain: true`. The grain is a tiny repeating SVG of noise written into the stylesheet (no picture file), laid over the
 * color and under the content. Written only for a site that uses it; every other site gets "". Print and reduced-data
 * mode show the flat color.
 */

/** On the wrapper `renderSection` puts around a section with grain. */
export const GRAIN_ATTRIBUTE = "data-section-grain";
/** How strong the specks are; the tests hold every theme kit's text readable at this strength. */
export const GRAIN_OPACITY = 0.07;
const GRAIN_TILE_PX = 160;

/** Black specks whose alpha follows fractal noise. Only `#` is percent-encoded; the quotes inside stay single. */
export const GRAIN_IMAGE =
  `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='${GRAIN_TILE_PX}' height='${GRAIN_TILE_PX}'>` +
  "<filter id='g'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/>" +
  "<feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0'/></filter>" +
  `<rect width='100%' height='100%' filter='url(%23g)'/></svg>")`;

/** The section roots with a flat color: the ones `tone.ts` writes for «Απαλό φόντο» and «Απαλό χρώμα», and the first
 *  screen's «Χρώμα και φωτογραφία» color field (its photo lies in no negative layer, so the grain stays under it). */
export const GRAIN_TARGETS: readonly string[] = [
  'section[class="bg-surface"]',
  "section.bg-surface",
  'section[class*="--tone-tint"]',
  `section[data-hero-layout="${HERO_COLOR_LAYOUT}"]`,
];
/** The one target whose text is white in the dark theme too (the strong color): white specks would cost it contrast. */
const WHITE_TEXT_TARGET = 'section[data-hero-fill="strong"]';

/** Whether anything stored under `value` is a section that asks for the grain. */
function holdsGrain(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(holdsGrain);
  if (value === null || typeof value !== "object") return false;
  return Object.entries(value).some(([key, inner]) => (key === GRAIN_PROP && inner === true) || holdsGrain(inner));
}

/** Whether the site's pages or shared blocks hold the grain (read from the stored values, whatever the section holding it). */
export function usesGrain(content: Pick<Content, "pages" | "blocks">): boolean {
  return holdsGrain(content.pages) || holdsGrain(content.blocks);
}

export function grainStyleSheet(used: boolean): string {
  if (!used) return "";
  const wrapper = `[${GRAIN_ATTRIBUTE}]`;
  const target = `:is(${GRAIN_TARGETS.join(",")})`;
  const layer = `${wrapper}>${target}::after`;
  return (
    // The wrapper is not a box, so the layout and every child selector stay as they were.
    `${wrapper}{display:contents}` +
    `${wrapper}>${target}{position:relative;isolation:isolate}` +
    // Above a band's own color layer (z-index -100), under the content.
    `${layer}{content:"";position:absolute;inset:0;z-index:-50;pointer-events:none;border-radius:inherit;` +
    `background-image:${GRAIN_IMAGE};background-size:${GRAIN_TILE_PX}px ${GRAIN_TILE_PX}px;opacity:${GRAIN_OPACITY}}` +
    // White specks on a dark theme; the strong color, which carries white text, keeps its black ones.
    `@media (prefers-color-scheme: dark){${layer}{filter:invert(1)}${wrapper}>${WHITE_TEXT_TARGET}::after{filter:none}}` +
    `@media print{${layer}{content:none}}` +
    `@media (prefers-reduced-data: reduce){${layer}{content:none}}`
  );
}
