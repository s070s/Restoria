import { childHeading, type HeadingTag } from "@/lib/heading-level";
import { withoutFrameBackground } from "@/lib/image-frame";
import { isOptimizableRaster } from "@/lib/media-optimize";
import type { SectionSizing } from "@/lib/section-size";
import {
  groupServices,
  hasPhoneRows,
  servicesGridClass,
  type ServiceGroup,
  type ServicesLayout,
  type ServicesPhoneLayout,
} from "@/lib/services-layout";
import { NO_SITE_DATA, type PartsData } from "../parts-data";
import {
  FREE_PHOTO_CLASS,
  SERVICE_ACCORDION_BODY_CLASS,
  SERVICE_ACCORDION_CHEVRON_CLASS,
  SERVICE_ACCORDION_CLASS,
  SERVICE_ACCORDION_DURATION_CLASS,
  SERVICE_ACCORDION_IMAGE_CLASS,
  SERVICE_ACCORDION_IMAGE_FRAME_CLASS,
  SERVICE_ACCORDION_IMAGE_FRAME_FREE_CLASS,
  SERVICE_ACCORDION_IMAGE_FRAME_FREE_FILL_CLASS,
  SERVICE_ACCORDION_IMAGE_FREE_CLASS,
  SERVICE_ACCORDION_IMAGE_SIZES,
  SERVICE_ACCORDION_MORE_ARROW_CLASS,
  SERVICE_ACCORDION_MORE_BOX_CLASS,
  SERVICE_ACCORDION_MORE_LINK_CLASS,
  SERVICE_ACCORDION_PANEL_CLASS,
  SERVICE_ACCORDION_SUBHEADING_CLASS,
  SERVICE_ACCORDION_SUMMARY_CLASS,
  SERVICE_ACCORDION_TEXT_BOX_CLASS,
  SERVICE_ACCORDION_TEXT_CLASS,
  SERVICE_ACCORDION_TITLE_CLASS,
  PHOTO_FADE_TITLE_CLASS,
  SERVICE_ARROW_CLASS,
  SERVICE_TILE_CLASS,
  SERVICE_TILE_LINKED_CLASS,
  SERVICE_TILE_MORE_CLASS,
  SERVICE_TILE_PHOTO_CLASS,
  SERVICE_TILE_PHOTO_SIZES,
  SERVICE_TILE_PLAIN_CLASS,
  SERVICE_TILE_PLAIN_TITLE_CLASS,
  SERVICE_TILE_TEXT_CLASS,
  SERVICE_BADGE_GLYPH_CLASS,
  SERVICE_BADGE_GLYPH_FREE_CLASS,
  SERVICE_CARD_CLASS,
  SERVICE_CARD_LINKED_CLASS,
  SERVICE_CARD_TEXT_CLASS,
  SERVICE_CARD_TITLE_CLASS,
  SERVICE_DURATION_CLASS,
  SERVICE_ICON_CLASS,
  SERVICE_ICON_FREE_CLASS,
  SERVICE_ICON_LINKED_CLASS,
  SERVICE_ICON_LINKED_FREE_CLASS,
  SERVICE_IMAGE_CLASS,
  SERVICE_IMAGE_FREE_FILL_CLASS,
  SERVICE_IMAGE_LINKED_CLASS,
  SERVICE_IMAGE_WRAP_CLASS,
  SERVICE_IMAGE_WRAP_FREE_CLASS,
  SERVICE_IMAGE_WRAP_FREE_FILL_CLASS,
  SERVICE_LINK_CLASS,
  SERVICE_MORE_CLASS,
  SERVICE_PANEL_GLYPH_BOX_CLASS,
  SERVICE_PANEL_GLYPH_CLASS,
  SERVICE_PHOTO_BODY_CLASS,
  SERVICE_PHOTO_CARD_CLASS,
  SERVICE_PHOTO_CARD_LINKED_CLASS,
  SERVICE_PHOTO_SIZES,
  SERVICE_PHOTO_TITLE_CLASS,
  SERVICE_REVEAL_STAGGER,
  SERVICE_ROW_CHEVRON_CLASS,
  SERVICE_ROW_CLASS,
  SERVICE_ROW_DURATION_CLASS,
  SERVICE_ROW_LINKED_CLASS,
  SERVICE_ROW_TEXT_BOX_CLASS,
  SERVICE_ROW_TITLE_CLASS,
  SERVICE_ROWS_BODY_CLASS,
  SERVICE_ROWS_FREE_PHOTO_CLASS,
  SERVICE_ROWS_FREE_WRAP_CLASS,
  SERVICE_ROWS_HIDDEN_CLASS,
  SERVICE_ROWS_ICON_CARD_CLASS,
  SERVICE_ROWS_ICON_CLASS,
  SERVICE_ROWS_ICON_TEXT_CLASS,
  SERVICE_ROWS_IMAGE_WRAP_CLASS,
  SERVICE_ROWS_PHOTO_CARD_CLASS,
  SERVICE_ROWS_PHOTO_SIZES,
  SERVICE_ROWS_TEXT_CLASS,
  SERVICE_ROWS_TITLE_CLASS,
  SERVICES_ALL_BOX_CLASS,
  SERVICES_ALL_BUTTON_CLASS,
  SERVICES_ALL_PLAIN_LINK_CLASS,
  SERVICES_GRID_SPACE_CLASS,
  SERVICES_GROUP_CLASS,
  SERVICES_GROUP_GRID_SPACE_CLASS,
  SERVICES_GROUP_HEADING_CLASS,
  SERVICES_SECTION_CLASS,
  type PresetGlyph,
  type PresetTree,
  type Recipe,
} from "../recipes";
import { staggerDelay } from "@/lib/reveal-delay";
import type { RecipeTag } from "../recipes";
import type { Part } from "../schema";
import type { PartIcon } from "../tokens";
import { linkedBox, taggedBox, taggedText, wordsPart } from "./inline-parts";
import { alternatingRow, mosaicTile, pairedCard, tickedRow, tickedSplit, type LookCard } from "./services-looks";
import { photoFadeLayer, sectionHeadingBox, sizeScopeBox, type RecipeMap } from "./shared";

