import type { PortraitAnimation } from "@/lib/animation/schema";
import { resolveDoctorBookingCta, type DoctorBookingCta } from "@/lib/doctor-cta";
import {
  HERO_COLOR_LAYOUT,
  HERO_COLOR_MAX_BUTTONS,
  HERO_PHOTO_LAYOUT,
  HERO_PHOTO_MAX_BUTTONS,
  HERO_VEIL_DEFAULT,
  heroObjectPosition,
  heroPositionClass,
  type DoctorHeroBackdropText,
  type DoctorHeroFocusX,
  type DoctorHeroLayout,
  type DoctorHeroPortraitSize,
  type DoctorHeroPosition,
  type HeroColorFill,
} from "@/lib/doctor-hero";
import { HERO_INK_ATTRIBUTE } from "@/lib/header-over-hero";
import { HERO_BACKDROP_LAYERS_ATTRIBUTE, HERO_BACKDROP_NO_BIO_ATTRIBUTE } from "@/lib/hero-backdrop";
import type { HeroVideoFiles } from "@/lib/hero-video";
import { withoutFrameBackground } from "@/lib/image-frame";
import type { HoursClosure } from "@/lib/open-now";
import type { DayHours } from "@/lib/types";
import { HERO_BACKDROP_ATTRIBUTE } from "@/lib/section-look";
import {
  FREE_PHOTO_CLASS,
  FREE_PHOTO_FILL_CLASS,
  HERO_BACKDROP_BOTTOM_CLASS,
  HERO_BACKDROP_BOX_CLASS,
  HERO_BACKDROP_TOP_CLASS,
  HERO_BACKGROUND_SIZES,
  HERO_BUTTON_CLASS,
  HERO_CENTERED_BUTTONS_EVERY_WIDTH_CLASS,
  HERO_CENTERED_BUTTONS_PHONE_ONLY_CLASS,
  HERO_CENTERED_COLUMN_CLASS,
  HERO_CENTERED_NAME_CLASS,
  HERO_CENTERED_SPECIALTY_CLASS,
  HERO_CENTERED_TRUST_CLASS,
  HERO_COLOR_BUTTONS_CLASS,
  HERO_COLOR_CUTOUT_BOX_CLASS,
  HERO_COLOR_CUTOUT_CLASS,
  HERO_COLOR_FRAME_BOX_CLASS,
  HERO_COLOR_GRID_CLASS,
  HERO_COLOR_PHOTO_SIZES,
  HERO_COLOR_STRONG_BUTTONS_CLASS,
  HERO_COLOR_SPECIALTY_CLASS,
  HERO_COLOR_TEXT_CLASS,
  HERO_COLOR_TRUST_CLASS,
  HERO_FULL_BLEED_BOX_CLASS,
  HERO_FULL_BLEED_BUTTONS_CLASS,
  HERO_FULL_BLEED_GRADIENT_CLASS,
  HERO_FULL_BLEED_KICKER_CLASS,
  HERO_FULL_BLEED_PANEL_CLASS,
  HERO_FULL_BLEED_PHOTO_CLASS,
  HERO_FULL_BLEED_SCRIM_CLASS,
  HERO_FULL_BLEED_SPECIALTY_CLASS,
  HERO_FULL_BLEED_TRUST_CLASS,
  HERO_KICKER_CLASS,
  HERO_LOGO_CLASS,
  HERO_LOGO_SIZES,
  HERO_NAME_CLASS,
  HERO_OUTLINE_BUTTON_CLASS,
  HERO_PHOTO_CARD_AVERAGE_CLASS,
  HERO_PHOTO_CARD_CLASS,
  HERO_PHOTO_CARD_COUNT_CLASS,
  HERO_PHOTO_CARD_CUTOUT_STACK_CLASS,
  HERO_PHOTO_CARD_FRAME_CLASS,
  HERO_PHOTO_CARD_FRAME_STACK_CLASS,
  HERO_PHOTO_CARD_LINE_CLASS,
  HERO_PHOTO_CARD_RIGHT_CLASS,
  HERO_PHOTO_CARD_ROW_CLASS,
  HERO_PHOTO_CARD_STARS_CLASS,
  HERO_PHOTO_LOW_BOX_CLASS,
  HERO_PHOTO_LOW_FADE_CLASS,
  HERO_PHOTO_LOW_TEXT_CLASS,
  HERO_PROMISES_ALIGN_CLASS,
  HERO_PROMISES_ICON_CLASS,
  HERO_PROMISES_ICON_TONE_CLASS,
  HERO_PROMISES_ITEM_CLASS,
  HERO_PROMISES_LIST_CLASS,
  HERO_PROMISES_TONE_CLASS,
  HERO_PORTRAIT_BOX_CLASS,
  HERO_PORTRAIT_BOX_LARGE_CLASS,
  HERO_PORTRAIT_CLASS,
  HERO_PORTRAIT_DELAY_SECONDS,
  HERO_PORTRAIT_FREE_BOX_CLASS,
  HERO_PORTRAIT_FREE_LARGE_BOX_CLASS,
  HERO_PORTRAIT_FREE_SIZES,
  HERO_PORTRAIT_FREE_SIZES_LARGE,
  HERO_PORTRAIT_FREE_UNSIZED_BOX_CLASS,
  HERO_PORTRAIT_FREE_UNSIZED_LARGE_BOX_CLASS,
  HERO_PORTRAIT_SIZES,
  HERO_PORTRAIT_SIZES_LARGE,
  HERO_SCRIM_CLASS,
  HERO_SPECIALTY_CLASS,
  HERO_SPLIT_BUTTONS_BOX_CLASS,
  HERO_SPLIT_BUTTONS_CLASS,
  HERO_SPLIT_BUTTONS_BOX_CLEAR_CLASS,
  HERO_SPLIT_GRID_CLASS,
  HERO_SPLIT_GRID_CLEAR_CLASS,
  HERO_SPLIT_GRID_LARGE_CLASS,
  HERO_SPLIT_HEAD_CLASS,
  HERO_SPLIT_HEAD_CLEAR_CLASS,
  HERO_SPLIT_NAME_CLASS,
  HERO_SPLIT_PORTRAIT_BOX_CLASS,
  HERO_SPLIT_PORTRAIT_BOX_CLEAR_CLASS,
  HERO_SPLIT_TRUST_BOX_CLASS,
  HERO_SPLIT_TRUST_BOX_CLEAR_CLASS,
  HERO_SPLIT_TRUST_CLASS,
  HERO_SPLIT_TRUST_CLEAR_CLASS,
  HERO_TEXT_ONLY_BUTTONS_CLASS,
  HERO_TEXT_ONLY_COLUMN_CLASS,
  HERO_TEXT_ONLY_NAME_CLASS,
  HERO_TEXT_ONLY_TRUST_CLASS,
  HERO_TOP_SPACE,
  HERO_VEIL_CLASS,
  heroCenteredClass,
  heroColorClass,
  heroFullBleedClass,
  heroPhotoLowClass,
  heroColorNameClass,
  heroPhotoLowNameClass,
  heroSplitClass,
  heroTextOnlyClass,
  type PresetPicture,
  type PresetTree,
  type Recipe,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox, taggedText, wordsPart } from "./inline-parts";
