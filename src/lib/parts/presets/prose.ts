import { parseRichParagraph, plainParagraphText } from "@/lib/rich-text";
import type { ProseWidth } from "@/lib/text-variants";
import {
  PROSE_BODY_CLASS,
  PROSE_BODY_UNDER_HEADING_CLASS,
  PROSE_HEADING_CLASS,
  PROSE_SPLIT_CLASS,
  PROSE_SPLIT_HEADING_CLASS,
  PROSE_SPLIT_LINK_CLASS,
  PROSE_SPLIT_SIDE_CLASS,
  PROSE_STATEMENT_BOX_CLASS,
  PROSE_STATEMENT_HEADING_CLASS,
  PROSE_STATEMENT_TEXT_CLASS,
  PROSE_STATEMENT_UNDER_HEADING_CLASS,
  PROSE_SUBHEADING_CLASS,
  PROSE_TEXT_CLASS,
  PROSE_WIDTH_CLASS,
  type PresetTree,
  type RichRecipe,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox } from "./inline-parts";
import { outlineLinkButton, type RecipeMap } from "./shared";

/*
 * `prose` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): an optional heading over the body's rich text,
 * drawn by the part renderer byte for byte like the section's old markup (`parts-equivalence.test.ts` proves it).
 */

/** What the section reads: its props, as untyped as content may hold them. */
interface ProseInput {
  heading?: unknown;
  /** Absent on a fresh section, and anything at all in a hand-edited document: only a string is a body. */
  body?: unknown;
  width: ProseWidth;
  /** «Τίτλος αριστερά» only: its one link. */
  link?: ProseLink | null;
}

/** The blank line between two paragraphs. */
const PARAGRAPH_BREAK = /\n\s*\n/;

/** The section's own split since plan 24: blank lines, each paragraph kept as typed (never trimmed). */
function proseParagraphs(text: string): string[] {
  return text.split(PARAGRAPH_BREAK).filter((paragraph) => paragraph.trim().length > 0);
}

const PROSE_RICH: RichRecipe = {
  paragraphClassName: PROSE_TEXT_CLASS,
  listClassName: PROSE_TEXT_CLASS,
  subheadingClassName: PROSE_SUBHEADING_CLASS,
  paragraphs: proseParagraphs,
};

/** The heading's words: a typed string or number as drawn; any other set value an empty heading. */
function headingWords(heading: unknown): string {
  return typeof heading === "string" || typeof heading === "number" ? String(heading) : "";
}

/** The one link of «Τίτλος αριστερά»; its address is already checked by the caller. */
export interface ProseLink {
  label: string;
  href: string;
}

/** The right column of «Τίτλος αριστερά»: the body's rich text, then the link. */
function proseSide(text: string, link: ProseLink | null | undefined, recipes: RecipeMap): Part {
  const children: Part[] = [];
  if (proseParagraphs(text).length > 0) {
    recipes["prose-body"] = { className: PROSE_BODY_CLASS, rich: PROSE_RICH };
    children.push({ id: "prose-body", kind: "rich", props: { text } });
  }
  const button = outlineLinkButton("prose-link", link?.label, link?.href, PROSE_SPLIT_LINK_CLASS, recipes);
  if (button) children.push(button);
  return taggedBox("prose-side", "div", PROSE_SPLIT_SIDE_CLASS, children, recipes);
}

/**
 * «Τίτλος αριστερά»: the heading in a left column (first on a phone), the text and one link in the right one. Without a heading
 * the text and link sit in the narrow column, so no column is left empty.
 */
export function proseSplitPreset({ heading, body, link }: Omit<ProseInput, "width">): PresetTree {
  const recipes: RecipeMap = {};
  const children: Part[] = [];
  if (heading) {
    recipes["prose-heading"] = PROSE_SPLIT_HEADING_CLASS;
    children.push({ id: "prose-heading", kind: "text", props: { role: "title", text: headingWords(heading) } });
  }
  children.push(proseSide(typeof body === "string" ? body : "", link, recipes));
  recipes.prose = heading ? PROSE_SPLIT_CLASS : PROSE_WIDTH_CLASS.narrow;
  return { tree: { id: "prose", kind: "box", children }, recipes };
}

/** The longest body «Δήλωση» draws large. */
export const STATEMENT_MAX_CHARS = 280;
/** A line that starts a subheading, a list item or a quote. */
const BLOCK_MARKER = /^\s*(#{1,6}\s|[-*]\s|\d+\.\s|>)/m;

/** Whether a text reads the same with no formatting: «Δήλωση» draws plain words, so a mark would show as typed. */
function isUnformatted(text: string): boolean {
  return !text.includes("\n") && plainParagraphText(parseRichParagraph(text)) === text;
}

/** Whether a body is one short, plain paragraph on one line. */
export function isShortStatement(body: string): boolean {
  const text = body.trim();
  return proseParagraphs(body).length === 1 && text.length <= STATEMENT_MAX_CHARS && !BLOCK_MARKER.test(body) && isUnformatted(text);
}

/** «Δήλωση»: a short statement large and centred; any other body exactly as the narrow column draws it. */
export function proseStatementPreset({ heading, body }: Omit<ProseInput, "width">): PresetTree {
  const text = typeof body === "string" ? body : "";
  if (!isShortStatement(text)) return prosePreset({ heading, body, width: "narrow" });
  const children: Part[] = [];
  if (heading) children.push({ id: "prose-heading", kind: "text", props: { role: "title", text: headingWords(heading) } });
  children.push({ id: "prose-statement", kind: "text", props: { role: "paragraph", text: text.trim() } });
  return {
    tree: { id: "prose", kind: "box", children },
    recipes: {
      prose: PROSE_STATEMENT_BOX_CLASS,
      "prose-heading": PROSE_STATEMENT_HEADING_CLASS,
      "prose-statement": heading ? `${PROSE_STATEMENT_UNDER_HEADING_CLASS} ${PROSE_STATEMENT_TEXT_CLASS}` : PROSE_STATEMENT_TEXT_CLASS,
    },
  };
}

/** The section as a part tree: always drawn (an empty body is an empty section, never nothing). */
export function prosePreset({ heading, body, width, link }: ProseInput): PresetTree {
  if (width === "statement") return proseStatementPreset({ heading, body });
  if (width === "split") return proseSplitPreset({ heading, body, link });
  const text = typeof body === "string" ? body : "";
  const children: Part[] = [];
  if (heading) children.push({ id: "prose-heading", kind: "text", props: { role: "title", text: headingWords(heading) } });
  // With no paragraph the old section still drew its empty body box, so the body is then an empty box.
  const hasParagraphs = proseParagraphs(text).length > 0;
  children.push(hasParagraphs ? { id: "prose-body", kind: "rich", props: { text } } : { id: "prose-body", kind: "box" });
  return {
    tree: { id: "prose", kind: "box", children },
    recipes: {
      prose: PROSE_WIDTH_CLASS[width],
      "prose-heading": PROSE_HEADING_CLASS,
      "prose-body": { className: heading ? PROSE_BODY_UNDER_HEADING_CLASS : PROSE_BODY_CLASS, rich: PROSE_RICH },
    },
  };
}
