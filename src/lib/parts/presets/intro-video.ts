import { childHeading } from "@/lib/heading-level";
import type { IntroVideoLayout } from "@/lib/people-layouts";
import { splitParagraphs } from "@/lib/service-pages";
import {
  INTRO_VIDEO_COLUMN_CLASS,
  INTRO_VIDEO_LINK_CLASS,
  INTRO_VIDEO_PLAYER_BOX_CLASS,
  INTRO_VIDEO_SPLIT_CLASS,
  INTRO_VIDEO_SPLIT_GRID_CLASS,
  INTRO_VIDEO_STACKED_CLASS,
  INTRO_VIDEO_SUBHEADING_CLASS,
  INTRO_VIDEO_TEXT_BOX_CLASS,
  INTRO_VIDEO_TEXT_CLASS,
  type PlayerRecipe,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { outlineLinkButton, sectionHeadingBox, type RecipeMap } from "./shared";

/*
 * `intro-video` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the section heading, the intro, an optional
 * button and the player (today's island, which the video part only places), stacked or side by side. Drawn byte for
 * byte like the section's old markup (`parts-equivalence-wave-c.test.ts` proves it).
 */

/** What the section reads: its props, and the player's words and files (read and resolved once by the caller). */
interface IntroVideoInput {
  layout: IntroVideoLayout;
  /** The small line over the title, with the messages' «Meet the doctor» when the section has none. */
  kicker: string;
  title?: string;
  /** Paragraphs separated by a blank line (the rich-text format). */
  intro?: string;
  linkLabel?: string;
  /** Already checked by `safeHref`. */
  linkHref?: string;
  as: "h1" | "h2";
  player: PlayerRecipe;
}

/** The intro's rich text and, with both a label and a link, the button under it (audit I32: «meet the doctor» → CV). */
function textParts({ intro, linkLabel, linkHref, as }: IntroVideoInput, recipes: RecipeMap): Part[] {
  const rich = {
    paragraphClassName: INTRO_VIDEO_TEXT_CLASS,
    listClassName: INTRO_VIDEO_TEXT_CLASS,
    subheadingClassName: INTRO_VIDEO_SUBHEADING_CLASS,
    subheadingLevel: childHeading(as),
    bare: true,
  };
  recipes["intro-video-intro"] = { className: "", rich };
  const parts: Part[] = [{ id: "intro-video-intro", kind: "rich", props: { text: intro ?? "" } }];
  const button = outlineLinkButton("intro-video-link", linkLabel, linkHref, INTRO_VIDEO_LINK_CLASS, recipes);
  if (button) parts.push(button);
  return parts;
}

/** The player in its box (the box's class is the layout's). */
function playerBox(className: string, player: PlayerRecipe, recipes: RecipeMap): Part {
  recipes["intro-video-player-box"] = className;
  recipes["intro-video-player"] = { className: "", player };
  const firstFile = player.sources[0]?.src ?? "";
  return { id: "intro-video-player-box", kind: "box", children: [{ id: "intro-video-player", kind: "video", props: { url: firstFile } }] };
}

/** The section as a part tree, or null without a usable video (no empty heading over a dead box, as today). */
export function introVideoPreset(input: IntroVideoInput): PresetTree | null {
  const { layout, kicker, title, intro, player } = input;
  if (player.sources.length === 0) return null;
  const recipes: RecipeMap = {};
  const text = textParts(input, recipes);
  if (layout === "split") {
    const heading = sectionHeadingBox("intro-video-heading", { kicker, title }, recipes, "left");
    recipes["intro-video"] = INTRO_VIDEO_SPLIT_CLASS;
    recipes["intro-video-grid"] = INTRO_VIDEO_SPLIT_GRID_CLASS;
    recipes["intro-video-words"] = INTRO_VIDEO_COLUMN_CLASS;
    const columns: Part[] = [{ id: "intro-video-words", kind: "box", children: [heading, ...text] }, playerBox(INTRO_VIDEO_COLUMN_CLASS, player, recipes)];
    return { tree: { id: "intro-video", kind: "box", children: [{ id: "intro-video-grid", kind: "box", children: columns }] }, recipes };
  }
  const children: Part[] = [sectionHeadingBox("intro-video-heading", { kicker, title }, recipes)];
  // The intro's box only when it holds something: paragraphs, or the button.
  if (splitParagraphs(intro).length > 0 || text.length > 1) {
    recipes["intro-video-text"] = INTRO_VIDEO_TEXT_BOX_CLASS;
    children.push({ id: "intro-video-text", kind: "box", children: text });
  }
  children.push(playerBox(INTRO_VIDEO_PLAYER_BOX_CLASS, player, recipes));
  recipes["intro-video"] = INTRO_VIDEO_STACKED_CLASS;
  return { tree: { id: "intro-video", kind: "box", children }, recipes };
}
