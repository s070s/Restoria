import { withoutFrameBackground } from "@/lib/image-frame";
import type { AboutDoctorLayout } from "@/lib/people-layouts";
import { toneClass, type SectionTone } from "@/lib/tone";
import {
  ABOUT_BODY_CLASS,
  ABOUT_BODY_LINE_BREAKS_CLASS,
  ABOUT_GRID_CLASS,
  ABOUT_PORTRAIT_CLASS,
  ABOUT_PORTRAIT_FRAME_CLASS,
  ABOUT_PORTRAIT_FREE_UNSIZED_FRAME_CLASS,
  ABOUT_PORTRAIT_SIZES,
  ABOUT_SECOND_DELAY_SECONDS,
  ABOUT_STACKED_CLASS,
  ABOUT_STACKED_FRAME_CLASS,
  ABOUT_STACKED_FREE_UNSIZED_FRAME_CLASS,
  ABOUT_STACKED_PORTRAIT_SIZES,
  ABOUT_STACKED_TEXT_CLASS,
  ABOUT_STORY_CAPTION_CLASS,
  ABOUT_STORY_FIGURE_CLASS,
  ABOUT_STORY_FRAME_CLASS,
  ABOUT_STORY_GRID_CLASS,
  ABOUT_STORY_IMAGE_CLASS,
  ABOUT_STORY_IMAGE_SIZES,
  ABOUT_STORY_SUBHEADING_CLASS,
  ABOUT_STORY_TEXT_CLASS,
  ABOUT_LINK_CLASS,
  ABOUT_SUBHEADING_CLASS,
  ABOUT_TEXT_ONLY_CLASS,
  FREE_PHOTO_CLASS,
  FREE_PHOTO_FILL_CLASS,
  SECTION_HEADING_KICKER_CLASS,
  SECTION_HEADING_TITLE_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox, taggedText } from "./inline-parts";
import { outlineLinkButton, type RecipeMap } from "./shared";

/*
 * `about-doctor` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the portrait beside (or above) the
 * kicker, the title and the bio, each block fading in. Drawn by the part renderer byte for byte like the section's
 * old markup (`parts-equivalence-wave-d2.test.ts` proves it).
 */

/** What the section shows: its props, the portrait's path, and whether it opens the page. */
export interface AboutDoctorInput {
  layout: AboutDoctorLayout;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  body?: string;
  /** The optional button under the bio: shown only with both (`linkHref` already checked by `safeHref`). */
  linkLabel?: string;
  linkHref?: string;
  /** The portrait's `content/media/...` path (its variants), its URL and size as the registry resolved them. */
  portraitSrc: string | null;
  portraitUrl: string | null;
  portraitWidth: number | null;
  portraitHeight: number | null;
  /** The portrait's alt text; empty marks it decorative. */
  portraitAlt: string;
  /** «Προσωπική ιστορία» only (RS-UI-V03): the line under the framed photo; set only when typed. */
  portraitCaption?: string;
  /** The portrait is shown whole, with no frame (`portraitFrame: "free"`). Set only when free, never `false`. */
  portraitFree?: true;
  /** The portrait keeps its framed box without the background fill (`portraitFrame: "plain"`). Set only when plain, never `false`. */
  portraitPlain?: true;
  /** The section opens the page (`as="h1"`): the portrait is then the page's one high-priority image. */
  opensPage: boolean;
}

/** A paragraph with a line break keeps it (`whitespace-pre-line`), so a plain bio keeps its markup byte for byte. */
function bodyParagraphClass(paragraph: string): string {
  return paragraph.includes("\n") ? ABOUT_BODY_LINE_BREAKS_CLASS : ABOUT_BODY_CLASS;
}

/** The portrait in its box, cropped from the top, inside its fade-in block (`delay` when it comes second). */
function portraitBlock(input: AboutDoctorInput, frameClass: string, freeUnsizedFrameClass: string, sizes: string, delay: number | undefined, recipes: RecipeMap): Part {
  const alt = input.portraitAlt;
  const portrait: Part = { id: "about-portrait", kind: "image", props: { src: input.portraitSrc ?? "", alt, decorative: alt === "" } };
  const { portraitUrl: url, portraitWidth: width, portraitHeight: height, opensPage } = input;
  // «Ελεύθερη»: a photo of known size shows whole at its own shape in a bare box; an unknown size keeps the shape box, unframed.
  const free = input.portraitFree === true;
  const sized = Boolean(width && height);
  const className = !free ? ABOUT_PORTRAIT_CLASS : sized ? FREE_PHOTO_CLASS : FREE_PHOTO_FILL_CLASS;
  // «Χωρίς φόντο»: the framed box minus its background fill.
  const framedBoxClass = input.portraitPlain === true ? withoutFrameBackground(frameClass) : frameClass;
  const boxClass = !free ? framedBoxClass : sized ? "" : freeUnsizedFrameClass;
  recipes["about-portrait"] = { className, sizes, picture: { url, width, height, fill: !free || !sized, priority: opensPage } };
  const frame = taggedBox("about-portrait-frame", "div", boxClass, [portrait], recipes);
  recipes["about-photo"] = { className: "min-w-0", tag: "reveal", delay };
  return { id: "about-photo", kind: "box", children: [frame] };
}

