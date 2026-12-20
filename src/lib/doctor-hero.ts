import { resolveDoctorBookingCta } from "./doctor-cta";
import { resolveKeyword } from "./keyword";
import { trimmedText } from "./trimmed-text";

/**
 * Pure decisions behind the doctor-hero section (same convention as `doctor-cta.ts`: a plain unit
 * test needs no renderer).
 */

/** RS-UI-S24 «Χρώμα και φωτογραφία»: one colour field with the title left and the photo right. */
export const HERO_COLOR_LAYOUT = "color-photo";
/** RS-UI-S24 «Φωτογραφία, κείμενο κάτω αριστερά»: the photo fills the screen, the text low left over a dark fade. */
export const HERO_PHOTO_LAYOUT = "photo-low";

/** The instance gate greps for this marker. */
export const DOCTOR_HERO_LAYOUTS = ["split", "centered", "full-bleed", "text-only", HERO_COLOR_LAYOUT, HERO_PHOTO_LAYOUT] as const;
/** "split" = today's text + portrait hero; "centered" = the brand hero; "full-bleed" = the text bottom-left on a
 * full-width photo under a dark gradient; "text-only" = centred text, no photo (plan 34, DESIGN §5.2); "color-photo" and
 * "photo-low" = the two looks of RS-UI-S24 (a colour field with the photo beside it; the photo with the text low left). */
export type DoctorHeroLayout = (typeof DOCTOR_HERO_LAYOUTS)[number];

/** `props.layout` is untyped content — anything but one of the exact keywords (a typo, `null`, a future
 * value an older engine does not know) is the default layout, so a document never renders blank. */
export function resolveHeroLayout(value: unknown): DoctorHeroLayout {
  return resolveKeyword(value, DOCTOR_HERO_LAYOUTS, "split");
}

/** Background-image veil, in percent of `--background` laid over the photo. DEFAULT is a starting point: the value
 * that matters is measured per photo and palette (docs/developer/CONTENT-SCHEMA/ "Section copy" -> doctor-hero says how).
 * MIN/MAX only bound what the editor can write. */
export const HERO_VEIL_DEFAULT = 70;
export const HERO_VEIL_MIN = 50;
export const HERO_VEIL_MAX = 95;

/** `props.backgroundVeil` is untyped content — hand-written JSON, or a 0 from an older editor whose number
 * field wrote 0 for a cleared input (today's `OptionalNumberField` deletes the key instead, and the default
 * applies) — so anything that is not a finite number falls back to the default and a number is clamped into
 * [MIN, MAX]: the text can never be left sitting on an unveiled photo. */
export function resolveHeroVeil(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return HERO_VEIL_DEFAULT;
  return Math.min(HERO_VEIL_MAX, Math.max(HERO_VEIL_MIN, Math.round(value)));
}

/** Which part of the photo survives the `object-fit: cover` crop. Keywords, not free CSS: the value ends up in
 * a class name, never in a `style` attribute of operator-editable JSON. */
export const DOCTOR_HERO_POSITIONS = ["top", "center", "bottom"] as const;
export type DoctorHeroPosition = (typeof DOCTOR_HERO_POSITIONS)[number];
export function resolveHeroPosition(value: unknown): DoctorHeroPosition {
  return value === "top" || value === "bottom" ? value : "center";
}
/** Which part of the photo survives the crop sideways (DRK1112): with `backgroundPosition`, the photo's focal point. */
export const DOCTOR_HERO_FOCUS_X = ["left", "center", "right"] as const;
export type DoctorHeroFocusX = (typeof DOCTOR_HERO_FOCUS_X)[number];
export function resolveHeroFocusX(value: unknown): DoctorHeroFocusX {
  return value === "left" || value === "right" ? value : "center";
}
/**
 * Where the split hero's background photo (the blurred copy) shows (`backdropBehindText`): "all" (the default, what the hero
 * always did) draws it behind every text; "clear" lets it fade out before the text, so the text sits on the clean page colour. Phones and
 * tablets (stacked): behind the name, specialty, portrait and buttons, fading in the gap above the short bio. From `md` (text
 * left, portrait right): around the portrait, fading sideways toward the text column. Only for the split layout with a photo.
 */
export const DOCTOR_HERO_BACKDROP_TEXT = ["all", "clear"] as const;
export type DoctorHeroBackdropText = (typeof DOCTOR_HERO_BACKDROP_TEXT)[number];
export function resolveHeroBackdropText(value: unknown): DoctorHeroBackdropText {
  return value === "clear" ? "clear" : "all";
}
/** How big the split layout's portrait is next to the text, on a computer (a phone is the same either way). A site
 * that never chose one is "normal", the layout it always had: the prop is optional and never written by default. */
