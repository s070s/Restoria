import type { CSSProperties, ReactNode } from "react";
import type { GalleryViewerLabels } from "@/components/sections/photo-gallery-lightbox";
import type { CarouselLabels } from "@/components/shared/carousel";
import type { CarouselPager, CarouselPerView } from "@/lib/carousel";
import type { CvLayout } from "@/lib/cv-layout";
import type { DoctorHeroLayout, HeroColorFill } from "@/lib/doctor-hero";
import type { FaqLayout } from "@/lib/faq";
import type { HeadingTag } from "@/lib/heading-level";
import type { HeroVideoFiles } from "@/lib/hero-video";
import type { HoursClosure } from "@/lib/open-now";
import type { DayHours } from "@/lib/types";
import type { VideoPoster, VideoSource, VideoTrack } from "@/lib/intro-video-playback";
import type { PresenceStyle } from "@/lib/media-layouts";
import type { PhotoGalleryItem } from "@/lib/photo-gallery";
import { sectionContainer } from "@/lib/section-container";
import type { SectionSize, SectionSizing } from "@/lib/section-size";
import type { ProseWidth } from "@/lib/text-variants";
import type { Part } from "./schema";

/*
 * Recipes (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the exact class strings today's sections draw, moved here
 * (not copied) so a section's preset tree draws its old look byte for byte, and the little more of the old markup
 * a class cannot say (an element, a fixed heading level). Engine-only: a preset names them by part id
 * (`PresetTree.recipes`); a stored tree never carries one.
 */

/** A rich text's inner look: the classes of its paragraphs, lists and sub-headings, and how it splits its text. */
export interface RichRecipe {
  /** One class for every paragraph, or one per paragraph (the bio keeps its line breaks only where it has one). Unset:
   * no class (the old section passed none). */
  paragraphClassName?: string | ((paragraph: string) => string);
  listClassName?: string;
  subheadingClassName?: string;
  /** The sub-heading level the old section always drew, in place of the one the place gives. */
  subheadingLevel?: HeadingTag;
  /** The old section's own paragraph split, in place of `splitParagraphs`. */
  paragraphs?: (text: string) => string[];
  /** The paragraphs alone, without the part's own `<div>` (a section that drew them straight into its box). */
  bare?: boolean;
}

/** The plain elements a preset's box may draw in place of `section`/`div` (the footer's own too: plan 43, D7 b). */
export const BOX_ELEMENTS = [
  "header",
  "footer",
  "section",
  "div",
  "nav",
  "noscript",
  "p",
  "span",
  "ol",
  "ul",
  "li",
  "details",
  "summary",
  "table",
  "thead",
  "tbody",
  "tr",
  "figure",
  "figcaption",
  "blockquote",
  "time",
] as const;
export type BoxElement = (typeof BOX_ELEMENTS)[number];

/** A preset box's element: a plain one, "reveal" (today's fade-in `Reveal` block) or "a" (its link, `ActionLink`). */
type BoxTag = BoxElement | "reveal" | "a";

/** The elements a preset's text (not a heading) may draw in place of `<p>`. */
export const TEXT_TAGS = ["span", "caption", "th", "td", "summary", "figcaption"] as const;
export type TextTag = (typeof TEXT_TAGS)[number];

/** The old sections' own glyphs a preset's icon may draw (not in the parts' icon list). */
export type PresetGlyph = "external-link" | "doctoranytime" | "google" | "arrow-right" | "chevron-right" | "chevron-down";

/**
 * The element a preset's part draws in place of its own: a box's, a text's, or "fragment": no element of its own (a
 * box's children alone, an icon's glyph alone without its `<span>`). "link": a text drawn as the site's locale-aware
 * `Link` (the footer's page links); "br": a divider drawn as a line break (the footer's address).
 */
export type RecipeTag = BoxTag | TextTag | "fragment" | "link" | "br";

/** A part's exact old markup when its classes are not all of it. */
export interface Recipe {
  /** The class string, in place of the tokens' classes (an icon's: its glyph's). */
  className: string;
  tag?: RecipeTag;
  /** An «Ακορντεόν» list, or a box of open/close rows (the FAQ's tinted look), taking the easy look (RS-UI-C01
   * «Εύκολη χρήση»): the words beside each arrow, and the open-all button's. */
  accordion?: { show: string; hide: string; openAll?: string; closeAll?: string };
  /** `role="list"` on a list the old section styled `list-none` (Safari then drops its list semantics). */
  role?: "list";
  /** A table heading cell's `scope`. */
  scope?: "col" | "row";
  /** A heading's fixed level, the one the old section always drew, in place of the one its place gives. */
  level?: HeadingTag;
  rich?: RichRecipe;
  /** A link box ("a"): its link opens in a new tab (`ActionLink`'s `external`). */
  newTab?: boolean;
  /** A fade-in box drawn as a list item (an `<ol>` may hold only `<li>`s), and its delay in seconds (a stagger). */
  revealAs?: "li";
  delay?: number;
  /** A numbered list's first number (`<ol start>`), continuing the list before it. */
  start?: number;
  /** A picture's `sizes`, in place of the parts' own. */
  sizes?: string;
  /** A box drawn as the shared carousel (`CarouselRecipe`): its first child box holds the slides, its second the thumbnails. */
  carousel?: CarouselRecipe;
  /** A box drawn as the photo gallery's lightbox around its children, with the photos it shows. */
  lightbox?: LightboxRecipe;
  /** A box drawn as a picture's open button (`GalleryOpenButton`), its class the frame around the picture. */
  opens?: { index: number; label: string };
  /** A box drawn as today's office hours (`HeroHoursToday`, RS-UI-HERO-CARD), filled in the browser. */
  todayHours?: { hours: readonly DayHours[]; closures: readonly HoursClosure[]; todayLabel: string; closedLabel: string };
  /** A box drawn as the first screen's cut-out video over its still photo (`HeroCutoutVideo`, RS-UI-HERO-VIDEO). */
  cutoutVideo?: { files: HeroVideoFiles; pauseLabel: string; playLabel: string };
  /** A text drawn as a review's quote (`QuoteText`: 6 lines, then «Περισσότερα»), with the toggle's two words. */
  quote?: { more: string; less: string; open: string; close: string };
  /** An icon drawn as the row of five stars, filled up to this score. */
  stars?: number;
  /** The stars' accessible name («5 στα 5»): the row is then an image with this label, else it is decorative. */
  starsLabel?: string;
  /** An icon drawn as one of the old sections' own glyphs, decorative (`aria-hidden`) when `glyphHidden`. */
  glyph?: PresetGlyph;
  glyphHidden?: boolean;
  /** A box whose one child the old markup held alone, not in a list: React then numbers a form's ids (`useId`) the same. */
  onlyChild?: boolean;
  /** A form part drawn as today's newsletter form (the footer's client island), with these texts. */
  newsletter?: { consentText?: string; successMessage?: string };
  /** A box whose first text is its link, stretched over the box with this class (a linked service card). */
  titleLink?: string;
  /** A link (a link box, a title link, a button) to a page of this site, never prefetched (the services' links). */
  pageLink?: boolean;
  /** A page link out of the tab order (`tabIndex`), named by `ariaLabel`, or hidden from screen readers. A link box's
   * `ariaLabel` also names any other link (the reviews' platform links, whose words alone may read alike). */
  tabIndex?: number;
  ariaLabel?: string;
  ariaHidden?: boolean;
  /** A picture that fills its positioned box (`ResponsiveImage`'s `fill`). */
  fill?: boolean;
  /** A small pictogram drawn as a plain lazy `<img>` of this many pixels a side (an SVG has no size variants). */
  plainSize?: number;
  /** A box whose old place held today's client component, handed in as it is (the footer's social circles, its copyright). */
  component?: ReactNode;
  /** A map's height and loading (`map-embed`), in place of the parts' fixed card. */
  map?: MapRecipe;
  /** A video drawn as today's intro player (`intro-video`), with what it plays. */
  player?: PlayerRecipe;
  /** A video drawn as a click-to-load YouTube card (`video-list`): nothing reaches Google before the click. */
  youtube?: YoutubeRecipe;
  /** A box that is today's own client island, no element of its own (`cal-booking`'s Cal.com slot). */
  island?: IslandName;
}

/** A preset's map: the height of its card, frame and on-demand box, and whether it skips the consent card. */
interface MapRecipe {
  heightClass: string;
  /** true: the map loads by itself once near the screen (`LazyIframe`), no click-to-load card. */
  onDemand: boolean;
  /** The address the on-demand box prints until the map arrives (UXF-37); missing or empty prints none. */
  address?: string;
  /** RS-UI-C01 «Εύκολη χρήση»: the click-to-load card shows the address and a link to the map above a wide button. */
  easy?: true;
}

/** What the intro player plays and says (the registry entry resolves it; the player island draws it). */
export interface PlayerRecipe {
  sources: VideoSource[];
  posters: VideoPoster[];
  aspectRatio: string;
  label: string;
  playLabel: string;
  tracks: VideoTrack[];
}

/** What a `video-list` card plays and says (the preset resolves it; the facade island draws it). */
export interface YoutubeRecipe {
  videoId: string;
  /** The video's name for screen readers: its title, or a neutral word. */
  title: string;
  playLabel: string;
  /** Said with the play button: pressing it loads YouTube. */
  loadNote: string;
  /** The card's own poster; without one a neutral surface with the play icon. */
  poster: PresetPicture & { src: string | null };
}

/** The client islands a preset's box may be. */
export type IslandName = "cal-booking";

/** A part's recipe: its class string alone, or the fuller `Recipe`. */
export type RecipeValue = string | Recipe;

/** A preset: the tree to draw, and the recipe of each part that keeps today's exact look. */
export interface PresetTree {
  tree: Part;
  recipes: Readonly<Record<string, RecipeValue>>;
}

/** `cta-band` (the first preset, the phase-3 spike). */
export const CTA_BAND_INNER_CLASS = "mx-auto max-w-4xl px-4 section-y text-center md:px-6";
export const CTA_BAND_TITLE_CLASS = "text-3xl leading-tight text-balance md:text-4xl";
export const CTA_BAND_TEXT_CLASS = "mx-auto mt-4 max-w-2xl whitespace-pre-line text-muted-foreground md:text-lg";
export const CTA_BAND_ACTIONS_CLASS = "mt-8 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-center";
export const CTA_BAND_BUTTON_CLASS = "m-button h-12 min-h-11 rounded-full px-8 text-sm tracking-wide";

/** «Δήλωση» (RS-UI-V08): one short paragraph large and centred; the heading over it is a small label, so the statement is the large line. */
export const PROSE_STATEMENT_BOX_CLASS = "mx-auto max-w-3xl px-4 section-y text-center md:px-6";
/** «Τίτλος αριστερά» (RS-UI-V10): from `md` the heading in a left column and the text with one link in the right one. */
export const PROSE_SPLIT_CLASS =
  "mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 section-y md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-16 md:px-6";
/** `prose`: the outer box per width (`narrow` is the look before widths), the heading, the body under it. */
export const PROSE_WIDTH_CLASS: Record<ProseWidth, string> = {
  narrow: "mx-auto max-w-3xl px-4 section-y md:px-6",
  wide: "mx-auto max-w-5xl px-4 section-y md:px-6",
  statement: PROSE_STATEMENT_BOX_CLASS,
  split: PROSE_SPLIT_CLASS,
};
export const PROSE_HEADING_CLASS = "text-3xl md:text-4xl";
export const PROSE_BODY_CLASS = "space-y-4";
export const PROSE_BODY_UNDER_HEADING_CLASS = "mt-6 space-y-4";
export const PROSE_TEXT_CLASS = "leading-relaxed text-muted-foreground";
export const PROSE_SUBHEADING_CLASS = "pt-2";
export const PROSE_STATEMENT_HEADING_CLASS = "text-sm font-semibold tracking-[0.2em] text-muted-foreground case-labels";
export const PROSE_STATEMENT_TEXT_CLASS = "font-display text-2xl leading-snug text-balance break-words md:text-4xl";
export const PROSE_STATEMENT_UNDER_HEADING_CLASS = "mt-6";
/** The rest of «Τίτλος αριστερά» (RS-UI-V10): its heading, the right column and the link under the text. */
export const PROSE_SPLIT_HEADING_CLASS = "text-3xl break-words md:text-4xl";
export const PROSE_SPLIT_SIDE_CLASS = "min-w-0 space-y-4";
export const PROSE_SPLIT_LINK_CLASS = "mt-6";

/** `legal`: the title block, the clauses' list, one clause's heading and text. */
export const LEGAL_HEADER_CLASS = "mb-12";
export const LEGAL_TITLE_CLASS = "text-4xl md:text-5xl";
export const LEGAL_UPDATED_CLASS = "mt-3 text-sm text-muted-foreground";
export const LEGAL_CLAUSES_CLASS = "space-y-10";
export const LEGAL_CLAUSE_HEADING_CLASS = "font-display text-2xl";
export const LEGAL_CLAUSE_TEXT_CLASS = "mt-3 leading-relaxed text-muted-foreground";
export const LEGAL_CLAUSE_SUBHEADING_CLASS = "mt-6 text-lg md:text-xl";

/** `SectionHeading` (most sections): its centred box, the kicker, the title, a kicker promoted to it, the subtitle. */
export const SECTION_HEADING_CENTER_CLASS = "text-center max-w-2xl mx-auto";
/** The left-aligned box (its trailing space is the markup it always had). */
export const SECTION_HEADING_LEFT_CLASS = "text-left max-w-2xl ";
export const SECTION_HEADING_KICKER_CLASS = "kicker";
export const SECTION_HEADING_TITLE_CLASS = "mt-4 text-4xl leading-tight text-balance md:text-5xl";
export const SECTION_HEADING_PROMOTED_CLASS = "text-4xl leading-tight text-balance text-gold case-titles md:text-5xl";
export const SECTION_HEADING_SUBTITLE_CLASS = "mt-4 text-base text-muted-foreground md:text-lg";

