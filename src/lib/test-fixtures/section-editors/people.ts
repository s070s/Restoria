/**
 * `section-editors.test.ts` fixture, people group (doctor-hero, about-doctor, services, intro-video).
 * `READS`: what each typed section's renderer reads, exactly — an independent oracle of its registry entry.
 * `VARIANT_BAGS`: one props bag per form an editor can show. `EXPECTED_WIDGETS`: literal widget paths, in order.
 * `PENDING_READS`: props the editor already writes and the renderer does not read yet.
 */

export const READS: Record<string, string[]> = {
  "doctor-hero": [
    "kicker",
    "doctorName",
    "specialty",
    "trustLine",
    "portrait",
    "portraitAlt",
    "portraitSize",
    "portraitAnimation",
    "portraitFrame",
    "portraitVideo",
    "bookOnlineLabel",
    "bookDoctorAnytimeLabel",
    "bookDoctorAnytimeSecondaryLabel",
    "callLabel",
    "desktopButtons",
    "layout",
    "background",
    "backgroundVeil",
    "backgroundPosition",
    "backgroundFocusX",
    "backdropBehindText",
    "promises",
  ],
  "about-doctor": ["layout", "tone", "kicker", "title", "body", "portrait", "portraitFrame", "portraitAlt", "portraitCaption", "linkLabel", "linkHref"],
  // The cards themselves are `practice.services[]` (the readers), not props.
  services: ["layout", "kicker", "title", "defaultIcon", "defaultIconFrame", "limit", "photo", "photoAlt", "layoutPhone", "size", "sizePhone"],
  "intro-video": ["layout", "kicker", "title", "hideKicker", "intro", "videoTitle", "sources", "posters", "width", "height", "captions", "linkLabel", "linkHref"],
};

/**
 * Plan 36 WP0 added these props to the model and the editor; WP4 makes the sections draw them and then deletes
 * the entry (the parity test fails while a pending prop is already read, so the list cannot go stale).
 * Empty since the player draws the intro video's `captions` as `<track>`s (plan 36 follow-ups).
 */
export const PENDING_READS: Record<string, string[]> = {};

export const VARIANT_BAGS: Record<string, Array<Record<string, unknown>>> = {
  "doctor-hero": [{ layout: "split" }, { layout: "centered" }, { layout: "full-bleed" }, { layout: "text-only" }],
  // «Προσωπική ιστορία» alone shows the photo caption.
  "about-doctor": [{ layout: "photo-left" }, { layout: "story" }],
  // The compact list hides the shared pictogram; the card layouts show it.
  services: [{ layout: "icon-cards" }, { layout: "photo-cards" }, { layout: "compact-list" }, { layout: "accordion" }, { layout: "ticked" }, { layout: "paired" }, { layout: "alternating" }, { layout: "mosaic" }],
};

export const EXPECTED_WIDGETS: Record<string, string[]> = {
  // The typed editors these specs replaced (plan 34, A4), field for field and in the same order.
  "doctor-hero": [
    "layout",
    "kicker",
    "doctorName",
    "specialty",
    "trustLine",
    "promises",
    "portrait",
    "portraitAlt",
    "portraitSize",
    "portraitAnimation",
    "background",
    "backgroundVeil",
    "backgroundPosition",
    "backgroundFocusX",
    "backdropBehindText",
    "bookOnlineLabel",
    "bookDoctorAnytimeLabel",
    "bookDoctorAnytimeSecondaryLabel",
    "callLabel",
  ].map((prop) => `sections.doctor-hero.${prop}`),
  // Plan 34 D1: the layout choice first, the tone last (the «Εμφάνιση» group).
  "about-doctor": ["layout", "kicker", "title", "body", "portrait", "portraitAlt", "linkLabel", "linkHref", "tone", "grain"].map((prop) => `sections.about-doctor.${prop}`),
  // The doctor specs (plan 34, C3). A list is one widget: its rows' sub-fields are drawn inside it.
  // The variant chooser sits in the «Διάταξη» group of «Εμφάνιση» (UXF-34 review M5), so it comes after the content fields.
  services: ["kicker", "title", "defaultIcon", "limit", "layout", "layoutPhone", "size", "sizePhone"].map((prop) => `sections.services.${prop}`),
  "intro-video": ["layout", "kicker", "title", "hideKicker", "intro", "videoTitle", "sources", "posters", "width", "height", "captions", "linkLabel", "linkHref"].map(
    (prop) => `sections.intro-video.${prop}`,
  ),
};