import type { RecipeMap } from "./shared";

/*
 * `doctor-hero` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2), in its four layouts: the doctor's name
 * (the page's h1 when the hero opens it), the specialty and trust line, the booking buttons and the portrait or the
 * photo. Drawn by the part renderer byte for byte like the section's old markup (`parts-equivalence.test.ts` proves
 * it), the photo that opens a page keeping its high loading priority.
 */

type HeroHeading = "h1" | "h2";

/** The photo card's content, its words already in the page's language. */
export type HeroPhotoCardInput =
  | { kind: "rating"; average: number; averageText: string; countText: string; starsLabel: string }
  | { kind: "hours"; hours: readonly DayHours[]; closures: readonly HoursClosure[]; todayLabel: string; closedLabel: string };

/** The chosen photo card's facts as the site holds them; `DoctorHero` puts the page's words on them. */
export type HeroPhotoCardData =
  | { kind: "rating"; average: number; count: number }
  | { kind: "hours"; hours: readonly DayHours[]; closures: readonly HoursClosure[] };

/** What the section is handed: its props, the photos already resolved by the caller, and the booking setup. */
export interface DoctorHeroInput {
  /** "split" (default) = text + portrait; "centered" = the brand hero; "full-bleed" = text on a full-width photo;
   * "text-only" = centred text, no photo; "color-photo" = the colour field with the portrait (RS-UI-S24); "photo-low" = the
   * photo with the text low left (RS-UI-S24). Anything else is split. */
  layout?: DoctorHeroLayout;
  /** HERO_COLOR_LAYOUT only: the colour of the field (RS-UI-S24); absent = "strong". */
  colorFill?: HeroColorFill;
  /** The colour and photo looks (`HERO_PHOTO_CARD_LAYOUTS`): the small card on the photo, its words already in the page's
   * language (RS-UI-HERO-CARD). Absent = no card, today's tree. The colour look draws it only with a portrait. */
  photoCard?: HeroPhotoCardInput;
  /** The chosen card's facts, for `DoctorHero` to turn into `photoCard`; the preset never reads it. */
  photoCardData?: HeroPhotoCardData;
  /** Colour look: the cut-out video over the still photo, its labels already in the page's language (RS-UI-HERO-VIDEO).
   * Absent = the still only, today's tree. */
  portraitVideo?: { files: HeroVideoFiles; pauseLabel: string; playLabel: string };
  /** The stored video's resolved files, for `DoctorHero` to turn into `portraitVideo`; the preset never reads it. */
  portraitVideoData?: HeroVideoFiles;
  /** «Σημεία με τικ» (RS-UI-S25): up to five one-line points above the buttons, every layout. Absent or empty = no list (the tree is today's). */
  promises?: readonly string[];
  kicker?: string;
  doctorName?: string;
  specialty?: string;
  trustLine?: string;
  /** `content/media/...` path of the portrait — variants only. */
  portraitSrc?: string | null;
  /** `readers.mediaUrl(portraitSrc)`, resolved by the caller. */
  portraitUrl?: string | null;
  portraitWidth?: number | null;
  portraitHeight?: number | null;
  /** The portrait's alt text; empty (the default) marks it decorative. */
  portraitAlt?: string;
  /** split / centered / full-bleed: the full-width photo. Same path/url/size trio as the portrait. */
  backgroundSrc?: string | null;
  backgroundUrl?: string | null;
  backgroundWidth?: number | null;
  backgroundHeight?: number | null;
  /** split / centered: percent of `--background` laid over the photo; already clamped by the caller (`resolveHeroVeil`). */
  backgroundVeil?: number;
  /** split / centered / full-bleed: which part of the photo survives the crop. */
  backgroundPosition?: DoctorHeroPosition;
  /** split / centered / full-bleed: which part survives the crop sideways; missing = the centre. */
  backgroundFocusX?: DoctorHeroFocusX;
  /** split with a background: `"clear"` fades the photo out before the text (`backdropBehindText`); missing = behind all the text, the hero as it always was. */
  backdropBehindText?: DoctorHeroBackdropText;
  /** split: how big the portrait is on a computer; missing = "normal", the size the layout always had. */
  portraitSize?: DoctorHeroPortraitSize;
  /** split: the portrait is shown whole, with no frame (`portraitFrame: "free"`). Set only when free, never `false`. */
  portraitFree?: true;
  /** color-photo: the framed photo (and its video) has square corners (`photoCorners: "square"`); ignored for a cut-out. Set only when square, never `false`. */
  photoSquare?: true;
  /** split: the portrait keeps its framed box without the background fill (`portraitFrame: "plain"`). Set only when plain, never `false`. */
  portraitPlain?: true;
  /** split: the portrait's own entrance (`portraitAnimation`, the `enter` group only), drawn as the portrait wrapper's `style.animation` (frame and photo rise together, the level's reveal is dropped). Absent = no key, today's markup. */
  portraitAnimation?: PortraitAnimation;
  /** centered: `identity.logo`, resolved by the caller. Decorative (`alt=""`): the name is the heading. */
  logoSrc?: string | null;
  logoUrl?: string | null;
  logoWidth?: number | null;
  logoHeight?: number | null;
  /** `presence.doctoranytime` — null hides that button. */
  doctorAnytimeUrl: string | null;
  /** Whether an on-site Cal.com widget exists for the primary button to lead to (`readers.getCalBookingHref`). False =
   * the button is left out and the DoctorAnytime / phone buttons stand in. */
  hasCalcom: boolean;
  /** Where the Cal.com button leads: a site path with the anchor, or the same-page anchor (the default). */
  calcomHref?: string;
  /** "h1" (the default) when this is the first section of its page, "h2" after (plan 39, SECTA-03): a page has
   * exactly one `<h1>`, and a hero placed lower also drops the top space that clears the header. */
  as?: HeroHeading;
  /** The on-site Cal.com button's text. Empty omits that button. */
  bookOnlineLabel?: string;
  /** The DoctorAnytime button's text when it is the only booking button. Empty omits it. */
  bookDoctorAnytimeLabel?: string;
  /** The same button's text when the Cal.com button is drawn beside it (the outlined variant). Empty omits it. */
  bookDoctorAnytimeSecondaryLabel?: string;
  /** `contact.phone` as a `tel:` link (`phoneHref`), resolved by the caller; null hides the Call button. */
  callHref?: string | null;
  /** The Call button's text, e.g. «Καλέστε μας» (plan 36 WP4). Empty omits the button. */
  callLabel?: string;
  /** centered: also show the buttons from `sm` up (plan 36 WP4). Off = the buttons only below `sm`, where the
   * header's booking pill is hidden — the look every centred hero had before WP4, kept for existing sites. */
  desktopButtons?: boolean;
}

