import { useId } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { useConsentLabels } from "@/components/shared/consent-frames";
import type { SiteMotion } from "@/lib/animation/components";
import { NO_SITE_DATA, withSiteMotion, type MediaDimensionsFn, type MediaUrlFn } from "@/lib/parts/parts-data";
import { freeformPreset } from "@/lib/parts/presets/freeform";

export type { MediaDimensionsFn, MediaUrlFn };

/**
 * The production renderer for a "freeform" section/block (plan 15 task 9) — the one section type assembled from the
 * 9 composable elements (SPEC.md §3.2) rather than fixed named props: text, image, button, link, divider, spacer,
 * gallery, video and map, each in a cell of the 12-column grid placed per device by its stored `layout`, with its
 * hover / entrance / scroll effects and its pop-up link. Drawn from its preset tree (plan 42 phase 3,
 * `freeformPreset`), which reads the stored `props.elements` as they are.
 *
 * DOM-order rule (schema.ts's `ElementLayout` docblock, `plans/00-index.md` §11 item 5): the stored order is the
 * markup's order, and every breakpoint's visual position comes from `freeformElementCss`'s CSS only. A freeform
 * composition has no title field to promote to `<h1>`, so it renders no heading of its own (`npm run audit-headings`
 * only flags a *skipped* level); `as` only sets its texts' sub-headings one level under it.
 */
export function FreeformSection({
  props,
  mediaUrl,
  mediaDimensions,
  as = "h2",
  components,
  section,
}: SiteMotion & {
  props: Record<string, unknown>;
  mediaUrl: MediaUrlFn;
  /** Optional: without it the images still load lazily, only without a reserved size. */
  mediaDimensions?: MediaDimensionsFn;
  /** The level a heading of this section would have ("h1" first on its page): a text's «Υπότιτλος» goes one under. */
  as?: "h1" | "h2";
}) {
  // The click-to-load cards' wording, read once here (`useConsentLabels`, shared with «Σύνθεση»).
  const consent = useConsentLabels();
  // A prefix for the cells' `data-el`, unique per section: two compositions on one page (a copy, a synced original,
  // a pop-up copy) may store the same element ids and must never place each other's cells.
  const scope = `freeform${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const motion = withSiteMotion(NO_SITE_DATA, { components, section });
  return drawPreset(freeformPreset(props.elements, { mediaUrl, mediaDimensions }, scope, motion), as, motion, consent);
}
