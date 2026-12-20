import type { FaqEntry, FaqLayout } from "@/lib/faq";
import { childHeading, type HeadingTag } from "@/lib/heading-level";
import { headingText } from "@/lib/section-heading-text";
import type { SectionSizing } from "@/lib/section-size";
import { groupServices } from "@/lib/services-layout";
import { softTintClass } from "@/lib/soft-tints";
import { toneClass, type SectionTone } from "@/lib/tone";
import {
  FAQ_ANSWER_PARAGRAPH_CLASS,
  FAQ_ANSWER_SUBHEADING_CLASS,
  FAQ_GROUP_HEADING_CLASS,
  FAQ_INNER_CLASS,
  FAQ_LIST_CLASS,
  FAQ_OPEN_ANSWER_CLASS,
  FAQ_OPEN_ITEM_CLASS,
  FAQ_OPEN_QUESTION_CLASS,
  FAQ_TINTED_ANSWER_CLASS,
  FAQ_TINTED_EASY_LIST_CLASS,
  FAQ_TINTED_FRAME_CLASS,
  FAQ_TINTED_IMAGE_CLASS,
  FAQ_TINTED_IMAGE_SIZES,
  FAQ_TINTED_PANEL_CLASS,
  FAQ_TINTED_QUESTION_CLASS,
  FAQ_TINTED_ROW_CLASS,
  FAQ_TINTED_SUMMARY_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox, taggedText } from "./inline-parts";
import { openRow, type OpenRowWords } from "./open-row";
import { sectionHeadingBox, sizeScopeBox, type RecipeMap } from "./shared";

/*
 * `faq` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the questions as the «Ακορντεόν» list display
 * (each a native `<details>`, the shared `AccordionItem`), in one column, under group headings, or in two columns; the
 * `open` layout (RS-UI-S22) shows every answer in full under its heading, and `tinted` (RS-UI-V12) draws tinted rows.
 * Drawn by the part renderer byte for byte like the section's old markup (`parts-equivalence-wave-d1.test.ts`).
 */

/** What the section reads: its questions, its props and its `faqSection.*` messages. */
interface FaqInput {
  entries: readonly FaqEntry[];
  layout: FaqLayout;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  /** The level of the section's own heading; a group heading goes one under it. */
  level: "h1" | "h2";
  size: SectionSizing | null;
  messages: { kicker: string; title: string };
  /** RS-UI-C01 «Εύκολη χρήση»: the words beside each question's arrow and on the open-all button; unset = today's look. */
  easy?: { show: string; hide: string; openAll: string; closeAll: string };
}

/** An answer as rich text: the paragraphs the section split (`faqEntries`), its sub-headings at `subheadingLevel`. With a
 * `boxClass` the text has a box of its own; without one it sits bare in its parent. */
function answerPart(id: string, entry: FaqEntry, subheadingLevel: HeadingTag, recipes: RecipeMap, boxClass?: string): Part {
  recipes[id] = {
    className: boxClass ?? "",
    rich: {
      paragraphClassName: FAQ_ANSWER_PARAGRAPH_CLASS,
      subheadingClassName: FAQ_ANSWER_SUBHEADING_CLASS,
      subheadingLevel,
      // The answer is already split the way the section always split it (`faqEntries`).
      paragraphs: () => entry.paragraphs,
      bare: boxClass === undefined,
    },
  };
  return { id, kind: "rich", props: { text: entry.paragraphs.join("\n\n") } };
}

/** One question of the `open` look (RS-UI-S22): a heading, then its whole answer, whose sub-headings go one under it. */
function openItem(id: string, entry: FaqEntry, questionLevel: HeadingTag, recipes: RecipeMap): Part {
  recipes[id] = { className: FAQ_OPEN_ITEM_CLASS, tag: "div" };
  recipes[`${id}-question`] = { className: FAQ_OPEN_QUESTION_CLASS, level: questionLevel };
  const question: Part = { id: `${id}-question`, kind: "text", props: { role: "title", text: entry.q } };
  const answer = answerPart(`${id}-answer`, entry, childHeading(questionLevel), recipes);
  return { id, kind: "box", children: [question, taggedBox(`${id}-answer-box`, "div", FAQ_OPEN_ANSWER_CLASS, [answer], recipes)] };
}

/**
 * One question as an accordion item: its question (the item's title) and its answer. The item's box draws as the
 * answer alone, inside the `<details>` the accordion draws around it.
 */
function questionItem(id: string, entry: FaqEntry, subheadingLevel: HeadingTag, recipes: RecipeMap): Part {
  recipes[id] = { className: "", tag: "fragment" };
  return {
    id,
    kind: "box",
    children: [
      { id: `${id}-question`, kind: "text", props: { role: "paragraph", text: entry.q } },
      answerPart(`${id}-answer`, entry, subheadingLevel, recipes),
    ],
  };
}

