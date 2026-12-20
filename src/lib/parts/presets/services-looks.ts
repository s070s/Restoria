import type { HeadingTag } from "@/lib/heading-level";
import { softTintClass } from "@/lib/soft-tints";
import {
  SERVICE_ALTERNATING_ALONE_CLASS,
  SERVICE_ALTERNATING_CLASS,
  SERVICE_ALTERNATING_IMAGE_CLASS,
  SERVICE_ALTERNATING_IMAGE_SIZES,
  SERVICE_ALTERNATING_LINK_CLASS,
  SERVICE_ALTERNATING_PICTURE_CLASS,
  SERVICE_ALTERNATING_PICTURE_LATER_CLASS,
  SERVICE_ALTERNATING_TEXT_CLASS,
  SERVICE_ALTERNATING_TITLE_CLASS,
  SERVICE_ALTERNATING_WORDS_CLASS,
  SERVICE_MOSAIC_IMAGE_CLASS,
  SERVICE_MOSAIC_IMAGE_SIZES,
  SERVICE_MOSAIC_PHOTO_TITLE_CLASS,
  SERVICE_MOSAIC_TEXT_BOX_CLASS,
  SERVICE_MOSAIC_TEXT_CLASS,
  SERVICE_MOSAIC_TILE_CLASS,
  SERVICE_MOSAIC_TITLE_CLASS,
  SERVICE_PAIR_CLASS,
  SERVICE_PAIR_IMAGE_CLASS,
  SERVICE_PAIR_IMAGE_SIZES,
  SERVICE_PAIR_LINK_CLASS,
  SERVICE_PAIR_PHOTO_CLASS,
  SERVICE_PAIR_PHOTO_LATER_CLASS,
  SERVICE_PAIR_TEXT_CLASS,
  SERVICE_PAIR_TINT_CLASS,
  SERVICE_PAIR_TITLE_CLASS,
  SERVICE_TICK_LINK_CLASS,
  SERVICE_TICK_MARK_CLASS,
  SERVICE_TICK_PANEL_CLASS,
  SERVICE_TICK_ROW_CLASS,
  SERVICE_TICK_SUMMARY_CLASS,
  SERVICE_TICK_TEXT_CLASS,
  SERVICE_TICK_TITLE_CLASS,
  SERVICES_TICKED_ALONE_CLASS,
  SERVICES_TICKED_IMAGE_CLASS,
  SERVICES_TICKED_IMAGE_SIZES,
  SERVICES_TICKED_PICTURE_CLASS,
  SERVICES_TICKED_SPLIT_CLASS,
} from "../recipes";
import type { Part } from "../schema";
import { linkedBox, taggedBox, taggedText } from "./inline-parts";
import { openRow } from "./open-row";
import type { ServiceCard, ServicePhoto } from "./services";
import { outlineLinkButton, photoFadeLayer, type RecipeMap } from "./shared";

/*
 * The services' newer looks (the RS-UI-V rows): each builds its own cards from the same service data `services.ts` reads.
 */

/** One service handed to a look's card builder. */
export interface LookCard {
  id: string;
  service: ServiceCard;
  /** The service's place in its grid, for looks that alternate. */
  index: number;
  /** The level of the card's title. */
  level: HeadingTag;
  learnMore: string;
  /** The page link's name for screen readers: it carries the service's name. */
  learnMoreName: string;
  recipes: RecipeMap;
}

/** The button to the service's page, never prefetched like the services' other links; null for a service without one. */
function pageButton({ learnMore, learnMoreName, service, recipes }: LookCard, id: string, className: string): Part | null {
  const button = outlineLinkButton(id, learnMore, service.href ?? undefined, className, recipes);
  // The link's name carries the service's name: the visible words alone would say the same for every row.
  if (button) recipes[id] = { className, pageLink: true, ariaLabel: learnMoreName };
  return button;
}

/**
 * «Λίστα με σημάδια» (RS-UI-V05): one row per service, a tick and its name, opening to its description and a button to its
 * page. The rows open independently.
 */
export function tickedRow(card: LookCard): Part {
  const { id, service, level, recipes } = card;
  recipes[`${id}-mark`] = { className: SERVICE_TICK_MARK_CLASS, tag: "fragment" };
  const mark: Part = { id: `${id}-mark`, kind: "icon", props: { icon: "lucide:check" } };
  recipes[`${id}-title`] = { className: SERVICE_TICK_TITLE_CLASS, level };
  const title: Part = { id: `${id}-title`, kind: "text", props: { role: "title", text: service.name } };
  const panel: Part[] = [];
  if (service.description) panel.push(taggedText(`${id}-text`, service.description, SERVICE_TICK_TEXT_CLASS, recipes));
  const button = pageButton(card, `${id}-link`, SERVICE_TICK_LINK_CLASS);
  if (button) panel.push(button);
  const classes = { row: SERVICE_TICK_ROW_CLASS, summary: SERVICE_TICK_SUMMARY_CLASS, panel: SERVICE_TICK_PANEL_CLASS };
  return openRow(id, [mark, title], panel, classes, recipes);
}