/** `steps`: the band's inner box, a step's title per layout, its text, the «Φέρτε μαζί σας» box and its list. */
export const STEPS_INNER_CLASS = sectionContainer("section-y");
export const STEPS_TITLE_CLASS = "mt-4 font-display text-lg";
export const STEPS_TITLE_VERTICAL_CLASS = "font-display text-lg";
export const STEPS_TEXT_CLASS = "mt-2 whitespace-pre-line text-muted-foreground";
export const STEPS_BRING_CLASS = "mx-auto mt-10 max-w-3xl rounded-2xl border border-border p-6";
export const STEPS_BRING_TITLE_CLASS = "font-display text-lg";
export const STEPS_BRING_LIST_CLASS = "mt-4 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2";
export const STEPS_BRING_ITEM_CLASS = "flex min-w-0 items-start gap-3";
/** 'numbered' (RS-UI-S05): the steps and buttons beside a photo from `lg` (a plain div without one), the two buttons, the photo's frame and picture. */
export const STEPS_NUMBERED_BODY_CLASS = "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:items-start lg:gap-12";
export const STEPS_NUMBERED_BODY_ALONE_CLASS = "";
export const STEPS_NUMBERED_MAIN_CLASS = "min-w-0";
export const STEPS_BUTTONS_CLASS = "mt-10 flex flex-col gap-3 sm:flex-row sm:items-center";
export const STEPS_BUTTON_CLASS = "m-button h-12 rounded-full px-8 text-sm tracking-wide";
export const STEPS_NUMBERED_PHOTO_BOX_CLASS = "relative mt-10 hidden aspect-[4/5] overflow-hidden rounded-3xl lg:block";
export const STEPS_NUMBERED_PHOTO_CLASS = "object-cover";
/** The photo is hidden below `lg`, so a phone asks for the smallest variant only. */
export const STEPS_NUMBERED_PHOTO_SIZES = "(min-width: 1024px) 40vw, 1px";
/** A checklist's check mark (the steps' «Φέρτε μαζί σας», the chip list's checklist). */
export const CHECK_MARK_CLASS = "mt-1 size-4 shrink-0 text-gold";

/** The chip list of `expertise` and `insurance`: centred rounded chips that fade in, or a checklist. */
export const CHIPS_CLASS = "mt-8 flex flex-wrap justify-center gap-3";
export const CHIP_CLASS = "rounded-full border border-border px-4 py-1.5 text-xs font-medium tracking-wide text-foreground/85 case-labels";
export const CHECKLIST_CLASS = "mx-auto mt-8 grid max-w-2xl grid-cols-1 gap-x-8 gap-y-3 text-left sm:grid-cols-2";
export const CHECKLIST_ITEM_CLASS = "flex items-start gap-3 text-foreground/85";
export const CHECKLIST_NAME_CLASS = "min-w-0 break-words";

/** `expertise`: its box (`section-y`). */
export const EXPERTISE_SECTION_CLASS = "mx-auto max-w-4xl px-4 section-y text-center md:px-6";
/** 'portrait' (RS-UI-S13): the box, the two columns (one without a portrait), the figure, its frame, photo, name and specialty. */
export const EXPERTISE_PORTRAIT_SECTION_CLASS = "mx-auto max-w-6xl px-4 section-y md:px-6";
export const EXPERTISE_PORTRAIT_GRID_CLASS = "grid grid-cols-1 items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] md:gap-14";
export const EXPERTISE_PORTRAIT_ALONE_CLASS = "grid grid-cols-1";
export const EXPERTISE_PORTRAIT_FIGURE_CLASS = "mx-auto w-full max-w-sm md:order-last";
export const EXPERTISE_PORTRAIT_FRAME_CLASS = "relative aspect-[4/5] overflow-hidden rounded-3xl bg-muted/40";
export const EXPERTISE_PORTRAIT_PHOTO_CLASS = "object-cover";
export const EXPERTISE_PORTRAIT_SIZES = "(min-width: 768px) 384px, 90vw";
export const EXPERTISE_PORTRAIT_NAME_CLASS = "mt-4 block font-display text-lg";
export const EXPERTISE_PORTRAIT_ROLE_CLASS = "block text-sm text-muted-foreground";
/** The portrait look's chips, left-aligned; a chip with a page is a link at least 44 px tall. */
export const EXPERTISE_CHIPS_LEFT_CLASS = "mt-8 flex flex-wrap gap-3";
export const EXPERTISE_CHIP_CLASS = CHIP_CLASS;
export const EXPERTISE_LINK_CHIP_CLASS =
  "inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-medium text-foreground/85 transition-colors hover:border-gold hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold case-labels";

/** `insurance`: its box, then the fees table: its box, the table, the caption (shown or for screen readers), rows. */
export const INSURANCE_SECTION_CLASS = "mx-auto max-w-4xl px-4 section-y text-center md:px-6";
/** The «Λωρίδα με ονόματα» look (RS-UI-S03): a slim row with the title, the insurers' names (scrolling sideways on a phone) and one button. */
export const INSURANCE_STRIP_SECTION_CLASS = "mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-10";
export const INSURANCE_STRIP_ROW_CLASS = "flex flex-col gap-4 rounded-2xl bg-surface px-5 py-5 md:flex-row md:items-center md:gap-8 md:px-8";
export const INSURANCE_STRIP_TITLE_CLASS = "shrink-0 font-display text-lg leading-snug md:text-xl";
export const INSURANCE_STRIP_NAMES_CLASS =
  "flex min-w-0 flex-1 gap-x-6 gap-y-2 overflow-x-auto whitespace-nowrap py-1 text-base text-muted-foreground md:flex-wrap md:overflow-visible md:whitespace-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
export const INSURANCE_STRIP_BUTTON_CLASS = "m-button h-11 shrink-0 self-start rounded-full px-6 text-sm md:self-auto";
/** `overflow-x-auto`: a very long price never pushes a 320 px page sideways; only the table would scroll. */
export const FEES_BOX_CLASS = "mx-auto mt-8 max-w-2xl overflow-x-auto text-left";
export const FEES_TABLE_CLASS = "w-full border-collapse text-sm";
export const FEES_CAPTION_CLASS = "mb-4 text-center font-display text-xl";
export const FEES_CAPTION_HIDDEN_CLASS = "sr-only";
export const FEES_HEAD_ROW_CLASS = "border-b border-border text-muted-foreground";
export const FEES_HEAD_SERVICE_CLASS = "py-2 pr-4 text-left font-medium";
export const FEES_HEAD_PRICE_CLASS = "py-2 text-right font-medium";
export const FEES_ROW_CLASS = "border-b border-border";
export const FEES_SERVICE_CLASS = "py-3 pr-4 text-left font-normal wrap-anywhere";
export const FEES_PRICE_CLASS = "py-3 text-right whitespace-nowrap text-foreground";
export const FEES_NOTE_CLASS = "mt-3 text-xs text-muted-foreground";

// --- Wave B (plan 42 phase 3): logo-strip, credentials, cv, presence-links, newsletter --------------------------------

/** `logo-strip`: the band's inner box, the list per layout, an entry, its link (or plain box), its logo and name. */
export const LOGO_STRIP_INNER_CLASS = sectionContainer("section-y");
export const LOGO_STRIP_LIST_CLASS = "mx-auto mt-8 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2";
export const LOGO_STRIP_ROW_CLASS = "mt-8 flex flex-wrap items-center justify-center gap-x-10 gap-y-6";
export const LOGO_STRIP_ITEM_CLASS = "min-w-0";
export const LOGO_STRIP_LIST_LINK_CLASS = "flex min-h-11 items-center gap-4";
export const LOGO_STRIP_ROW_LINK_CLASS = "flex min-h-11 items-center";
export const LOGO_STRIP_ROW_LOGO_CLASS =
  "h-10 w-auto grayscale opacity-80 motion-safe:transition hover:grayscale-0 hover:opacity-100 motion-reduce:transition-none";
export const LOGO_STRIP_LIST_LOGO_CLASS = "h-8 w-auto shrink-0";
export const LOGO_STRIP_ROW_NAME_CLASS = "min-w-0 font-medium [overflow-wrap:anywhere]";
/** Logos are drawn 40 px (row) or 32 px (list) tall; a wide one is still under 200 px across. */
export const LOGO_STRIP_LOGO_SIZES = "200px";

/** `numbers` («Αριθμοί», RS-UI-S04): the inner box, the grid per count (two by two on a phone), the space under a heading, an item, its figure and caption. */
export const NUMBERS_INNER_CLASS = "mx-auto max-w-6xl px-4 section-y md:px-6";
export const NUMBERS_GRID_CLASS: Record<1 | 2 | 3 | 4, string> = {
  1: "grid grid-cols-1 gap-y-8",
  2: "grid grid-cols-2 gap-x-6 gap-y-8",
  3: "grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3",
  4: "grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4",
};
export const NUMBERS_LIST_SPACE_CLASS = "mt-10";
export const NUMBERS_ITEM_CLASS = "min-w-0 text-center";
export const NUMBERS_VALUE_CLASS = "font-display text-4xl leading-none text-gold md:text-5xl";
export const NUMBERS_CAPTION_CLASS = "mt-2 text-sm text-muted-foreground md:text-base";
/**
 * «Κάρτες με πηγή» (RS-UI-V01): a figure with a source is a `<details>` card that turns over (no script; with reduced motion
 * the two faces swap at once), both faces in one grid cell so the card is as tall as the longer one. Without a source, a still card.
 */
export const NUMBERS_FLIP_CARD_CLASS = "group relative min-w-0 rounded-2xl [perspective:1000px]";
export const NUMBERS_FLIP_SUMMARY_CLASS =
  "block h-full cursor-pointer list-none rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold [&::-webkit-details-marker]:hidden";
export const NUMBERS_FLIP_INNER_CLASS =
  "relative grid h-full min-h-36 transition-transform duration-500 ease-out [transform-style:preserve-3d] group-open:[transform:rotateY(180deg)] motion-reduce:transition-none";
export const NUMBERS_CARD_FACE_CLASS =
  "col-start-1 row-start-1 flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-background p-5 text-center [backface-visibility:hidden]";
export const NUMBERS_FLIP_BACK_CLASS =
  "col-start-1 row-start-1 flex min-w-0 items-center justify-center rounded-2xl border border-border bg-surface p-5 text-center text-sm leading-snug break-words [backface-visibility:hidden] [transform:rotateY(180deg)]";
/** Never broken inside a figure: a 320 px phone leaves the card about 90 px, so the figure is smaller below `sm` and wraps only at its spaces. */
export const NUMBERS_CARD_VALUE_CLASS = "font-display text-3xl leading-none sm:text-4xl md:text-5xl";
export const NUMBERS_CARD_CAPTION_CLASS = "text-sm text-muted-foreground";
export const NUMBERS_FLIP_HINT_CLASS = "mt-2 text-xs text-muted-foreground";
export const NUMBERS_STILL_CARD_CLASS = "flex min-h-36 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-background p-5 text-center";

/** `concerns` («Τι σας απασχολεί», RS-UI-S01): the inner box, the list, a row (linked or plain, at least 56 px high), its icon, words and arrow. */
export const CONCERNS_INNER_CLASS = "mx-auto max-w-6xl px-4 section-y md:px-6";
export const CONCERNS_LIST_CLASS = "mt-8 divide-y divide-border border-y border-border";
export const CONCERNS_ROW_LINK_CLASS =
  "group flex min-h-14 items-center gap-4 py-3 text-base transition-colors hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold md:text-lg";
export const CONCERNS_ROW_CLASS = "flex min-h-14 items-center gap-4 py-3 text-base md:text-lg";
export const CONCERNS_ICON_CLASS = "size-5 shrink-0 text-gold";
export const CONCERNS_WORDS_CLASS = "min-w-0 flex-1";
export const CONCERNS_ARROW_CLASS = "size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none";
/** The side column from `lg` (hidden below it): the section's two columns, the column, the photo in its frame and the short card with its booking button. */
export const CONCERNS_SPLIT_CLASS = "mx-auto max-w-6xl px-4 section-y md:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-12";
export const CONCERNS_SIDE_CLASS = "hidden lg:flex lg:flex-col lg:gap-6";
export const CONCERNS_PHOTO_FRAME_CLASS = "relative aspect-[4/5] overflow-hidden rounded-3xl bg-muted/40";
/** The column is hidden below `lg`, so a phone asks for the smallest variant only. */
export const CONCERNS_PHOTO_SIZES = "(min-width: 1024px) 352px, 1px";
export const CONCERNS_CARD_CLASS = "rounded-2xl bg-surface p-6";
export const CONCERNS_CARD_TITLE_CLASS = "font-display text-xl";
export const CONCERNS_CARD_TEXT_CLASS = "mt-2 text-sm leading-relaxed text-muted-foreground";
export const CONCERNS_CARD_BUTTON_CLASS = "m-button mt-5 h-11 rounded-full px-6 text-sm";

/** `credentials`: its inner box, the cards and the timeline, one qualification's lines, the closing facts. */
export const CREDENTIALS_INNER_CLASS = "mx-auto max-w-4xl px-4 section-y md:px-6";
export const CREDENTIALS_CARDS_CLASS = "mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2";
export const CREDENTIALS_CARD_CLASS = "m-card min-w-0 rounded-xl border border-border p-5";
export const CREDENTIALS_TIMELINE_CLASS = "mt-8 space-y-6 border-l border-border pl-6";
export const CREDENTIALS_YEAR_CLASS = "text-sm tracking-widest text-gold case-labels";
export const CREDENTIALS_TITLE_CLASS = "mt-1 font-display text-lg";
export const CREDENTIALS_CARD_TITLE_CLASS = "mt-1 font-display text-lg break-words";
export const CREDENTIALS_INSTITUTION_CLASS = "mt-0.5 text-sm text-muted-foreground";
export const CREDENTIALS_FACTS_CLASS = "mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm text-muted-foreground";
/** The value after a label («Αρ. Μητρώου: ΠΙΣ-1»): the credentials' facts and the CV's registration line. */
export const FACT_VALUE_CLASS = "text-foreground";
/** The timeline's entries fade in one after the other, this many seconds apart. */
export const CREDENTIALS_STAGGER_SECONDS = 0.08;

