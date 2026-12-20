import { concernEntries } from "@/lib/concerns";
import { faqEntries } from "@/lib/faq";
import { numberEntries } from "@/lib/numbers";
import type { Part } from "@/lib/parts/schema";
import { partsTree } from "@/lib/parts/section-data";
import { bringEntries, stepEntries } from "@/lib/steps";
import { textProp, type DrawsNothingMap } from "./props";

/** Whether `value` is a string with something other than white space in it (`textProp` already turns a non-string into undefined). */
function hasText(value: unknown): boolean {
  return (textProp(value)?.trim() ?? "") !== "";
}

/** Whether a part tree holds a «Κείμενο» part with the role `title` and visible words (the one the section's h1 comes from). */
function hasTitleText(part: Part): boolean {
  if (part.kind === "text" && part.props.role === "title") return hasText(part.props.text);
  return "children" in part && (part.children ?? []).some(hasTitleText);
}

/**
 * Section type → "opening its page with these props, this section draws no h1 text" (its heading is blank, so the
 * element is left out or drawn empty). `SectionRenderer` then draws the page's own title as a visually hidden h1, so the
 * page keeps exactly one non-empty h1. The props are already resolved to one language. A type with a built-in fallback
 * (faq, steps, logo-strip, video-list, episode-list, social-links, photo-gallery, cta-band) needs no entry while it draws; a faq,
 * steps, concerns or numbers section with nothing to list draws nothing, a composition never draws a heading of its own, and a concerns or numbers section only with a kicker or title (or nothing to list).
 */
export const HEADING_TEXT_MISSING: DrawsNothingMap = {
  // The hero falls back to `practice.doctorName`, so only both blank costs the h1.
  "doctor-hero": ({ props, locale, readers }) => !(hasText(props.doctorName) || (readers.getPractice(locale)?.doctorName ?? "").trim()),
  // Its kicker is a paragraph: only the title is the h1.
  "about-doctor": ({ props }) => !hasText(props.title),
  "contact-details": ({ props }) => !(hasText(props.kicker) || hasText(props.title)),
  newsletter: ({ props }) => !hasText(props.title ?? props.heading),
  audiobook: ({ props }) => !hasText(props.title),
  faq: ({ props, readers }) => faqEntries(props.items, readers).length === 0,
  steps: ({ props, readers }) => stepEntries(props.items, readers).length === 0 && bringEntries(props.bring).length === 0,
  freeform: () => true,
  concerns: ({ props }) => concernEntries(props.items).length === 0 || !(hasText(props.kicker) || hasText(props.title) || hasText(props.intro)),
  numbers: ({ props }) => numberEntries(props.items).length === 0 || !(hasText(props.kicker) || hasText(props.title)),
  prose: ({ props }) => !hasText(props.heading),
  legal: ({ props }) => !hasText(props.title),
  parts: ({ props, locale, readers }) => {
    const tree = partsTree(props, readers, locale);
    return !tree || !hasTitleText(tree);
  },
};
