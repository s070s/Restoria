import type { ExpertiseChip, ExpertiseStyle } from "@/lib/expertise-links";
import type { SectionSizing } from "@/lib/section-size";
import {
  EXPERTISE_CHIP_CLASS,
  EXPERTISE_CHIPS_LEFT_CLASS,
  EXPERTISE_LINK_CHIP_CLASS,
  EXPERTISE_PORTRAIT_ALONE_CLASS,
  EXPERTISE_PORTRAIT_FIGURE_CLASS,
  EXPERTISE_PORTRAIT_FRAME_CLASS,
  EXPERTISE_PORTRAIT_GRID_CLASS,
  EXPERTISE_PORTRAIT_NAME_CLASS,
  EXPERTISE_PORTRAIT_PHOTO_CLASS,
  EXPERTISE_PORTRAIT_ROLE_CLASS,
  EXPERTISE_PORTRAIT_SECTION_CLASS,
  EXPERTISE_PORTRAIT_SIZES,
  EXPERTISE_SECTION_CLASS,
  type PresetTree,
  type Recipe,
} from "../recipes";
import type { Part } from "../schema";
import { linkedBox, taggedBox, taggedText, wordsPart } from "./inline-parts";
import { chipListBox, sectionHeadingBox, sizeScopeBox, type RecipeMap } from "./shared";

/*
 * `expertise` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the heading over the practice's fields of
 * expertise as chips or a checklist, drawn by the part renderer byte for byte like the section's old markup
 * (`parts-equivalence.test.ts` proves it). The names are the practice's (`readers.getPractice(locale).expertise`).
 * The `portrait` style (RS-UI-S13) draws the doctor's portrait with name and specialty beside the heading, a short text and
 * wrapped chips, each linking to the service page of the same name.
 */

/** The portrait look's one photo, resolved by the caller. */
interface ExpertisePortrait {
  src: string;
  url: string | null;
  width: number | null;
  height: number | null;
  alt: string;
}

/** What the section reads: the practice's names, its props, and its `expertise.*` messages. */
export interface ExpertiseInput {
  names: readonly string[];
  kicker?: string;
  title?: string;
  style: ExpertiseStyle;
  /** The list's «Μέγεθος» (`sizeProp`); null = the look before sizes. */
  size: SectionSizing | null;
  messages: { kicker: string; title: string };
  /** 'portrait' only: the topics with their service pages (`expertiseChips`); unset = the names without pages. */
  chips?: readonly ExpertiseChip[];
  intro?: string;
  portrait?: ExpertisePortrait | null;
  doctorName?: string;
  specialty?: string;
}

/** One topic of the portrait look: a link to its page, or a plain chip without one. */
function topicChip(chip: ExpertiseChip, index: number, recipes: RecipeMap): Part {
  const id = `expertise-chip-${index}`;
  const linkId = `${id}-link`;
  const className = chip.href ? EXPERTISE_LINK_CHIP_CLASS : EXPERTISE_CHIP_CLASS;
  const link = linkedBox(linkId, chip.href, false, className, [wordsPart(`${id}-words`, chip.name, recipes)], recipes);
  // A page of this site: the locale prefix, and no prefetch (as the services' links).
  if (chip.href) recipes[linkId] = { ...(recipes[linkId] as Recipe), pageLink: true };
  return taggedBox(id, "li", "", [link], recipes);
}

/** The portrait with the doctor's name and specialty under it, or null with none of the three. */
function portraitFigure({ portrait, doctorName, specialty }: ExpertiseInput, recipes: RecipeMap): Part | null {
  const photo: Part[] = [];
  if (portrait) {
    recipes["expertise-portrait-photo"] = {
      className: EXPERTISE_PORTRAIT_PHOTO_CLASS,
      sizes: EXPERTISE_PORTRAIT_SIZES,
      picture: { url: portrait.url, width: portrait.width, height: portrait.height, fill: true },
    };
    const picture: Part = { id: "expertise-portrait-photo", kind: "image", props: { src: portrait.src, alt: portrait.alt, decorative: portrait.alt === "" } };
    photo.push(taggedBox("expertise-portrait-frame", "div", EXPERTISE_PORTRAIT_FRAME_CLASS, [picture], recipes));
  }
  const words: Part[] = [];
  if (doctorName?.trim()) words.push(taggedText("expertise-portrait-name", doctorName, EXPERTISE_PORTRAIT_NAME_CLASS, recipes, "span"));
  if (specialty?.trim()) words.push(taggedText("expertise-portrait-role", specialty, EXPERTISE_PORTRAIT_ROLE_CLASS, recipes, "span"));
  const caption = words.length > 0 ? [taggedBox("expertise-portrait-caption", "figcaption", "", words, recipes)] : [];
  const children = [...photo, ...caption];
  return children.length > 0 ? taggedBox("expertise-portrait", "figure", EXPERTISE_PORTRAIT_FIGURE_CLASS, children, recipes) : null;
}

/** The portrait look: the figure first (a phone shows it first; from `md` it moves to the right), then the heading, text and chips. */
function portraitTree(input: ExpertiseInput, recipes: RecipeMap): PresetTree {
  const { names, kicker, title, intro, size, messages } = input;
  recipes.expertise = EXPERTISE_PORTRAIT_SECTION_CLASS;
  const topics = input.chips ?? names.map((name) => ({ name, href: null }));
  const items = topics.map((topic, index) => topicChip(topic, index, recipes));
  const chips = taggedBox("expertise-chips", "ul", EXPERTISE_CHIPS_LEFT_CLASS, items, recipes);
  const words = { kicker: kicker || messages.kicker, title: title || messages.title, subtitle: intro };
  const textColumn = taggedBox(
    "expertise-text",
    "div",
    "",
    [sectionHeadingBox("expertise-heading", words, recipes, "left"), sizeScopeBox("expertise-size", size, [chips], recipes)],
    recipes,
  );
  const figure = portraitFigure(input, recipes);
  const gridClass = figure ? EXPERTISE_PORTRAIT_GRID_CLASS : EXPERTISE_PORTRAIT_ALONE_CLASS;
  const grid = taggedBox("expertise-grid", "div", gridClass, figure ? [figure, textColumn] : [textColumn], recipes);
  return { tree: { id: "expertise", kind: "box", children: [grid] }, recipes };
}

/** The section as a part tree, or null when the practice lists none (the section then draws nothing). */
export function expertisePreset(input: ExpertiseInput): PresetTree | null {
  const { names, kicker, title, style, size, messages } = input;
  if (names.length === 0) return null;
  if (style === "portrait") return portraitTree(input, {});
  const recipes: RecipeMap = { expertise: EXPERTISE_SECTION_CLASS };
  const list = chipListBox("expertise-list", names, style, recipes);
  const children: Part[] = [
    sectionHeadingBox("expertise-heading", { kicker: kicker || messages.kicker, title: title || messages.title }, recipes),
    sizeScopeBox("expertise-size", size, list ? [list] : [], recipes),
  ];
  return { tree: { id: "expertise", kind: "box", children }, recipes };
}