/** `cv`: its box, the fade-in block, a group's wrapper per layout, its heading, lists, entries and the closing lines. */
export const CV_SECTION_CLASS = "mx-auto max-w-4xl px-4 section-y md:px-6";
export const CV_REVEAL_CLASS = "mt-10";
/** The wrapper around the groups per layout: `timeline` and `compact` have none (the groups sit in the fade-in block). */
export const CV_GROUPS_CLASS: Record<CvLayout, string | null> = {
  timeline: null,
  "two-column": "grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2",
  compact: null,
};
/** One group's own wrapper: in the grid the gap spaces the groups, elsewhere each group after the first gets a top margin. */
export const CV_GROUP_CLASS: Record<CvLayout, string> = {
  timeline: "mt-10 first:mt-0",
  "two-column": "min-w-0",
  compact: "mt-10 first:mt-0",
};
/** The list of one group's entries (and of the ones behind «Εμφάνιση όλων»). */
export const CV_LIST_CLASS: Record<CvLayout, string> = {
  timeline: "mt-4 space-y-5 border-l border-border pl-6",
  "two-column": "mt-4 space-y-5 border-l border-border pl-6",
  compact: "mt-4 space-y-2",
};
/** A group title (or the languages title) in the CV's small gold capitals. */
export const CV_GROUP_HEADING_CLASS = "text-xs font-medium tracking-[0.25em] text-gold case-labels";
export const CV_PERIOD_CLASS = "text-sm tracking-widest text-gold case-labels";
export const CV_TITLE_CLASS = "mt-1 font-display text-lg";
export const CV_SUBTITLE_CLASS = "mt-0.5 text-sm text-muted-foreground";
/** A linked entry title: underlined in a faint gold so it reads as a link, opening the source (DOI, PubMed) in a new tab. */
export const CV_LINK_CLASS =
  "underline decoration-gold/40 underline-offset-4 transition-colors hover:text-gold hover:decoration-gold motion-reduce:transition-none";
export const CV_COMPACT_ENTRY_CLASS = "text-sm";
export const CV_COMPACT_PERIOD_CLASS = "text-gold";
export const CV_COMPACT_TITLE_CLASS = "font-medium text-foreground";
export const CV_COMPACT_SUBTITLE_CLASS = "text-muted-foreground";
export const CV_MORE_CLASS = "mt-4";
export const CV_MORE_SUMMARY_CLASS = "cursor-pointer py-2 text-sm font-medium text-gold";
export const CV_LANGUAGES_CLASS = "mt-10 first:mt-0";
export const CV_LANGUAGES_TEXT_CLASS = "mt-4 text-sm text-muted-foreground";
export const CV_REGISTRATION_CLASS = "mt-10 text-sm text-muted-foreground first:mt-0";

/** `presence-links`: its box per rhythm, the fade-in block, the kicker, the row of links and one link per style. */
export const PRESENCE_SECTION_CLASS: Record<"classic" | "compact", string> = {
  classic: sectionContainer("section-y"),
  compact: sectionContainer("py-6 md:py-8"),
};
export const PRESENCE_REVEAL_CLASS = "text-center";
export const PRESENCE_KICKER_CLASS = "kicker";
export const PRESENCE_ROW_CLASS = "mt-6 flex flex-wrap items-center justify-center gap-6";
export const PRESENCE_LINK_CLASS: Record<PresenceStyle, string> = {
  text: "inline-flex min-h-6 items-center gap-2 text-sm font-medium tracking-wide text-foreground/85 transition-colors hover:text-gold",
  pills:
    "inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium tracking-wide text-foreground/85 transition-colors hover:border-gold hover:text-gold",
  icons: "inline-flex min-h-11 items-center gap-2 text-sm font-medium tracking-wide text-foreground/85 transition-colors hover:text-gold",
};
/** Lets a label with a word longer than the browser can break wrap inside the section. */
export const PRESENCE_WRAP_LONG_WORD_CLASS = "max-w-full min-w-0 [overflow-wrap:anywhere]";
/** The glyph before a platform's name (`icons`), and the external-link mark after it (the other styles). */
export const PRESENCE_GLYPH_CLASS = "size-5 shrink-0";
export const PRESENCE_EXTERNAL_MARK_CLASS = "size-3.5";

/** `newsletter`: its box, the card around heading and form (`card` style), the heading, the form's box. */
export const NEWSLETTER_SECTION_CLASS = "mx-auto max-w-xl px-4 section-y text-center md:px-6";
export const NEWSLETTER_CARD_CLASS = "rounded-2xl border border-border bg-surface p-6";
export const NEWSLETTER_TITLE_CLASS = "text-3xl md:text-4xl";
export const NEWSLETTER_FORM_BOX_CLASS = "mt-6 text-left";

// --- wave C (plan 42 phase 3): map-embed, contact-form, cal-booking, intro-video -------------------------------------

/** `map-embed`: its box (`section-y`); the bordered frame is the parts' own (`consentFrameClass`). */
export const MAP_EMBED_SECTION_CLASS = sectionContainer("section-y");

/** `contact-form`: its box, the heading, the sentence under it, the form's box. */
export const CONTACT_FORM_SECTION_CLASS = "mx-auto max-w-3xl px-4 section-y md:px-6";
export const CONTACT_FORM_TITLE_CLASS = "text-3xl md:text-4xl";
export const CONTACT_FORM_INTRO_CLASS = "mt-4 text-muted-foreground";
export const CONTACT_FORM_FORM_CLASS = "mt-8";

/** `cal-booking`: its box (the Cal.com slot or the editor's placeholder sits inside). */
export const CAL_BOOKING_SECTION_CLASS = "mx-auto max-w-3xl px-4 section-y md:px-6";

/** `intro-video`, stacked (the default): its box, the box of the intro and the button, the player's box. */
export const INTRO_VIDEO_STACKED_CLASS = "mx-auto max-w-4xl px-4 section-y md:px-6";
export const INTRO_VIDEO_TEXT_BOX_CLASS = "mx-auto max-w-2xl text-center";
export const INTRO_VIDEO_PLAYER_BOX_CLASS = "mt-8 md:mt-10";
/** `intro-video`, split: its box, the two-column grid, one column. */
export const INTRO_VIDEO_SPLIT_CLASS = sectionContainer("section-y");
export const INTRO_VIDEO_SPLIT_GRID_CLASS = "grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-14";
export const INTRO_VIDEO_COLUMN_CLASS = "min-w-0";
/** `intro-video`: the intro's paragraphs and lists (muted like a section subtitle), its sub-headings, the button. */
export const INTRO_VIDEO_TEXT_CLASS = "mt-4 text-base leading-relaxed text-muted-foreground md:text-lg";
export const INTRO_VIDEO_SUBHEADING_CLASS = "mt-6";
export const INTRO_VIDEO_LINK_CLASS = "mt-6 h-12 rounded-full px-8 text-sm tracking-wide";

// --- Wave D (plan 42 phase 3): doctor-hero, freeform -----------------------------------------------------------------

/** A picture a preset draws with `ResponsiveImage` from the URL and size its section was handed (the hero's photos). */
export interface PresetPicture {
  url: string | null;
  width?: number | null;
  height?: number | null;
  /** Fills its positioned box (next/image's `fill`). */
  fill?: boolean;
  /** The page's one high-priority image (eager + high fetch priority). */
  priority?: boolean;
  /** Loads at once, without asking for high priority (another image on the first screen). */
  eager?: boolean;
  /** An inline `object-position` for the picture (the hero's sideways focus); none = the class's own. */
  objectPosition?: string;
}

/** A plain picture's URL, and its pixel size when known (its box is then reserved before it arrives). */
export interface PlainPicture {
  url: string;
  width?: number;
  height?: number;
}

/**
 * How a preset's button draws its link: "action" (`ActionLink`, never a new tab), "plain" (`<a href>`), "new-tab"
 * (`<a>` opening another site in a new tab) or "locale-link" (freeform's link: a site page in the reader's language).
 */
export type PresetAnchor = "action" | "plain" | "new-tab" | "locale-link";

/*
 * The fuller old markup wave D's presets need. TypeScript joins this declaration with `Recipe` above into one
 * interface, so these fields are simply more optional `Recipe` fields.
 */
export interface Recipe {
  /**
   * Attributes a box or text draws before its class (`data-hero-layout`, `aria-hidden`, a freeform cell's `data-el`,
   * the footer's `data-footer-hours`), in their order, which React keeps. A `className` key among them marks where the
   * class goes instead (its value is `className` above): the footer's `<nav class aria-label>`.
   */
  attributes?: Readonly<Record<string, string | boolean>>;
  /** A box's inline style, after its class (the hero veil's opacity, a freeform spacer's height). */
  style?: CSSProperties;
  /** A box's first child: a `<style>` with this text (freeform's grid placement per device). */
  styleSheet?: string;
  /** A fade-in box's `data-el` (a freeform cell that fades in on scroll). */
  dataEl?: string;
  /** A picture drawn by `ResponsiveImage` from these, not from the site data. */
  picture?: PresetPicture;
  /** A picture drawn as a plain lazy `<img>` from the URL and size its section resolved (freeform's pictures). */
  plainPicture?: PlainPicture;
  /** A video file drawn as a plain `<video controls>` from the URL its section resolved (freeform's videos). */
  plainVideo?: string;
  /** A button's link drawn the old way (its section already made it safe). */
  anchor?: PresetAnchor;
  /** The button look (`Button`) around the link; without one, the link alone carries the class. */
  buttonVariant?: "default" | "outline";
  /** The phone glyph before the button's label (the hero's Call button). */
  phoneIcon?: boolean;
}

/** The space above a hero: its phone class and its class from `md` up. */
interface HeroTopSpace {
  phone: string;
  wide: string;
}

/** `doctor-hero`: the space above it, under the fixed header when it opens the page (h1), a section's gap after. */
export const HERO_TOP_SPACE: Record<"h1" | "h2", HeroTopSpace> = {
  h1: { phone: "pt-24", wide: "md:pt-28" },
  h2: { phone: "pt-12", wide: "md:pt-14" },
};
export const HERO_BUTTON_CLASS = "m-button h-12 rounded-full px-8 text-sm tracking-wide";
/** An outline button sets no text colour; in the full-bleed hero it would inherit white, so it is pinned. */
export const HERO_OUTLINE_BUTTON_CLASS = `${HERO_BUTTON_CLASS} text-foreground`;
/** The small label over the name (split and text-only). */
export const HERO_KICKER_CLASS = "kicker";
/** The doctor's name (split and full-bleed). */
export const HERO_NAME_CLASS = "mt-4 text-4xl leading-tight break-words text-balance sm:text-5xl md:text-6xl";
/** The doctor's name in the split layout: one step smaller from `md` (two columns at 768 px), the full size from `lg`. */
export const HERO_SPLIT_NAME_CLASS = "mt-4 text-4xl leading-tight break-words text-balance sm:text-5xl md:text-5xl lg:text-6xl";
/** The specialty (split and text-only). */
export const HERO_SPECIALTY_CLASS = "mt-3 font-display text-xl text-gold italic md:text-2xl";

/** `doctor-hero` split: the section, its two-column grid, the trust line, the buttons, the portrait and its box. */
export const heroSplitClass = (top: HeroTopSpace) => `relative overflow-hidden ${top.phone} pb-12 ${top.wide} md:pb-14`;
/**
 * The DOM order is the phone order (head, portrait, buttons, trust line); phones stack it with no row gap (the blocks carry
 * their own top margins). From `md` the grid places the blocks: the left column holds the head (row 2), the trust line
 * (row 3) and the buttons (row 4) between two `1fr` rows that keep that stack vertically centred against the portrait,
 * which spans all five rows in the right column. The column gap is the old `gap-8` / `lg:gap-10`.
 */
export const HERO_SPLIT_GRID_CLASS = "mx-auto grid max-w-6xl grid-cols-1 items-center gap-0 px-4 md:grid-cols-[1.15fr_0.85fr] md:grid-rows-[1fr_auto_auto_auto_1fr] md:gap-x-8 md:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-x-10";
/** The large portrait: the two columns share the width equally (the text column is narrower). */
export const HERO_SPLIT_GRID_LARGE_CLASS = "mx-auto grid max-w-6xl grid-cols-1 items-center gap-0 px-4 md:grid-cols-[1.15fr_0.85fr] md:grid-rows-[1fr_auto_auto_auto_1fr] md:gap-x-8 md:px-6 lg:grid-cols-[1fr_1fr] lg:gap-x-10";
export const HERO_SPLIT_TRUST_CLASS = "mx-auto mt-6 max-w-lg text-base leading-relaxed text-muted-foreground md:mx-0 md:text-lg";
/** Below `md` the text blocks are centred around the portrait; from `md` they are the left column of the two. */
export const HERO_SPLIT_HEAD_CLASS = "text-center md:col-start-1 md:row-start-2 md:text-left";
export const HERO_SPLIT_TRUST_BOX_CLASS = "text-center md:col-start-1 md:row-start-3 md:text-left";
export const HERO_SPLIT_BUTTONS_BOX_CLASS = "md:col-start-1 md:row-start-4";
/** The portrait's wrapper: the phone gap above it (the grid has no row gap), then the right column over every row from `md`. */
export const HERO_SPLIT_PORTRAIT_BOX_CLASS = "mt-10 first:mt-0 md:col-start-2 md:row-span-5 md:row-start-1 md:mt-0";
/*
 * `backdropBehindText: "clear"` (`doctor-hero.ts`, `hero-backdrop.ts`): the background photo is one box (`data-hero-backdrop`) in
 * the grid, over the same area as the portrait from `md` and over the head, portrait and buttons rows below `md`, so it can end
 * before the text. Below `md` every block names its row (head 1, portrait 2, buttons 3, bio 4: a missing block leaves its row empty)
 * and the bio keeps 5rem (`mt-20`) between itself and the buttons: the room the photo fades out in (`HERO_BACKDROP_FADE`). The box
 * reaches the section's top and bottom edges (the section's own padding: `HERO_TOP_SPACE`, `pb-12` / `md:pb-14`) and the viewport's
 * sides (the section clips what is beyond); the grid is `isolate` so the box (`-z-10`) sits under the text, not over it.
 */
