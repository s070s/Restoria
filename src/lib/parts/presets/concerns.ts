import type { ConcernEntry } from "@/lib/concerns";
import { childHeading } from "@/lib/heading-level";
import { localizedHref } from "@/lib/localized-href";
import { toneClass, type SectionTone } from "@/lib/tone";
import {
  CONCERNS_ARROW_CLASS,
  CONCERNS_CARD_BUTTON_CLASS,
  CONCERNS_CARD_CLASS,
  CONCERNS_CARD_TEXT_CLASS,
  CONCERNS_CARD_TITLE_CLASS,
  CONCERNS_ICON_CLASS,
  CONCERNS_INNER_CLASS,
  CONCERNS_LIST_CLASS,
  CONCERNS_PHOTO_FRAME_CLASS,
  CONCERNS_PHOTO_SIZES,
  CONCERNS_ROW_CLASS,
  CONCERNS_ROW_LINK_CLASS,
  CONCERNS_SIDE_CLASS,
  CONCERNS_SPLIT_CLASS,
  CONCERNS_WORDS_CLASS,
  type PresetTree,
  type Recipe,
} from "../recipes";
import type { PartIcon } from "../tokens";
import type { Part } from "../schema";
import { linkedBox, taggedBox, taggedText } from "./inline-parts";
import { sectionHeadingBox, type RecipeMap } from "./shared";

/*
 * `concerns` («Τι σας απασχολεί», RS-UI-S01) as a preset tree: the optional heading over a full-width stack of rows, one per
 * complaint, each at least 56 px high with its icon and its words and, when it has a page, an arrow. From `lg` the rows can sit
 * beside a column with one photo and a short card with a booking button. Links only, no script.
 */

/** The side column's one photo, resolved by the caller. */
interface ConcernsPhoto {
  src: string;
  url: string | null;
  width: number | null;
  height: number | null;
  alt: string;
}

/** What the section reads: its entries (`concernEntries`) and its own words. There is no default wording: the section has no messages. */
export interface ConcernsInput {
  entries: readonly ConcernEntry[];
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  /** The side column from `lg`: its photo and its short card. None of them = no column, the rows alone. */
  photo?: ConcernsPhoto | null;
  cardTitle?: string;
  cardText?: string;
  cardButtonLabel?: string;
  /** A safe link (`safeHref`); the button is drawn only with both a label and a link. */
  cardButtonHref?: string;
  /** The section's heading level on its page; the card's title is one level under it. */
  as: "h1" | "h2";
}

/** A decorative icon drawn as the glyph alone. */
function iconPart(id: string, icon: PartIcon, className: string, recipes: RecipeMap): Part {
  recipes[id] = { className, tag: "fragment" };
  return { id, kind: "icon", props: { icon } };
}

/** One row: a link to the chosen page with an arrow at its end, or, without a page, a plain row without one. */
function concernRow(entry: ConcernEntry, index: number, recipes: RecipeMap): Part {
  const id = `concerns-row-${index}`;
  const children: Part[] = [
    iconPart(`${id}-icon`, entry.icon, CONCERNS_ICON_CLASS, recipes),
    taggedText(`${id}-words`, entry.text, CONCERNS_WORDS_CLASS, recipes, "span"),
  ];
  if (!entry.href) {
    return taggedBox(`concerns-item-${index}`, "li", "", [taggedBox(id, "span", CONCERNS_ROW_CLASS, children, recipes)], recipes);
  }
  children.push(iconPart(`${id}-arrow`, "lucide:arrow-right", CONCERNS_ARROW_CLASS, recipes));
  const link = linkedBox(id, entry.href, false, CONCERNS_ROW_LINK_CLASS, children, recipes);
  // A page of this site: never prefetched (ten rows would each fetch a page).
  recipes[id] = { ...(recipes[id] as Recipe), pageLink: true };
  return taggedBox(`concerns-item-${index}`, "li", "", [link], recipes);
}

/** The short card: its title one level under the section's, its text and its booking button; null with none of them. */
function sideCard({ cardTitle, cardText, cardButtonLabel, cardButtonHref, as }: ConcernsInput, recipes: RecipeMap): Part | null {
  const children: Part[] = [];
  if (cardTitle?.trim()) {
    recipes["concerns-card-title"] = { className: CONCERNS_CARD_TITLE_CLASS, level: childHeading(as) };
    children.push({ id: "concerns-card-title", kind: "text", props: { role: "title", text: cardTitle } });
  }
  if (cardText?.trim()) children.push(taggedText("concerns-card-text", cardText, CONCERNS_CARD_TEXT_CLASS, recipes));
  if (cardButtonLabel?.trim() && cardButtonHref) {
    recipes["concerns-card-button"] = CONCERNS_CARD_BUTTON_CLASS;
    const target = { type: "link" as const, href: localizedHref(cardButtonHref) };
    children.push({ id: "concerns-card-button", kind: "button", props: { label: cardButtonLabel, look: "primary", target } });
  }
  return children.length > 0 ? taggedBox("concerns-card", "div", CONCERNS_CARD_CLASS, children, recipes) : null;
}

/** The photo filling its frame. */
function sidePhoto(photo: ConcernsPhoto, recipes: RecipeMap): Part {
  recipes["concerns-photo"] = {
    className: "object-cover",
    sizes: CONCERNS_PHOTO_SIZES,
    picture: { url: photo.url, width: photo.width, height: photo.height, fill: true },
  };
  const picture: Part = { id: "concerns-photo", kind: "image", props: { src: photo.src, alt: photo.alt } };
  return taggedBox("concerns-photo-frame", "div", CONCERNS_PHOTO_FRAME_CLASS, [picture], recipes);
}

/** The column beside the rows from `lg` (hidden below it): the photo, then the card; null with neither. */
function sideColumn(input: ConcernsInput, recipes: RecipeMap): Part | null {
  const photo = input.photo ? sidePhoto(input.photo, recipes) : null;
  const card = sideCard(input, recipes);
  const children = [photo, card].filter((part): part is Part => part !== null);
  return children.length > 0 ? taggedBox("concerns-side", "div", CONCERNS_SIDE_CLASS, children, recipes) : null;
}

/** The section as a part tree, or null with no entry (the section then draws nothing). */
export function concernsPreset(input: ConcernsInput): PresetTree | null {
  const { entries, tone, kicker, title, intro } = input;
  if (entries.length === 0) return null;
  const recipes: RecipeMap = { concerns: toneClass(tone), "concerns-inner": CONCERNS_INNER_CLASS };
  const hasHeading = Boolean(kicker?.trim() || title?.trim() || intro?.trim());
  const heading = hasHeading ? sectionHeadingBox("concerns-heading", { kicker, title, subtitle: intro }, recipes, "left") : null;
  const rows = entries.map((entry, index) => concernRow(entry, index, recipes));
  recipes["concerns-list"] = { className: CONCERNS_LIST_CLASS, tag: "ul", role: "list" };
  const list: Part = { id: "concerns-list", kind: "box", children: rows };
  const main = heading ? [heading, list] : [list];
  const side = sideColumn(input, recipes);
  if (side) recipes["concerns-inner"] = CONCERNS_SPLIT_CLASS;
  const innerChildren = side ? [taggedBox("concerns-main", "div", "", main, recipes), side] : main;
  const inner: Part = { id: "concerns-inner", kind: "box", children: innerChildren };
  return { tree: { id: "concerns", kind: "box", children: [inner] }, recipes };
}
