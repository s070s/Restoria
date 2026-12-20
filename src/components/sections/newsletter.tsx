import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { newsletterPreset } from "@/lib/parts/presets/newsletter";
import type { NewsletterStyle } from "@/lib/text-variants";

/**
 * A content-driven newsletter section (plan 18 §3 task 5) — the same
 * `NewsletterForm` the footer uses, placeable on any page via
 * `pages[].sections[]`, with CMS-editable title/consent/success copy. The
 * title has no fallback — an empty one omits the heading (engine-doctor-parity
 * Appendix A; the footer's own newsletter block reads `site.footer.newsletter`
 * instead). The consent line and the success toast, when unset, still fall
 * back to the form's own neutral strings. `listId` isn't a prop here — it
 * already lives at `integrations.brevo.listId` and the submit path reads that
 * directly; this section has no copy of it to keep in sync. Drawn from its
 * preset tree (plan 42 phase 3, `newsletterPreset`).
 */
interface NewsletterProps extends SiteMotion {
  title?: string;
  consentText?: string;
  successMessage?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** `plain` (default, today's markup) or `card`: the heading and the form in a bordered surface box (plan 34, D4). */
  style?: NewsletterStyle;
  /** `readers.getTurnstileSiteKey()`: the section's form shows the Turnstile check when the site has one. */
  turnstileSiteKey?: string | null;
}

export function Newsletter({ title, consentText, successMessage, as = "h2", style = "plain", turnstileSiteKey = null, components, section }: NewsletterProps) {
  const preset = newsletterPreset({ title, consentText, successMessage, level: as, style });
  return drawPreset(preset, as, withSiteMotion({ ...NO_SITE_DATA, turnstileSiteKey }, { components, section }));
}