/** The id `cal-booking.tsx` renders on its inline widget — that section owns no id of its own. */
const DEFAULT_CALCOM_HREF = "#cal-booking-inline";

export interface BookingButtons {
  calcomLabel: string;
  calcomHref: string;
  doctorAnytimeLabel: string;
  doctorAnytimeVariant: DoctorBookingCta["doctorAnytimeVariant"];
  doctorAnytimeUrl: string | null;
  callLabel: string;
  callHref: string | null;
}

/** Which buttons render, with which wording. The label is the switch: the CTA decision (`resolveDoctorBookingCta`)
 * says a button is *possible*, and an empty label — never a message-catalogue fallback — leaves it out. The Call
 * button needs a phone and its own label. `null` when there is nothing to draw, so the row around them goes too. */
function bookingButtons(input: DoctorHeroInput): BookingButtons | null {
  const cta = resolveDoctorBookingCta(input.hasCalcom, Boolean(input.doctorAnytimeUrl));
  const { bookOnlineLabel, bookDoctorAnytimeLabel, bookDoctorAnytimeSecondaryLabel, callHref = null } = input;
  // The DoctorAnytime label follows the booking setup (Cal.com on site or not), not whether the Cal.com button's own
  // label is filled in.
  const calcomLabel = cta.showCalcom ? (bookOnlineLabel ?? "") : "";
  const doctorAnytimeLabel = cta.showDoctorAnytime ? ((cta.showCalcom ? bookDoctorAnytimeSecondaryLabel : bookDoctorAnytimeLabel) ?? "") : "";
  const callLabel = callHref ? (input.callLabel ?? "") : "";
  if (!calcomLabel && !doctorAnytimeLabel && !callLabel) return null;
  return {
    calcomLabel,
    calcomHref: input.calcomHref ?? DEFAULT_CALCOM_HREF,
    doctorAnytimeLabel,
    doctorAnytimeVariant: cta.doctorAnytimeVariant,
    doctorAnytimeUrl: input.doctorAnytimeUrl,
    callLabel,
    callHref,
  };
}

/**
 * The first `max` buttons that have a label, in the order Cal.com, DoctorAnytime, call; the others lose their label (so the row
 * leaves them out). `null` when none is left. For the looks that have room for fewer buttons than the booking setup offers.
 */
export function limitButtons(buttons: BookingButtons | null, max: number): BookingButtons | null {
  if (!buttons) return null;
  const limited = { ...buttons };
  let kept = 0;
  for (const key of ["calcomLabel", "doctorAnytimeLabel", "callLabel"] as const) {
    if (!limited[key]) continue;
    if (kept < max) kept += 1;
    else limited[key] = "";
  }
  return kept > 0 ? limited : null;
}

/** One booking button: its label and link, drawn in today's `Button` look the way `recipe` says. */
function heroButton(id: string, label: string, href: string, recipe: Recipe, recipes: RecipeMap): Part {
  recipes[id] = recipe;
  return { id, kind: "button", props: { label, target: { type: "link", href } } };
}

/** The buttons in their row (null without one): Cal.com, then DoctorAnytime (another site, a new tab), then the
 * phone — the secondary action next to booking, always outlined and last. */
function buttonRow(id: string, className: string, buttons: BookingButtons | null, recipes: RecipeMap): Part | null {
  if (!buttons) return null;
  const parts: Part[] = [];
  if (buttons.calcomLabel) {
    // A page path gets the locale prefix (ActionLink); the same-page anchor stays a plain link.
    const recipe: Recipe = { className: HERO_BUTTON_CLASS, anchor: "action", buttonVariant: "default" };
    parts.push(heroButton(`${id}-book`, buttons.calcomLabel, buttons.calcomHref, recipe, recipes));
  }
  if (buttons.doctorAnytimeLabel) {
    const isOutline = buttons.doctorAnytimeVariant === "outline";
    const recipe: Recipe = { className: isOutline ? HERO_OUTLINE_BUTTON_CLASS : HERO_BUTTON_CLASS, anchor: "new-tab", buttonVariant: buttons.doctorAnytimeVariant };
    parts.push(heroButton(`${id}-doctoranytime`, buttons.doctorAnytimeLabel, buttons.doctorAnytimeUrl ?? "", recipe, recipes));
  }
  if (buttons.callLabel && buttons.callHref) {
    const recipe: Recipe = { className: HERO_OUTLINE_BUTTON_CLASS, anchor: "plain", buttonVariant: "outline", phoneIcon: true };
    parts.push(heroButton(`${id}-call`, buttons.callLabel, buttons.callHref, recipe, recipes));
  }
  return taggedBox(id, "div", className, parts, recipes);
}

