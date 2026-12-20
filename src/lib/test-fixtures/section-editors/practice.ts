/**
 * `section-editors.test.ts` fixture, practice group (cv, credentials, expertise, insurance).
 * See `people.ts` for what each export means. What these sections show is `practice` (the readers); their
 * props are the wording around it and, since plan 34 D2, how it is drawn (`layout`, `collapse`, `tone`,
 * `style`) and the insurance section's own fees table.
 */

export const READS: Record<string, string[]> = {
  cv: ["kicker", "title", "headings", "hiddenGroups", "registrationNoLabel", "layout", "collapse", "size", "sizePhone"],
  credentials: ["kicker", "title", "registrationNoLabel", "languagesLabel", "layout", "tone", "size", "sizePhone"],
  expertise: ["kicker", "title", "intro", "portrait", "portraitAlt", "style", "size", "sizePhone"],
  insurance: ["kicker", "title", "style", "fees", "feesTitle", "feesNote", "linkLabel", "linkHref", "size", "sizePhone"],
};

// Only the expertise portrait look has fields of its own (`showIf`); the bags walk every option.
export const VARIANT_BAGS: Record<string, Array<Record<string, unknown>>> = {
  cv: [{ layout: "timeline" }, { layout: "two-column" }, { layout: "compact" }],
  credentials: [{ layout: "timeline" }, { layout: "cards" }],
  expertise: [{ style: "chips" }, { style: "checklist" }, { style: "portrait" }],
  insurance: [{ style: "chips" }, { style: "checklist" }, { style: "strip" }],
};

export const EXPECTED_WIDGETS: Record<string, string[]> = {
  // `headings` is one widget: the six headings are drawn inside it; so is the `fees` list with its rows.
  cv: ["layout", "kicker", "title", "headings", "hiddenGroups", "registrationNoLabel", "collapse", "size", "sizePhone"].map((prop) => `sections.cv.${prop}`),
  credentials: ["layout", "kicker", "title", "registrationNoLabel", "languagesLabel", "tone", "grain", "size", "sizePhone"].map(
    (prop) => `sections.credentials.${prop}`,
  ),
  expertise: ["style", "kicker", "title", "size", "sizePhone"].map((prop) => `sections.expertise.${prop}`),
  insurance: ["style", "kicker", "title", "fees", "feesTitle", "feesNote", "size", "sizePhone"].map((prop) => `sections.insurance.${prop}`),
};