/*
 * `services` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the site's services list (`practice.services`,
 * bound as a `services` list) as icon cards, photo cards, a compact list or an accordion, grouped under headings when
 * services name a group, optionally one low row per card on a phone, and the «all services» link of a shortened list.
 * Drawn by the part renderer byte for byte like the section's old markup (`parts-equivalence-wave-d1.test.ts`).
 */

/** One `practice.services[]` entry with its `icon` path already resolved to a public URL by the caller
 * (`readers.mediaUrl(service.icon)`), so the section needs no media resolver of its own. */
export interface ServiceCard {
  slug: string;
  name: string;
  description: string;
  duration: number | null;
  iconSrc: string | null;
  /** The same `icon` with its `content/media/...` path and pixel size (`servicePhoto` in the registry), so a photo
   * stored as the icon is drawn from its small responsive variants. Unset: the plain `iconSrc` is drawn. */
  icon?: ServicePhoto | null;
  /** The locale-relative page of this service (`/services/<slug>`, from `readers.getServicePages`). Unset or null
   * when the site has no service pages — the card is then the plain, unlinked block it always was. */
  href?: string | null;
  /** The service's own photo (`image`), resolved by the caller; the `photo-cards` layout draws it. */
  photo?: ServicePhoto | null;
  /** The heading this service is listed under (`group`); null or empty = not grouped. */
  group?: string | null;
  /** `photo` is shown whole, with no frame (`imageFrame: "free"`). Set only when free, never `false`. */
  photoFree?: true;
  /** The service's own `icon` is shown with no frame (`iconFrame: "free"`): the badge circle, or the photo card's frame when the icon is a photo. Set only when free. */
  iconFree?: true;
  /** `photo` keeps its framed panel without the background (`imageFrame: "plain"`). Set only when plain. */
  photoPlain?: true;
  /** The service's own `icon` keeps its framed badge or panel without the background (`iconFrame: "plain"`). Set only when plain. */
  iconPlain?: true;
  /** The service page's long text, split into paragraphs (`ServicePage.paragraphs`); the `accordion` layout shows it
   * in the opened row. Unset or empty: the opened row shows `description` instead. */
  body?: string[];
}

/** A service photo: its `content/media/...` path (for the responsive variants), URL, size and alt text. */
export interface ServicePhoto {
  src: string;
  url: string;
  width: number | null;
  height: number | null;
  /** "" = decorative. */
  alt: string;
}

/** The first `limit` services, or all of them when `limit` is unset or 0. */
export function firstServices<T>(services: T[], limit: number | undefined): T[] {
  return limit ? services.slice(0, limit) : services;
}

/**
 * The heading level of a card's title: one level below the section's own heading. The section heading is an `h1`
 * when this is a page's first section (a page built from this section alone, like the engine's doctor example's
 * `/services`) and an `h2` otherwise (the home page), so the cards are `h2` / `h3`. The cards used to be `h3` under
 * an `h1`, a skipped level that `scripts/audit-headings.mjs` (blocking, and run on the doctor example in CI) fails.
 */
export function serviceCardHeading(as: "h1" | "h2" | undefined): "h2" | "h3" {
  return as === "h1" ? "h2" : "h3";
}

/**
 * The service's own icon when it is a PHOTO (a raster file with a known size), as a decorative `ServicePhoto`;
 * null for an SVG pictogram, a missing icon or the shared default. A site that stores its service photos as icons
 * (dr-deigmatias, from the fork whose only card was the photo card) keeps that photo card in the default layout.
 */
export function photoIcon(service: Pick<ServiceCard, "iconSrc" | "icon">): ServicePhoto | null {
  const icon = service.icon;
  if (!icon || !service.iconSrc || icon.url !== service.iconSrc || !icon.width) return null;
  if (!isOptimizableRaster(icon.src)) return null;
  return { ...icon, alt: "" };
}

