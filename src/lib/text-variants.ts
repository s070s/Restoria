import { resolveKeyword } from "./keyword";

/*
 * The variants of the text group (plan 34, DESIGN §5.2, package D4): prose `width`, newsletter `style`,
 * contact-details `layout`. Pure (no React), so the field specs and the components read the same lists. The
 * first keyword of each list is the default: it renders the markup the section had before it had variants.
 */

export const PROSE_WIDTHS = ["narrow", "wide", "statement", "split"] as const;
export type ProseWidth = (typeof PROSE_WIDTHS)[number];

export function resolveProseWidth(value: unknown): ProseWidth {
  return resolveKeyword(value, PROSE_WIDTHS, "narrow");
}

export const NEWSLETTER_STYLES = ["plain", "card"] as const;
export type NewsletterStyle = (typeof NEWSLETTER_STYLES)[number];

export function resolveNewsletterStyle(value: unknown): NewsletterStyle {
  return resolveKeyword(value, NEWSLETTER_STYLES, "plain");
}

/**
 * contact-details `layout`: `cards` (the default), `split-with-map`, or `opening` (RS-UI-S17): an opening of the contact page, a
 * panel in the site's strong colour with a short line and the call and chat buttons beside a calm photo (the photo first on a
 * phone), then the cards.
 */
export const CONTACT_DETAILS_LAYOUTS = ["cards", "split-with-map", "opening"] as const;
export type ContactDetailsLayout = (typeof CONTACT_DETAILS_LAYOUTS)[number];

/** `cards` (today's): a centred two-column grid of cards. */
export const CONTACT_CARDS_GRID_CLASS = "mx-auto grid max-w-3xl gap-8 px-4 sm:grid-cols-2 md:px-6";
/** `split-with-map`: the cards on the left, the map on the right, from the `lg` breakpoint. */
export const CONTACT_SPLIT_CLASS = "grid grid-cols-1 items-start gap-10 lg:grid-cols-2";
/** The split's cards: one column on a phone and on a desktop (beside the map), two on a tablet. */
export const CONTACT_SPLIT_CARDS_CLASS = "grid min-w-0 grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-1";
/** The split's map box; the map's own height class (`mapHeightClass("md")`) sits on the consent card and the iframe. */
export const CONTACT_SPLIT_MAP_CLASS = "min-w-0 overflow-hidden rounded-lg border border-border";

export function resolveContactDetailsLayout(value: unknown): ContactDetailsLayout {
  return resolveKeyword(value, CONTACT_DETAILS_LAYOUTS, "cards");
}