/** The photo's half of a pair: the service's photo, or a second tint block without one. */
function pairPicture({ id, service, index, recipes }: LookCard): Part {
  const order = index % 2 === 1 ? ` ${SERVICE_PAIR_PHOTO_LATER_CLASS}` : "";
  const photo = service.photo ?? null;
  if (!photo) return taggedBox(`${id}-photo`, "div", `${SERVICE_PAIR_TINT_CLASS} ${softTintClass(index + 1)}${order}`, [], recipes);
  recipes[`${id}-image`] = {
    className: SERVICE_PAIR_IMAGE_CLASS,
    sizes: SERVICE_PAIR_IMAGE_SIZES,
    picture: { url: photo.url, width: photo.width, height: photo.height, fill: true },
  };
  const image: Part = { id: `${id}-image`, kind: "image", props: { src: photo.src, alt: photo.alt, decorative: photo.alt === "" } };
  return taggedBox(`${id}-photo`, "div", `${SERVICE_PAIR_PHOTO_CLASS}${order}`, [image], recipes);
}

/**
 * «Φωτογραφία και χρώμα» (RS-UI-V09): one service as two equal cards, its photo and a soft tint card with the name at the top
 * and the text and page button at the bottom. The photo is always first in the markup; from `md` every second pair swaps sides.
 */
export function pairedCard(card: LookCard): Part {
  const { id, service, index, level, recipes } = card;
  recipes[`${id}-title`] = { className: SERVICE_PAIR_TITLE_CLASS, level };
  const title: Part = { id: `${id}-title`, kind: "text", props: { role: "title", text: service.name } };
  const words: Part[] = [];
  if (service.description) words.push(taggedText(`${id}-text`, service.description, SERVICE_PAIR_TEXT_CLASS, recipes));
  const button = pageButton(card, `${id}-link`, SERVICE_PAIR_LINK_CLASS);
  if (button) words.push(button);
  const foot = taggedBox(`${id}-words`, "div", "", words, recipes);
  const tint = taggedBox(`${id}-tint`, "div", `${SERVICE_PAIR_TINT_CLASS} ${softTintClass(index)}`, [title, foot], recipes);
  return taggedBox(id, "div", SERVICE_PAIR_CLASS, [pairPicture(card), tint], recipes);
}

/** The name, description and page button of one alternating row. */
function alternatingWords(card: LookCard): Part {
  const { id, service, level, recipes } = card;
  recipes[`${id}-title`] = { className: SERVICE_ALTERNATING_TITLE_CLASS, level };
  const words: Part[] = [{ id: `${id}-title`, kind: "text", props: { role: "title", text: service.name } }];
  if (service.description) words.push(taggedText(`${id}-text`, service.description, SERVICE_ALTERNATING_TEXT_CLASS, recipes));
  const button = pageButton(card, `${id}-link`, SERVICE_ALTERNATING_LINK_CLASS);
  if (button) words.push(button);
  return taggedBox(`${id}-words`, "div", SERVICE_ALTERNATING_WORDS_CLASS, words, recipes);
}

/**
 * «Εναλλάξ με φωτογραφία» (RS-UI-V11): one service as a row of a large rounded picture and its words. The picture is always
 * first in the markup; from `md` every second row swaps sides. Without a photo the words stand alone, centred.
 */
export function alternatingRow(card: LookCard): Part {
  const { id, service, index, recipes } = card;
  const photo = service.photo ?? null;
  if (!photo) return taggedBox(id, "div", SERVICE_ALTERNATING_ALONE_CLASS, [alternatingWords(card)], recipes);
  recipes[`${id}-image`] = {
    className: SERVICE_ALTERNATING_IMAGE_CLASS,
    sizes: SERVICE_ALTERNATING_IMAGE_SIZES,
    picture: { url: photo.url, width: photo.width, height: photo.height, fill: true },
  };
  const image: Part = { id: `${id}-image`, kind: "image", props: { src: photo.src, alt: photo.alt, decorative: photo.alt === "" } };
  const order = index % 2 === 1 ? ` ${SERVICE_ALTERNATING_PICTURE_LATER_CLASS}` : "";
  const picture = taggedBox(`${id}-picture`, "div", `${SERVICE_ALTERNATING_PICTURE_CLASS}${order}`, [image], recipes);
  return taggedBox(id, "div", SERVICE_ALTERNATING_CLASS, [picture, alternatingWords(card)], recipes);
}