/** The drawn size, in CSS pixels, of the icon card's round pictogram (`size-7`) and the photo panel's (`size-16`). */
const BADGE_GLYPH_PX = 28;
/** The free icon is drawn at the footprint of the circle it loses (`size-14`). */
const BADGE_GLYPH_FREE_PX = 56;
const PANEL_GLYPH_PX = 64;

/** What the section reads: its services and props, its accordion's shared `<details name>` and its messages. */
interface ServicesInput {
  services: ServiceCard[];
  layout: ServicesLayout;
  phoneLayout: ServicesPhoneLayout;
  kicker?: string;
  title?: string;
  /** The shared pictogram (its URL) of a service with no `icon` of its own. */
  defaultIcon?: string | null;
  /** The shared pictogram is shown with no frame (`defaultIconFrame: "free"`). Set only when free, never `false`. */
  defaultIconFree?: true;
  /** The shared pictogram keeps its framed box without the background (`defaultIconFrame: "plain"`). Set only when plain. */
  defaultIconPlain?: true;
  /** Show only the first N services; unset or 0 = all of them. */
  limit?: number;
  allServicesHref?: string | null;
  as?: "h1" | "h2";
  size?: SectionSizing | null;
  accordionName: string;
  messages: ServicesMessages;
  /** «Λίστα με σημάδια» only (RS-UI-V05): the one picture beside the list; set only when there is one. */
  sidePhoto?: ServicePhoto | null;
}

/** The section's words, read once by its component (`services.*`, `common.learnMore`, `homeSections.allServices`). */
interface ServicesMessages {
  kicker: string;
  learnMore: string;
  fullPage: string;
  allServices: string;
  duration: (minutes: number) => string;
  fullPageLabel: (name: string) => string;
}

/** What every card of one drawing shares. */
interface CardSetting {
  layout: ServicesLayout;
  /** The level of the cards' titles. */
  level: HeadingTag;
  /** «Γραμμές»: the card is one low row on a phone (`SERVICE_ROWS_*`). */
  rows: boolean;
  defaultIcon: string | null | undefined;
  /** The shared pictogram has no circle. */
  defaultIconFree: boolean;
  defaultIconPlain: boolean;
  accordionName: string;
  messages: ServicesMessages;
  recipes: RecipeMap;
}

/** `base` with the row tokens added when the cards are rows on a phone; `base` alone (today's string) otherwise. */
function withRows(base: string, rowTokens: string, rows: boolean): string {
  return rows ? `${base} ${rowTokens}` : base;
}

/** A card's title at its fixed level (its link, on a linked card, comes from the card's box). */
function cardTitle(id: string, name: string, className: string, level: HeadingTag, recipes: RecipeMap): Part {
  recipes[id] = { className, level };
  return { id, kind: "text", props: { role: "title", text: name } };
}

/** A card's box: a linked one's first text (its title) is the link stretched over the whole card. */
function cardBox(id: string, href: string | null | undefined, className: string, children: Part[], recipes: RecipeMap): Part {
  if (!href) {
    recipes[id] = className;
    return { id, kind: "box", children };
  }
  recipes[id] = { className, titleLink: SERVICE_LINK_CLASS };
  return { id, kind: "box", props: { link: { type: "link", href } }, children };
}

/** The parts' own icon closest to each of the old section's glyphs (what a customized copy would show). */
const GLYPH_ICONS: Record<PresetGlyph, PartIcon> = {
  "arrow-right": "lucide:arrow-right",
  "chevron-right": "lucide:arrow-right",
  "chevron-down": "lucide:arrow-right",
  "external-link": "lucide:globe",
  doctoranytime: "lucide:calendar-days",
  google: "lucide:globe",
};

/** One of the old section's glyphs (an arrow, a chevron), decorative or not as it was drawn. */
export function glyphPart(id: string, glyph: PresetGlyph, className: string, hidden: boolean, recipes: RecipeMap): Part {
  recipes[id] = { className, glyph, glyphHidden: hidden };
  return { id, kind: "icon", props: { icon: GLYPH_ICONS[glyph] } };
}

/**
 * A service's pictogram, decorative (the card's title names the service), and never preloaded (plan 36 PERF §5.1):
 * a raster photo through its small responsive variants (a 28 px circle loads a 400 px AVIF, not the original); an
 * SVG pictogram as a plain lazy `<img>` with its drawn size, so the card does not shift when it arrives.
 */
function pictogram(id: string, url: string, image: ServicePhoto | null | undefined, sizePx: number, className: string, recipes: RecipeMap): Part {
  const isPhoto = image && image.url === url && image.width && isOptimizableRaster(image.src);
  if (isPhoto) {
    recipes[id] = { className, sizes: `${sizePx}px` };
    return { id, kind: "image", props: { src: image.src, decorative: true } };
  }
  recipes[id] = { className, plainSize: sizePx };
  return { id, kind: "image", props: { src: url, decorative: true } };
}

