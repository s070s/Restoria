/**
 * `section-editors.test.ts` fixture, media group (photo-gallery, reviews-strip, presence-links, map-embed).
 * See `people.ts` for what each export means.
 */

export const READS: Record<string, string[]> = {
  "photo-gallery": ["kicker", "title", "intro", "aspect", "layout", "lightbox", "autoplay", "photos", "linkLabel", "linkHref", "size", "sizePhone"],
  "reviews-strip": ["kicker", "title", "limit", "note", "basedOn", "cta", "reviewSources", "allOn", "linksTitle", "linkStyle", "rhythm", "layout", "tone", "size", "sizePhone"],
  "presence-links": ["title", "labels", "rhythm", "style"],
  "map-embed": ["embedUrl", "requireConsent", "height"],
};

// One bag per form an editor can show: a field hidden in one layout (the gallery's `aspect`, the strip's `limit`)
// is drawn by another, so every prop the renderer reads is drawn by some bag.
export const VARIANT_BAGS: Record<string, Array<Record<string, unknown>>> = {
  "photo-gallery": [{ layout: "grid" }, { layout: "masonry" }, { layout: "carousel" }, { layout: "stage" }, { layout: "slideshow" }, { layout: "mosaic" }],
  "reviews-strip": [{ layout: "auto" }, { layout: "grid" }, { layout: "aggregate" }, { layout: "single" }, { layout: "headline" }],
  "presence-links": [{ style: "text" }, { style: "pills" }, { style: "icons" }],
};

export const EXPECTED_WIDGETS: Record<string, string[]> = {
  // «Περιεχόμενο» in spec order, then «Εμφάνιση»: the shape (`aspect`) and the spacing (`rhythm`) come last.
  // The variant first (plan 34, D3), then «Περιεχόμενο», then «Εμφάνιση».
  "photo-gallery": ["layout", "kicker", "title", "intro", "photos", "aspect", "lightbox", "size", "sizePhone"].map((prop) => `sections.photo-gallery.${prop}`),
  "reviews-strip": ["layout", "kicker", "title", "basedOn", "note", "limit", "reviewSources", "allOn", "linksTitle", "cta", "linkStyle", "rhythm", "tone", "grain", "size", "sizePhone"].map(
    (prop) => `sections.reviews-strip.${prop}`,
  ),
  // `labels` is one widget: its per-platform fields are drawn inside it, not as separate top-level paths.
  "presence-links": ["style", "title", "labels", "rhythm"].map((prop) => `sections.presence-links.${prop}`),
  "map-embed": ["embedUrl", "requireConsent", "height"].map((prop) => `sections.map-embed.${prop}`),
};
