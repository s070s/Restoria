import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { prosePreset, type ProseLink } from "@/lib/parts/presets/prose";
import type { ProseWidth } from "@/lib/text-variants";

/**
 * The one section type a blog post body needs to hold writing at all (plan
 * 24 Task 1/§2). `body` stays a plain bilingual string, split into
 * paragraphs on blank lines; since plan 42 a paragraph may carry the small
 * rich text subset (`RichText`: bold, italic, links, lists, a sub-heading),
 * and a paragraph without any renders exactly as before.
 *
 * Registered once in the shared section registry
 * (`src/components/sections/index.tsx`), so an ordinary page's `sections[]`
 * and a `BlogPost.body` render a `prose` entry through the exact same path.
 * Drawn from its preset tree (plan 42 phase 3, `prosePreset`).
 */
interface ProseProps extends SiteMotion {
  heading?: string | null;
  /** Absent on a section the editor's «Προσθήκη ενότητας» has just added
   * (`props: {}`) until the owner writes something. An empty body is an empty
   * section, never a crash that fails the build. */
  body?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** `narrow` (default, today's reading width) or `wide` (plan 34, D4). */
  width?: ProseWidth;
  /** `split` only: its one link, set only when it has both its words and a safe address. */
  link?: ProseLink | null;
}

export function Prose({ heading, body, as = "h2", width = "narrow", link, components, section }: ProseProps) {
  // A sub-heading is always one level under the section's own heading (h3 under the default h2), even when the
  // section has no heading of its own: the rich text sits at the section's level (`renderRich`).
  // No key at all without a link, so the other widths build the input they always did.
  const linked = link ? { link } : {};
  return drawPreset(prosePreset({ heading, body, width, ...linked }), as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