/** A photo filling its panel, cropped (or, when `fill` is off, drawn at its own shape from its width and height). */
function panelPhoto(id: string, photo: ServicePhoto, alt: string, sizes: string, className: string, fill: boolean, recipes: RecipeMap): Part {
  recipes[id] = { className, sizes, fill };
  return { id, kind: "image", props: { src: photo.src, alt, decorative: alt === "" } };
}

/** A photo panel's pictogram, centred on the tinted panel (a service without a photo). */
function panelGlyph(id: string, url: string, service: ServiceCard, recipes: RecipeMap): Part {
  const glyph = pictogram(`${id}-glyph`, url, service.icon, PANEL_GLYPH_PX, SERVICE_PANEL_GLYPH_CLASS, recipes);
  return taggedBox(id, "span", SERVICE_PANEL_GLYPH_BOX_CLASS, [glyph], recipes);
}

/**
 * How a service photo is drawn in its panel. Framed: today's panel and cropped, filled image (a linked card's image zooms).
 * «Free»: the whole photo, no frame and no zoom; at its own shape and never larger than its own size when its size is
 * known (on a phone row the image is a square of at most 96 px, width and height, the whole photo inside it); a photo of
 * unknown size keeps the filled shape box.
 */
interface PhotoLook {
  wrap: string;
  image: string;
  fill: boolean;
}
function photoLook(photo: ServicePhoto, free: boolean, linked: boolean, plain: boolean): PhotoLook {
  // «Χωρίς φόντο»: the framed panel (shape, clip, crop, zoom) minus its background fill.
  if (!free) return { wrap: plain ? withoutFrameBackground(SERVICE_IMAGE_WRAP_CLASS) : SERVICE_IMAGE_WRAP_CLASS, image: linked ? SERVICE_IMAGE_LINKED_CLASS : SERVICE_IMAGE_CLASS, fill: true };
  if (photo.width && photo.height) return { wrap: SERVICE_IMAGE_WRAP_FREE_CLASS, image: FREE_PHOTO_CLASS, fill: false };
  return { wrap: SERVICE_IMAGE_WRAP_FREE_FILL_CLASS, image: SERVICE_IMAGE_FREE_FILL_CLASS, fill: true };
}

/** The duration line and, on a linked card, the hidden «learn more» cue; both left out of a phone row. */
function cardFooter(id: string, service: ServiceCard, setting: CardSetting): Part[] {
  const { rows, messages, recipes } = setting;
  const parts: Part[] = [];
  if (service.duration) {
    parts.push(taggedText(`${id}-duration`, messages.duration(service.duration), withRows(SERVICE_DURATION_CLASS, SERVICE_ROWS_HIDDEN_CLASS, rows), recipes));
  }
  if (service.href) {
    const cue = [wordsPart(`${id}-more-words`, messages.learnMore, recipes), glyphPart(`${id}-more-arrow`, "arrow-right", SERVICE_ARROW_CLASS, false, recipes)];
    recipes[`${id}-more`] = { className: withRows(SERVICE_MORE_CLASS, SERVICE_ROWS_HIDDEN_CLASS, rows), tag: "span", attributes: { "aria-hidden": "true" } };
    parts.push({ id: `${id}-more`, kind: "box", children: cue });
  }
  return parts;
}

/** The card's description paragraph: nothing at all (no empty `<p>`) when the description has no text. */
function descriptionParts(id: string, service: ServiceCard, className: string, recipes: RecipeMap, tag?: RecipeTag): Part[] {
  if (service.description.trim() === "") return [];
  return [taggedText(id, service.description, className, recipes, tag)];
}

/**
 * The photo card (ported from the dr-deigmatias fork, 2026-09-27): a full-width 4:3 panel above a `p-7` body. The
 * panel shows the service's photo, cropped; without one, its pictogram (else the shared one) centred on the tinted
 * panel; with neither, the tinted panel alone, so every card in the row lines up.
 */
function photoCard(id: string, service: ServiceCard, setting: CardSetting, free: boolean, plain: boolean): Part {
  const { rows, recipes } = setting;
  const iconSrc = service.iconSrc ?? setting.defaultIcon;
  const panel: Part[] = [];
  // The panel with no photo is the tinted stand-in for it, not the icon's frame: it keeps today's classes.
  let wrapClass = SERVICE_IMAGE_WRAP_CLASS;
  if (service.photo) {
    const look = photoLook(service.photo, free, Boolean(service.href), plain);
    // A free photo of known size in a phone row: a square of the row's width, centred (filled ones already keep the square).
    const ownSizeRow = rows && !look.fill;
    wrapClass = withRows(look.wrap, SERVICE_ROWS_FREE_WRAP_CLASS, ownSizeRow);
    const imageClass = withRows(look.image, SERVICE_ROWS_FREE_PHOTO_CLASS, ownSizeRow);
    panel.push(panelPhoto(`${id}-photo`, service.photo, service.photo.alt, rows ? SERVICE_ROWS_PHOTO_SIZES : SERVICE_PHOTO_SIZES, imageClass, look.fill, recipes));
  } else if (iconSrc) {
    panel.push(panelGlyph(`${id}-panel-glyph`, iconSrc, service, recipes));
  }
  const body = [
    cardTitle(`${id}-title`, service.name, withRows(SERVICE_PHOTO_TITLE_CLASS, SERVICE_ROWS_TITLE_CLASS, rows), setting.level, recipes),
    ...descriptionParts(`${id}-text`, service, withRows(SERVICE_CARD_TEXT_CLASS, SERVICE_ROWS_TEXT_CLASS, rows), recipes),
    ...cardFooter(id, service, setting),
  ];
  const children = [
    taggedBox(`${id}-panel`, "div", withRows(wrapClass, SERVICE_ROWS_IMAGE_WRAP_CLASS, rows), panel, recipes),
    taggedBox(`${id}-body`, "div", withRows(SERVICE_PHOTO_BODY_CLASS, SERVICE_ROWS_BODY_CLASS, rows), body, recipes),
  ];
  const className = withRows(service.href ? SERVICE_PHOTO_CARD_LINKED_CLASS : SERVICE_PHOTO_CARD_CLASS, SERVICE_ROWS_PHOTO_CARD_CLASS, rows);
  return cardBox(id, service.href, className, children, recipes);
}