export const HERO_SPLIT_HEAD_CLEAR_CLASS = "row-start-1 text-center md:col-start-1 md:row-start-2 md:text-left";
export const HERO_SPLIT_TRUST_BOX_CLEAR_CLASS = "row-start-4 text-center md:col-start-1 md:row-start-3 md:text-left";
export const HERO_SPLIT_BUTTONS_BOX_CLEAR_CLASS = "row-start-3 md:col-start-1 md:row-start-4";
export const HERO_SPLIT_PORTRAIT_BOX_CLEAR_CLASS = "row-start-2 mt-10 first:mt-0 md:col-start-2 md:row-span-5 md:row-start-1 md:mt-0";
export const HERO_SPLIT_TRUST_CLEAR_CLASS = "mx-auto mt-20 max-w-lg text-base leading-relaxed text-muted-foreground md:mx-0 md:mt-6 md:text-lg";
export const HERO_SPLIT_GRID_CLEAR_CLASS = "isolate";
export const HERO_BACKDROP_BOX_CLASS = "pointer-events-none absolute -z-10 col-start-1 row-start-1 row-span-3 -right-[50vw] -left-[50vw] md:col-start-2 md:row-span-5 md:-bottom-14 md:left-0";
/** Below `md` the box ends 5rem under the buttons, the bio's top margin; with no bio the grid ends at the buttons and the section's own `pb-12` is all there is under them, so `-bottom-12` (`HERO_BACKDROP_FADE_NO_BIO`, hero-backdrop.ts, is the same length). */
export const HERO_BACKDROP_BOTTOM_CLASS: Record<"bio" | "none", string> = { bio: "-bottom-20", none: "-bottom-12" };
export const HERO_BACKDROP_TOP_CLASS: Record<"h1" | "h2", string> = { h1: "-top-24 md:-top-28", h2: "-top-12 md:-top-14" };
export const HERO_SPLIT_BUTTONS_CLASS = "mt-9 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-center md:mx-0 md:justify-start";
export const HERO_PORTRAIT_BOX_CLASS = "relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-2xl bg-muted/40";
/** Only `lg:max-w-[27.5rem]` (440 px from `lg`: an 880 px photo is exactly sharp on a 2x screen) differs from `HERO_PORTRAIT_BOX_CLASS`; phones and tablets keep `max-w-sm`. */
export const HERO_PORTRAIT_BOX_LARGE_CLASS = "relative mx-auto aspect-square w-full max-w-sm lg:max-w-[27.5rem] overflow-hidden rounded-2xl bg-muted/40";
export const HERO_PORTRAIT_CLASS = "object-cover";
export const HERO_PORTRAIT_SIZES = "(max-width: 415px) calc(100vw - 32px), (max-width: 767px) 384px, (max-width: 1023px) 38vw, 384px";
/** The large box never draws wider than 440 px, so a wide screen asks for that, not for a share of the viewport. */
export const HERO_PORTRAIT_SIZES_LARGE = "(max-width: 415px) calc(100vw - 32px), (max-width: 767px) 384px, (max-width: 1023px) 38vw, 440px";
/**
 * The «free» portrait (IMAGE-FRAME-DESIGN §4.2): no background, corners or clip, the whole photo at its own ratio. A photo
 * of known size is never upscaled: its `width`/`height` attributes give its own size and `max-w-full` only shrinks it to the
 * box (capped at `max-w-md`, 448 px, one width step over the framed 384); a narrower photo is centred. A tall photo is capped
 * at 560 px or 70 % of the window high. Only tokens the site already ships, so the build CSS does not grow.
 */
export const FREE_PHOTO_CLASS = "mx-auto block h-auto max-h-[min(70vh,560px)] max-w-full object-contain";
/**
 * Words over a photo (RS-UI-S02, also the V looks): one fixed dark fade and the white title on it. The fade is the same for
 * every photo, so no photo has to be looked at when the site is built and the same content gives the same bytes.
 */
export const PHOTO_FADE_CLASS = "pointer-events-none absolute inset-0 -z-10 bg-linear-to-t from-black/80 via-black/35 to-black/0";
export const PHOTO_FADE_TITLE_CLASS = "font-display text-xl leading-snug text-white text-balance md:text-2xl";
/**
 * Large words that may climb high up a photo, past where a fixed fade is dark: a shade of their own that starts 6rem above
 * them and reaches the card's foot and sides (the card clips the rest). Black at 55% from the words' first line down, so
 * white reads at 4.5:1 even over a white photo, however many lines there are. The box it is on must be positioned.
 */
export const PHOTO_TEXT_SHADE_CLASS =
  "before:pointer-events-none before:absolute before:-inset-x-[100vw] before:-top-24 before:-bottom-[100vh] before:-z-10 before:bg-linear-to-b before:from-black/0 before:to-black/55 before:to-[6rem]";
/**
 * «Κάρτες με φωτογραφία» of the steps (RS-UI-V02): the grid, a card with its photo under the shared fade (or tinted without
 * one), the number badge at the top left and the caption at the foot. They stand here, after the fade they build on.
 */
export const STEPS_PHOTO_LIST_CLASS = "mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3";
export const STEPS_PHOTO_ITEM_CLASS = "relative isolate flex min-h-80 min-w-0 flex-col justify-end overflow-hidden rounded-2xl p-6";
export const STEPS_PHOTO_ITEM_TINTED_CLASS = "relative flex min-h-80 min-w-0 flex-col justify-end overflow-hidden rounded-2xl bg-surface p-6";
export const STEPS_PHOTO_IMAGE_CLASS = "-z-10 object-cover";
export const STEPS_PHOTO_IMAGE_SIZES = "(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw";
export const STEPS_PHOTO_BADGE_CLASS =
  "absolute top-4 left-4 flex size-10 items-center justify-center rounded-full bg-background text-sm font-semibold text-foreground shadow-sm";
export const STEPS_PHOTO_CAPTION_CLASS = "relative min-w-0";
export const STEPS_PHOTO_TITLE_CLASS = `${PHOTO_FADE_TITLE_CLASS} font-display text-xl break-words`;
export const STEPS_PHOTO_TEXT_CLASS = "mt-2 whitespace-pre-line text-sm text-white/90";
export const STEPS_PHOTO_TINTED_TITLE_CLASS = "font-display text-xl break-words";
/**
 * «Φωτογραφία με φράση» of the call band (RS-UI-V04): a wide rounded photo under the shared fade, the title large and one
 * button at its foot. The title spells its own white display type: `PHOTO_FADE_TITLE_CLASS` carries a smaller size, which
 * would come later in the stylesheet and win over this one's.
 */
export const CTA_PHOTO_OUTER_CLASS = "mx-auto max-w-6xl px-4 section-y md:px-6";
export const CTA_PHOTO_CARD_CLASS =
  "relative isolate flex min-h-80 flex-col items-start justify-end overflow-hidden rounded-3xl p-6 md:min-h-[28rem] md:p-12";
export const CTA_PHOTO_IMAGE_CLASS = "-z-10 object-cover";
export const CTA_PHOTO_IMAGE_SIZES = "(max-width: 1152px) 100vw, 1152px";
export const CTA_PHOTO_TITLE_CLASS = `relative max-w-3xl font-display text-3xl leading-tight text-white text-balance break-words md:text-5xl ${PHOTO_TEXT_SHADE_CLASS}`;
export const CTA_PHOTO_ACTIONS_CLASS = "relative mt-6";
/** A free picture of unknown size keeps its shape box and is drawn inside it, whole (it fills the box, as its size is unknown). */
export const FREE_PHOTO_FILL_CLASS = "object-contain";
export const HERO_PORTRAIT_FREE_BOX_CLASS = "mx-auto w-full max-w-md";
export const HERO_PORTRAIT_FREE_LARGE_BOX_CLASS = "mx-auto w-full max-w-lg";
export const HERO_PORTRAIT_FREE_UNSIZED_BOX_CLASS = "relative mx-auto aspect-square w-full max-w-md";
export const HERO_PORTRAIT_FREE_UNSIZED_LARGE_BOX_CLASS = "relative mx-auto aspect-square w-full max-w-lg";
export const HERO_PORTRAIT_FREE_SIZES = "(max-width: 767px) 92vw, (max-width: 1023px) 36vw, 448px";
export const HERO_PORTRAIT_FREE_SIZES_LARGE = "(max-width: 767px) 92vw, (max-width: 1023px) 36vw, 512px";
/** The portrait fades in a little after the text. */
export const HERO_PORTRAIT_DELAY_SECONDS = 0.15;

/** `doctor-hero` centred: the section, the veil, the header scrim, the column, the mark, the texts, the buttons. */
export const heroCenteredClass = (top: HeroTopSpace) =>
  `relative isolate flex min-h-[26rem] items-center justify-center overflow-hidden bg-background px-4 ${top.phone} pb-12 text-center sm:min-h-[30rem] md:min-h-[36rem] ${top.wide} md:pb-14 lg:min-h-[866px]`;
export const HERO_BACKGROUND_SIZES = "100vw";
export const HERO_VEIL_CLASS = "absolute inset-0 bg-background";
/** Over the photo's top 160 px: the fixed header's small grey text keeps its contrast (a hero that opens the page). */
export const HERO_SCRIM_CLASS = "pointer-events-none absolute inset-x-0 top-0 h-40 bg-linear-to-b from-background/75 from-70% to-transparent";
export const HERO_CENTERED_COLUMN_CLASS = "relative flex w-full max-w-4xl min-w-0 flex-col items-center gap-3 md:gap-4";
export const HERO_LOGO_CLASS = "mb-3 h-28 w-auto max-w-full object-contain sm:h-36 md:mb-5 md:h-52 lg:h-[280px]";
export const HERO_LOGO_SIZES = "(min-width: 1024px) 480px, 320px";
export const HERO_CENTERED_NAME_CLASS = "w-full min-w-0 text-4xl leading-tight [overflow-wrap:break-word] text-balance sm:text-5xl lg:text-6xl";
export const HERO_CENTERED_SPECIALTY_CLASS = "min-w-0 font-display text-2xl font-medium text-balance text-gold [overflow-wrap:anywhere] md:text-3xl";
export const HERO_CENTERED_TRUST_CLASS = "mt-2 max-w-2xl min-w-0 text-base leading-relaxed text-balance text-foreground/80 [overflow-wrap:anywhere] md:text-lg";
/** The centred buttons: one row from `sm` (opted in), or only below `sm` (the default; the header has them above). */
export const HERO_CENTERED_BUTTONS_EVERY_WIDTH_CLASS = "mt-3 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center";
export const HERO_CENTERED_BUTTONS_PHONE_ONLY_CLASS = "mt-3 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:hidden";

/** `doctor-hero` full-bleed: the section, the photo, its dark gradient, the scrim, the box, the dark text panel. */
export const heroFullBleedClass = (top: HeroTopSpace) =>
  `relative isolate flex min-h-[70svh] items-end overflow-hidden bg-neutral-900 px-4 ${top.phone} pb-10 text-white md:px-6 md:pb-12`;
export const HERO_FULL_BLEED_PHOTO_CLASS = "-z-10 object-cover";
export const HERO_FULL_BLEED_GRADIENT_CLASS = "absolute inset-0 -z-10 bg-linear-to-t from-black/70 via-black/30 to-black/10";
export const HERO_FULL_BLEED_SCRIM_CLASS =
  "pointer-events-none absolute inset-x-0 top-0 -z-10 h-40 bg-linear-to-b from-background/75 from-70% to-transparent";
export const HERO_FULL_BLEED_BOX_CLASS = "mx-auto w-full max-w-6xl min-w-0";
export const HERO_FULL_BLEED_PANEL_CLASS = "max-w-2xl min-w-0 rounded-2xl bg-black/55 p-6 md:p-8";
/** The kicker turns white on the dark panel: gold there is too faint (WCAG 1.4.3). */
export const HERO_FULL_BLEED_KICKER_CLASS = "text-[0.7rem] font-medium tracking-[0.28em] text-white case-labels";
export const HERO_FULL_BLEED_SPECIALTY_CLASS = "mt-3 font-display text-xl text-white/90 italic md:text-2xl";
export const HERO_FULL_BLEED_TRUST_CLASS = "mt-5 max-w-lg text-base leading-relaxed text-white/90 md:text-lg";
export const HERO_FULL_BLEED_BUTTONS_CLASS = "mt-8 flex w-fit max-w-full flex-col items-stretch gap-3 sm:flex-row sm:items-center";

/** `doctor-hero` text-only: the section, its centred column, the name at full width, the trust line, the buttons. */
export const heroTextOnlyClass = (top: HeroTopSpace) => `px-4 ${top.phone} pb-12 text-center md:px-6 ${top.wide} md:pb-14`;
export const HERO_TEXT_ONLY_COLUMN_CLASS = "mx-auto flex w-full max-w-3xl min-w-0 flex-col items-center";
export const HERO_TEXT_ONLY_NAME_CLASS = "mt-4 w-full min-w-0 text-4xl leading-tight break-words text-balance sm:text-5xl md:text-6xl";
export const HERO_TEXT_ONLY_TRUST_CLASS = "mt-6 max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg";
export const HERO_TEXT_ONLY_BUTTONS_CLASS = "mt-9 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:flex-row sm:items-center";

/**
 * `doctor-hero` colour look (RS-UI-S24, «Χρώμα και φωτογραφία»): one colour field with the text left and the photo right. The
 * strong colour is the site's own, darkened until white text reads on it (`--site-strong`, `strong-color.ts`); the soft tint is
 * `--tone-tint` (`tone-colors.ts`) with the page's own text colour. Both variables carry a fallback, so a page that lacks one still
 * reads. Text on the strong colour is solid white: that colour is only dark enough for solid white, a faded white falls under
 * 4.5:1. On a phone the text comes first and the photo below it.
 */
const HERO_COLOR_FILL_CLASS: Record<HeroColorFill, string> = {
  strong: "bg-[color:var(--site-strong,#262626)] text-white",
  tint: "bg-[color:var(--tone-tint,var(--surface))] text-foreground",
};
export const heroColorClass = (top: HeroTopSpace, fill: HeroColorFill) =>
  `relative isolate overflow-hidden ${HERO_COLOR_FILL_CLASS[fill]} ${top.phone} ${top.wide} md:min-h-[36rem]`;
export const HERO_COLOR_GRID_CLASS = "mx-auto grid max-w-6xl grid-cols-1 items-end gap-8 px-4 md:grid-cols-[1.1fr_0.9fr] md:gap-10 md:px-6";
export const HERO_COLOR_TEXT_CLASS = "min-w-0 pb-2 text-left md:self-center md:pb-16";
export const HERO_COLOR_NAME_CLASS = "text-4xl leading-tight break-words text-balance sm:text-5xl md:text-6xl lg:text-7xl";
/**
 * The colour look's name with a long word in it (live test 2026-12-01: «Παπαδόπουλο / ς» from 768 to about 1150 px, where
 * the name's column is about 55% of the screen): drawn no larger than lets the word fit its column, at about 0.63 em a letter.
 * Names whose longest word has at most `usual` letters keep the usual sizes, so existing sites look exactly as before.
 */
const HERO_COLOR_LONG_NAME_CLASS =
  "text-4xl leading-tight break-words text-balance sm:text-5xl md:text-[length:min(var(--text-6xl),calc(6.2vw-6px),4.1rem)] lg:text-[length:min(var(--text-7xl),calc(6.2vw-6px),4.1rem)]";
const HERO_COLOR_LONGEST_NAME_CLASS =
  "text-[length:min(var(--text-4xl),calc(7.9vw-3px))] leading-tight break-words text-balance sm:text-[length:min(var(--text-5xl),calc(7.9vw-3px))] md:text-[length:min(var(--text-6xl),calc(4.3vw-4px),3rem)] lg:text-[length:min(var(--text-7xl),calc(4.3vw-4px),3rem)]";
