import type { NumberEntry, NumbersLayout } from "@/lib/numbers";
import { toneClass, type SectionTone } from "@/lib/tone";
import {
  NUMBERS_CAPTION_CLASS,
  NUMBERS_CARD_CAPTION_CLASS,
  NUMBERS_CARD_FACE_CLASS,
  NUMBERS_CARD_VALUE_CLASS,
  NUMBERS_FLIP_BACK_CLASS,
  NUMBERS_FLIP_CARD_CLASS,
  NUMBERS_FLIP_HINT_CLASS,
  NUMBERS_FLIP_INNER_CLASS,
  NUMBERS_FLIP_SUMMARY_CLASS,
  NUMBERS_GRID_CLASS,
  NUMBERS_INNER_CLASS,
  NUMBERS_ITEM_CLASS,
  NUMBERS_LIST_SPACE_CLASS,
  NUMBERS_STILL_CARD_CLASS,
  NUMBERS_VALUE_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox, taggedText } from "./inline-parts";
import { sectionHeadingBox, type RecipeMap } from "./shared";

/*
 * `numbers` («Αριθμοί», RS-UI-S04) as a preset tree: the optional heading over a grid of large figures, each with its caption,
 * two by two on a phone and in one row on desktop, as a plain band or as cards (RS-UI-V01). Static text only: the figures never
 * count up.
 */

/** What the section reads: its entries (`numberEntries`) and its own words. There is no default wording for the heading. */
export interface NumbersInput {
  entries: readonly NumberEntry[];
  layout: NumbersLayout;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  /** The line under a turning card's figure, from the messages. */
  sourceHint?: string;
}

/** One list item: the large figure over its caption, if it has one. Plain paragraphs, not headings. */
function numberItem(entry: NumberEntry, index: number, recipes: RecipeMap): Part {
  const children: Part[] = [taggedText(`numbers-value-${index}`, entry.value, NUMBERS_VALUE_CLASS, recipes)];
  if (entry.caption) children.push(taggedText(`numbers-caption-${index}`, entry.caption, NUMBERS_CAPTION_CLASS, recipes));
  return taggedBox(`numbers-item-${index}`, "li", NUMBERS_ITEM_CLASS, children, recipes);
}

/** The list's columns follow how many figures there are; under a heading it also keeps its distance from it. */
function listClass(count: number, hasHeading: boolean): string {
  const grid = NUMBERS_GRID_CLASS[count as 1 | 2 | 3 | 4];
  return hasHeading ? `${NUMBERS_LIST_SPACE_CLASS} ${grid}` : grid;
}

/** A flip card's figure over its caption, if it has one. Spans, because a `<summary>` and a still card share them. */
function cardWords(id: string, entry: NumberEntry, recipes: RecipeMap): Part[] {
  const words: Part[] = [taggedText(`${id}-value`, entry.value, NUMBERS_CARD_VALUE_CLASS, recipes, "span")];
  if (entry.caption) words.push(taggedText(`${id}-caption`, entry.caption, NUMBERS_CARD_CAPTION_CLASS, recipes, "span"));
  return words;
}

/**
 * A figure with a source: a `<details>` whose summary is the card (the browser gives the tap, Enter and Space), so it turns
 * with no script. The back face repeats the source for the eye only; the paragraph after the summary is the one screen
 * readers get, and only while the card is open.
 */
function turningCard(id: string, entry: NumberEntry, source: string, sourceHint: string, recipes: RecipeMap): Part {
  const hint = taggedText(`${id}-hint`, sourceHint, NUMBERS_FLIP_HINT_CLASS, recipes, "span");
  const front = taggedBox(`${id}-front`, "span", NUMBERS_CARD_FACE_CLASS, [...cardWords(id, entry, recipes), hint], recipes);
  const back: Part = { id: `${id}-back`, kind: "box", children: [taggedText(`${id}-source`, source, "", recipes, "span")] };
  recipes[back.id] = { className: NUMBERS_FLIP_BACK_CLASS, tag: "span", attributes: { "aria-hidden": "true" } };
  const inner = taggedBox(`${id}-inner`, "span", NUMBERS_FLIP_INNER_CLASS, [front, back], recipes);
  const summary = taggedBox(`${id}-summary`, "summary", NUMBERS_FLIP_SUMMARY_CLASS, [inner], recipes);
  const said = taggedText(`${id}-said`, source, "sr-only", recipes);
  return taggedBox(id, "details", NUMBERS_FLIP_CARD_CLASS, [summary, said], recipes);
}

/** «Κάρτες με πηγή» (RS-UI-V01): one card per figure, turning when it has a source and still when it has none. */
export function numbersFlipCards(id: string, entries: readonly NumberEntry[], sourceHint: string, recipes: RecipeMap): Part[] {
  return entries.map((entry, index) => {
    const cardId = `${id}-${index}`;
    if (entry.source) return turningCard(cardId, entry, entry.source, sourceHint, recipes);
    return taggedBox(cardId, "div", NUMBERS_STILL_CARD_CLASS, cardWords(cardId, entry, recipes), recipes);
  });
}

/** The band as a part tree, or null with no entry (the section then draws nothing). */
export function numbersPreset({ entries, layout, tone, kicker, title, sourceHint = "" }: NumbersInput): PresetTree | null {
  if (entries.length === 0) return null;
  const recipes: RecipeMap = { numbers: toneClass(tone), "numbers-inner": NUMBERS_INNER_CLASS };
  const words = { kicker: kicker?.trim(), title: title?.trim() };
  const hasHeading = Boolean(words.kicker || words.title);
  const heading = hasHeading ? sectionHeadingBox("numbers-heading", words, recipes) : null;
  // The cards are `<details>` and `<div>`s, which a list may not hold, so their grid is a plain box.
  const isFlip = layout === "flip";
  const items = isFlip
    ? numbersFlipCards("numbers-card", entries, sourceHint, recipes)
    : entries.map((entry, index) => numberItem(entry, index, recipes));
  const list = taggedBox("numbers-list", isFlip ? "div" : "ul", listClass(entries.length, hasHeading), items, recipes);
  const inner: Part = { id: "numbers-inner", kind: "box", children: heading ? [heading, list] : [list] };
  return { tree: { id: "numbers", kind: "box", children: [inner] }, recipes };
}