/** A text drawn as `<p>` with `className` when it has words (an empty one leaves its element out). */
function lineOf(id: string, words: string | undefined, className: string, recipes: RecipeMap): Part | null {
  return words ? taggedText(id, words, className, recipes) : null;
}

/** The doctor's name as the hero's heading, at `level` (h1 when the hero opens its page), when it has words. */
function nameOf(id: string, words: string | undefined, className: string, level: HeroHeading, recipes: RecipeMap): Part | null {
  if (!words) return null;
  recipes[id] = { className, level };
  return { id, kind: "text", props: { role: "title", text: words } };
}

/** A photo drawn from the URL and size the section was handed. */
function photoOf(id: string, src: string | null | undefined, alt: string, className: string, sizes: string, picture: PresetPicture, recipes: RecipeMap): Part {
  recipes[id] = { className, sizes, picture };
  return { id, kind: "image", props: { src: src ?? "", alt } };
}

/** A decorative layer over the photo (the veil, the gradient, the header scrim): an empty, hidden box. */
function layerOf(id: string, className: string, recipe: Omit<Recipe, "className">, recipes: RecipeMap): Part {
  recipes[id] = { ...recipe, className };
  return { id, kind: "box", children: [] };
}

/** Which colour and alignment the promises list takes: the layout it sits in (the colour look by its fill). */
type PromisesTone = keyof typeof HERO_PROMISES_TONE_CLASS;

/**
 * The ticked list of «Σημεία με τικ» (RS-UI-S25), or null without a point so the tree stays today's. A list of check icons (decorative)
 * and the points' words, drawn right before each layout's button row; it is no heading and no landmark.
 */
function heroPromisesBox(promises: readonly string[] | undefined, tone: PromisesTone, align: keyof typeof HERO_PROMISES_ALIGN_CLASS, recipes: RecipeMap): Part | null {
  if (!promises || promises.length === 0) return null;
  const items = promises.map((words, index) => {
    const iconId = `doctor-hero-promise-${index}-icon`;
    recipes[iconId] = { className: `${HERO_PROMISES_ICON_CLASS} ${HERO_PROMISES_ICON_TONE_CLASS[tone]}`, tag: "fragment" };
    const icon: Part = { id: iconId, kind: "icon", props: { icon: "lucide:check" } };
    return taggedBox(`doctor-hero-promise-${index}`, "li", HERO_PROMISES_ITEM_CLASS, [icon, wordsPart(`doctor-hero-promise-${index}-text`, words, recipes)], recipes);
  });
  const className = [HERO_PROMISES_LIST_CLASS, HERO_PROMISES_TONE_CLASS[tone], HERO_PROMISES_ALIGN_CLASS[align]].filter(Boolean).join(" ");
  recipes["doctor-hero-promises"] = { className, tag: "ul", role: "list" };
  return { id: "doctor-hero-promises", kind: "box", children: items };
}

/** The present parts, in order. */
function present(parts: (Part | null)[]): Part[] {
  return parts.filter((part): part is Part => part !== null);
}

/** Every layout's own parts, built with the words, buttons and level already decided. */
interface LayoutInput {
  input: DoctorHeroInput;
  level: HeroHeading;
  buttons: BookingButtons | null;
  recipes: RecipeMap;
}

/** The portrait's box, image classes, `fill` and `sizes` (IMAGE-FRAME-DESIGN §4.2): `portraitSize` picks the column, the frame the box. */
export function heroPortraitRecipe(size: DoctorHeroPortraitSize | undefined, free: boolean, sized: boolean, plain = false): { box: string; image: string; fill: boolean; sizes: string } {
  const large = size === "large";
  if (!free) {
    const framedBox = large ? HERO_PORTRAIT_BOX_LARGE_CLASS : HERO_PORTRAIT_BOX_CLASS;
    return {
      // «Χωρίς φόντο»: the framed box (size, shape, clip) minus its background fill.
      box: plain ? withoutFrameBackground(framedBox) : framedBox,
      image: HERO_PORTRAIT_CLASS,
      fill: true,
      sizes: large ? HERO_PORTRAIT_SIZES_LARGE : HERO_PORTRAIT_SIZES,
    };
  }
  const sizes = large ? HERO_PORTRAIT_FREE_SIZES_LARGE : HERO_PORTRAIT_FREE_SIZES;
  if (sized) return { box: large ? HERO_PORTRAIT_FREE_LARGE_BOX_CLASS : HERO_PORTRAIT_FREE_BOX_CLASS, image: FREE_PHOTO_CLASS, fill: false, sizes };
  return { box: large ? HERO_PORTRAIT_FREE_UNSIZED_LARGE_BOX_CLASS : HERO_PORTRAIT_FREE_UNSIZED_BOX_CLASS, image: FREE_PHOTO_FILL_CLASS, fill: true, sizes };
}

/**
 * The split layout, safe at phone widths (plan 33, p33-28; `mobile-overflow.test.ts` pins it): the grid names its base
 * column, the name starts at `text-4xl` and `break-words` splits a surname that still does not fit.
 */