/** The most letters of a word each size of the colour look's name holds on one line of its column. */
const HERO_COLOR_WORD_LETTERS = { usual: 11, long: 14 } as const;

/** The colour look's name class for `name`: smaller only when a word of it is too long for the usual sizes. */
export function heroColorNameClass(name: string): string {
  // Words split at spaces, hyphens, dashes and slashes; only letters count (a comma or a full stop takes no room worth a size).
  const letterCount = (word: string) => [...word.normalize("NFC")].filter((character) => /\p{L}/u.test(character)).length;
  const longest = Math.max(...name.split(/[\s\-‐–—\/]+/).map(letterCount));
  if (longest <= HERO_COLOR_WORD_LETTERS.usual) return HERO_COLOR_NAME_CLASS;
  return longest <= HERO_COLOR_WORD_LETTERS.long ? HERO_COLOR_LONG_NAME_CLASS : HERO_COLOR_LONGEST_NAME_CLASS;
}
export const HERO_COLOR_SPECIALTY_CLASS: Record<HeroColorFill, string> = {
  strong: "mt-4 font-display text-xl italic text-white md:text-2xl",
  tint: "mt-4 font-display text-xl italic text-foreground/80 md:text-2xl",
};
export const HERO_COLOR_TRUST_CLASS: Record<HeroColorFill, string> = {
  strong: "mt-5 max-w-lg text-base leading-relaxed text-white md:text-lg",
  tint: "mt-5 max-w-lg text-base leading-relaxed text-muted-foreground md:text-lg",
};
// From md the text column is 1.1fr (about 370 px at 768): two buttons side by side are wider and, being shrink-0, ran under the photo (AUD-11-e-001); they wrap instead.
export const HERO_COLOR_BUTTONS_CLASS = "mt-8 flex w-fit max-w-full flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center";
/**
 * The strong field is the main button's own colour in a light theme: a white edge keeps the button's shape. It is also the site's gold
 * whenever the gold is already dark enough for white text, so the buttons' gold ring vanished on it (AUD-12-d-003); white reads at
 * 4.5:1 or more on --site-strong in both schemes.
 */
export const HERO_COLOR_STRONG_BUTTONS_CLASS = `${HERO_COLOR_BUTTONS_CLASS} [&_.bg-primary]:border-white/80 [&_.site-button:focus-visible]:outline-white`;
/** A ready cut-out photo (`portraitFrame: "free"`) stands on the lower edge; any other photo sits in a rounded frame. */
export const HERO_COLOR_CUTOUT_BOX_CLASS = "relative flex items-end justify-center md:justify-end";
export const HERO_COLOR_CUTOUT_CLASS = "block h-auto max-h-[min(78svh,640px)] w-auto max-w-full object-contain object-bottom";
export const HERO_COLOR_FRAME_BOX_CLASS = "relative mb-10 aspect-[4/5] w-full max-w-md justify-self-center overflow-hidden rounded-3xl md:mb-16 md:justify-self-end";
/**
 * The photo card of the colour and photo looks (RS-UI-HERO-CARD). Only class words the site already ships, so no stylesheet
 * gains a rule. In the colour look the photo and the card stand in one stack that takes over the framed photo's place and
 * lower spacing: on a phone the card is in the flow under the photo; from `md` it is pulled up onto the photo's lower left.
 * In the photo look it follows the text, at the right, so it never covers it.
 */
const HERO_PHOTO_CARD_LOOK = "relative z-10 w-fit max-w-full rounded-2xl border border-border bg-background px-5 py-3 text-sm text-foreground shadow-lg";
export const HERO_PHOTO_CARD_CLASS = `${HERO_PHOTO_CARD_LOOK} mx-auto mt-4 md:-mt-20 md:mx-0`;
export const HERO_PHOTO_CARD_RIGHT_CLASS = `${HERO_PHOTO_CARD_LOOK} ml-auto mt-6`;
export const HERO_PHOTO_CARD_FRAME_STACK_CLASS = "flex w-full max-w-md flex-col justify-self-center pb-10 md:justify-self-end md:pb-16";
export const HERO_PHOTO_CARD_FRAME_CLASS = "relative aspect-[4/5] w-full max-w-md overflow-hidden rounded-3xl";
export const HERO_PHOTO_CARD_CUTOUT_STACK_CLASS = "flex w-full flex-col pb-4";
export const HERO_PHOTO_CARD_ROW_CLASS = "flex items-center gap-2";
export const HERO_PHOTO_CARD_STARS_CLASS = "size-4";
export const HERO_PHOTO_CARD_AVERAGE_CLASS = "text-2xl font-semibold";
export const HERO_PHOTO_CARD_COUNT_CLASS = "text-muted-foreground";
export const HERO_PHOTO_CARD_LINE_CLASS = "flex items-center gap-2 font-medium whitespace-nowrap";
export const HERO_COLOR_PHOTO_SIZES ="(max-width: 767px) 92vw, (max-width: 1151px) 42vw, 480px";

/**
 * The first screen's «Σημεία με τικ» (RS-UI-S25): a list of ticked one-line points right above the buttons, in every layout. The text
 * takes the layout's own colour (white on the dark looks and on the strong colour look, the page's text colour elsewhere); the tick is
 * the site's gold on the light ones and white on the dark ones. The «centre» alignments only shrink the list to its widest line and
 * centre that block: the lines themselves stay left-aligned, so the ticks line up.
 */
export const HERO_PROMISES_LIST_CLASS = "mt-6 grid gap-2 text-left";
export const HERO_PROMISES_ITEM_CLASS = "flex min-w-0 items-start gap-2 text-base leading-snug [overflow-wrap:anywhere]";
export const HERO_PROMISES_ICON_CLASS = "mt-0.5 size-5 shrink-0";
export const HERO_PROMISES_TONE_CLASS: Record<DoctorHeroLayout | "color-tint", string> = {
  split: "text-foreground",
  centered: "text-foreground",
  "text-only": "text-foreground",
  "full-bleed": "text-white",
  "photo-low": "text-white",
  "color-photo": "text-white",
  "color-tint": "text-foreground",
};
export const HERO_PROMISES_ICON_TONE_CLASS: Record<DoctorHeroLayout | "color-tint", string> = {
  split: "text-gold",
  centered: "text-gold",
  "text-only": "text-gold",
  "full-bleed": "text-white",
  "photo-low": "text-white",
  "color-photo": "text-white",
  "color-tint": "text-gold",
};
/** Where the list sits in its text column: at the left, centred, or centred on a phone and at the left from `md` (the split layout). */
export const HERO_PROMISES_ALIGN_CLASS = { left: "", center: "mx-auto w-fit", "center-then-left": "mx-auto w-fit md:mx-0" } as const;

/**
 * `doctor-hero` photo look (RS-UI-S24, «Φωτογραφία, κείμενο κάτω αριστερά»): the photo fills the first screen and the name, one
 * line and one button sit low left over a fixed dark fade, white on it whatever the site's colours. The photo, the header scrim, the
 * name, the specialty and the buttons are the full-bleed look's; without a photo the section is the dark band.
 */
export const heroPhotoLowClass = (top: HeroTopSpace) =>
  `relative isolate flex min-h-[85svh] items-end overflow-hidden bg-neutral-900 px-4 ${top.phone} pb-10 text-white md:px-6 md:pb-16`;
export const HERO_PHOTO_LOW_FADE_CLASS = "absolute inset-0 -z-10 bg-linear-to-t from-black/60 via-black/20 to-black/0";
export const HERO_PHOTO_LOW_BOX_CLASS = "mx-auto w-full max-w-6xl min-w-0";
/** The photo look's name with a very long word in it: drawn smaller, so that its narrow column never drops a letter to a new line. */
const HERO_PHOTO_LOW_LONG_NAME_CLASS = "mt-4 text-[clamp(1.25rem,7.6vw,2.25rem)] leading-tight break-words text-balance sm:text-5xl";
/** The most letters of a word the usual sizes hold on one line of the photo look's column. */
const HERO_PHOTO_LOW_WORD_LETTERS = 16;

export function heroPhotoLowNameClass(name: string): string {
  const longest = Math.max(...name.split(/[\s-]+/).map((word) => word.length));
  return longest <= HERO_PHOTO_LOW_WORD_LETTERS ? HERO_NAME_CLASS : HERO_PHOTO_LOW_LONG_NAME_CLASS;
}
/** The text carries its own shade: many lines push the name up to where the section's fade is still clear. */
export const HERO_PHOTO_LOW_TEXT_CLASS = `relative max-w-2xl min-w-0 ${PHOTO_TEXT_SHADE_CLASS}`;

/** `freeform`: the 12-column section (its cells placed per device by `freeformElementCss`), and each kind's look. */
export const FREEFORM_SECTION_CLASS = "freeform-section mx-auto grid max-w-6xl grid-cols-12 gap-6 px-4 section-y md:px-6";
export const FREEFORM_TEXT_CLASS = "leading-relaxed";
export const FREEFORM_IMAGE_CLASS = "w-full rounded-lg object-cover";
export const FREEFORM_BUTTON_CLASS = "site-button inline-block rounded-full bg-gold px-6 py-2 font-medium text-background";
export const FREEFORM_LINK_CLASS = "underline underline-offset-4";
export const FREEFORM_DIVIDER_CLASS = "border-border";
export const FREEFORM_GALLERY_CLASS = "grid grid-cols-2 gap-2 md:grid-cols-3";
export const FREEFORM_GALLERY_IMAGE_CLASS = "aspect-square w-full rounded-md object-cover";
export const FREEFORM_VIDEO_CLASS = "w-full rounded-lg";
/** The «free» picture and gallery picture (IMAGE-FRAME-DESIGN §4.3 A13, A14): no rounding, the whole picture inside its box. */
export const FREEFORM_IMAGE_FREE_CLASS = "h-auto w-full object-contain";
export const FREEFORM_GALLERY_IMAGE_FREE_CLASS = "aspect-square w-full object-contain";
/** A spacer's height in pixels when it has none of its own. */
export const FREEFORM_SPACER_HEIGHT = 32;

// --- Wave D1 (plan 42 phase 3): faq, services -------------------------------------------------------------------------

/** `faq`: the inner box per layout (two columns need room, one column reads best narrow), the questions' wrapper per
 * layout, a group heading, an answer's paragraphs and sub-headings (also the questions of a service page). */
/** A script-free open/close row (`openRow`, RS-UI-V05): the summary every such look starts from, and its chevron. */
export const OPEN_ROW_SUMMARY_BASE_CLASS = "flex min-h-14 cursor-pointer list-none items-center gap-4 [&::-webkit-details-marker]:hidden";
export const OPEN_ROW_CHEVRON_CLASS = "ml-auto size-5 shrink-0 text-gold transition-transform duration-300 group-open:rotate-180 motion-reduce:transition-none";

export const FAQ_INNER_CLASS: Record<FaqLayout, string> = {
  single: "mx-auto max-w-3xl px-4 section-y md:px-6",
  grouped: "mx-auto max-w-3xl px-4 section-y md:px-6",
  "two-column": "mx-auto max-w-6xl px-4 section-y md:px-6",
  open: "mx-auto max-w-3xl px-4 section-y md:px-6",
  tinted: "mx-auto max-w-3xl px-4 section-y md:px-6",
};
/** «Χρωματιστές γραμμές» (RS-UI-V12): the space between the tinted rows. */
const FAQ_TINTED_LIST_CLASS = "mt-8 space-y-3";
/** With «Εύκολη χρήση» the tinted rows may sit in the open-all button's box, which has no box of its own: a gap spaces them there. */
export const FAQ_TINTED_EASY_LIST_CLASS = "mt-8 flex flex-col gap-3";
export const FAQ_LIST_CLASS: Record<FaqLayout, string> = {
  single: "mt-8",
  grouped: "mt-8",
  "two-column": "mt-8 grid grid-cols-1 gap-x-12 lg:grid-cols-2",
  open: "mt-8",
  tinted: FAQ_TINTED_LIST_CLASS,
};
export const FAQ_GROUP_HEADING_CLASS = "mb-2 font-display text-xl";
export const FAQ_ANSWER_PARAGRAPH_CLASS = "whitespace-pre-line";
export const FAQ_ANSWER_SUBHEADING_CLASS = "text-lg md:text-xl";
/** 'open' (RS-UI-S22): one question's block, its bold question and its answer shown in full. */
export const FAQ_OPEN_ITEM_CLASS = "border-b border-border py-6 first:pt-0 last:border-b-0";
export const FAQ_OPEN_QUESTION_CLASS = "text-lg font-semibold leading-snug md:text-xl";
export const FAQ_OPEN_ANSWER_CLASS = "mt-3 space-y-3 text-muted-foreground";
/** «Χρωματιστές γραμμές» (RS-UI-V12): a question's row (its soft tint is added in turn), its parts and its small picture. */
export const FAQ_TINTED_ROW_CLASS = "group rounded-2xl";
export const FAQ_TINTED_SUMMARY_CLASS = `${OPEN_ROW_SUMMARY_BASE_CLASS} px-5 py-4 md:px-6`;
export const FAQ_TINTED_QUESTION_CLASS = "min-w-0 font-medium break-words";
export const FAQ_TINTED_PANEL_CLASS = "space-y-3 px-5 pb-5 md:px-6";
export const FAQ_TINTED_ANSWER_CLASS = "space-y-3";
export const FAQ_TINTED_FRAME_CLASS = "relative mt-4 aspect-4/3 w-full max-w-60 overflow-hidden rounded-xl";
export const FAQ_TINTED_IMAGE_CLASS = "object-cover";
export const FAQ_TINTED_IMAGE_SIZES = "240px";

/** `services`: its box, a group's box and heading, the space above a grid (grouped or not), the «all services» link. */
export const SERVICES_SECTION_CLASS = sectionContainer("section-y");
export const SERVICES_GROUP_CLASS = "mt-10";
export const SERVICES_GROUP_HEADING_CLASS = "font-display text-2xl md:text-3xl";
export const SERVICES_GROUP_GRID_SPACE_CLASS = "mt-6";
export const SERVICES_GRID_SPACE_CLASS = "mt-8";
export const SERVICES_ALL_BOX_CLASS = "mt-8 text-center";
export const SERVICES_ALL_BUTTON_CLASS = "m-button h-12 rounded-full px-8 text-sm tracking-wide";
/** Under the photo tiles the same link is a plain underlined text link (a real link, so it may be underlined), 44 px tall to tap. */
export const SERVICES_ALL_PLAIN_LINK_CLASS = "inline-flex min-h-11 items-center gap-1 font-medium underline underline-offset-4 hover:text-gold";