/** Today's card (the default layout): the round pictogram, the title, the text. A photo stored as the icon is
 * drawn as the photo card instead (`photoIcon`): a photo squeezed into a 28 px circle shows nothing. */
function iconCard(id: string, service: ServiceCard, setting: CardSetting): Part {
  const iconPhoto = photoIcon(service);
  // A photo stored as the icon follows `iconFrame`, as the badge does.
  if (iconPhoto) return photoCard(id, { ...service, photo: iconPhoto }, setting, service.iconFree === true, service.iconPlain === true);
  const { rows, recipes } = setting;
  const iconSrc = service.iconSrc ?? setting.defaultIcon;
  // The service's own icon follows its own `iconFrame` (framed or free); only a service with none follows `defaultIconFrame`.
  const free = service.iconSrc ? service.iconFree === true : setting.defaultIconFree;
  const plain = service.iconSrc ? service.iconPlain === true : setting.defaultIconPlain;
  const children: Part[] = [];
  if (iconSrc) {
    const glyph = free
      ? pictogram(`${id}-glyph`, iconSrc, service.icon, BADGE_GLYPH_FREE_PX, SERVICE_BADGE_GLYPH_FREE_CLASS, recipes)
      : pictogram(`${id}-glyph`, iconSrc, service.icon, BADGE_GLYPH_PX, SERVICE_BADGE_GLYPH_CLASS, recipes);
    // «Χωρίς φόντο»: the framed circle (size, shape, hover scale) minus its background fill.
    const framedLinkedBadge = plain ? withoutFrameBackground(SERVICE_ICON_LINKED_CLASS) : SERVICE_ICON_LINKED_CLASS;
    const framedUnlinkedBadge = plain ? withoutFrameBackground(SERVICE_ICON_CLASS) : SERVICE_ICON_CLASS;
    const linkedBadge = free ? SERVICE_ICON_LINKED_FREE_CLASS : framedLinkedBadge;
    const unlinkedBadge = free ? SERVICE_ICON_FREE_CLASS : framedUnlinkedBadge;
    const badgeClass = withRows(service.href ? linkedBadge : unlinkedBadge, SERVICE_ROWS_ICON_CLASS, rows);
    children.push(taggedBox(`${id}-badge`, "span", badgeClass, [glyph], recipes));
  }
  const titleRowTokens = `${SERVICE_ROWS_ICON_TEXT_CLASS} ${SERVICE_ROWS_TITLE_CLASS}`;
  const textRowTokens = `${SERVICE_ROWS_ICON_TEXT_CLASS} ${SERVICE_ROWS_TEXT_CLASS}`;
  children.push(
    cardTitle(`${id}-title`, service.name, withRows(SERVICE_CARD_TITLE_CLASS, titleRowTokens, rows), setting.level, recipes),
    ...descriptionParts(`${id}-text`, service, withRows(SERVICE_CARD_TEXT_CLASS, textRowTokens, rows), recipes),
    ...cardFooter(id, service, setting),
  );
  const className = withRows(service.href ? SERVICE_CARD_LINKED_CLASS : SERVICE_CARD_CLASS, SERVICE_ROWS_ICON_CARD_CLASS, rows);
  return cardBox(id, service.href, className, children, recipes);
}

/** One compact-list row: the name (and the duration), with a chevron when the row leads to the service's page. */
function compactRow(id: string, service: ServiceCard, setting: CardSetting): Part {
  const { messages, recipes } = setting;
  const text: Part[] = [cardTitle(`${id}-title`, service.name, SERVICE_ROW_TITLE_CLASS, setting.level, recipes)];
  if (service.duration) text.push(taggedText(`${id}-duration`, messages.duration(service.duration), SERVICE_ROW_DURATION_CLASS, recipes));
  const children = [taggedBox(`${id}-text`, "div", SERVICE_ROW_TEXT_BOX_CLASS, text, recipes)];
  if (service.href) children.push(glyphPart(`${id}-chevron`, "chevron-right", SERVICE_ROW_CHEVRON_CLASS, true, recipes));
  return cardBox(id, service.href, service.href ? SERVICE_ROW_LINKED_CLASS : SERVICE_ROW_CLASS, children, recipes);
}