export const DOCTOR_HERO_PORTRAIT_SIZES = ["normal", "large"] as const;
export type DoctorHeroPortraitSize = (typeof DOCTOR_HERO_PORTRAIT_SIZES)[number];
export function resolveHeroPortraitSize(value: unknown): DoctorHeroPortraitSize {
  return value === "large" ? "large" : "normal";
}

/** The small card the first screen can show on its photo (RS-UI-HERO-CARD): none (the default, also for any unknown value),
 *  the site's Google rating, or today's office hours. Only the looks of `HERO_PHOTO_CARD_LAYOUTS` draw it. */
export const HERO_PHOTO_CARDS = ["none", "rating", "hours"] as const;
type HeroPhotoCard = (typeof HERO_PHOTO_CARDS)[number];
export function resolveHeroPhotoCard(value: unknown): HeroPhotoCard {
  return resolveKeyword(value, HERO_PHOTO_CARDS, "none");
}

/** The corners of the framed photo (and video) on the «Χρώμα και φωτογραφία» look: rounded (the default, also for any
 *  unknown value) or square. Optional and never stored by default; a cut-out photo has no frame, so it ignores it. */
export const HERO_PHOTO_CORNERS = ["rounded", "square"] as const;
type HeroPhotoCorners = (typeof HERO_PHOTO_CORNERS)[number];
export function resolveHeroPhotoCorners(value: unknown): HeroPhotoCorners {
  return resolveKeyword(value, HERO_PHOTO_CORNERS, "rounded");
}
export const HERO_PHOTO_CARD_LAYOUTS: readonly DoctorHeroLayout[] = [HERO_COLOR_LAYOUT, HERO_PHOTO_LAYOUT];

/** Literal class names so Tailwind's scanner sees them: the three the vertical position always had. */
export function heroPositionClass(position: DoctorHeroPosition): string {
  return { top: "object-top", center: "object-center", bottom: "object-bottom" }[position];
}
/**
 * The sideways focus as an inline `object-position` ("left top", "right center"…), for a focus that is stored and is not
 * the centre; `undefined` otherwise, so a site that never chose one draws the same markup and carries no new CSS
 * rule (docs/developer/DEVELOPER-GUIDE/ §10, the Tailwind scan). Built from the two resolved keywords only, never from free text.
 */
export function heroObjectPosition(position: DoctorHeroPosition, focusX: DoctorHeroFocusX | undefined): string | undefined {
  if (focusX === undefined || focusX === "center") return undefined;
  return `${focusX} ${position}`;
}

/**
 * The strength of the blur the background photo was given (DRK1112). The editor makes the blurred copy once and
 * stores it as the section's `background`; `backgroundSource` keeps the photo it was made from and `backgroundBlur`
 * the strength, so the editor can change the strength, or give the sharp photo back, without asking for the photo
 * again. The site draws `background` and reads neither of the two.
 */
export const HERO_BLURS = ["none", "soft", "strong"] as const;
export type HeroBlur = (typeof HERO_BLURS)[number];
/** `props.backgroundBlur` is untyped content: a strength, or anything else is `none`, the photo as it is. */
export function resolveHeroBlur(value: unknown): HeroBlur {
  return value === "soft" || value === "strong" ? value : "none";
}
/** The props the blurred copy adds next to `background` (the photo picker writes all three together). */
export const HERO_BACKGROUND_SOURCE_PROP = "backgroundSource";
export const HERO_BACKGROUND_BLUR_PROP = "backgroundBlur";

/** The `doctor-hero` props the editor writes, apart from `layout` itself (the choice it opens with). */
export type HeroEditorProp =
  | "kicker"
  | "doctorName"
  | "specialty"
  | "trustLine"
  | "promises"
  | "colorFill"
  | "grain"
  | "portrait"
  | "photoCorners"
  | "portraitAlt"
  | "portraitSize"
  | "portraitAnimation"
  | "background"
  | "backgroundVeil"
  | "backgroundPosition"
  | "backgroundFocusX"
  | "backdropBehindText"
  | "photoCard"
  | "bookOnlineLabel"
  | "bookDoctorAnytimeLabel"
  | "bookDoctorAnytimeSecondaryLabel"
  | "callLabel"
  | "desktopButtons";

/** The button labels, every layout: the three booking buttons, then the Call button (plan 36 WP4). */
const BOOK_LABELS = ["bookOnlineLabel", "bookDoctorAnytimeLabel", "bookDoctorAnytimeSecondaryLabel", "callLabel"] as const;

/**
 * Which props each layout's form shows, in order (below the layout choice). A prop a layout ignores is
 * hidden, not deleted: the editor writes into the whole bag, so a kicker or portrait survives a round trip
 * through the centred layout. doctor-hero.test.ts renders both layouts and holds these lists to what the
 * component draws (a prop drawn but not listed would be uneditable, a prop listed but not drawn would be a
 * field that does nothing).
 */
