import { childHeading, type HeadingTag } from "@/lib/heading-level";
import { localizedHref } from "@/lib/localized-href";
import { headingText } from "@/lib/section-heading-text";
import type { SectionSizing } from "@/lib/section-size";
import { STEPS_ITEM_CLASS, STEPS_NUMBER_CLASS, stepsListClass, type StepEntry, type StepsLayout } from "@/lib/steps";
import { toneClass, type SectionTone } from "@/lib/tone";
import {
  CHECK_MARK_CLASS,
  STEPS_BRING_CLASS,
  STEPS_BRING_ITEM_CLASS,
  STEPS_BRING_LIST_CLASS,
  STEPS_BRING_TITLE_CLASS,
  STEPS_BUTTON_CLASS,
  STEPS_BUTTONS_CLASS,
  STEPS_INNER_CLASS,
  STEPS_NUMBERED_BODY_ALONE_CLASS,
  STEPS_NUMBERED_BODY_CLASS,
  STEPS_NUMBERED_MAIN_CLASS,
  STEPS_NUMBERED_PHOTO_BOX_CLASS,
  STEPS_NUMBERED_PHOTO_CLASS,
  STEPS_NUMBERED_PHOTO_SIZES,
  STEPS_PHOTO_BADGE_CLASS,
  STEPS_PHOTO_CAPTION_CLASS,
  STEPS_PHOTO_IMAGE_CLASS,
  STEPS_PHOTO_IMAGE_SIZES,
  STEPS_PHOTO_ITEM_CLASS,
  STEPS_PHOTO_ITEM_TINTED_CLASS,
  STEPS_PHOTO_TEXT_CLASS,
  STEPS_PHOTO_TINTED_TITLE_CLASS,
  STEPS_PHOTO_TITLE_CLASS,
  STEPS_TEXT_CLASS,
  STEPS_TITLE_CLASS,
  STEPS_TITLE_VERTICAL_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox } from "./inline-parts";
import { photoFadeLayer, sectionHeadingBox, sizeScopeBox, type RecipeMap } from "./shared";

/*
 * `steps` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the heading, the numbered steps, then the
 * «Φέρτε μαζί σας» checklist, drawn by the part renderer byte for byte like the section's old markup
 * (`parts-equivalence.test.ts` proves it). The steps are the section's own items, expanded here.
 */

/** What the section reads: its props (already parsed by the registry), its place and its `steps.*` messages. */
export interface StepsInput {
  /** `stepEntries(props.items)`. */
  steps: StepEntry[];
  /** `bringEntries(props.bring)`. */
  bring: string[];
  layout: StepsLayout;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  bringTitle?: string;
  /** The steps' «Μέγεθος» (`sizeProp`); null = the look before sizes. */
  size: SectionSizing | null;
  /** The section's heading level: the steps' and the checklist's titles go one under it. */
  as: "h1" | "h2";
  messages: { kicker: string; title: string; bringTitle: string };
  /** 'numbered' only (RS-UI-S05): the photo beside the steps from lg; absent = none. */
  photo?: StepsPhoto | null;
  /** 'numbered' only: the main and the second button; each drawn only with both words. */
  primaryLabel?: string;
  primaryHref?: string;
  secondaryLabel?: string;
  secondaryHref?: string;
}

/** The numbered look's one photo, resolved by the caller. */
interface StepsPhoto {
  src: string;
  url: string | null;
  width: number | null;
  height: number | null;
  alt: string;
}

/** One step: its number, then its title and text when it has them. */
function stepItem(step: StepEntry, index: number, input: StepsInput, recipes: RecipeMap): Part {
  const id = `steps-item-${index}`;
  const isNumbered = input.layout === "numbered";
  const number = isNumbered ? String(index + 1).padStart(2, "0") : String(index + 1);
  const children: Part[] = [{ id: `${id}-number`, kind: "text", props: { role: "paragraph", text: number } }];
  recipes[id] = { className: STEPS_ITEM_CLASS[input.layout], tag: "li" };
  const numberRecipe = { className: STEPS_NUMBER_CLASS[input.layout], tag: "span" as const };
  // The list numbers its steps already: a screen reader must not also read the large "zero one".
  recipes[`${id}-number`] = isNumbered ? { ...numberRecipe, attributes: { "aria-hidden": "true" } } : numberRecipe;
  if (step.title) {
    children.push({ id: `${id}-title`, kind: "text", props: { role: "title", text: step.title } });
    const className = input.layout === "vertical" ? STEPS_TITLE_VERTICAL_CLASS : STEPS_TITLE_CLASS;
    recipes[`${id}-title`] = { className, level: childHeading(input.as) };
  }
  if (step.text) {
    children.push({ id: `${id}-text`, kind: "text", props: { role: "paragraph", text: step.text } });
    recipes[`${id}-text`] = STEPS_TEXT_CLASS;
  }
  return { id, kind: "box", children };
}