/** Seconds between two cards' reveal-on-scroll, every layout (the fork's 40 ms, down from 80 ms): the grid settles sooner. */
export const SERVICE_REVEAL_STAGGER = 0.04;

/** The card box. Unlinked = the pre-plan-33 string, unchanged (nothing to click,
 * so no hover affordance either); linked adds the positioning context of the
 * stretched link, the `group` the icon and the "learn more" arrow react to, and
 * the hover / keyboard-focus response: a 3 px lift, a soft gold-tinted shadow
 * and a border tint over 300 ms ease-out. Literal strings (Tailwind scans source).
 *
 * Tailwind 4 writes `-translate-y-*` / `scale-*` to the individual `translate` /
 * `scale` properties (not `transform`), so the transition lists `translate`, and
 * the transforms exist only under `motion-safe:`; `motion-reduce:` drops the
 * transition, so a visitor who asks for less motion gets an instant colour change
 * and nothing moves. `hover:` is already wrapped in `(hover: hover)` by Tailwind 4,
 * so a touch screen never gets a sticky lift. */
export const SERVICE_CARD_CLASS = "m-card flex h-full flex-col rounded-lg border border-border bg-surface p-6";
export const SERVICE_CARD_LINKED_CLASS =
  "m-card group relative flex h-full flex-col rounded-lg border border-border bg-surface p-6 transition-[translate,box-shadow,border-color] duration-300 ease-out hover:border-gold/60 hover:shadow-lg hover:shadow-gold/10 focus-within:border-gold/60 focus-within:shadow-lg focus-within:shadow-gold/10 motion-safe:hover:-translate-y-[3px] motion-safe:focus-within:-translate-y-[3px] motion-reduce:transition-none";
/** The icon card's title and text. */
export const SERVICE_CARD_TITLE_CLASS = "mt-4 font-display text-2xl";
/** `card-text` is the «Κείμενο καρτών» text style's marker (no stylesheet styles it). */
export const SERVICE_CARD_TEXT_CLASS = "card-text mt-3 text-base leading-relaxed text-muted-foreground";

/** The round pictogram badge: still on an unlinked card, a slight scale with the card's `group` on a linked one. */
export const SERVICE_ICON_CLASS = "inline-flex size-14 items-center justify-center rounded-full bg-gold/10";
export const SERVICE_ICON_LINKED_CLASS =
  "inline-flex size-14 items-center justify-center rounded-full bg-gold/10 transition-transform duration-300 ease-out motion-safe:group-hover:scale-110 motion-safe:group-focus-within:scale-110 motion-reduce:transition-none";
/** The pictogram in the badge (28 px), and centred on a photo panel that has no photo (64 px). */
export const SERVICE_BADGE_GLYPH_CLASS = "size-7";
export const SERVICE_PANEL_GLYPH_BOX_CLASS = "flex size-full items-center justify-center";
export const SERVICE_PANEL_GLYPH_CLASS = "size-16";
/**
 * The «free» badge (IMAGE-FRAME-DESIGN §4.3 A6): no circle, only the icon, drawn at the circle's footprint (56 px). The
 * linked badge keeps today's scale-on-hover tokens (an icon without a background grows freely; there is no clip to
 * hide). Only tokens the site already ships.
 */
export const SERVICE_ICON_FREE_CLASS = "inline-flex size-14 items-center justify-center";
export const SERVICE_ICON_LINKED_FREE_CLASS =
  "inline-flex size-14 items-center justify-center transition-transform duration-300 ease-out motion-safe:group-hover:scale-110 motion-safe:group-focus-within:scale-110 motion-reduce:transition-none";
export const SERVICE_BADGE_GLYPH_FREE_CLASS = "size-14 object-contain";

/** The full-width 4:3 photo panel of a card (ported from the dr-deigmatias fork, 2026-09-27): the photo is
 * cropped, never letterboxed, above the card text in its own `p-6` body. Still on an unlinked card, a 5 % zoom
 * with the card's `group` on a linked one, only under `motion-safe:`. */
export const SERVICE_IMAGE_WRAP_CLASS = "relative aspect-4/3 w-full overflow-hidden bg-gold/10";
export const SERVICE_IMAGE_CLASS = "size-full object-cover";
export const SERVICE_IMAGE_LINKED_CLASS =
  "size-full object-cover transition-transform duration-300 ease-out motion-safe:group-hover:scale-105 motion-safe:group-focus-within:scale-105 motion-reduce:transition-none";
/**
 * The «free» service photo (§4.3 A4, A5): no background, clip or zoom (without a clip the 5 % zoom would grow over the card
 * text), the whole photo shown. A photo of known size is drawn at its own shape and never larger than its own size
 * (`FREE_PHOTO_CLASS`, no panel shape: the design's fixed 4:3 panel with a filled `object-contain` image would stretch a small
 * photo), so its panel is a bare full-width box. An unknown size keeps the shape box and fills it; on a phone row a photo
 * of known size stays in the bare box under the row's 96 px square cap (`SERVICE_ROWS_FREE_PHOTO_CLASS`). Only tokens the
 * site already ships.
 */
export const SERVICE_IMAGE_WRAP_FREE_CLASS = "w-full";
export const SERVICE_IMAGE_WRAP_FREE_FILL_CLASS = "relative aspect-4/3 w-full";
export const SERVICE_IMAGE_FREE_FILL_CLASS = "size-full object-contain";

/** The photo card's box: the icon card without its padding (the photo panel runs edge to edge, the text sits in
 * its own `p-6` body) and with `overflow-hidden` so the panel keeps the rounded corners. That clip also hides the
 * title link's `::after` ring, so a linked card draws the focus ring on itself (`has-focus-visible:`, SITE-002). */
export const SERVICE_PHOTO_CARD_CLASS = "m-card flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface";
export const SERVICE_PHOTO_CARD_LINKED_CLASS =
  "m-card group relative flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface transition-[translate,box-shadow,border-color] duration-300 ease-out hover:border-gold/60 hover:shadow-lg hover:shadow-gold/10 focus-within:border-gold/60 focus-within:shadow-lg focus-within:shadow-gold/10 motion-safe:hover:-translate-y-[3px] motion-safe:focus-within:-translate-y-[3px] motion-reduce:transition-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold";
/** The photo card's body and title. */
export const SERVICE_PHOTO_BODY_CLASS = "flex flex-1 flex-col p-6";
export const SERVICE_PHOTO_TITLE_CLASS = "font-display text-2xl";

/** The duration line under a card's text, and the hidden «learn more» cue of a linked card. `mt-auto`: the cue sits
 * at the card's bottom, so it lines up across a row of cards with longer and shorter texts. */
export const SERVICE_DURATION_CLASS = "mt-4 text-xs tracking-widest text-gold case-labels";
export const SERVICE_MORE_CLASS = "mt-auto inline-flex items-center gap-1 pt-5 text-sm text-gold";

/** A compact-list row: at least 56 px tall (a comfortable touch target), the whole row the link when linked. */
export const SERVICE_ROW_CLASS = "flex h-full min-h-14 items-center gap-4 rounded-lg border border-border bg-surface px-5 py-3";
export const SERVICE_ROW_LINKED_CLASS =
  "group relative flex h-full min-h-14 items-center gap-4 rounded-lg border border-border bg-surface px-5 py-3 transition-colors duration-300 ease-out hover:border-gold/60 focus-within:border-gold/60 motion-reduce:transition-none";
/** A row's text column, its name and its duration. */
export const SERVICE_ROW_TEXT_BOX_CLASS = "min-w-0 flex-1";
export const SERVICE_ROW_TITLE_CLASS = "font-display text-lg leading-snug break-words";
export const SERVICE_ROW_DURATION_CLASS = "mt-1 text-xs tracking-widest text-gold case-labels";

/**
 * «Γραμμές» on a phone (Owner decision O1, `hasPhoneRows`): the tokens each card part ADDS so that below `sm`
 * (640 px) a card is one low row — a 6rem square photo (or the icon) on the left, the title and one clamped line of
 * the description; the «learn more» cue and the duration are left out and the stretched title link keeps the whole
 * row clickable. Only `max-sm:` tokens, so a tablet and a computer draw the card as before; without «Γραμμές»
 * nothing is added and the markup is today's, byte for byte. Literal strings (Tailwind scans source).
 */
export const SERVICE_ROWS_PHOTO_CARD_CLASS = "max-sm:flex-row max-sm:items-center";
export const SERVICE_ROWS_IMAGE_WRAP_CLASS = "max-sm:aspect-square max-sm:w-24 max-sm:flex-none";
/**
 * A «free» photo of known size in a phone row: the image is a square of the row's 96 px width (its own size, if smaller),
 * the whole photo drawn inside it (`object-contain`), so a tall photo never makes the row taller; the row's box centres it.
 * Only `max-sm:` tokens the site already ships: a tablet and a computer draw the photo at its own shape.
 */
export const SERVICE_ROWS_FREE_PHOTO_CLASS = "max-sm:aspect-square";
export const SERVICE_ROWS_FREE_WRAP_CLASS = "max-sm:grid max-sm:items-center";
export const SERVICE_ROWS_BODY_CLASS = "max-sm:min-w-0 max-sm:px-3.5 max-sm:py-2.5";
/** The icon card's row: a grid, the round icon spanning both text lines on the left (its own margin, so a card
 * without an icon gets no empty gap), the title over the description on the right in a shrinkable column. */
export const SERVICE_ROWS_ICON_CARD_CLASS = "max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:items-center max-sm:p-4";
export const SERVICE_ROWS_ICON_CLASS = "max-sm:row-span-2 max-sm:mr-4";
export const SERVICE_ROWS_ICON_TEXT_CLASS = "max-sm:col-start-2";
export const SERVICE_ROWS_TITLE_CLASS = "max-sm:mt-0 max-sm:text-lg max-sm:leading-snug";
export const SERVICE_ROWS_TEXT_CLASS = "max-sm:mt-1 max-sm:line-clamp-1 max-sm:text-sm";
export const SERVICE_ROWS_HIDDEN_CLASS = "max-sm:hidden";
/** A row's photo is 6rem wide on a phone; from `sm` it is the photo card's panel again. */
export const SERVICE_ROWS_PHOTO_SIZES = "(max-width: 639px) 96px, (max-width: 1024px) 50vw, 33vw";
export const SERVICE_PHOTO_SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";

/** The "learn more" arrow's nudge (the card is its `group`), and the compact row's chevron that nudges the same way. */
export const SERVICE_ARROW_CLASS =
  "size-4 transition-transform duration-300 ease-out motion-safe:group-hover:translate-x-1 motion-safe:group-focus-within:translate-x-1 motion-reduce:transition-none";
/**
 * The «Φωτογραφίες με τίτλο» tiles (RS-UI-S02): a large photo tile with its title and cue at the foot over the fixed fade, white on
 * it. A linked tile's focus lands on the stretched title link (`SERVICE_LINK_CLASS`), so the tile shows it with `has-focus-visible` as
 * the photo card does. A service without a photo gets the tinted tile with the page's own text colour and no fade. `w-full`:
 * without a set width, `min-h-56` times the 4:3 shape would make a tile wider than a 320 px phone.
 */
export const SERVICE_TILE_LINKED_CLASS =
  "group relative isolate flex aspect-[4/3] min-h-56 w-full items-end overflow-hidden rounded-2xl bg-neutral-900 p-5 text-white md:aspect-[4/5] motion-reduce:transition-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold";
export const SERVICE_TILE_CLASS =
  "relative isolate flex aspect-[4/3] min-h-56 w-full items-end overflow-hidden rounded-2xl bg-neutral-900 p-5 text-white md:aspect-[4/5] motion-reduce:transition-none";
export const SERVICE_TILE_PLAIN_CLASS = "relative isolate flex aspect-[4/3] min-h-56 w-full items-end overflow-hidden rounded-2xl bg-surface p-5 text-foreground md:aspect-[4/5]";
export const SERVICE_TILE_PLAIN_TITLE_CLASS = "font-display text-xl leading-snug text-balance md:text-2xl";
export const SERVICE_TILE_PHOTO_CLASS = "-z-10 object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none";
export const SERVICE_TILE_TEXT_CLASS = "min-w-0";
export const SERVICE_TILE_MORE_CLASS = "mt-2 inline-flex items-center gap-1 text-sm font-medium";
export const SERVICE_TILE_PHOTO_SIZES = "(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw";
export const SERVICE_ROW_CHEVRON_CLASS = `shrink-0 text-gold ${SERVICE_ARROW_CLASS}`;

/** The title link of a linked card. `::after` stretches it over the whole card (one tab stop, one accessible
 * name = the service name, the full card is the click target); the focus ring is drawn on that `::after`, so
 * it surrounds the card, not just the title (the global `:focus-visible` outline is switched off on the link). */
export const SERVICE_LINK_CLASS =
  "after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-gold";

/** An accordion row: one `<details>` box. Every closed row has the same padding, border and radius, so closed and
 * open rows line up; the open one draws its border in the accent colour itself, never a see-through tint of it (a
 * colour the site's palette does not have). A name is 1rem on a phone, so most names keep the rows one line tall.
 * The panel's height animation lives in `globals.css` (`.service-accordion`): browsers that cannot animate it, and
 * visitors who ask for less motion, open it at once. */
export const SERVICE_ACCORDION_CLASS =
  "service-accordion group rounded-lg border border-border bg-surface transition-colors duration-300 ease-out hover:border-gold/60 open:border-gold motion-reduce:transition-none";
/** The always-visible part, all of it clickable: the name over its one-line description, the chevron on the right.
 * A grid whose first column can shrink, so a long name wraps instead of widening the page. */
export const SERVICE_ACCORDION_SUMMARY_CLASS =
  "grid min-h-16 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-lg px-5 py-4 md:px-6 [&::-webkit-details-marker]:hidden";
export const SERVICE_ACCORDION_TITLE_CLASS = "col-start-1 font-display text-base leading-snug break-words sm:text-lg md:text-xl";
/** Hidden while open: the panel shows the text in full, so the row never says the same thing twice. */
export const SERVICE_ACCORDION_TEXT_CLASS = "card-text col-start-1 mt-1 line-clamp-1 text-sm text-muted-foreground group-open:hidden";
export const SERVICE_ACCORDION_CHEVRON_CLASS =
  "col-start-2 row-span-2 row-start-1 size-5 text-gold transition-transform duration-300 ease-out group-open:rotate-180 motion-reduce:transition-none";
