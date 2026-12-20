/**
 * Heading levels inside a section (plan 34, DESIGN §5.1). A section renders its own heading at `as` (`h1` when
 * it opens the page, `h2` after); anything nested under it — a group title, a step, an FAQ group — goes one
 * level down, so a page never skips a level (`npm run audit-headings`).
 */
export type HeadingTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";

const CHILD = { h1: "h2", h2: "h3", h3: "h4", h4: "h5", h5: "h6", h6: "h6" } as const satisfies Record<HeadingTag, HeadingTag>;

/** The heading level under `as`: h1 → h2, h2 → h3 (h6 stays h6, HTML has no h7). */
export function childHeading<H extends HeadingTag>(as: H): (typeof CHILD)[H] {
  return CHILD[as];
}