/** The accordion panel's photo card: the photo, else the pictogram, in a 4:3 frame — a link out of the tab order and
 * hidden from screen readers when the service has a page (its «Περισσότερα» link is the one tab stop). */
function accordionImage(id: string, service: ServiceCard, setting: CardSetting): Part {
  const { recipes } = setting;
  // A photo stored as the icon counts as the photo, as in the default layout (`photoIcon`).
  const photo = service.photo ?? photoIcon(service);
  const iconSrc = service.iconSrc ?? setting.defaultIcon;
  const frame: Part[] = [];
  // A photo that is the icon follows `iconFrame`; the tinted stand-in for a missing photo keeps today's box.
  let outerClass = SERVICE_ACCORDION_IMAGE_CLASS;
  let frameClass = SERVICE_ACCORDION_IMAGE_FRAME_CLASS;
  if (photo) {
    const free = service.photo ? service.photoFree === true : service.iconFree === true;
    const sized = Boolean(photo.width && photo.height);
    const plain = service.photo ? service.photoPlain === true : service.iconPlain === true;
    if (plain && !free) frameClass = withoutFrameBackground(frameClass);
    if (free) {
      outerClass = SERVICE_ACCORDION_IMAGE_FREE_CLASS;
      frameClass = sized ? SERVICE_ACCORDION_IMAGE_FRAME_FREE_CLASS : SERVICE_ACCORDION_IMAGE_FRAME_FREE_FILL_CLASS;
    }
    const imageClass = !free ? SERVICE_IMAGE_CLASS : sized ? FREE_PHOTO_CLASS : SERVICE_IMAGE_FREE_FILL_CLASS;
    frame.push(panelPhoto(`${id}-photo`, photo, service.href ? "" : photo.alt, SERVICE_ACCORDION_IMAGE_SIZES, imageClass, !free || !sized, recipes));
  } else if (iconSrc) {
    frame.push(panelGlyph(`${id}-panel-glyph`, iconSrc, service, recipes));
  }
  const picture = taggedBox(`${id}-frame`, "span", frameClass, frame, recipes);
  if (!service.href) return taggedBox(`${id}-image`, "div", outerClass, [picture], recipes);
  recipes[`${id}-image`] = { className: outerClass, tag: "a", pageLink: true, tabIndex: -1, ariaHidden: true };
  return { id: `${id}-image`, kind: "box", props: { link: { type: "link", href: service.href } }, children: [picture] };
}

/** The accordion panel's text column: the duration, the page text (else the description), the «Περισσότερα →» link. */
function accordionText(id: string, service: ServiceCard, setting: CardSetting): Part {
  const { messages, recipes } = setting;
  const body = service.body ?? [];
  const paragraphs = body.length > 0 ? body : [service.description];
  const parts: Part[] = [];
  if (service.duration) parts.push(taggedText(`${id}-duration`, messages.duration(service.duration), SERVICE_ACCORDION_DURATION_CLASS, recipes));
  recipes[`${id}-page-text`] = {
    className: SERVICE_ACCORDION_TEXT_BOX_CLASS,
    rich: { subheadingClassName: SERVICE_ACCORDION_SUBHEADING_CLASS, subheadingLevel: childHeading(setting.level), paragraphs: () => paragraphs },
  };
  parts.push({ id: `${id}-page-text`, kind: "rich", props: { text: paragraphs.join("\n\n") } });
  if (service.href) {
    const words = [wordsPart(`${id}-more-words`, messages.fullPage, recipes), glyphPart(`${id}-more-arrow`, "arrow-right", SERVICE_ACCORDION_MORE_ARROW_CLASS, true, recipes)];
    // The link's name carries the service's name: «Περισσότερα» alone would say the same for every row.
    const ariaLabel = messages.fullPageLabel(service.name);
    recipes[`${id}-more-link`] = { className: SERVICE_ACCORDION_MORE_LINK_CLASS, tag: "a", pageLink: true, ariaLabel };
    const link: Part = { id: `${id}-more-link`, kind: "box", props: { link: { type: "link", href: service.href } }, children: words };
    parts.push(taggedBox(`${id}-more`, "p", SERVICE_ACCORDION_MORE_BOX_CLASS, [link], recipes));
  }
  return taggedBox(`${id}-column`, "div", SERVICE_ACCORDION_BODY_CLASS, parts, recipes);
}

/**
 * One accordion row (`<details>`, no script): the summary names the service (a heading at the cards' level) with
 * its description on one line; the panel shows the service's photo card, its page text and a small «Περισσότερα →»
 * link. The rows of one section share a `<details name>`, so opening one closes the others.
 */
