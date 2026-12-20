/**
 * `section-editors.test.ts` fixture, added group (faq, steps, cta-band, logo-strip, concerns, numbers).
 * See `people.ts` for what each export means.
 */

export const READS: Record<string, string[]> = {
  faq: ["kicker", "title", "intro", "items", "layout", "tone", "size", "sizePhone"],
  steps: ["kicker", "title", "intro", "items", "bringTitle", "bring", "photo", "photoAlt", "primaryLabel", "primaryHref", "secondaryLabel", "secondaryHref", "layout", "tone", "size", "sizePhone"],
  // The buttons' links are the site's (readers.getSiteActions), not props.
  "cta-band": ["title", "text", "callLabel", "bookLabel", "tone", "layout", "photo"],
  "logo-strip": ["kicker", "title", "items", "layout", "tone"],
  numbers: ["kicker", "title", "items", "layout", "tone"],
  concerns: ["kicker", "title", "intro", "items", "photo", "photoAlt", "cardTitle", "cardText", "cardButtonLabel", "cardButtonHref", "tone"],
};

// «Μεγάλοι αριθμοί» offers its photo and button fields only in that layout; the call band, its text or its photo.
export const VARIANT_BAGS: Record<string, Array<Record<string, unknown>>> = {
  steps: [{ layout: "numbered" }],
  "cta-band": [{ layout: "band" }, { layout: "photo" }],
};

export const EXPECTED_WIDGETS: Record<string, string[]> = {
  // The layout chooser first, then «Περιεχόμενο» in spec order, then «Εμφάνιση» (the background). A list is one widget.
  faq: ["layout", "kicker", "title", "intro", "items", "tone", "size", "sizePhone"].map((prop) => `sections.faq.${prop}`),
  steps: ["layout", "kicker", "title", "intro", "items", "bringTitle", "bring", "tone", "size", "sizePhone"].map((prop) => `sections.steps.${prop}`),
  "cta-band": ["layout", "title", "text", "bookLabel", "callLabel", "tone", "grain"].map((prop) => `sections.cta-band.${prop}`),
  "logo-strip": ["layout", "kicker", "title", "items", "tone"].map((prop) => `sections.logo-strip.${prop}`),
  numbers: ["layout", "kicker", "title", "items", "tone"].map((prop) => `sections.numbers.${prop}`),
  concerns: ["kicker", "title", "intro", "items", "photo", "photoAlt", "cardTitle", "cardText", "cardButtonLabel", "cardButtonHref", "tone"].map((prop) => `sections.concerns.${prop}`),
};