/** The opened panel: the photo card over the text on a phone, side by side (2 : 3) from `md`. */
export const SERVICE_ACCORDION_PANEL_CLASS =
  "grid grid-cols-1 gap-6 border-t border-border px-5 pt-5 pb-6 md:grid-cols-5 md:gap-8 md:px-6";
/** The panel's photo card: the photo-cards layout's 4:3 panel in its own rounded, bordered box. */
export const SERVICE_ACCORDION_IMAGE_CLASS = "block overflow-hidden rounded-lg border border-border md:col-span-2";
export const SERVICE_ACCORDION_IMAGE_FRAME_CLASS = `block ${SERVICE_IMAGE_WRAP_CLASS}`;
/**
 * The «free» service page photo (§4.3 A7): no background, rounding, clip or border. A photo of known size is drawn at its
 * own shape in a bare box (`FREE_PHOTO_CLASS`, never larger than its own size); an unknown size keeps the hero's shape box.
 */
export const SERVICE_PAGE_PHOTO_FREE_CLASS = "mt-5 w-full";
export const SERVICE_PAGE_PHOTO_FREE_FILL_CLASS = "relative mt-5 aspect-3/2 w-full md:aspect-21/10";
/** The «free» accordion photo: the outer box loses its clip, rounding and border; the frame as for the photo cards. */
export const SERVICE_ACCORDION_IMAGE_FREE_CLASS = "block md:col-span-2";
export const SERVICE_ACCORDION_IMAGE_FRAME_FREE_CLASS = `block ${SERVICE_IMAGE_WRAP_FREE_CLASS}`;
export const SERVICE_ACCORDION_IMAGE_FRAME_FREE_FILL_CLASS = `block ${SERVICE_IMAGE_WRAP_FREE_FILL_CLASS}`;
/** The panel photo's drawn width: the whole row on a phone, about 2/5 of the 72rem section from `md`. */
export const SERVICE_ACCORDION_IMAGE_SIZES = "(max-width: 767px) 100vw, 420px";
/** «Λίστα με σημάδια» of the services (RS-UI-V05): a ticked row, and the list beside one picture from `md`. */
export const SERVICE_TICK_ROW_CLASS = "group border-b border-border";
export const SERVICE_TICK_SUMMARY_CLASS = `${OPEN_ROW_SUMMARY_BASE_CLASS} py-4`;
export const SERVICE_TICK_MARK_CLASS = "size-5 shrink-0 text-gold";
export const SERVICE_TICK_TITLE_CLASS = "min-w-0 font-display text-lg break-words md:text-xl";
export const SERVICE_TICK_PANEL_CLASS = "pb-5 pl-9";
export const SERVICE_TICK_TEXT_CLASS = "whitespace-pre-line text-muted-foreground";
export const SERVICE_TICK_LINK_CLASS = "mt-4";
export const SERVICES_TICKED_SPLIT_CLASS = "grid grid-cols-1 gap-10 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-start";
export const SERVICES_TICKED_ALONE_CLASS = "mx-auto max-w-3xl";
/** The picture starts level with the rows: the list grid's own space above it (`SERVICES_GRID_SPACE_CLASS`). */
export const SERVICES_TICKED_PICTURE_CLASS = "relative mt-10 hidden aspect-4/5 overflow-hidden rounded-2xl bg-muted/40 md:block";
export const SERVICES_TICKED_IMAGE_CLASS = "object-cover";
export const SERVICES_TICKED_IMAGE_SIZES = "(max-width: 767px) 1px, 40vw";
/** «Φωτογραφία και χρώμα» of the services (RS-UI-V09): two equal cards per service, the photo and a soft tint card. */
export const SERVICE_PAIR_CLASS = "grid grid-cols-1 gap-6 md:grid-cols-2";
export const SERVICE_PAIR_PHOTO_CLASS = "relative aspect-4/3 min-w-0 overflow-hidden rounded-2xl bg-muted/40 md:aspect-auto md:min-h-80";
/** Every second pair's photo moves to the right from `md`; a phone keeps the photo first. */
export const SERVICE_PAIR_PHOTO_LATER_CLASS = "md:order-2";
export const SERVICE_PAIR_IMAGE_CLASS = "object-cover";
export const SERVICE_PAIR_IMAGE_SIZES = "(max-width: 767px) 100vw, 50vw";
export const SERVICE_PAIR_TINT_CLASS = "flex min-h-64 min-w-0 flex-col justify-between gap-6 rounded-2xl p-6 md:min-h-80 md:p-8";
export const SERVICE_PAIR_TITLE_CLASS = "font-display text-2xl break-words md:text-3xl";
export const SERVICE_PAIR_TEXT_CLASS = "whitespace-pre-line text-muted-foreground";
export const SERVICE_PAIR_LINK_CLASS = "mt-4";
/** «Εναλλάξ με φωτογραφία» of the services (RS-UI-V11): one row per service, a large rounded picture beside its words. */
export const SERVICE_ALTERNATING_CLASS = "grid grid-cols-1 items-center gap-6 md:grid-cols-2 md:gap-12";
export const SERVICE_ALTERNATING_ALONE_CLASS = "mx-auto max-w-2xl";
export const SERVICE_ALTERNATING_PICTURE_CLASS = "relative aspect-4/3 min-w-0 overflow-hidden rounded-[2rem] bg-muted/40";
/** Every second row's picture moves to the right from `md`; a phone keeps the picture first. */
export const SERVICE_ALTERNATING_PICTURE_LATER_CLASS = "md:order-2";
export const SERVICE_ALTERNATING_IMAGE_CLASS = "object-cover";
export const SERVICE_ALTERNATING_IMAGE_SIZES = "(max-width: 767px) 100vw, 50vw";
export const SERVICE_ALTERNATING_WORDS_CLASS = "min-w-0";
export const SERVICE_ALTERNATING_TITLE_CLASS = "font-display text-xl break-words md:text-2xl";
export const SERVICE_ALTERNATING_TEXT_CLASS = "mt-3 whitespace-pre-line text-muted-foreground";
export const SERVICE_ALTERNATING_LINK_CLASS = "mt-5";
/** «Μωσαϊκό» of the services (RS-UI-V13): equal square tiles of a photo, a soft tint or plain text. */
export const SERVICE_MOSAIC_TILE_CLASS = "relative isolate flex aspect-square min-w-0 flex-col justify-end overflow-hidden rounded-2xl p-6";
export const SERVICE_MOSAIC_TEXT_BOX_CLASS = "border border-border bg-background";
export const SERVICE_MOSAIC_IMAGE_CLASS = "-z-10 object-cover";
export const SERVICE_MOSAIC_IMAGE_SIZES = "(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw";
export const SERVICE_MOSAIC_PHOTO_TITLE_CLASS = `${PHOTO_FADE_TITLE_CLASS} relative font-display text-xl break-words`;
export const SERVICE_MOSAIC_TITLE_CLASS = "font-display text-xl break-words";
export const SERVICE_MOSAIC_TEXT_CLASS = "mt-2 line-clamp-4 whitespace-pre-line text-sm text-muted-foreground";
/** The panel's text column: the duration, the page text, the small «Περισσότερα →» link. */
export const SERVICE_ACCORDION_BODY_CLASS = "min-w-0 md:col-span-3";
export const SERVICE_ACCORDION_DURATION_CLASS = "mb-3 text-xs tracking-widest text-gold case-labels";
export const SERVICE_ACCORDION_TEXT_BOX_CLASS = "max-w-prose space-y-4 text-base leading-relaxed break-words text-muted-foreground";
export const SERVICE_ACCORDION_SUBHEADING_CLASS = "text-lg md:text-xl";
export const SERVICE_ACCORDION_MORE_BOX_CLASS = "mt-5 max-w-prose text-right";
export const SERVICE_ACCORDION_MORE_LINK_CLASS =
  "inline-flex min-h-6 items-center gap-1 text-sm font-medium text-gold underline-offset-4 hover:underline";
export const SERVICE_ACCORDION_MORE_ARROW_CLASS = "size-4";

// --- Wave D, part 2 (plan 42 phase 3): reviews-strip, photo-gallery, about-doctor -----------------------------------

/** A box drawn as the shared carousel: how many slides a page shows, its pager, its autoplay and its words. */
export interface CarouselRecipe {
  perView: CarouselPerView;
  pager?: CarouselPager;
  autoplay?: boolean;
  labels: CarouselLabels;
  /** RS-UI-C01 «Εύκολη χρήση»: the pause button's words (`Carousel`'s `easy`). */
  easy?: { pause: string; play: string };
}

/** A box drawn as the photo gallery's lightbox: the photos its viewer shows, and the viewer's words. */
interface LightboxRecipe {
  photos: PhotoGalleryItem[];
  labels: GalleryViewerLabels;
}

/** `reviews-strip`: its two vertical rhythms (the section's padding, the gap above the quotes, above the links). */
export const REVIEWS_RHYTHM = {
  classic: { section: "section-y", grid: "mt-10", links: "mt-8" },
  compact: { section: "section-y", grid: "mt-8", links: "mt-6" },
} as const;
/** The average beside its stars, the stars' size, and the caption and note under them. */
export const REVIEWS_RATING_CLASS = "mt-6 flex items-center justify-center gap-3";
export const REVIEWS_AVERAGE_CLASS = "font-display text-4xl font-normal text-gold";
export const REVIEWS_STARS_CLASS = "size-4";
export const REVIEWS_CAPTION_CLASS = "mt-1 text-xs text-muted-foreground";
export const REVIEWS_NOTE_CLASS = "mt-0.5 text-xs text-muted-foreground";
/** The quote cards fade in one after the other, this many seconds apart. */
export const REVIEWS_STAGGER_SECONDS = 0.12;
/** An «all reviews» link (to a platform, or to the site's own `/reviews` page). */
/** The `list` look (RS-UI-C04): the stacked quotes, then the rest under a button-like summary (not a link: no underline). */
export const REVIEWS_LIST_CLASS = "mx-auto max-w-3xl space-y-4";
export const REVIEWS_MORE_CLASS = "mx-auto mt-4 max-w-3xl text-center";
export const REVIEWS_MORE_SUMMARY_CLASS =
  "inline-flex min-h-12 cursor-pointer list-none items-center rounded-full border border-border px-6 text-sm font-medium text-gold [&::-webkit-details-marker]:hidden";
export const REVIEWS_MORE_LIST_CLASS = "mt-4 space-y-4 text-start";
export const REVIEWS_LINK_CLASS =
  "inline-flex min-h-11 items-center text-xs font-medium tracking-[0.25em] text-gold case-labels transition-colors hover:text-gold-soft";
export const REVIEWS_PLATFORM_LINKS_CLASS = "flex flex-wrap justify-center gap-x-8 gap-y-2 text-center";
/**
 * `linkStyle: card` (DRK1112): each platform's link is a card. The row stacks the cards on a phone, centred, all as wide as
 * the longest, and sets them side by side, centred, from `sm`. A card is at least 44 px tall, with `--radius-xl` corners (`rounded-xl`), a border
 * and the card background, and its text is bold `--foreground` (never gold, whose contrast misses on a light site); the
 * border and background change on hover, and the keyboard focus draws a 2 px outline offset from the edge.
 */
export const REVIEWS_PLATFORM_CARDS_CLASS = "mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-center sm:gap-4";
export const REVIEWS_LINK_CARD_CLASS =
  "m-card inline-flex min-h-11 items-center justify-center gap-3 rounded-xl border border-border bg-card px-5 py-3 text-center text-sm font-bold text-foreground transition-colors hover:border-gold/60 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
/** The platform's icon before the words, and the external-link mark after them: both decorative, in the text's own colour. */
export const REVIEWS_LINK_CARD_ICON_CLASS = "size-5 shrink-0";
export const REVIEWS_LINK_CARD_EXTERNAL_CLASS = "size-4 shrink-0 text-foreground/70";

/**
 * `linkStyle: group` (DRK1113): ONE card (the same look as a link card: `m-card`, `rounded-xl`, a border, the card
 * background) holding the title line and, under it, the row of platform buttons, all centred. The card hugs its content (`w-fit`:
 * the title and the button row, whichever is wider, plus its padding) and never passes the screen (`max-w-full`); on a phone the buttons stack, so the row is as wide as the widest button and the card stays snug. The title is a styled `<p>`, never a
 * heading: the section's own title is the heading, and a card title under it must not add or skip an outline level.
 * Each button is a pill (`rounded-full`, which the site's «Σχήμα κουμπιών» setting changes through `m-button`) at least
 * 44 px tall, with a border, the platform's icon, its name in bold `--foreground` (never gold: gold misses its contrast on a
 * light site) and the external-link mark; the border and background change on hover, and the keyboard focus draws a 2 px
 * outline offset from the edge. From `sm` (640 px) the buttons sit side by side, centred, and wrap when the row is too narrow.
 */
export const REVIEWS_GROUP_CARD_CLASS =
  "m-card m-card-static mx-auto flex w-fit max-w-full flex-col items-center gap-4 rounded-xl border border-border bg-card px-4 py-5 text-center sm:px-6";
export const REVIEWS_GROUP_TITLE_CLASS = "min-w-0 font-display text-xl text-foreground [overflow-wrap:anywhere]";
// On a phone the stacked pills share the widest one's width (`w-fit` + `items-stretch`), centred by the card.
export const REVIEWS_GROUP_BUTTONS_CLASS =
  "flex w-fit max-w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-center";
export const REVIEWS_GROUP_BUTTON_CLASS =
  "m-button inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-bold text-foreground transition-[color,background-color,border-color,translate,box-shadow] hover:border-gold/60 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/**
 * The grid of quote cards. A grid whose columns come only from a breakpoint has one implicit `auto` column below
 * it, as wide as its widest card, and the page scrolls sideways: `grid-cols-1` pins it (`pinColumn`). The classic
 * rhythm's testimonial cards keep the classes they always had.
 */
export function reviewsGridClass(gap: string, pinColumn: boolean): string {
  return `${gap} grid ${pinColumn ? "grid-cols-1 " : ""}gap-8 md:grid-cols-3`;
}

/** One quote card: the card, the quote (a testimonial's, a review's), its author line, a review's caption block. */
export const QUOTE_CARD_CLASS = "m-card flex h-full flex-col rounded-lg border border-border bg-background p-6";
export const QUOTE_TESTIMONIAL_TEXT_CLASS =
  "flex flex-1 flex-col justify-center text-center font-display text-lg leading-relaxed text-foreground/90 italic";
