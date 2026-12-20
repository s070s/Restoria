/**
 * What a NEW doctor site starts with that the template documents (`content/examples/doctor.content.json`,
 * `content/content.json`) do not hold (UXF-39). It is written into the new site's document when the site is made
 * (`applyClientPreset`, the «example» source of `createSite`), never read as a fallback: the engine's own default
 * stays «bar off, «Κράτηση»» (`MOBILE_BAR_DEFAULT`, messages `mobileBar.book`), so an existing site, the live Doctor's
 * included, shows exactly what it showed.
 */
import type { Content } from "@/lib/schema";

/**
 * The phone quick-action bar of a new site: call, book and directions on, the booking button saying the doctor's short
 * «Ραντεβού» / “Book” (one short word per button, Owner 2026-12-01; the bar's own word is the same, stored so a later
 * change of that word leaves the site as it is). A button whose data the site lacks (no phone, no booking link) is left out by the engine.
 */
export function newSiteMobileBar(): NonNullable<Content["site"]["mobileBar"]> {
  return {
    enabled: true,
    items: ["call", "book", "directions"],
    bookLabel: { el: "Ραντεβού", en: "Book" },
  };
}

/** `content` with the new-site mobile bar, unless the document already stores its own `site.mobileBar` (then it is left as it is). */
export function withNewSiteMobileBar(content: Content): Content {
  if (content.site.mobileBar !== undefined) return content;
  return { ...content, site: { ...content.site, mobileBar: newSiteMobileBar() } };
}