/** The small picture under an answer, in its frame: decorative, as the answer says all there is to say. */
function answerPicture(id: string, photo: NonNullable<FaqEntry["photo"]>, recipes: RecipeMap): Part {
  recipes[`${id}-image`] = {
    className: FAQ_TINTED_IMAGE_CLASS,
    sizes: FAQ_TINTED_IMAGE_SIZES,
    picture: { url: photo.url, width: photo.width, height: photo.height, fill: true },
  };
  const image: Part = { id: `${id}-image`, kind: "image", props: { src: photo.src, alt: "", decorative: true } };
  return taggedBox(`${id}-frame`, "div", FAQ_TINTED_FRAME_CLASS, [image], recipes);
}

/**
 * One question of «Χρωματιστές γραμμές» (RS-UI-V12): a script-free open/close row on the soft tint of its place, opening to the
 * answer and its small picture. The rows open independently; with «Εύκολη χρήση» each says `words` beside its arrow.
 */
export function tintedQuestion(id: string, entry: FaqEntry, index: number, subheadingLevel: HeadingTag, recipes: RecipeMap, words?: OpenRowWords): Part {
  const question = taggedText(`${id}-question`, entry.q, FAQ_TINTED_QUESTION_CLASS, recipes, "span");
  const panel: Part[] = [answerPart(`${id}-answer`, entry, subheadingLevel, recipes, FAQ_TINTED_ANSWER_CLASS)];
  if (entry.photo) panel.push(answerPicture(id, entry.photo, recipes));
  const classes = { row: `${FAQ_TINTED_ROW_CLASS} ${softTintClass(index)}`, summary: FAQ_TINTED_SUMMARY_CLASS, panel: FAQ_TINTED_PANEL_CLASS };
  return openRow(id, [question], panel, classes, recipes, words);
}

/** One group's questions: an accordion with no box of its own; the `open` look's are a plain run of headings and answers,
 * and the `tinted` look's a plain run of rows. */
function questionList(id: string, entries: readonly FaqEntry[], input: FaqInput, subheadingLevel: HeadingTag, recipes: RecipeMap): Part {
  const listId = `${id}-questions`;
  // Only rows that open take the easy additions: the `open` look has nothing to open.
  recipes[listId] = { className: "", tag: "fragment", ...(input.easy && input.layout !== "open" ? { accordion: input.easy } : {}) };
  if (input.layout === "tinted") {
    const rows = entries.map((entry, index) => tintedQuestion(`${id}-${index}`, entry, index, subheadingLevel, recipes, input.easy));
    return { id: listId, kind: "box", children: rows };
  }
  if (input.layout === "open") {
    const items = entries.map((entry, index) => openItem(`${id}-${index}`, entry, childHeading(input.level), recipes));
    return { id: listId, kind: "box", children: items };
  }
  const items = entries.map((entry, index) => questionItem(`${id}-${index}`, entry, subheadingLevel, recipes));
  return { id: listId, kind: "list", props: { source: "own", display: "accordion" }, children: items };
}

/** One group's box: its heading (when it has one), then its questions as an accordion with no box of its own. */
function questionGroup(id: string, heading: string | null, entries: readonly FaqEntry[], input: FaqInput, recipes: RecipeMap): Part {
  const groupLevel = childHeading(input.level);
  // An answer's sub-headings go one under the heading the questions sit under.
  const subheadingLevel = childHeading(heading ? groupLevel : input.level);
  const children: Part[] = [];
  if (heading) {
    recipes[`${id}-heading`] = { className: FAQ_GROUP_HEADING_CLASS, level: groupLevel };
    children.push({ id: `${id}-heading`, kind: "text", props: { role: "title", text: heading } });
  }
  children.push(questionList(id, entries, input, subheadingLevel, recipes));
  recipes[id] = input.easy && input.layout === "tinted" ? FAQ_TINTED_EASY_LIST_CLASS : FAQ_LIST_CLASS[input.layout];
  return { id, kind: "box", children };
}

/** The section as a part tree, or null with no question (it then draws nothing). */
export function faqPreset(input: FaqInput): PresetTree | null {
  const { entries, layout, tone, kicker, title, intro, size, messages } = input;
  if (entries.length === 0) return null;
  const recipes: RecipeMap = { faq: toneClass(tone), "faq-inner": FAQ_INNER_CLASS[layout] };
  const heading = headingText(kicker, title, messages);
  // The same grouping as the services list: groups in first-appearance order, the ungrouped first under no heading.
  const groups = layout === "grouped" ? groupServices(entries) : [{ heading: null, items: entries }];
  const groupBoxes = groups.map((group, index) => questionGroup(`faq-group-${index}`, group.heading, group.items, input, recipes));
  const inner: Part[] = [
    sectionHeadingBox("faq-heading", { kicker: heading.kicker, title: heading.title, subtitle: intro }, recipes),
    sizeScopeBox("faq-size", size, groupBoxes, recipes),
  ];
  return { tree: { id: "faq", kind: "box", children: [{ id: "faq-inner", kind: "box", children: inner }] }, recipes };
}