export const QUOTE_REVIEW_TEXT_CLASS =
  "flex flex-1 flex-col justify-center text-center font-display text-lg leading-relaxed break-words text-foreground/90 italic";
export const QUOTE_TESTIMONIAL_AUTHOR_CLASS = "mt-6 text-xs tracking-[0.2em] font-normal text-gold case-labels";
export const QUOTE_REVIEW_CAPTION_CLASS = "mt-6 flex flex-col items-center gap-2 text-xs tracking-[0.15em] text-gold case-labels";
/** The author shrinks and breaks, and the date line wraps: an unbroken row would make a phone's page scroll sideways. */
export const QUOTE_REVIEWER_CLASS = "min-w-0 max-w-full break-words text-center font-normal";
export const QUOTE_STARS_CLASS = "size-3.5";
export const QUOTE_DATE_LINE_CLASS = "flex flex-wrap items-center justify-center gap-1 text-muted-foreground normal-case";
export const QUOTE_SOURCE_LINK_CLASS = "inline-flex min-h-6 items-center transition-colors hover:text-gold";
/** 'single' (RS-UI-S08): one large centred card on the palette's soft surface, the quote, its caption and the initials. */
export const SINGLE_QUOTE_CARD_CLASS = "mx-auto flex max-w-3xl flex-col items-center gap-6 rounded-3xl bg-surface px-6 py-10 text-center md:px-12 md:py-14";
export const SINGLE_QUOTE_TEXT_CLASS = "font-display text-xl leading-relaxed text-balance md:text-2xl";
export const SINGLE_QUOTE_CAPTION_CLASS = "flex flex-col items-center gap-1 text-sm text-muted-foreground";
export const SINGLE_QUOTE_AUTHOR_CLASS = "font-semibold tracking-wide text-foreground";

/** 'headline' (RS-UI-S10): the tiles' grid by how many there are (four or fewer, or five). */
export const HEADLINE_GRID_CLASS: Record<4 | 5, string> = {
  4: "grid gap-4 sm:grid-cols-2 lg:grid-cols-4",
  5: "grid gap-4 sm:grid-cols-2 lg:grid-cols-3",
};
/** 'headline': the centred box under the heading and its one large line. */
export const HEADLINE_BOX_CLASS = "mt-6 flex flex-col items-center gap-3 text-center";
export const HEADLINE_TEXT_CLASS = "font-display text-3xl leading-tight text-balance md:text-5xl";

/** `photo-gallery`: the grid layout's list, unsized (today's classes: `GALLERY_SIZES` is worked out from them). */
const GALLERY_GRID_LIST_CLASS = "mt-8 grid grid-cols-2 gap-3 md:mt-10 md:gap-4 lg:grid-cols-4";
/** A sized grid's columns on a phone (below `sm`) and from `sm` up: «Μικρό» fits more, smaller photos in a row,
 * «Μεγάλο» fewer, bigger ones on a wide screen (a phone keeps two: one photo a row would be a long scroll). */
const GALLERY_GRID_PHONE_COLUMNS: Record<SectionSize, string> = {
  small: "grid-cols-3",
  normal: "grid-cols-2",
  large: "grid-cols-2",
};
const GALLERY_GRID_WIDE_COLUMNS: Record<SectionSize, string> = {
  small: "sm:grid-cols-3 lg:grid-cols-6",
  normal: "sm:grid-cols-2 lg:grid-cols-4",
  large: "sm:grid-cols-2 lg:grid-cols-3",
};

/** The grid layout's list classes for a «Μέγεθος» (plan 42); unsized, today's string exactly. */
export function galleryGridClass(size: SectionSizing | null | undefined): string {
  if (!size) return GALLERY_GRID_LIST_CLASS;
  return `mt-8 grid ${GALLERY_GRID_PHONE_COLUMNS[size.phone]} gap-3 md:mt-10 md:gap-4 ${GALLERY_GRID_WIDE_COLUMNS[size.size]}`;
}

/** The masonry layout (CSS columns): its list and one entry (`break-inside-avoid` keeps a photo and its caption together). */
export const GALLERY_MASONRY_LIST_CLASS = "mt-8 columns-2 gap-3 md:mt-10 md:gap-4 lg:columns-3";
export const GALLERY_MASONRY_ITEM_CLASS = "mb-3 break-inside-avoid md:mb-4";
/** The box around a photo of fixed shape (its shape class follows), and around a photo at its own shape (masonry). */
export const GALLERY_FRAME_CLASS = "relative overflow-hidden rounded-lg bg-muted/40";
export const GALLERY_OWN_SHAPE_FRAME_CLASS = "overflow-hidden rounded-lg bg-muted/40";
/** The photo filling its box, or at its own shape. */
export const GALLERY_FILL_PHOTO_CLASS = "object-cover";
/**
 * The «free» tile (§4.3 A8-A10): the frame box keeps only `relative` (its cell or slide shape is added by the caller) and
 * the picture is drawn whole in it (`FREE_PHOTO_FILL_CLASS`); a masonry tile has no box (`""`) and a photo of known size
 * keeps its own size (`FREE_PHOTO_CLASS`).
 */
export const GALLERY_FREE_FRAME_CLASS = "relative";
export const GALLERY_OWN_SHAPE_PHOTO_CLASS = "h-auto w-full";
export const GALLERY_CAPTION_CLASS = "mt-2 text-sm text-muted-foreground";
/** The focus carousel's gap above it, the wide slide's shape (thumbnail pagers), and a thumbnail of the row pager. */
export const GALLERY_CAROUSEL_CLASS = "mt-8 md:mt-10";
export const GALLERY_WIDE_SLIDE_CLASS = "aspect-video";
/**
 * The one-photo frame of «Αυτόματη εναλλαγή» (plan 46): 16:9, but never taller than 70 % of the window or 560 px, so
 * on a large screen it does not fill the whole screen (the photo is cropped to the lower frame by `object-cover`).
 * `w-full` keeps the frame as wide as the slide: without a set width the capped height would narrow it to 16:9.
 */
export const GALLERY_SINGLE_SLIDE_CLASS = "aspect-video max-h-[min(70vh,560px)] w-full";
export const GALLERY_ROW_THUMB_SIZES = "64px";

/** 'mosaic' (RS-UI-S19): four photos at most, one large over three small on a phone and beside them from `md`. */
export const GALLERY_MOSAIC_MAX = 4;
export const GALLERY_MOSAIC_CLASS = "mt-10 grid grid-cols-3 gap-2 md:aspect-[16/10] md:grid-cols-[2fr_1fr] md:grid-rows-3 md:gap-3";
export const GALLERY_MOSAIC_LARGE_CLASS = "col-span-3 aspect-[4/3] md:col-span-1 md:row-span-3 md:aspect-auto";
export const GALLERY_MOSAIC_SMALL_CLASS = "aspect-square md:aspect-auto";
export const GALLERY_MOSAIC_FRAME_CLASS = "relative h-full overflow-hidden rounded-lg bg-muted/40";
export const GALLERY_MOSAIC_LARGE_SIZES = "(min-width: 768px) 66vw, 100vw";
export const GALLERY_MOSAIC_SMALL_SIZES = "33vw";
export const GALLERY_MOSAIC_LINK_BOX_CLASS = "mt-8 text-center";
export const GALLERY_MOSAIC_LINK_CLASS = "m-button h-11 rounded-full px-6 text-sm";

/**
 * The gallery's box: `section-y` wherever it sits, so as a page's first section it starts where the services page
 * starts (AUD-11-a-001). `break-words` (inherited) wraps a long word in a title or caption at 320 px instead of
 * widening the page.
 */
export const GALLERY_SECTION_CLASS = sectionContainer("section-y break-words");

/** `about-doctor`, side by side (`photo-left`, `photo-right`): its grid, the portrait's box and `sizes`. */
export const ABOUT_GRID_CLASS = "mx-auto grid max-w-6xl items-start gap-10 px-4 section-y md:px-6 lg:grid-cols-2";
export const ABOUT_PORTRAIT_FRAME_CLASS = "relative aspect-4/3 overflow-hidden rounded-lg bg-muted/40";
export const ABOUT_PORTRAIT_SIZES = "(max-width: 1024px) 100vw, 50vw";
/** `about-doctor`, stacked: its box, the wide portrait's box and `sizes`, the centred text under it. */
export const ABOUT_STACKED_CLASS = "mx-auto max-w-4xl px-4 section-y md:px-6";
export const ABOUT_STACKED_FRAME_CLASS = "relative aspect-[16/9] overflow-hidden rounded-lg bg-muted/40";
export const ABOUT_STACKED_PORTRAIT_SIZES = "(max-width: 896px) 100vw, 896px";
export const ABOUT_STACKED_TEXT_CLASS = "mx-auto mt-8 max-w-2xl text-center";
/** `about-doctor`, text-only: the centred text alone, and the button under it (the intro video's). */
export const ABOUT_TEXT_ONLY_CLASS = "mx-auto max-w-3xl px-4 section-y text-center md:px-6";
export const ABOUT_LINK_CLASS = INTRO_VIDEO_LINK_CLASS;
/**
 * «Προσωπική ιστορία» (RS-UI-V03): the framed photo beside the text from `md` (above it on a phone), the frame with its
 * caption, tilted only from `md`, and the bio's sub-headings.
 */
export const ABOUT_STORY_GRID_CLASS =
  "mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 section-y md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16 md:px-6";
export const ABOUT_STORY_FIGURE_CLASS = "mx-auto w-full max-w-sm rounded-xl bg-background p-3 pb-4 shadow-lg md:-rotate-2";
export const ABOUT_STORY_FRAME_CLASS = "relative aspect-4/5 overflow-hidden rounded-lg bg-muted/40";
export const ABOUT_STORY_IMAGE_CLASS = "object-cover object-top";
export const ABOUT_STORY_IMAGE_SIZES = "(max-width: 767px) 100vw, 384px";
export const ABOUT_STORY_CAPTION_CLASS = "mt-3 text-center text-sm text-muted-foreground";
export const ABOUT_STORY_TEXT_CLASS = "min-w-0";
export const ABOUT_STORY_SUBHEADING_CLASS = "pt-2 font-display text-xl";
/** The portrait is cropped from the top: the face sits in the upper third (fork `5679f66`). */
export const ABOUT_PORTRAIT_CLASS = "object-cover object-top";
/** The «free» portrait: the box keeps its `div` and loses its frame (a photo of known size draws its own shape), or keeps its shape without the frame. */
export const ABOUT_PORTRAIT_FREE_UNSIZED_FRAME_CLASS = "relative aspect-4/3";
export const ABOUT_STACKED_FREE_UNSIZED_FRAME_CLASS = "relative aspect-[16/9]";
/** The block that comes second on the screen fades in this many seconds after the first. */
export const ABOUT_SECOND_DELAY_SECONDS = 0.15;
/** The bio's paragraphs and lists; a paragraph with a line break keeps it (`whitespace-pre-line`); its sub-headings. */
export const ABOUT_BODY_CLASS = "mt-6 text-lg leading-relaxed text-muted-foreground";
export const ABOUT_BODY_LINE_BREAKS_CLASS = `${ABOUT_BODY_CLASS} whitespace-pre-line`;
export const ABOUT_SUBHEADING_CLASS = "mt-8";

// --- plan 71: video-list, episode-list, audiobook ---------------------------------------------------------------------

/** `video-list`: its inner box, the card grid (1 column on a phone, 2 then 3 wider), a card, its title and text, the channel row. */
export const VIDEO_LIST_INNER_CLASS = sectionContainer("section-y");
export const VIDEO_LIST_GRID_CLASS = "mt-8 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3";
export const VIDEO_LIST_CARD_CLASS = "flex min-w-0 flex-col gap-3";
export const VIDEO_LIST_TITLE_CLASS = "font-display text-lg break-words";
export const VIDEO_LIST_TEXT_CLASS = "text-sm leading-relaxed text-muted-foreground";
export const VIDEO_LIST_ACTIONS_CLASS = "mt-10 flex justify-center";
export const VIDEO_LIST_BUTTON_CLASS = "m-button h-12 min-h-11 rounded-full px-8 text-sm tracking-wide";
/** A card's poster is at most 400 px on a desktop, half the screen on a tablet, the screen on a phone. */
export const VIDEO_LIST_POSTER_SIZES = "(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw";

/** `episode-list`: its inner box, the show buttons, the list, an episode, its date, title, text and listen button. */
export const EPISODE_LIST_INNER_CLASS = "mx-auto max-w-3xl px-4 section-y md:px-6";
export const EPISODE_LIST_SHOWS_CLASS = "mt-8 flex flex-wrap justify-center gap-3";
export const EPISODE_LIST_CLASS = "mt-8 divide-y divide-border";
export const EPISODE_LIST_ITEM_CLASS = "min-w-0 py-5 first:pt-0";
export const EPISODE_LIST_DATE_CLASS = "text-sm tracking-widest text-gold case-labels";
export const EPISODE_LIST_TITLE_CLASS = "mt-1 font-display text-lg break-words";
export const EPISODE_LIST_TEXT_CLASS = "mt-1 text-muted-foreground";
export const EPISODE_LIST_BUTTON_CLASS = "m-button mt-3 min-h-11 rounded-full px-6 text-sm";
export const EPISODE_LIST_SHOW_BUTTON_CLASS = "m-button min-h-11 rounded-full px-6 text-sm";

/** `audiobook`: its box with a cover (beside the text) or without, the cover's picture and `sizes`, the links. */
export const AUDIOBOOK_GRID_CLASS = "mx-auto grid max-w-5xl items-start gap-10 px-4 section-y md:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]";
export const AUDIOBOOK_ALONE_CLASS = "mx-auto max-w-3xl px-4 section-y md:px-6";
export const AUDIOBOOK_COVER_CLASS = "h-auto w-full rounded-lg shadow-sm";
/** The «free» cover (§4.3 A11): no rounding or shadow. A cover of known size uses `FREE_PHOTO_CLASS` (never larger than itself); an unknown size keeps today's width. */
export const AUDIOBOOK_COVER_FREE_UNSIZED_CLASS = "h-auto w-full";
export const AUDIOBOOK_COVER_SIZES = "(min-width: 768px) 33vw, 100vw";
export const AUDIOBOOK_LINKS_CLASS = "mt-8 flex flex-wrap gap-3";
export const AUDIOBOOK_BUTTON_CLASS = "m-button min-h-11 rounded-full px-6 text-sm";