/**
 * One step as a photo card (RS-UI-V02): the photo under the shared dark fade, the number at the top left and the title and
 * text at the foot; without a photo, a tinted card in the site's own colors. The photo is decorative: the caption names the step.
 */
export function stepPhotoCard(step: StepEntry, index: number, level: HeadingTag, recipes: RecipeMap): Part {
  const id = `steps-item-${index}`;
  const { photo } = step;
  const picture: Part[] = [];
  if (photo) {
    recipes[`${id}-photo`] = {
      className: STEPS_PHOTO_IMAGE_CLASS,
      sizes: STEPS_PHOTO_IMAGE_SIZES,
      picture: { url: photo.url, width: photo.width, height: photo.height, fill: true },
    };
    picture.push({ id: `${id}-photo`, kind: "image", props: { src: photo.src, alt: "", decorative: true } }, photoFadeLayer(`${id}-fade`, recipes));
  }
  const number: Part = { id: `${id}-number`, kind: "text", props: { role: "paragraph", text: String(index + 1) } };
  // The list numbers its steps already, as in the numbered look: a screen reader must not read the badge before the title too.
  recipes[`${id}-number`] = { className: STEPS_PHOTO_BADGE_CLASS, tag: "span", attributes: { "aria-hidden": "true" } };
  const words: Part[] = [];
  if (step.title) {
    words.push({ id: `${id}-title`, kind: "text", props: { role: "title", text: step.title } });
    recipes[`${id}-title`] = { className: photo ? STEPS_PHOTO_TITLE_CLASS : STEPS_PHOTO_TINTED_TITLE_CLASS, level };
  }
  if (step.text) {
    words.push({ id: `${id}-text`, kind: "text", props: { role: "paragraph", text: step.text } });
    recipes[`${id}-text`] = photo ? STEPS_PHOTO_TEXT_CLASS : STEPS_TEXT_CLASS;
  }
  const caption = taggedBox(`${id}-caption`, "div", STEPS_PHOTO_CAPTION_CLASS, words, recipes);
  const cardClass = photo ? STEPS_PHOTO_ITEM_CLASS : STEPS_PHOTO_ITEM_TINTED_CLASS;
  return taggedBox(id, "li", cardClass, [...picture, number, caption], recipes);
}

/** The «Φέρτε μαζί σας» box: its title, then one checked line per thing to bring. */
function bringBox(input: StepsInput, recipes: RecipeMap): Part {
  const lines: Part[] = input.bring.map((line, index) => {
    const id = `steps-bring-${index}`;
    recipes[id] = { className: STEPS_BRING_ITEM_CLASS, tag: "li" };
    recipes[`${id}-mark`] = { className: CHECK_MARK_CLASS, tag: "fragment" };
    recipes[`${id}-text`] = { className: "min-w-0 [overflow-wrap:anywhere]", tag: "span" };
    return {
      id,
      kind: "box",
      children: [
        { id: `${id}-mark`, kind: "icon", props: { icon: "lucide:check" } },
        { id: `${id}-text`, kind: "text", props: { role: "paragraph", text: line } },
      ],
    };
  });
  recipes["steps-bring"] = STEPS_BRING_CLASS;
  recipes["steps-bring-title"] = { className: STEPS_BRING_TITLE_CLASS, level: childHeading(input.as) };
  recipes["steps-bring-list"] = { className: STEPS_BRING_LIST_CLASS, tag: "ul", role: "list" };
  const title = input.bringTitle?.trim() || input.messages.bringTitle;
  return {
    id: "steps-bring",
    kind: "box",
    children: [
      { id: "steps-bring-title", kind: "text", props: { role: "title", text: title } },
      { id: "steps-bring-list", kind: "box", children: lines },
    ],
  };
}

