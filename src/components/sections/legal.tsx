import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { legalPreset, type LegalClause } from "@/lib/parts/presets/legal";

interface LegalProps extends SiteMotion {
  title: string;
  /** The whole "last updated" line as authored ("Τελευταία ενημέρωση: Ιούλιος 2026"); empty omits it. */
  lastUpdated: string;
  sections: LegalClause[];
  /** "h1" when this is a page's first section (plan 20/26 §11) — which a legal page's is. */
  as?: "h1" | "h2";
}

/**
 * A legal text (privacy / terms / cookies): the title, a last-updated line,
 * then a heading and paragraph per clause. Registered in the section registry
 * as `legal` (`src/components/sections/index.tsx`), whose props arrive already
 * localized (`resolveSections`) — nothing here reads content or messages.
 *
 * It emits no `<main>` (nor any box of its own): the page frame
 * (`pageFrameClass()`, `src/lib/page-rules.ts`) wraps it in exactly the
 * `<main>` classes the old `LegalPage` carried. Drawn from its preset tree
 * (plan 42 phase 3, `legalPreset`).
 */
export function Legal({ title, lastUpdated, sections, as = "h2", components, section }: LegalProps) {
  return drawPreset(legalPreset({ title, lastUpdated, sections }), as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