function accordionRow(id: string, service: ServiceCard, setting: CardSetting): Part {
  const { recipes } = setting;
  const summary = taggedBox(
    `${id}-summary`,
    "summary",
    SERVICE_ACCORDION_SUMMARY_CLASS,
    [
      cardTitle(`${id}-title`, service.name, SERVICE_ACCORDION_TITLE_CLASS, setting.level, recipes),
      ...descriptionParts(`${id}-text`, service, SERVICE_ACCORDION_TEXT_CLASS, recipes, "span"),
      glyphPart(`${id}-chevron`, "chevron-down", SERVICE_ACCORDION_CHEVRON_CLASS, true, recipes),
    ],
    recipes,
  );
  const panel = taggedBox(`${id}-panel`, "div", SERVICE_ACCORDION_PANEL_CLASS, [accordionImage(id, service, setting), accordionText(id, service, setting)], recipes);
  recipes[id] = { className: SERVICE_ACCORDION_CLASS, tag: "details", attributes: { name: setting.accordionName } };
  return { id, kind: "box", children: [summary, panel] };
}

/**
 * The «Φωτογραφίες με τίτλο» tile (RS-UI-S02): the service's own photo filling a large tile, the fixed fade over it and the title
 * with a hidden «learn more» cue (only with a page) at the foot; the description is not drawn, so the link's name is the title. A
 * service without a photo is a tinted tile with the title in the page's text colour, no fade.
 */
function photoTile(id: string, service: ServiceCard, setting: CardSetting): Part {
  const { messages, recipes } = setting;
  const photo = service.photo ?? null;
  const picture = photo
    ? [
        panelPhoto(`${id}-photo`, photo, photo.alt, SERVICE_TILE_PHOTO_SIZES, SERVICE_TILE_PHOTO_CLASS, true, recipes),
        photoFadeLayer(`${id}-fade`, recipes),
      ]
    : [];
  const titleClass = photo ? PHOTO_FADE_TITLE_CLASS : SERVICE_TILE_PLAIN_TITLE_CLASS;
  const words = [cardTitle(`${id}-title`, service.name, titleClass, setting.level, recipes)];
  if (service.href) {
    const cue = [wordsPart(`${id}-more-words`, messages.learnMore, recipes), glyphPart(`${id}-more-arrow`, "arrow-right", SERVICE_ARROW_CLASS, false, recipes)];
    recipes[`${id}-more`] = { className: SERVICE_TILE_MORE_CLASS, tag: "span", attributes: { "aria-hidden": "true" } };
    words.push({ id: `${id}-more`, kind: "box", children: cue });
  }
  const children = [...picture, taggedBox(`${id}-text`, "div", SERVICE_TILE_TEXT_CLASS, words, recipes)];
  let className = SERVICE_TILE_PLAIN_CLASS;
  if (photo) className = service.href ? SERVICE_TILE_LINKED_CLASS : SERVICE_TILE_CLASS;
  return cardBox(id, service.href, className, children, recipes);
}

/** One service in the chosen layout. */
function layoutCard(id: string, service: ServiceCard, index: number, setting: CardSetting): Part {
  switch (setting.layout) {
    case "photo-cards":
      return photoCard(id, service, setting, service.photoFree === true, service.photoPlain === true);
    case "compact-list":
      return compactRow(id, service, setting);
    case "accordion":
      return accordionRow(id, service, setting);
    case "icon-cards":
      return iconCard(id, service, setting);
    case "photo-tiles":
      return photoTile(id, service, setting);
    case "ticked":
      return tickedRow(lookCard(id, service, index, setting));
    case "paired":
      return pairedCard(lookCard(id, service, index, setting));
    case "alternating":
      return alternatingRow(lookCard(id, service, index, setting));
    case "mosaic":
      return mosaicTile(lookCard(id, service, index, setting));
  }
}

/** What a newer look's card builder reads (`services-looks.ts`). */
function lookCard(id: string, service: ServiceCard, index: number, { level, messages, recipes }: CardSetting): LookCard {
  return { id, service, index, level, learnMore: messages.learnMore, learnMoreName: messages.fullPageLabel(service.name), recipes };
}

/** One service in the chosen layout, fading in after the ones before it. */
function revealedCard(id: string, service: ServiceCard, index: number, setting: CardSetting): Part {
  const card = layoutCard(id, service, index, setting);
  setting.recipes[`${id}-reveal`] = { className: "", tag: "reveal", delay: staggerDelay(index, SERVICE_REVEAL_STAGGER), onlyChild: true };
  return { id: `${id}-reveal`, kind: "box", children: [card] };
}

/** The cards of one grid, bound to the site's services list, in the grid of their layout and count. */
function cardGrid(id: string, services: ServiceCard[], gridClass: string, setting: CardSetting): Part {
  const cards = services.map((service, index) => revealedCard(`${id}-${index}`, service, index, setting));
  setting.recipes[id] = { className: gridClass, tag: "div" };
  return { id, kind: "list", props: { source: "services" }, children: cards };
}

/**
 * One group's box: its heading (when it names one) one level under the section's, and its cards one further down;
 * the cards under no group heading stay one level under the section's, so no level is skipped.
 */