const EDITOR_FIELDS: Record<DoctorHeroLayout, readonly HeroEditorProp[]> = {
  // The split hero draws the same background, blur and veil as the centred one (RS-HERO-SPLIT-BG).
  split: ["kicker", "doctorName", "specialty", "trustLine", "promises", "portrait", "portraitAlt", "portraitSize", "portraitAnimation", "background", "backgroundVeil", "backgroundPosition", "backgroundFocusX", "backdropBehindText", ...BOOK_LABELS],
  centered: [
    "doctorName",
    "specialty",
    "trustLine",
    "promises",
    "background",
    "backgroundVeil",
    "backgroundPosition",
    "backgroundFocusX",
    ...BOOK_LABELS,
    // Plan 36 follow-ups: only the centred layout hides its buttons on a wide screen, so only it has the switch.
    "desktopButtons",
  ],
  // The gradient is fixed (dark at the bottom, where the white text sits), so this layout has no veil.
  "full-bleed": ["kicker", "doctorName", "specialty", "trustLine", "promises", "background", "backgroundPosition", "backgroundFocusX", ...BOOK_LABELS],
  "text-only": ["kicker", "doctorName", "specialty", "trustLine", "promises", ...BOOK_LABELS],
  [HERO_COLOR_LAYOUT]: ["doctorName", "specialty", "trustLine", "promises", "colorFill", "grain", "portrait", "photoCorners", "portraitAlt", "photoCard", ...BOOK_LABELS],
  // The photo look shows the name, the specialty as its one line and the first button.
  [HERO_PHOTO_LAYOUT]: ["doctorName", "specialty", "promises", "background", "backgroundPosition", "backgroundFocusX", "photoCard", ...BOOK_LABELS],
};

/** The colour look's field (RS-UI-S24): `strong` = the site's strong colour, `tint` = its soft tint. */
export const HERO_COLOR_FILL_PROP = "colorFill";
export const HERO_COLOR_FILLS = ["strong", "tint"] as const;
export type HeroColorFill = (typeof HERO_COLOR_FILLS)[number];

/** `props.colorFill` is untyped content: anything but one of the keywords is the strong colour. */
export function resolveHeroColorFill(value: unknown): HeroColorFill {
  return resolveKeyword(value, HERO_COLOR_FILLS, "strong");
}

/** The first screen's «Σημεία με τικ» (RS-UI-S25): the list prop and how many items it may hold. */
export const HERO_PROMISES_PROP = "promises";
export const HERO_PROMISES_MAX = 5;

/**
 * The first screen's «Σημεία με τικ» (RS-UI-S25): the typed one-line items, at most five; blank lines are dropped. The prop arrives
 * already in the visitor's language (`{ text }` rows); anything that is not a list is no items, so a malformed prop shows nothing.
 */
export function heroPromises(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const promises: string[] = [];
  for (const row of value) {
    const words = trimmedText(((row ?? {}) as { text?: unknown }).text);
    if (!words) continue;
    promises.push(words);
    if (promises.length === HERO_PROMISES_MAX) break;
  }
  return promises;
}

/** How many buttons each of the two new looks draws, for the preset rows. */
export const HERO_COLOR_MAX_BUTTONS = 2;
export const HERO_PHOTO_MAX_BUTTONS = 1;

/** What decides which of the hero's buttons are drawn (`bookingButtons` in the preset): the site's booking setup and its phone. */
export interface HeroButtonFacts {
  hasCalcom: boolean;
  hasDoctorAnytime: boolean;
  hasPhone: boolean;
}

/**
 * The button-text props of the buttons the hero draws for these facts (UXF-33, audit A4-14): Cal.com, the DoctorAnytime
 * one (its «second» text when Cal.com stands beside it), and the call button. The form asks for these; the rest wait in
 * «Άλλα κουμπιά», still holding what was written.
 */
export function visibleHeroButtonLabels(facts: HeroButtonFacts): readonly HeroEditorProp[] {
  const cta = resolveDoctorBookingCta(facts.hasCalcom, facts.hasDoctorAnytime);
  const labels: HeroEditorProp[] = [];
  if (cta.showCalcom) labels.push("bookOnlineLabel");
  if (cta.showDoctorAnytime) labels.push(cta.showCalcom ? "bookDoctorAnytimeSecondaryLabel" : "bookDoctorAnytimeLabel");
  if (facts.hasPhone) labels.push("callLabel");
  return labels;
}

/** The four button-text props, every layout (the order the form draws them in). */
export const HERO_BUTTON_LABELS: readonly HeroEditorProp[] = BOOK_LABELS;

/** The props the editor's form shows for `layout` (already resolved: `heroEditorFields(resolveHeroLayout(props.layout))`). */
export function heroEditorFields(layout: DoctorHeroLayout): readonly HeroEditorProp[] {
  return EDITOR_FIELDS[layout];
}
