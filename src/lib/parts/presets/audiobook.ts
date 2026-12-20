import type { ReactNode } from "react";
import type { AudiobookCover } from "@/lib/audiobook";
import type { MediaLink } from "@/lib/episode-list";
import { childHeading } from "@/lib/heading-level";
import { localizedHref } from "@/lib/localized-href";
import { toneClass, type SectionTone } from "@/lib/tone";
import {
  ABOUT_BODY_CLASS,
  ABOUT_BODY_LINE_BREAKS_CLASS,
  ABOUT_SUBHEADING_CLASS,
  AUDIOBOOK_ALONE_CLASS,
  AUDIOBOOK_BUTTON_CLASS,
  AUDIOBOOK_COVER_CLASS,
  AUDIOBOOK_COVER_FREE_UNSIZED_CLASS,
  AUDIOBOOK_COVER_SIZES,
  AUDIOBOOK_GRID_CLASS,
  AUDIOBOOK_LINKS_CLASS,
  FREE_PHOTO_CLASS,
  SECTION_HEADING_KICKER_CLASS,
  SECTION_HEADING_TITLE_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox } from "./inline-parts";
import type { RecipeMap } from "./shared";

/*
 * `audiobook` as a preset tree (plan 71): the cover beside the kicker, title, text and the store links (or the text
 * alone without a cover). The links are buttons, or with «Αναπαραγωγή στη σελίδα» audio facades (click to load).
 */

/** What the section reads: its props, its cover and links (`audiobookCover`, `mediaLinks`). */
interface AudiobookInput {
  tone: SectionTone;
  kicker?: string;
  title?: string;
  body?: string;
  cover: AudiobookCover | null;
  /** The cover's alternative text; empty marks it decorative. */
  coverAlt: string;
  links: readonly MediaLink[];
  as: "h1" | "h2";
  /**
   * The «Αναπαραγωγή στη σελίδα» switch: draws each link to another site as the audio facade (`AudioFacade`, a client
   * island the section builds, so this file stays free of React). Absent = the store buttons.
   */
  renderAudio?: (href: string, title: string) => ReactNode;
}

/** The players are cards, so they stack one under the other instead of wrapping like buttons. */
const AUDIOBOOK_PLAYERS_CLASS = "mt-8 grid gap-4";

/** A paragraph with a line break keeps it, as the doctor's bio does. */
function bodyParagraphClass(paragraph: string): string {
  return paragraph.includes("\n") ? ABOUT_BODY_LINE_BREAKS_CLASS : ABOUT_BODY_CLASS;
}

/** The kicker, title, text and links. */
function textParts(input: AudiobookInput, recipes: RecipeMap): Part[] {
  const parts: Part[] = [];
  if (input.kicker) {
    parts.push({ id: "audiobook-kicker", kind: "text", props: { role: "kicker", text: input.kicker } });
    recipes["audiobook-kicker"] = SECTION_HEADING_KICKER_CLASS;
  }
  if (input.title) {
    parts.push({ id: "audiobook-title", kind: "text", props: { role: "title", text: input.title } });
    recipes["audiobook-title"] = SECTION_HEADING_TITLE_CLASS;
  }
  if (input.body?.trim()) {
    parts.push({ id: "audiobook-body", kind: "rich", props: { text: input.body } });
    recipes["audiobook-body"] = {
      className: "",
      rich: { paragraphClassName: bodyParagraphClass, listClassName: ABOUT_BODY_CLASS, subheadingClassName: ABOUT_SUBHEADING_CLASS, subheadingLevel: childHeading(input.as), bare: true },
    };
  }
  if (input.links.length > 0) {
    const { renderAudio } = input;
    // A player is for a link to another site; a site path, `mailto:` or `tel:` keeps its button.
    const linkPart = (link: MediaLink, index: number): Part => {
      if (renderAudio && link.external) {
        const island: Part = { id: `audiobook-player-${index}`, kind: "box" };
        recipes[island.id] = { className: "", component: renderAudio(link.href, link.label) };
        return island;
      }
      const id = `audiobook-link-${index}`;
      recipes[id] = AUDIOBOOK_BUTTON_CLASS;
      return { id, kind: "button", props: { label: link.label, look: index === 0 ? "primary" : "outline", target: { type: "link", href: localizedHref(link.href) } } };
    };
    parts.push(taggedBox("audiobook-links", "div", renderAudio ? AUDIOBOOK_PLAYERS_CLASS : AUDIOBOOK_LINKS_CLASS, input.links.map(linkPart), recipes));
  }
  return parts;
}

/** The cover's classes: today's, or («Ελεύθερη») no rounding or shadow, and a cover of known size never larger than itself. */
function coverClass(cover: AudiobookCover): string {
  if (cover.free !== true) return AUDIOBOOK_COVER_CLASS;
  return cover.width && cover.height ? FREE_PHOTO_CLASS : AUDIOBOOK_COVER_FREE_UNSIZED_CLASS;
}

/** The cover as an image part drawn by `ResponsiveImage` from the size the section resolved. */
function coverPart(cover: AudiobookCover, alt: string, recipes: RecipeMap): Part {
  recipes["audiobook-cover"] = {
    className: coverClass(cover),
    sizes: AUDIOBOOK_COVER_SIZES,
    picture: { url: cover.url, width: cover.width, height: cover.height },
  };
  return { id: "audiobook-cover", kind: "image", props: { src: cover.src, alt, decorative: alt === "" } };
}

/** The section as a part tree (the caller decides when there is nothing to draw). */
export function audiobookPreset(input: AudiobookInput): PresetTree {
  const recipes: RecipeMap = { audiobook: toneClass(input.tone) };
  const words = textParts(input, recipes);
  if (!input.cover) {
    const inner = taggedBox("audiobook-inner", "div", AUDIOBOOK_ALONE_CLASS, words, recipes);
    return { tree: { id: "audiobook", kind: "box", children: [inner] }, recipes };
  }
  const text = taggedBox("audiobook-text", "div", "min-w-0", words, recipes);
  const grid = taggedBox("audiobook-inner", "div", AUDIOBOOK_GRID_CLASS, [coverPart(input.cover, input.coverAlt, recipes), text], recipes);
  return { tree: { id: "audiobook", kind: "box", children: [grid] }, recipes };
}