function groupBox(id: string, group: ServiceGroup<ServiceCard>, groupLevel: HeadingTag, gridClass: string, setting: CardSetting): Part {
  const children: Part[] = [];
  let cardSetting = setting;
  if (group.heading) {
    children.push(cardTitle(`${id}-heading`, group.heading, SERVICES_GROUP_HEADING_CLASS, groupLevel, setting.recipes));
    cardSetting = { ...setting, level: childHeading(groupLevel) };
  }
  children.push(cardGrid(`${id}-cards`, group.items, `${SERVICES_GROUP_GRID_SPACE_CLASS} ${gridClass}`, cardSetting));
  return taggedBox(id, "div", SERVICES_GROUP_CLASS, children, setting.recipes);
}

/** The section as a part tree, or null with no service to show (it then draws nothing). */
export function servicesPreset(input: ServicesInput): PresetTree | null {
  const { layout, phoneLayout, kicker, title, as, size, messages } = input;
  const services = firstServices(input.services, input.limit);
  if (services.length === 0) return null;
  const recipes: RecipeMap = { services: SERVICES_SECTION_CLASS };
  const rows = hasPhoneRows(layout, phoneLayout);
  const gridOf = (count: number) => servicesGridClass(layout, count, size?.phone === "small", rows);
  const setting: CardSetting = { layout, level: serviceCardHeading(as), rows, defaultIcon: input.defaultIcon, defaultIconFree: input.defaultIconFree === true, defaultIconPlain: input.defaultIconPlain === true, accordionName: input.accordionName, messages, recipes };
  const groups = groupServices(services);
  const grouped = groups.some((group) => group.heading !== null);
  const groupLevel = childHeading(as ?? "h2");
  const lists = grouped
    ? groups.map((group, index) => groupBox(`services-group-${index}`, group, groupLevel, gridOf(group.items.length), setting))
    : [cardGrid("services-cards", services, `${SERVICES_GRID_SPACE_CLASS} ${gridOf(services.length)}`, setting)];
  const listed = layout === "ticked" ? tickedSplit(lists, input.sidePhoto ?? null, recipes) : lists;
  const children: Part[] = [
    sectionHeadingBox("services-heading", { kicker: kicker || messages.kicker, title }, recipes),
    sizeScopeBox("services-size", size ?? null, listed, recipes),
  ];
  // Only a list that really leaves services out links to the full one.
  const allLink = services.length < input.services.length ? input.allServicesHref : null;
  if (allLink) {
    const link = layout === "photo-tiles" ? allServicesLink : allServicesBox;
    children.push(link(allLink, messages.allServices, recipes));
  }
  return { tree: { id: "services", kind: "box", children }, recipes };
}

/** The «all services» link of a shortened list, under the cards. */
function allServicesBox(href: string, label: string, recipes: RecipeMap): Part {
  recipes["services-all-link"] = { className: SERVICES_ALL_BUTTON_CLASS, pageLink: true };
  const button: Part = { id: "services-all-link", kind: "button", props: { label, target: { type: "link", href }, look: "outline", icon: "lucide:arrow-right" } };
  return taggedBox("services-all", "div", SERVICES_ALL_BOX_CLASS, [button], recipes);
}

/** The same link under the photo tiles (RS-UI-S02): plain underlined words, a link to a page of this site, never prefetched. */
function allServicesLink(href: string, label: string, recipes: RecipeMap): Part {
  const link = linkedBox("services-all-link", href, false, SERVICES_ALL_PLAIN_LINK_CLASS, [wordsPart("services-all-words", label, recipes)], recipes);
  recipes["services-all-link"] = { ...(recipes["services-all-link"] as Recipe), pageLink: true };
  return taggedBox("services-all", "div", SERVICES_ALL_BOX_CLASS, [link], recipes);
}

/**
 * The pictures the cards draw, by the name their image parts use: a photo (or a photo stored as the icon) by its
 * media path, with its URL and size as the registry resolved them; a pictogram the section knows only by its URL
 * (a service's SVG icon, the shared one) by that URL.
 */
export function servicesPictureData(services: readonly ServiceCard[], defaultIcon: string | null | undefined): PartsData {
  const urls = new Map<string, string>();
  const sizes = new Map<string, { width: number; height: number }>();
  const addUrl = (url: string | null | undefined) => {
    if (url && !urls.has(url)) urls.set(url, url);
  };
  for (const service of services) {
    for (const picture of [service.photo, service.icon]) {
      if (!picture) continue;
      urls.set(picture.src, picture.url);
      if (picture.width && picture.height) sizes.set(picture.src, { width: picture.width, height: picture.height });
    }
  }
  for (const service of services) addUrl(service.iconSrc);
  addUrl(defaultIcon);
  return {
    ...NO_SITE_DATA,
    mediaUrl: (path) => (typeof path === "string" ? (urls.get(path) ?? null) : null),
    mediaDimensions: (path) => (typeof path === "string" ? (sizes.get(path) ?? null) : null),
  };
}