/** One of the numbered look's buttons, or null without both its words and its address. */
function stepsButton(id: string, label: string | undefined, href: string | undefined, look: "primary" | "outline", recipes: RecipeMap): Part | null {
  if (!label?.trim() || !href) return null;
  recipes[id] = STEPS_BUTTON_CLASS;
  return { id, kind: "button", props: { label, look, target: { type: "link", href: localizedHref(href) } } };
}

/** The main and the second button in their row, or null with neither. */
function stepsButtons(input: StepsInput, recipes: RecipeMap): Part | null {
  const primary = stepsButton("steps-primary", input.primaryLabel, input.primaryHref, "primary", recipes);
  const secondary = stepsButton("steps-secondary", input.secondaryLabel, input.secondaryHref, "outline", recipes);
  const buttons = [primary, secondary].filter((part): part is Part => part !== null);
  return buttons.length > 0 ? taggedBox("steps-buttons", "div", STEPS_BUTTONS_CLASS, buttons, recipes) : null;
}

/** The photo filling its frame, hidden below `lg`. */
function stepsPhotoBox(photo: StepsPhoto, recipes: RecipeMap): Part {
  recipes["steps-photo"] = {
    className: STEPS_NUMBERED_PHOTO_CLASS,
    sizes: STEPS_NUMBERED_PHOTO_SIZES,
    picture: { url: photo.url, width: photo.width, height: photo.height, fill: true },
  };
  const picture: Part = { id: "steps-photo", kind: "image", props: { src: photo.src, alt: photo.alt, decorative: photo.alt === "" } };
  return taggedBox("steps-photo-box", "div", STEPS_NUMBERED_PHOTO_BOX_CLASS, [picture], recipes);
}

/** 'numbered': the steps and their buttons, with the photo beside them from `lg`. */
function numberedBody(steps: Part, input: StepsInput, recipes: RecipeMap): Part {
  const buttons = stepsButtons(input, recipes);
  const main = taggedBox("steps-main", "div", STEPS_NUMBERED_MAIN_CLASS, buttons ? [steps, buttons] : [steps], recipes);
  const photo = input.photo ? stepsPhotoBox(input.photo, recipes) : null;
  const bodyClass = photo ? STEPS_NUMBERED_BODY_CLASS : STEPS_NUMBERED_BODY_ALONE_CLASS;
  return taggedBox("steps-body", "div", bodyClass, photo ? [main, photo] : [main], recipes);
}

/** The section as a part tree, or null with no step and nothing to bring (the section then draws nothing). */
export function stepsPreset(input: StepsInput): PresetTree | null {
  const { steps, bring, kicker, title, intro, messages } = input;
  if (steps.length === 0 && bring.length === 0) return null;
  const recipes: RecipeMap = { steps: toneClass(input.tone), "steps-inner": STEPS_INNER_CLASS };
  const heading = headingText(kicker, title, { kicker: messages.kicker, title: messages.title });
  const scoped: Part[] = [];
  if (steps.length > 0) {
    // `role="list"`: Safari drops the list semantics of a list styled `list-none`, and the numbers stay readable.
    recipes["steps-list"] = { className: stepsListClass(input.layout, steps.length), tag: "ol", role: "list" };
    const items = steps.map((step, index) =>
      input.layout === "photo-cards" ? stepPhotoCard(step, index, childHeading(input.as), recipes) : stepItem(step, index, input, recipes),
    );
    scoped.push({ id: "steps-list", kind: "box", children: items });
  }
  if (bring.length > 0) scoped.push(bringBox(input, recipes));
  const sized = sizeScopeBox("steps-size", input.size, scoped, recipes);
  const body = input.layout === "numbered" ? numberedBody(sized, input, recipes) : sized;
  const inner: Part[] = [sectionHeadingBox("steps-heading", { ...heading, subtitle: intro }, recipes), body];
  return { tree: { id: "steps", kind: "box", children: [{ id: "steps-inner", kind: "box", children: inner }] }, recipes };
}
