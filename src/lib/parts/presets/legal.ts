import { paragraphsKeepingPlain } from "@/lib/rich-text";
import {
  LEGAL_CLAUSE_HEADING_CLASS,
  LEGAL_CLAUSE_SUBHEADING_CLASS,
  LEGAL_CLAUSE_TEXT_CLASS,
  LEGAL_CLAUSES_CLASS,
  LEGAL_HEADER_CLASS,
  LEGAL_TITLE_CLASS,
  LEGAL_UPDATED_CLASS,
  type PresetTree,
  type RecipeValue,
  type RichRecipe,
} from "../recipes";
import type { Part } from "../schema";

/*
 * `legal` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the title block, then a heading and a text per
 * clause, drawn by the part renderer byte for byte like the section's old markup (`parts-equivalence.test.ts`).
 */

/** One clause, already in the page's language (`legalClauses`). */
export interface LegalClause {
  h: string;
  p: string;
}

/** What the section reads: its already-localized props. */
interface LegalInput {
  title: string;
  /** The whole "last updated" line as authored; empty omits it. */
  lastUpdated: string;
  sections: LegalClause[];
}

/** A clause's text: its paragraphs straight in the clause (no box of their own), sub-headings always h3. */
const CLAUSE_RICH: RichRecipe = {
  paragraphClassName: LEGAL_CLAUSE_TEXT_CLASS,
  listClassName: LEGAL_CLAUSE_TEXT_CLASS,
  subheadingClassName: LEGAL_CLAUSE_SUBHEADING_CLASS,
  subheadingLevel: "h3",
  paragraphs: paragraphsKeepingPlain,
  bare: true,
};

/** The section as a part tree: no element of its own (the page frame is its `<main>`), always drawn. */
export function legalPreset({ title, lastUpdated, sections }: LegalInput): PresetTree {
  // An empty title or clause heading is left out, never drawn as an empty h1 / h2 (the page's hidden title stands in, `SectionRenderer`).
  const header: Part[] = title.trim() ? [{ id: "legal-title", kind: "text", props: { role: "title", text: title } }] : [];
  if (lastUpdated) header.push({ id: "legal-updated", kind: "text", props: { role: "paragraph", text: lastUpdated } });
  const recipes: Record<string, RecipeValue> = {
    legal: { className: "", tag: "fragment" },
    "legal-header": { className: LEGAL_HEADER_CLASS, tag: "header" },
    "legal-title": LEGAL_TITLE_CLASS,
    "legal-updated": LEGAL_UPDATED_CLASS,
    "legal-clauses": LEGAL_CLAUSES_CLASS,
  };
  const clauses: Part[] = sections.map((clause, index) => {
    const id = `legal-clause-${index}`;
    recipes[id] = { className: "", tag: "section" };
    // Every clause heading is an h2, whatever the title's level: the markup the legal pages always had.
    recipes[`${id}-heading`] = { className: LEGAL_CLAUSE_HEADING_CLASS, level: "h2" };
    recipes[`${id}-text`] = { className: "", rich: CLAUSE_RICH };
    const heading: Part[] = clause.h.trim() ? [{ id: `${id}-heading`, kind: "text", props: { role: "title", text: clause.h } }] : [];
    return {
      id,
      kind: "box",
      children: [...heading, { id: `${id}-text`, kind: "rich", props: { text: clause.p } }],
    };
  });
  return {
    tree: {
      id: "legal",
      kind: "box",
      children: [
        { id: "legal-header", kind: "box", children: header },
        { id: "legal-clauses", kind: "box", children: clauses },
      ],
    },
    recipes,
  };
}
