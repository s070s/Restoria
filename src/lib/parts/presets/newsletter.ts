import type { NewsletterStyle } from "@/lib/text-variants";
import {
  NEWSLETTER_CARD_CLASS,
  NEWSLETTER_FORM_BOX_CLASS,
  NEWSLETTER_SECTION_CLASS,
  NEWSLETTER_TITLE_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import type { RecipeMap } from "./shared";

/*
 * `newsletter` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): an optional heading over today's
 * newsletter form (the same client island the footer uses), plain or in a card. Drawn by the part renderer byte for
 * byte like the section's old markup, the form's generated ids included (`parts-equivalence.test.ts` proves it).
 */

/** What the section reads: its props (the form's address list lives in the site's Brevo settings). */
interface NewsletterInput {
  title?: string;
  consentText?: string;
  successMessage?: string;
  /** The heading's level: "h1" when this is a page's first section. */
  level: "h1" | "h2";
  style: NewsletterStyle;
}

/**
 * The section as a part tree. Its boxes hold their children exactly as the old markup did (one child alone, the
 * heading's place kept even without a heading), so the form's generated ids (`useId`) stay the same.
 */
export function newsletterPreset({ title, consentText, successMessage, level, style }: NewsletterInput): PresetTree {
  const recipes: RecipeMap = {
    newsletter: { className: NEWSLETTER_SECTION_CLASS, onlyChild: true },
    "newsletter-card": { className: style === "card" ? NEWSLETTER_CARD_CLASS : "", tag: "reveal" },
    "newsletter-form-box": { className: NEWSLETTER_FORM_BOX_CLASS, onlyChild: true },
    "newsletter-form": { className: "", newsletter: { consentText, successMessage } },
  };
  // No title: the heading part stays (drawing nothing), so the form keeps its place among the card's children.
  if (title) recipes["newsletter-title"] = { className: NEWSLETTER_TITLE_CLASS, level };
  const form: Part = { id: "newsletter-form", kind: "form", props: { formId: "newsletter" } };
  const card: Part = {
    id: "newsletter-card",
    kind: "box",
    children: [
      { id: "newsletter-title", kind: "text", props: { role: "title", text: title ?? "" } },
      { id: "newsletter-form-box", kind: "box", children: [form] },
    ],
  };
  return { tree: { id: "newsletter", kind: "box", children: [card] }, recipes };
}
