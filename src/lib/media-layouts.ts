import { resolveKeyword } from "./keyword";

/**
 * The keyword props of the reviews strip, the presence links and the map (plan 34, DESIGN §5.2, package D3).
 * Pure and React-free, so the field specs (editor side) and the renderers read the same lists. Every class is a
 * literal in a `Record`, so Tailwind's scanner sees it. The first value of each list is the default and draws
 * today's markup.
 */

/**
 * reviews-strip `layout`: `auto` (featured reviews ⇒ the scrolling carousel, else the card grid — today's rule),
 * `grid` (always the card grid), `aggregate` (the average, its caption, the note and the platform links only:
 * no quotes at all), `single` (RS-UI-S08: one large quote at a time, moved only by its dots), `headline` (RS-UI-S10: the
 * rating's count and stars as a large headline over four or five quote tiles) or `list` (RS-UI-C04: the quotes stacked,
 * the first three shown and the rest behind a button).
 */
export const REVIEWS_LAYOUTS = ["auto", "grid", "aggregate", "single", "headline", "list"] as const;
export type ReviewsLayout = (typeof REVIEWS_LAYOUTS)[number];

export function resolveReviewsLayout(value: unknown): ReviewsLayout {
  return resolveKeyword(value, REVIEWS_LAYOUTS, "auto");
}

/**
 * reviews-strip `linkStyle` (DRK1112, DRK1113): how the «all reviews on {platform}» links are drawn. `plain` is today's
 * small gold capitals; `card` puts each platform's link in a card of its own (border, card background, bold text, the
 * platform's icon and an external-link mark); `group` (DRK1113) is ONE card with an optional title line and, under it,
 * a row of small pill buttons, one per platform, each with the platform's icon and name. A missing or unknown value is
 * `plain`, so a document that never stored it is unchanged; a new site's reviews section stores `group`
 * (`field-specs/media.ts` defaults, the example document).
 */
export const REVIEW_LINK_STYLES = ["plain", "card", "group"] as const;
export type ReviewLinkStyle = (typeof REVIEW_LINK_STYLES)[number];

export function resolveReviewLinkStyle(value: unknown): ReviewLinkStyle {
  return resolveKeyword(value, REVIEW_LINK_STYLES, "plain");
}

/** presence-links `style`: `text` (today's links), `pills` (bordered rounded links) or `icons` (a glyph before the name). */
export const PRESENCE_STYLES = ["text", "pills", "icons"] as const;
export type PresenceStyle = (typeof PRESENCE_STYLES)[number];

export function resolvePresenceStyle(value: unknown): PresenceStyle {
  return resolveKeyword(value, PRESENCE_STYLES, "text");
}

/** map-embed `height`: `md` (`h-96`, today's), `sm` (`h-64`) or `lg` (`h-[32rem]`). */
export const MAP_HEIGHTS = ["md", "sm", "lg"] as const;
export type MapHeight = (typeof MAP_HEIGHTS)[number];

export function resolveMapHeight(value: unknown): MapHeight {
  return resolveKeyword(value, MAP_HEIGHTS, "md");
}

/**
 * Whether a `map-embed` section's map loads by itself, on demand (`LazyIframe`), instead of waiting behind the
 * click-to-load card: the default since plan 41 (Owner decision 2026-10-07); only a literal `true` keeps the card.
 */
export function mapEmbedLoadsOnDemand(requireConsent: unknown): boolean {
  return requireConsent !== true;
}

/**
 * The same for the map of a split `contact-details` section, whose default is the click-to-load card (no request to
 * Google before the visitor asks; every split site was published with it): only a literal `false` loads it by itself.
 */
export function splitMapLoadsOnDemand(requireConsent: unknown): boolean {
  return requireConsent === false;
}

const MAP_HEIGHT_CLASS: Record<MapHeight, string> = {
  md: "h-96",
  sm: "h-64",
  lg: "h-[32rem]",
};

/** The height class shared by the consent card, the iframe and the on-demand box, so nothing shifts between them. */
export function mapHeightClass(height: MapHeight): string {
  return MAP_HEIGHT_CLASS[height];
}