function splitHero({ input, level, buttons, recipes }: LayoutInput): Part {
  // The DOM order is the phone order (head, portrait, buttons, trust line), so reading and focus order match the phone;
  // the grid classes place the blocks back in the left column from `md` (HERO_SPLIT_GRID_CLASS). Each block is its own
  // fade-in (with a motion level an off-screen hero staggers them in DOM order: head, portrait, buttons, trust line);
  // a block with nothing to draw is left out.
  const clear = input.backdropBehindText === "clear" && Boolean(input.backgroundUrl);
  const headParts = present([
    lineOf("doctor-hero-kicker", input.kicker, HERO_KICKER_CLASS, recipes),
    nameOf("doctor-hero-name", input.doctorName, HERO_SPLIT_NAME_CLASS, level, recipes),
    lineOf("doctor-hero-specialty", input.specialty, HERO_SPECIALTY_CLASS, recipes),
  ]);
  const head = headParts.length > 0 ? taggedBox("doctor-hero-head", "reveal", clear ? HERO_SPLIT_HEAD_CLEAR_CLASS : HERO_SPLIT_HEAD_CLASS, headParts, recipes) : null;
  const trustLine = lineOf("doctor-hero-trust", input.trustLine, clear ? HERO_SPLIT_TRUST_CLEAR_CLASS : HERO_SPLIT_TRUST_CLASS, recipes);
  const trust = trustLine ? taggedBox("doctor-hero-trust-box", "reveal", clear ? HERO_SPLIT_TRUST_BOX_CLEAR_CLASS : HERO_SPLIT_TRUST_BOX_CLASS, [trustLine], recipes) : null;
  const buttonsRow = buttonRow("doctor-hero-buttons", HERO_SPLIT_BUTTONS_CLASS, buttons, recipes);
  // The points sit in the same block, right above the buttons (a split hero with points and no button still draws the block).
  const promises = heroPromisesBox(input.promises, "split", "center-then-left", recipes);
  const buttonsBox = buttonsRow || promises ? taggedBox("doctor-hero-buttons-box", "reveal", clear ? HERO_SPLIT_BUTTONS_BOX_CLEAR_CLASS : HERO_SPLIT_BUTTONS_BOX_CLASS, present([promises, buttonsRow]), recipes) : null;
  // The portrait is never the page's priority image and its square box stays even without one. It loads lazily, except
  // when this hero opens the page with no background photo: then it is the first screen's photo and loads at once
  // (UXF3-C14-Y, C4-10).
  const large = input.portraitSize === "large";
  const sized = Boolean(input.portraitWidth && input.portraitHeight);
  const look = heroPortraitRecipe(input.portraitSize, input.portraitFree === true, sized, input.portraitPlain === true);
  const portraitFirstOnScreen = level === "h1" && !input.backgroundUrl;
  const picture: PresetPicture = { url: input.portraitUrl ?? null, width: input.portraitWidth, height: input.portraitHeight, fill: look.fill, eager: portraitFirstOnScreen };
  const portrait = photoOf("doctor-hero-portrait", input.portraitSrc, input.portraitAlt ?? "", look.image, look.sizes, picture, recipes);
  const portraitBox = taggedBox("doctor-hero-portrait-box", "div", look.box, [portrait], recipes);
  // Its own entrance moves the frame and the photo together, as the level's reveal did, and replaces that reveal (never both, the freeform cell's precedent): the wrapper is the part's own animation, so the CSS, the script, reduced motion, motion off and print treat it like any part's.
  const entrance = input.portraitAnimation;
  const portraitBoxClass = clear ? HERO_SPLIT_PORTRAIT_BOX_CLEAR_CLASS : HERO_SPLIT_PORTRAIT_BOX_CLASS;
  recipes["doctor-hero-portrait-reveal"] = entrance?.enter !== undefined
    ? { className: portraitBoxClass, tag: "div" }
    : { className: portraitBoxClass, tag: "reveal", delay: HERO_PORTRAIT_DELAY_SECONDS };
  const portraitReveal: Part = { id: "doctor-hero-portrait-reveal", kind: "box", children: [portraitBox] };
  if (entrance !== undefined) portraitReveal.style = { animation: entrance };
  // With a background the grid is `relative`, so the text and the portrait paint above the photo and its veil; without
  // one the hero draws exactly the markup it always did.
  const gridClass = large ? HERO_SPLIT_GRID_LARGE_CLASS : HERO_SPLIT_GRID_CLASS;
  recipes["doctor-hero"] = heroSplitClass(HERO_TOP_SPACE[level]);
  // «Σβήνει πριν το κείμενο» (`backdropBehindText: "clear"`, only with a photo): the photo is one box inside the grid, ending before the text.
  if (clear) {
    const backdrop = heroBackdrop(input, level, recipes, trust !== null);
    const grid = taggedBox("doctor-hero-grid", "div", `relative ${HERO_SPLIT_GRID_CLEAR_CLASS} ${gridClass}`, present([head, portraitReveal, buttonsBox, trust, backdrop]), recipes);
    return { id: "doctor-hero", kind: "box", children: [grid] };
  }
  const background = heroBackground(input, level, recipes);
  const grid = taggedBox("doctor-hero-grid", "div", background ? `relative ${gridClass}` : gridClass, present([head, portraitReveal, buttonsBox, trust]), recipes);
  return { id: "doctor-hero", kind: "box", children: present([background, grid]) };
}

/** The hero's photo when it has one: the page's one high-priority image when the hero opens the page (plan 40 A18). */
function backgroundPhoto(input: DoctorHeroInput, className: string, level: HeroHeading, recipes: RecipeMap): Part {
  const picture: PresetPicture = { url: input.backgroundUrl ?? null, width: input.backgroundWidth, height: input.backgroundHeight, fill: true, priority: level === "h1" };
  // Only a stored, non-centre sideways focus adds an inline position: any other hero draws exactly the markup it always did.
  const objectPosition = heroObjectPosition(input.backgroundPosition ?? "center", input.backgroundFocusX);
  if (objectPosition !== undefined) picture.objectPosition = objectPosition;
  return photoOf("doctor-hero-photo", input.backgroundSrc, "", className, HERO_BACKGROUND_SIZES, picture, recipes);
}

/** The header scrim of a hero that opens the page (it sits under the transparent fixed header), else nothing. */
function headerScrim(className: string, level: HeroHeading, recipes: RecipeMap): Part | null {
  if (level !== "h1") return null;
  return layerOf("doctor-hero-scrim", className, { attributes: { "aria-hidden": "true", "data-hero-scrim": true } }, recipes);
}

/**
 * The photo, its veil and the header scrim of the centred and split layouts (null without a photo). The veil is a solid
 * `--background` layer at N% opacity; it follows the theme's light/dark token pair. A blurred photo is just the stored
 * `background` (the editor made the copy), so the blur needs nothing here.
 *
 * Probe marker, do not rename: the publish asks an older engine commit whether it draws the split hero's background with
 * `git grep -F heroBackground` on this file (`engineLacksSplitBackground`, `publish/site-checks.ts`).
 */
