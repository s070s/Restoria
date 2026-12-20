import type { ReactNode } from "react";
import { BAND_FRAME_ATTRIBUTE, FOCUS_SECTION_ATTRIBUTE, SECTION_BAND_CLASS, sectionLookAttributes, type SectionLookTheme } from "@/lib/section-look";

/**
 * `node` inside its section band (`theme.sections`, `section-look.ts`), or `node` itself when the theme asks for neither the band
 * nor the focus, so a site that sets nothing keeps the React tree it had (the same generated ids). `position` is the block's
 * place in the page's band numbering (`bandPositions` for a section page; `null` = a block that draws nothing: no wrapper),
 * `withFocus` is false in the editor's preview (a section being edited is never dimmed), `last` marks the page's last band.
 * The wrapper is a plain block that takes the colour; a section that draws a background of its own fades it into the band
 * (`ownBackgroundRules`, section-look.ts). `frameClass` wraps the node in a frame of the route's own (the narrow reading column
 * of a legal page) inside the band, so the band itself runs the full width. `underHeader` marks the first band of a page that
 * opens with the doctor hero under the fixed header: the hero's background has nothing above it to fade from.
 *
 * Its own module (not `index.tsx`, which holds the whole registry) so the fixed-layout pages (a service's page, the blog's list)
 * band their blocks without importing every section.
 */
export function withSectionBand(
  node: ReactNode,
  theme: SectionLookTheme,
  position: number | null,
  withFocus = true,
  last = false,
  frameClass?: string,
  underHeader = false,
): ReactNode {
  if (position === null) return node;
  const attributes = sectionLookAttributes(theme, position, withFocus, last, underHeader);
  if (!attributes) return node;
  return (
    <div className={SECTION_BAND_CLASS} {...attributes}>
      {frameClass ? <div className={frameClass} {...(FOCUS_SECTION_ATTRIBUTE in attributes ? { [BAND_FRAME_ATTRIBUTE]: "" } : {})}>{node}</div> : node}
    </div>
  );
}

/** The band numbering of a page's blocks in order: `drawn[i]` false (a block with nothing in it) has no band (`null`) and uses up no colour. */
export function bandNumbers(drawn: readonly boolean[]): (number | null)[] {
  let next = 0;
  return drawn.map((isDrawn) => (isDrawn ? next++ : null));
}

/** The position of the page's last band (the footer follows it), or -1 when no block has one. */
export function lastBandPosition(bands: readonly (number | null)[]): number {
  return bands.reduce<number>((last, band) => (band !== null && band > last ? band : last), -1);
}
