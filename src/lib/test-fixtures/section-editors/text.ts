/**
 * `section-editors.test.ts` fixture, text group (prose, newsletter, contact-details, contact-form, legal,
 * cal-booking). See `people.ts` for what each export means.
 *
 * `cal-booking` has no entry on purpose: its registry entry reads no props, so its spec draws nothing and it
 * has no typed editor (`SECTION_EDITORS`) to check.
 */

export const READS: Record<string, string[]> = {
  "contact-details": [
    "kicker",
    "title",
    "intro",
    "addressTitle",
    "phoneTitle",
    "hoursTitle",
    "parkingTitle",
    "parkingBody",
    "layout",
    "requireConsent",
    "photo",
    "photoAlt",
  ],
  prose: ["heading", "body", "width", "linkLabel", "linkHref"],
  "contact-form": ["title", "intro", "consentText", "disabledNotice", "formId"],
  // `heading` is the old name of `title`, still read while no `title` is stored.
  newsletter: ["title", "heading", "consentText", "successMessage", "style"],
  legal: ["title", "lastUpdated", "sections"],
};

export const VARIANT_BAGS: Record<string, Array<Record<string, unknown>>> = {
  // «Τίτλος αριστερά» alone shows the button fields.
  prose: [{ width: "narrow" }, { width: "split" }],
  // The click-to-load switch belongs to the split layout's map: the cards layout hides it.
  "contact-details": [{ layout: "cards" }, { layout: "split-with-map" }, { layout: "opening" }],
  // The old `heading` is drawn only for a section that stores it.
  newsletter: [{}, { heading: { el: "Παλιός τίτλος", en: "Old title" } }],
};

export const EXPECTED_WIDGETS: Record<string, string[]> = {
  // The variant comes first (DESIGN §3.4 render order), then the content fields (plan 34, D4).
  prose: ["sections.prose.width", "sections.prose.heading", "sections.prose.body"],
  // The typed editors these specs replaced (plan 34, A4), field for field and in the same order, after the
  // variant each spec gained in D4.
  "contact-details": [
    "layout",
    "kicker",
    "title",
    "intro",
    "addressTitle",
    "phoneTitle",
    "hoursTitle",
    "parkingTitle",
    "parkingBody",
  ].map((prop) => `sections.contact-details.${prop}`),
  "contact-form": ["title", "intro", "consentText", "disabledNotice", "formId"].map((prop) => `sections.contact-form.${prop}`),
  // A section without the old `heading` never shows that field.
  newsletter: ["style", "title", "consentText", "successMessage"].map((prop) => `sections.newsletter.${prop}`),
  legal: ["title", "lastUpdated", "sections"].map((prop) => `sections.legal.${prop}`),
};