function heroBackground(input: DoctorHeroInput, level: HeroHeading, recipes: RecipeMap): Part | null {
  if (!input.backgroundUrl) return null;
  return taggedBox("doctor-hero-background", "fragment", "", heroBackgroundLayers(input, level, recipes), recipes);
}

/** The photo, its veil and the header scrim, in that order (the split and centred layouts' background). */
function heroBackgroundLayers(input: DoctorHeroInput, level: HeroHeading, recipes: RecipeMap): Part[] {
  const position = heroPositionClass(input.backgroundPosition ?? "center");
  const veil = input.backgroundVeil ?? HERO_VEIL_DEFAULT;
  return present([
    backgroundPhoto(input, `object-cover ${position}`, level, recipes),
    layerOf("doctor-hero-veil", HERO_VEIL_CLASS, { attributes: { "aria-hidden": "true" }, style: { opacity: veil / 100 } }, recipes),
    headerScrim(HERO_SCRIM_CLASS, level, recipes),
  ]);
}

/**
 * The split hero's background for `backdropBehindText: "clear"` (null without a photo): the same layers inside one decorative box
 * the grid places (`HERO_BACKDROP_BOX_CLASS`), which `hero-backdrop.ts`' stylesheet fades out before the text. With no bio below the
 * buttons the box ends at the section's own bottom padding (a longer one would cut the photo off, below it) and fades over that.
 */
function heroBackdrop(input: DoctorHeroInput, level: HeroHeading, recipes: RecipeMap, hasBio: boolean): Part | null {
  if (!input.backgroundUrl) return null;
  const attributes: Record<string, string | boolean> = { [HERO_BACKDROP_ATTRIBUTE]: true, "aria-hidden": "true" };
  if (!hasBio) attributes[HERO_BACKDROP_NO_BIO_ATTRIBUTE] = true;
  recipes["doctor-hero-backdrop"] = {
    className: `${HERO_BACKDROP_BOX_CLASS} ${HERO_BACKDROP_BOTTOM_CLASS[hasBio ? "bio" : "none"]} ${HERO_BACKDROP_TOP_CLASS[level]}`,
    tag: "div",
    attributes,
  };
  // The layers sit in one group that carries the band's fades, so the photo and its veil fade as one layer would.
  recipes["doctor-hero-backdrop-layers"] = { className: "absolute inset-0", tag: "div", attributes: { [HERO_BACKDROP_LAYERS_ATTRIBUTE]: true } };
  const layers: Part = { id: "doctor-hero-backdrop-layers", kind: "box", children: heroBackgroundLayers(input, level, recipes) };
  return { id: "doctor-hero-backdrop", kind: "box", children: [layers] };
}

/**
 * The centred layout (plan 33): the brand mark, the name, the specialty and an optional tagline over an optional
 * full-bleed photo under a `--background` veil. The buttons show below `sm` only, unless `desktopButtons`.
 */
function centeredHero({ input, level, buttons, recipes }: LayoutInput): Part {
  const opensPage = level === "h1";
  const hasBackground = Boolean(input.backgroundUrl);
  const background = heroBackground(input, level, recipes);
  // The mark is on the first screen too: at once, but the photo keeps the priority; with no photo it takes it.
  const logoPicture: PresetPicture = { url: input.logoUrl ?? null, width: input.logoWidth, height: input.logoHeight, priority: opensPage && !hasBackground, eager: opensPage && hasBackground };
  const logo = input.logoUrl ? photoOf("doctor-hero-logo", input.logoSrc, "", HERO_LOGO_CLASS, HERO_LOGO_SIZES, logoPicture, recipes) : null;
  const buttonsClass = input.desktopButtons ? HERO_CENTERED_BUTTONS_EVERY_WIDTH_CLASS : HERO_CENTERED_BUTTONS_PHONE_ONLY_CLASS;
  const column = taggedBox("doctor-hero-column", "div", HERO_CENTERED_COLUMN_CLASS, present([
    logo,
    nameOf("doctor-hero-name", input.doctorName, HERO_CENTERED_NAME_CLASS, level, recipes),
    lineOf("doctor-hero-specialty", input.specialty, HERO_CENTERED_SPECIALTY_CLASS, recipes),
    lineOf("doctor-hero-trust", input.trustLine, HERO_CENTERED_TRUST_CLASS, recipes),
    heroPromisesBox(input.promises, "centered", "center", recipes),
    buttonRow("doctor-hero-buttons", buttonsClass, buttons, recipes),
  ]), recipes);
  recipes["doctor-hero"] = { className: heroCenteredClass(HERO_TOP_SPACE[level]), attributes: { "data-hero-layout": "centered" } };
  return { id: "doctor-hero", kind: "box", children: present([background, column]) };
}

/**
 * The full-bleed layout (plan 34, DESIGN §5.2): the photo fills the section under a dark gradient, and the white text
 * sits bottom-left on its own dark panel. Without a photo the section is a dark band.
 */
function fullBleedHero({ input, level, buttons, recipes }: LayoutInput): Part {
  const position = heroPositionClass(input.backgroundPosition ?? "center");
  const background = input.backgroundUrl
    ? taggedBox("doctor-hero-background", "fragment", "", [
        backgroundPhoto(input, `${HERO_FULL_BLEED_PHOTO_CLASS} ${position}`, level, recipes),
        layerOf("doctor-hero-gradient", HERO_FULL_BLEED_GRADIENT_CLASS, { attributes: { "aria-hidden": "true" } }, recipes),
      ], recipes)
    : null;
  const panel = taggedBox("doctor-hero-panel", "div", HERO_FULL_BLEED_PANEL_CLASS, present([
    lineOf("doctor-hero-kicker", input.kicker, HERO_FULL_BLEED_KICKER_CLASS, recipes),
    nameOf("doctor-hero-name", input.doctorName, HERO_NAME_CLASS, level, recipes),
    lineOf("doctor-hero-specialty", input.specialty, HERO_FULL_BLEED_SPECIALTY_CLASS, recipes),
    lineOf("doctor-hero-trust", input.trustLine, HERO_FULL_BLEED_TRUST_CLASS, recipes),
    heroPromisesBox(input.promises, "full-bleed", "left", recipes),
    buttonRow("doctor-hero-buttons", HERO_FULL_BLEED_BUTTONS_CLASS, buttons, recipes),
  ]), recipes);
  const box = taggedBox("doctor-hero-box", "div", HERO_FULL_BLEED_BOX_CLASS, [panel], recipes);
  recipes["doctor-hero"] = { className: heroFullBleedClass(HERO_TOP_SPACE[level]), attributes: { "data-hero-layout": "full-bleed" } };
  return { id: "doctor-hero", kind: "box", children: present([background, headerScrim(HERO_FULL_BLEED_SCRIM_CLASS, level, recipes), box]) };
}