/** The kicker, the title and the bio (an empty one draws nothing) as the parts of the text block. */
function aboutWords(input: AboutDoctorInput, recipes: RecipeMap, subheadingClass: string = ABOUT_SUBHEADING_CLASS): Part[] {
  const words: Part[] = [];
  if (input.kicker) {
    words.push({ id: "about-kicker", kind: "text", props: { role: "kicker", text: input.kicker } });
    recipes["about-kicker"] = SECTION_HEADING_KICKER_CLASS;
  }
  if (input.title) {
    words.push({ id: "about-title", kind: "text", props: { role: "title", text: input.title } });
    recipes["about-title"] = SECTION_HEADING_TITLE_CLASS;
  }
  // The bio's sub-headings sit one level under the section's own heading, drawn or not (the place gives that level).
  words.push({ id: "about-body", kind: "rich", props: { text: input.body ?? "" } });
  recipes["about-body"] = {
    className: "",
    rich: { paragraphClassName: bodyParagraphClass, listClassName: ABOUT_BODY_CLASS, subheadingClassName: subheadingClass, bare: true },
  };
  const button = outlineLinkButton("about-link", input.linkLabel, input.linkHref, ABOUT_LINK_CLASS, recipes);
  if (button) words.push(button);
  return words;
}

/** The text block: fading in (`delay` when it comes second), with `className` when it has one of its own. */
function textBlock(input: AboutDoctorInput, className: string, delay: number | undefined, recipes: RecipeMap, subheadingClass?: string): Part {
  recipes["about-text"] = { className, tag: "reveal", delay };
  return { id: "about-text", kind: "box", children: aboutWords(input, recipes, subheadingClass) };
}

/** The text alone, centred: «Μόνο κείμενο», and the story look without a photo. */
function textOnlyBox(input: AboutDoctorInput, recipes: RecipeMap): Part {
  const text = textBlock(input, "", undefined, recipes);
  return taggedBox("about-inner", "div", ABOUT_TEXT_ONLY_CLASS, [text], recipes);
}

/** The story look's photo in its frame, with the caption under it when there is one. */
function storyFigure(input: AboutDoctorInput, src: string, recipes: RecipeMap): Part {
  const alt = input.portraitAlt;
  const portrait: Part = { id: "about-portrait", kind: "image", props: { src, alt, decorative: alt === "" } };
  const { portraitUrl: url, portraitWidth: width, portraitHeight: height, opensPage } = input;
  recipes["about-portrait"] = { className: ABOUT_STORY_IMAGE_CLASS, sizes: ABOUT_STORY_IMAGE_SIZES, picture: { url, width, height, fill: true, priority: opensPage } };
  const frame = taggedBox("about-portrait-frame", "div", ABOUT_STORY_FRAME_CLASS, [portrait], recipes);
  const caption = input.portraitCaption
    ? [taggedText("about-story-caption", input.portraitCaption, ABOUT_STORY_CAPTION_CLASS, recipes, "figcaption")]
    : [];
  return taggedBox("about-story-figure", "figure", ABOUT_STORY_FIGURE_CLASS, [frame, ...caption], recipes);
}

/**
 * «Προσωπική ιστορία» (RS-UI-V03): the framed, tilted photo first, then the text, whose «### » lines are the small headings.
 * The look's frame is its own, so «Ελεύθερη» and «Χωρίς φόντο» do not apply. Without a photo it is the text alone.
 */
export function aboutStoryTree(input: AboutDoctorInput, recipes: RecipeMap): Part {
  if (!input.portraitSrc) return textOnlyBox(input, recipes);
  const figure = storyFigure(input, input.portraitSrc, recipes);
  const text = textBlock(input, ABOUT_STORY_TEXT_CLASS, ABOUT_SECOND_DELAY_SECONDS, recipes, ABOUT_STORY_SUBHEADING_CLASS);
  return taggedBox("about-inner", "div", ABOUT_STORY_GRID_CLASS, [figure, text], recipes);
}

/** The section as a part tree: `stacked` (the wide portrait above the centred text) or side by side. */
export function aboutDoctorPreset(input: AboutDoctorInput): PresetTree {
  // A plain tone has no class at all, so the section tag stays bare.
  const recipes: RecipeMap = { about: toneClass(input.tone) };
  if (input.layout === "story") {
    return { tree: { id: "about", kind: "box", children: [aboutStoryTree(input, recipes)] }, recipes };
  }
  if (input.layout === "text-only") {
    return { tree: { id: "about", kind: "box", children: [textOnlyBox(input, recipes)] }, recipes };
  }
  if (input.layout === "stacked") {
    const photo = portraitBlock(input, ABOUT_STACKED_FRAME_CLASS, ABOUT_STACKED_FREE_UNSIZED_FRAME_CLASS, ABOUT_STACKED_PORTRAIT_SIZES, undefined, recipes);
    const text = textBlock(input, ABOUT_STACKED_TEXT_CLASS, ABOUT_SECOND_DELAY_SECONDS, recipes);
    const inner = taggedBox("about-inner", "div", ABOUT_STACKED_CLASS, [photo, text], recipes);
    return { tree: { id: "about", kind: "box", children: [inner] }, recipes };
  }
  // photo-right puts the text first in the DOM too: the reading order matches what is seen at every width.
  const photoRight = input.layout === "photo-right";
  const photo = portraitBlock(input, ABOUT_PORTRAIT_FRAME_CLASS, ABOUT_PORTRAIT_FREE_UNSIZED_FRAME_CLASS, ABOUT_PORTRAIT_SIZES, photoRight ? ABOUT_SECOND_DELAY_SECONDS : undefined, recipes);
  const text = textBlock(input, "min-w-0", photoRight ? undefined : ABOUT_SECOND_DELAY_SECONDS, recipes);
  const grid = taggedBox("about-inner", "div", ABOUT_GRID_CLASS, photoRight ? [text, photo] : [photo, text], recipes);
  return { tree: { id: "about", kind: "box", children: [grid] }, recipes };
}