/** The kinds of «Μωσαϊκό»'s tiles in their fixed order, which then starts again. */
export const MOSAIC_PATTERN = ["photo", "tint", "text", "text", "photo", "tint"] as const;
type MosaicKind = (typeof MOSAIC_PATTERN)[number];

export function mosaicKind(index: number): MosaicKind {
  return MOSAIC_PATTERN[index % MOSAIC_PATTERN.length];
}

/** A tile's name, a heading at the cards' level. */
function mosaicTitle({ id, service, level, recipes }: LookCard, className: string): Part {
  recipes[`${id}-title`] = { className, level };
  return { id: `${id}-title`, kind: "text", props: { role: "title", text: service.name } };
}

/** The photo tile's content: the picture filling it, the fixed fade over the picture, the name over the fade. */
function mosaicPhoto(card: LookCard, photo: ServicePhoto): Part[] {
  const { id, recipes } = card;
  recipes[`${id}-image`] = {
    className: SERVICE_MOSAIC_IMAGE_CLASS,
    sizes: SERVICE_MOSAIC_IMAGE_SIZES,
    picture: { url: photo.url, width: photo.width, height: photo.height, fill: true },
  };
  const image: Part = { id: `${id}-image`, kind: "image", props: { src: photo.src, alt: photo.alt, decorative: photo.alt === "" } };
  return [image, photoFadeLayer(`${id}-fade`, recipes), mosaicTitle(card, SERVICE_MOSAIC_PHOTO_TITLE_CLASS)];
}

/** A tint or text tile's content: the name and a few lines of the description. */
function mosaicWords(card: LookCard): Part[] {
  const { id, service, recipes } = card;
  const words = [mosaicTitle(card, SERVICE_MOSAIC_TITLE_CLASS)];
  if (service.description) words.push(taggedText(`${id}-text`, service.description, SERVICE_MOSAIC_TEXT_CLASS, recipes));
  return words;
}

/** A tile's box: with a page the whole tile is its link, never prefetched like the services' other links. */
function mosaicBox({ id, service, recipes }: LookCard, className: string, children: Part[]): Part {
  if (!service.href) return taggedBox(id, "div", className, children, recipes);
  const tile = linkedBox(id, service.href, false, className, children, recipes);
  recipes[id] = { className, tag: "a", pageLink: true };
  return tile;
}

/**
 * «Μωσαϊκό» (RS-UI-V13): one service as a square tile whose kind comes from its place in the fixed pattern. A photo place
 * whose service has no photo draws the tint tile.
 */
export function mosaicTile(card: LookCard): Part {
  const photo = card.service.photo ?? null;
  const kind = mosaicKind(card.index);
  if (kind === "photo" && photo) return mosaicBox(card, SERVICE_MOSAIC_TILE_CLASS, mosaicPhoto(card, photo));
  const surface = kind === "text" ? SERVICE_MOSAIC_TEXT_BOX_CLASS : softTintClass(card.index);
  return mosaicBox(card, `${SERVICE_MOSAIC_TILE_CLASS} ${surface}`, mosaicWords(card));
}

/** The ticked lists beside the section's one picture from `md` (a phone shows none), or centred alone without one. */
export function tickedSplit(lists: Part[], photo: ServicePhoto | null, recipes: RecipeMap): Part[] {
  if (!photo) return [taggedBox("services-ticked", "div", SERVICES_TICKED_ALONE_CLASS, lists, recipes)];
  recipes["services-ticked-image"] = {
    className: SERVICES_TICKED_IMAGE_CLASS,
    sizes: SERVICES_TICKED_IMAGE_SIZES,
    picture: { url: photo.url, width: photo.width, height: photo.height, fill: true },
  };
  const image: Part = { id: "services-ticked-image", kind: "image", props: { src: photo.src, alt: photo.alt, decorative: photo.alt === "" } };
  const column = taggedBox("services-ticked-list", "div", "min-w-0", lists, recipes);
  const picture = taggedBox("services-ticked-picture", "div", SERVICES_TICKED_PICTURE_CLASS, [image], recipes);
  return [taggedBox("services-ticked", "div", SERVICES_TICKED_SPLIT_CLASS, [column, picture], recipes)];
}