/**
 * The photo look (RS-UI-S24, «Φωτογραφία, κείμενο κάτω αριστερά»): the full-bleed layout's photo and header scrim, with the name,
 * the specialty and one button low left straight on a fixed dark fade (no panel, no kicker, no short text). Without a photo the
 * section is the dark band. The ids `doctor-hero-fade` and `doctor-hero-box` are where later parts attach.
 */
function photoLowHero({ input, level, buttons, recipes }: LayoutInput): Part {
  const position = heroPositionClass(input.backgroundPosition ?? "center");
  const background = input.backgroundUrl
    ? taggedBox("doctor-hero-background", "fragment", "", [
        backgroundPhoto(input, `${HERO_FULL_BLEED_PHOTO_CLASS} ${position}`, level, recipes),
        layerOf("doctor-hero-fade", HERO_PHOTO_LOW_FADE_CLASS, { attributes: { "aria-hidden": "true" } }, recipes),
      ], recipes)
    : null;
  const text = taggedBox("doctor-hero-text", "div", HERO_PHOTO_LOW_TEXT_CLASS, present([
    nameOf("doctor-hero-name", input.doctorName, heroPhotoLowNameClass(input.doctorName ?? ""), level, recipes),
    lineOf("doctor-hero-specialty", input.specialty, HERO_FULL_BLEED_SPECIALTY_CLASS, recipes),
    heroPromisesBox(input.promises, "photo-low", "left", recipes),
    buttonRow("doctor-hero-buttons", HERO_FULL_BLEED_BUTTONS_CLASS, limitButtons(buttons, HERO_PHOTO_MAX_BUTTONS), recipes),
  ]), recipes);
  const card = input.photoCard ? photoCardBox(input.photoCard, HERO_PHOTO_CARD_RIGHT_CLASS, recipes) : null;
  const box = taggedBox("doctor-hero-box", "div", HERO_PHOTO_LOW_BOX_CLASS, present([text, card]), recipes);
  recipes["doctor-hero"] = { className: heroPhotoLowClass(HERO_TOP_SPACE[level]), attributes: { "data-hero-layout": HERO_PHOTO_LAYOUT } };
  return { id: "doctor-hero", kind: "box", children: present([background, headerScrim(HERO_FULL_BLEED_SCRIM_CLASS, level, recipes), box]) };
}

/** The text-only layout (plan 34, DESIGN §5.2): kicker, name, specialty, trust line and buttons, centred, no photo. */
function textOnlyHero({ input, level, buttons, recipes }: LayoutInput): Part {
  const column = taggedBox("doctor-hero-column", "div", HERO_TEXT_ONLY_COLUMN_CLASS, present([
    lineOf("doctor-hero-kicker", input.kicker, HERO_KICKER_CLASS, recipes),
    nameOf("doctor-hero-name", input.doctorName, HERO_TEXT_ONLY_NAME_CLASS, level, recipes),
    lineOf("doctor-hero-specialty", input.specialty, HERO_SPECIALTY_CLASS, recipes),
    lineOf("doctor-hero-trust", input.trustLine, HERO_TEXT_ONLY_TRUST_CLASS, recipes),
    heroPromisesBox(input.promises, "text-only", "center", recipes),
    buttonRow("doctor-hero-buttons", HERO_TEXT_ONLY_BUTTONS_CLASS, buttons, recipes),
  ]), recipes);
  recipes["doctor-hero"] = { className: heroTextOnlyClass(HERO_TOP_SPACE[level]), attributes: { "data-hero-layout": "text-only" } };
  return { id: "doctor-hero", kind: "box", children: [column] };
}

/**
 * The colour look (RS-UI-S24, «Χρώμα και φωτογραφία»): one colour field with the name, the specialty, the short text and up to two
 * buttons at the left and the portrait at the right. A ready cut-out (`portraitFrame: "free"`) stands on the field's lower edge; any
 * other photo sits in a rounded frame. The DOM order is the phone order: the text, then the photo. Without a portrait there is no
 * photo box and the text has the field alone. The photo is never the priority image (the name is the first screen's main content);
 * it loads at once when the hero opens the page. The ids `doctor-hero-text`, `doctor-hero-photo-box` and `doctor-hero-portrait` are
 * where later parts (a card, a video, the header ink) attach.
 */
function colorPhotoHero({ input, level, buttons, recipes }: LayoutInput): Part {
  const fill = input.colorFill ?? "strong";
  const text = taggedBox("doctor-hero-text", "div", HERO_COLOR_TEXT_CLASS, present([
    nameOf("doctor-hero-name", input.doctorName, heroColorNameClass(input.doctorName ?? ""), level, recipes),
    lineOf("doctor-hero-specialty", input.specialty, HERO_COLOR_SPECIALTY_CLASS[fill], recipes),
    lineOf("doctor-hero-trust", input.trustLine, HERO_COLOR_TRUST_CLASS[fill], recipes),
    heroPromisesBox(input.promises, fill === "strong" ? "color-photo" : "color-tint", "left", recipes),
    buttonRow("doctor-hero-buttons", fill === "strong" ? HERO_COLOR_STRONG_BUTTONS_CLASS : HERO_COLOR_BUTTONS_CLASS, limitButtons(buttons, HERO_COLOR_MAX_BUTTONS), recipes),
  ]), recipes);
  const photoBox = input.portraitUrl ? colorPhotoStack(input, level, recipes) : null;
  const grid = taggedBox("doctor-hero-grid", "div", HERO_COLOR_GRID_CLASS, present([text, photoBox]), recipes);
  recipes["doctor-hero"] = {
    className: heroColorClass(HERO_TOP_SPACE[level], fill),
    // The strong colour carries white text, so a header lying over it needs light text too (`header-over-hero-css.ts`).
    attributes: { "data-hero-layout": HERO_COLOR_LAYOUT, "data-hero-fill": fill, ...(fill === "strong" ? { [HERO_INK_ATTRIBUTE]: "light" } : {}) },
  };
  return { id: "doctor-hero", kind: "box", children: [grid] };
}

/** The small card on the photo (RS-UI-HERO-CARD), plain text, never a link: the Google rating, or today's hours. */
function photoCardBox(card: HeroPhotoCardInput, className: string, recipes: RecipeMap): Part {
  if (card.kind === "hours") {
    const { hours, closures, todayLabel, closedLabel } = card;
    recipes["doctor-hero-card-hours"] = { className: HERO_PHOTO_CARD_LINE_CLASS, tag: "div", todayHours: { hours, closures, todayLabel, closedLabel } };
    const line: Part = { id: "doctor-hero-card-hours", kind: "box", children: [] };
    return taggedBox("doctor-hero-card", "div", className, [line], recipes);
  }
  recipes["doctor-hero-card-stars"] = { className: HERO_PHOTO_CARD_STARS_CLASS, stars: card.average, starsLabel: card.starsLabel };
  const stars: Part = { id: "doctor-hero-card-stars", kind: "icon", props: { icon: "lucide:star" } };
  const average = taggedText("doctor-hero-card-average", card.averageText, HERO_PHOTO_CARD_AVERAGE_CLASS, recipes, "span");
  const row = taggedBox("doctor-hero-card-rating", "div", HERO_PHOTO_CARD_ROW_CLASS, [stars, average], recipes);
  const count = taggedText("doctor-hero-card-count", card.countText, HERO_PHOTO_CARD_COUNT_CLASS, recipes);
  return taggedBox("doctor-hero-card", "div", className, [row, count], recipes);
}

/** The colour look's photo box, and with a photo card one stack that holds the box and then the card. */
function colorPhotoStack(input: DoctorHeroInput, level: HeroHeading, recipes: RecipeMap): Part {
  const photoBox = colorPhotoBox(input, level, recipes);
  if (!input.photoCard) return photoBox;
  const stackClass = input.portraitFree === true ? HERO_PHOTO_CARD_CUTOUT_STACK_CLASS : HERO_PHOTO_CARD_FRAME_STACK_CLASS;
  return taggedBox("doctor-hero-photo-stack", "div", stackClass, [photoBox, photoCardBox(input.photoCard, HERO_PHOTO_CARD_CLASS, recipes)], recipes);
}

/** The frame's classes with every `rounded-*` word replaced by the literal `rounded-none` (kept literal so Tailwind's scanner sees it). */
function squareCorners(classes: string): string {
  return classes.replace(/(^|\s)rounded-\S+/g, "$1rounded-none");
}

/** The colour look's photo box: the cut-out whole on the lower edge, or the photo filling a rounded (or square) frame. */
function colorPhotoBox(input: DoctorHeroInput, level: HeroHeading, recipes: RecipeMap): Part {
  const alt = input.portraitAlt ?? "";
  const eager = level === "h1";
  if (input.portraitFree === true) {
    const picture: PresetPicture = { url: input.portraitUrl ?? null, width: input.portraitWidth, height: input.portraitHeight, fill: false, eager };
    const cutout = photoOf("doctor-hero-portrait", input.portraitSrc, alt, HERO_COLOR_CUTOUT_CLASS, HERO_COLOR_PHOTO_SIZES, picture, recipes);
    const cutoutChildren = present([cutout, heroVideoBox(input, recipes)]);
    return taggedBox("doctor-hero-photo-box", "div", HERO_COLOR_CUTOUT_BOX_CLASS, cutoutChildren, recipes);
  }
  const picture: PresetPicture = { url: input.portraitUrl ?? null, width: input.portraitWidth, height: input.portraitHeight, fill: true, eager };
  const framed = photoOf("doctor-hero-portrait", input.portraitSrc, alt, "object-cover", HERO_COLOR_PHOTO_SIZES, picture, recipes);
  // Inside a card's stack the frame leaves its place in the grid and its lower spacing to the stack.
  const roundedFrameClass = input.photoCard ? HERO_PHOTO_CARD_FRAME_CLASS : HERO_COLOR_FRAME_BOX_CLASS;
  const frameClass = input.photoSquare === true ? squareCorners(roundedFrameClass) : roundedFrameClass;
  const video = heroVideoBox(input, recipes);
  const frame = taggedBox("doctor-hero-photo-box", "div", frameClass, present([framed, video]), recipes);
  // The video stylesheet crops a video in a frame as the framed photo is cropped.
  if (video) recipes["doctor-hero-photo-box"] = { className: frameClass, tag: "div", attributes: { "data-hero-video-frame": "" } };
  return frame;
}

/** The box drawn as the cut-out video over the still photo, or `null` without a video. */
function heroVideoBox(input: DoctorHeroInput, recipes: RecipeMap): Part | null {
  if (!input.portraitVideo) return null;
  recipes["doctor-hero-video"] = { className: "", tag: "div", cutoutVideo: input.portraitVideo };
  return { id: "doctor-hero-video", kind: "box", children: [] };
}

/** The hero as a part tree in its layout (anything but the other keywords is split). */
export function doctorHeroPreset(input: DoctorHeroInput): PresetTree {
  const recipes: RecipeMap = {};
  const layoutInput: LayoutInput = { input, level: input.as ?? "h1", buttons: bookingButtons(input), recipes };
  if (input.layout === "centered") return { tree: centeredHero(layoutInput), recipes };
  if (input.layout === "full-bleed") return { tree: fullBleedHero(layoutInput), recipes };
  if (input.layout === "text-only") return { tree: textOnlyHero(layoutInput), recipes };
  if (input.layout === HERO_COLOR_LAYOUT) return { tree: colorPhotoHero(layoutInput), recipes };
  if (input.layout === HERO_PHOTO_LAYOUT) return { tree: photoLowHero(layoutInput), recipes };
  return { tree: splitHero(layoutInput), recipes };
}
