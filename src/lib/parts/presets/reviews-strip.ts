import type { CarouselLabels } from "@/components/shared/carousel";
import { formatMonthYear, formatReviewDate, intlLocale } from "@/lib/format";
import type { ReviewLinkStyle, ReviewsLayout } from "@/lib/media-layouts";
import { renderBasedOn, renderRatingNote } from "@/lib/rating-sources";
import type { RatingInfo, Testimonial } from "@/lib/readers";
import type { Presence } from "@/lib/schema";
import { sectionContainer } from "@/lib/section-container";
import type { SectionSizing } from "@/lib/section-size";
import { toneClass, type SectionTone } from "@/lib/tone";
import type { Locale } from "@/lib/types";
import {
  HEADLINE_BOX_CLASS,
  HEADLINE_GRID_CLASS,
  HEADLINE_TEXT_CLASS,
  QUOTE_CARD_CLASS,
  QUOTE_DATE_LINE_CLASS,
  QUOTE_REVIEW_CAPTION_CLASS,
  QUOTE_REVIEW_TEXT_CLASS,
  QUOTE_REVIEWER_CLASS,
  QUOTE_SOURCE_LINK_CLASS,
  QUOTE_STARS_CLASS,
  QUOTE_TESTIMONIAL_AUTHOR_CLASS,
  QUOTE_TESTIMONIAL_TEXT_CLASS,
  REVIEWS_AVERAGE_CLASS,
  REVIEWS_CAPTION_CLASS,
  REVIEWS_GROUP_BUTTON_CLASS,
  REVIEWS_GROUP_BUTTONS_CLASS,
  REVIEWS_GROUP_CARD_CLASS,
  REVIEWS_GROUP_TITLE_CLASS,
  REVIEWS_LINK_CARD_CLASS,
  REVIEWS_LINK_CARD_EXTERNAL_CLASS,
  REVIEWS_LINK_CARD_ICON_CLASS,
  REVIEWS_LINK_CLASS,
  REVIEWS_LIST_CLASS,
  REVIEWS_MORE_CLASS,
  REVIEWS_MORE_LIST_CLASS,
  REVIEWS_MORE_SUMMARY_CLASS,
  REVIEWS_NOTE_CLASS,
  REVIEWS_PLATFORM_CARDS_CLASS,
  REVIEWS_PLATFORM_LINKS_CLASS,
  REVIEWS_RATING_CLASS,
  REVIEWS_RHYTHM,
  REVIEWS_STAGGER_SECONDS,
  REVIEWS_STARS_CLASS,
  reviewsGridClass,
  SINGLE_QUOTE_AUTHOR_CLASS,
  SINGLE_QUOTE_CAPTION_CLASS,
  SINGLE_QUOTE_CARD_CLASS,
  SINGLE_QUOTE_TEXT_CLASS,
  type PresetGlyph,
  type PresetTree,
} from "../recipes";
import { staggerDelay } from "@/lib/reveal-delay";
import type { Part } from "../schema";
import { linkedBox, taggedBox, taggedText, wordsPart } from "./inline-parts";
import { sectionHeadingBox, sizeScopeBox, type RecipeMap } from "./shared";

/*
 * `reviews-strip` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the average with its stars, then the
 * quotes — the Owner-curated reviews in the shared carousel, else the testimonials as a grid of cards — then the
 * «all reviews» links. The quotes view stays the default (O5 c). Drawn by the part renderer byte for byte like the
 * section's old markup (`parts-equivalence-wave-d2.test.ts` proves it).
 */

/** How many quotes the strip shows unless `limit` says otherwise — today's three. */
const DEFAULT_LIMIT = 3;
/** The headline look's tiles (RS-UI-S10): four unless `limit` says otherwise, never more than five. */
const HEADLINE_DEFAULT_LIMIT = 4;
const HEADLINE_MAX = 5;
/** The quotes the `list` look (RS-UI-C04) shows before its «Περισσότερες κριτικές» button. */
const LIST_SHOWN = 3;

/** What one card shows. A testimonial has the first two; a featured review carries the rest. */
export interface Quote {
  quote: string;
  author: string;
  /** 1–5. Draws the star row. */
  stars?: number;
  /** The review's own date, as scraped ("18/07/2026", "05/2026"). */
  date?: string;
  /** The platform label printed beside the date ("Google"). */
  source?: string;
  /** Where the review lives; makes `source` a link. */
  sourceUrl?: string;
  /** The quote's language when it is not the page's (`lang` on the quote, so a screen reader pronounces it right). */
  lang?: string;
}

/** A link to the review's own page only when it is an absolute web address — anything else is printed, not linked. */
export const isWebUrl = (url: string) => /^https?:\/\//i.test(url.trim());

/** The strip's words in the page's language (read once by the section's component). */
export interface ReviewsStripWords {
  /** The kicker when the section sets none. */
  kicker: string;
  /** The carousel's region name and controls. */
  carousel: Omit<CarouselLabels, "dots">;
  /** A carousel dot of page `n` (1-based). */
  goToPage: (n: number) => string;
  /** The button of the `list` look that shows the rest of the quotes («Περισσότερες κριτικές»). */
  moreReviews: string;
  /** «Περισσότερα» / «Λιγότερα» under a long quote. */
  quote: { more: string; less: string; open: string; close: string };
  /** A platform's neutral name («Google»). */
  platformName: (key: keyof Presence) => string;
  /** The stars' name for a score already formatted for the page («5 στα 5», «4,6 στα 5»). */
  starsLabel: (score: string) => string;
  /** The average's star row read out with the count of reviews behind it («4,6 στα 5, 84 κριτικές»). */
  ratingLabel: (score: string, count: number) => string;
  /** The name of a review's platform link, told apart by the reviewer («Google, κριτική από Α. Β.»). */
  sourceLink: (source: string, author: string) => string;
  /** The name of a platform link that several reviews share, so it leads to the profile and not to one review («Google: όλες οι κριτικές»). */
  sourceProfile: (source: string) => string;
  /** The headline look's one line («28 κριτικές, 5 αστέρια»), from the stored count and average; `stars` is the average formatted for the page. */
  headline?: (count: number, average: number, stars: string) => string;
}

/** What the section reads: the site's rating, quotes and profiles, its props and its words. */
export interface ReviewsStripInput {
  locale: Locale;
  rating: RatingInfo | null;
  testimonials: Testimonial[];
  presence: Presence;
  reviewsRoutable: boolean;
  /** A featured review's language when the page is not in the site's own (a review is stored as its author wrote it). */
  reviewLang?: string;
  kicker?: string;
  title?: string;
  limit?: number;
  note?: string;
  basedOn?: string;
  cta?: string;
  reviewSources?: string[];
  allOn?: string;
  /** The title line of the `group` card («Όλες οι κριτικές»); unset or empty = no title line. */
  linksTitle?: string;
  rhythm: "classic" | "compact";
  layout: ReviewsLayout;
  /** How the platform links are drawn (`media-layouts.ts`); unset = `plain`, today's links. */
  linkStyle?: ReviewLinkStyle;
  tone: SectionTone;
  size: SectionSizing | null;
  words: ReviewsStripWords;
  /** RS-UI-C01 «Εύκολη χρήση»: the carousel's pause button words; unset = today's controls. */
  easy?: { pause: string; play: string };
}

/** The quotes to show: the Owner-curated reviews when there are any (plan 04 §2), else the testimonials; none for the aggregate layout. */
export function stripQuotes(input: Pick<ReviewsStripInput, "limit" | "rating" | "layout" | "testimonials" | "reviewLang">): Quote[] {
  const { limit, rating, layout } = input;
  if (layout === "aggregate") return [];
  const asked = typeof limit === "number" && Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : null;
  // The `list` look folds the rest away, so with no `limit` it takes them all.
  const unasked = layout === "list" ? Number.POSITIVE_INFINITY : DEFAULT_LIMIT;
  const max = layout === "headline" ? Math.min(HEADLINE_MAX, asked ?? HEADLINE_DEFAULT_LIMIT) : (asked ?? unasked);
  const featured = rating ? rating.featuredReviews : [];
  if (featured.length === 0) return input.testimonials.slice(0, max);
  return featured.slice(0, max).map((review) => ({
    quote: review.text,
    author: review.author,
    stars: review.stars,
    date: review.originalDate,
    source: review.source ?? undefined,
    sourceUrl: review.sourceUrl,
    lang: input.reviewLang,
  }));
}

/** The quote itself in its `<blockquote>`, folded to 6 lines (`QuoteText`). */
function quoteBlock(id: string, quote: Quote, className: string, input: ReviewsStripInput, recipes: RecipeMap): Part {
  recipes[`${id}-words`] = { className: "", quote: input.words.quote };
  // A quote not in the page's language says which one it is in (`lang`).
  recipes[id] = { className, tag: "blockquote", attributes: quote.lang ? { lang: quote.lang } : undefined };
  return { id, kind: "box", children: [{ id: `${id}-words`, kind: "text", props: { role: "paragraph", text: quote.quote } }] };
}

/** The web addresses more than one quote of the strip links to (several reviews of one profile page). */
function sharedSourceUrls(quotes: readonly Quote[]): Set<string> {
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const quote of quotes) {
    const url = quote.sourceUrl?.trim();
    if (!url || !isWebUrl(url)) continue;
    if (seen.has(url)) shared.add(url);
    seen.add(url);
  }
  return shared;
}

/** A review's date in words inside a `<time>` element; a date of another shape stays as stored, as plain words. */
function datePart(id: string, rawDate: string, locale: Locale, recipes: RecipeMap): Part {
  const date = formatReviewDate(rawDate, locale);
  if (!date) return wordsPart(id, rawDate, recipes);
  recipes[id] = { className: "", tag: "time", attributes: { dateTime: date.iso } };
  return { id, kind: "box", children: [wordsPart(`${id}-text`, date.text, recipes)] };
}

/** A review's date and platform line: the date, then «· Google», linked to the review when its address is a web one. */
function dateLine(id: string, quote: Quote, input: ReviewsStripInput, sharedUrls: ReadonlySet<string>, recipes: RecipeMap): Part {
  const parts: Part[] = [];
  if (quote.date) parts.push(datePart(`${id}-date`, quote.date, input.locale, recipes));
  if (quote.source) {
    const dot = wordsPart(`${id}-dot`, "· ", recipes);
    const name = wordsPart(`${id}-name`, quote.source, recipes);
    const href = quote.sourceUrl && isWebUrl(quote.sourceUrl) ? quote.sourceUrl : null;
    // The dot is a separator, not part of the link's name (UXF-37). The reviewer's name tells the strip's links apart
    // only when each leads to its own page; reviews that share one profile address all say what they open (B6-22).
    const sharesProfile = href !== null && sharedUrls.has(href.trim());
    const ariaLabel = sharesProfile ? input.words.sourceProfile(quote.source) : quote.author ? input.words.sourceLink(quote.source, quote.author) : undefined;
    const link = href ? linkedBox(`${id}-link`, href, true, QUOTE_SOURCE_LINK_CLASS, [name], recipes, ariaLabel) : name;
    parts.push(taggedBox(`${id}-source`, "span", "", [dot, link], recipes));
  }
  return taggedBox(id, "span", QUOTE_DATE_LINE_CLASS, parts, recipes);
}

/** The star row of one quote, named by its score. */
function quoteStars(id: string, stars: number, input: ReviewsStripInput, recipes: RecipeMap): Part {
  recipes[id] = { className: QUOTE_STARS_CLASS, stars, starsLabel: input.words.starsLabel(stars.toLocaleString(intlLocale(input.locale))) };
  return { id, kind: "icon", props: { icon: "lucide:star" } };
}

/**
 * One quote card. A testimonial (a name and a sentence) is the engine's original card. A featured review adds a
 * centred caption block: the author, the star row, the date and the platform — each only when the entry has it.
 */
function quoteCard(id: string, quote: Quote, input: ReviewsStripInput, sharedUrls: ReadonlySet<string>, recipes: RecipeMap): Part {
  const hasDate = Boolean(quote.date);
  const hasSource = Boolean(quote.source);
  if (quote.stars === undefined && !hasDate && !hasSource) {
    const text = quoteBlock(`${id}-quote`, quote, QUOTE_TESTIMONIAL_TEXT_CLASS, input, recipes);
    const author = taggedText(`${id}-author`, quote.author, QUOTE_TESTIMONIAL_AUTHOR_CLASS, recipes, "figcaption");
    return taggedBox(id, "figure", QUOTE_CARD_CLASS, [text, author], recipes);
  }
  const caption: Part[] = [];
  // A blank author (`reviewerInitials` gives «» for a name with no letter) draws no author line.
  if (quote.author) caption.push(taggedText(`${id}-author`, quote.author, QUOTE_REVIEWER_CLASS, recipes, "span"));
  if (quote.stars !== undefined) caption.push(quoteStars(`${id}-stars`, quote.stars, input, recipes));
  if (hasDate || hasSource) caption.push(dateLine(`${id}-line`, quote, input, sharedUrls, recipes));
  const text = quoteBlock(`${id}-quote`, quote, QUOTE_REVIEW_TEXT_CLASS, input, recipes);
  return taggedBox(id, "figure", QUOTE_CARD_CLASS, [text, taggedBox(`${id}-caption`, "figcaption", QUOTE_REVIEW_CAPTION_CLASS, caption, recipes)], recipes);
}

/** The one-at-a-time card (RS-UI-S08): the stars, the large quote, then the initials and the date line under it, each only when there is one. */
function singleQuoteCard(id: string, quote: Quote, input: ReviewsStripInput, sharedUrls: ReadonlySet<string>, recipes: RecipeMap): Part {
  const children: Part[] = [];
  if (quote.stars !== undefined) children.push(quoteStars(`${id}-stars`, quote.stars, input, recipes));
  children.push(quoteBlock(`${id}-quote`, quote, SINGLE_QUOTE_TEXT_CLASS, input, recipes));
  const caption: Part[] = [];
  // `quote.author` is already initials (`reviewerInitials`); a name with no letter draws no line.
  if (quote.author) caption.push(taggedText(`${id}-author`, quote.author, SINGLE_QUOTE_AUTHOR_CLASS, recipes, "span"));
  if (quote.date || quote.source) caption.push(dateLine(`${id}-line`, quote, input, sharedUrls, recipes));
  if (caption.length > 0) children.push(taggedBox(`${id}-caption`, "figcaption", SINGLE_QUOTE_CAPTION_CLASS, caption, recipes));
  return taggedBox(id, "figure", SINGLE_QUOTE_CARD_CLASS, children, recipes);
}

/** The average's star row, named by it and the count of reviews (RS-UI-C05). */
function ratingStars(rating: RatingInfo, averageText: string, input: ReviewsStripInput, recipes: RecipeMap): Part {
  recipes["reviews-stars"] = { className: REVIEWS_STARS_CLASS, stars: rating.average, starsLabel: input.words.ratingLabel(averageText, rating.count) };
  return { id: "reviews-stars", kind: "icon", props: { icon: "lucide:star" } };
}

/** The rating's note, or nothing; `{doctorAnytime}`/`{google}` in it become each platform's own count (plan 36). */
function ratingNote(rating: RatingInfo, input: ReviewsStripInput, recipes: RecipeMap): Part[] {
  const note = renderRatingNote(input.note, rating.sources);
  return note ? [taggedText("reviews-note", note, REVIEWS_NOTE_CLASS, recipes)] : [];
}

/**
 * 'headline' (RS-UI-S10): the stored rating's count and average as one large line, its stars and note under it. Without a
 * stored rating nothing stands in for it: the engine counts and averages nothing.
 */
function headlineBox(input: ReviewsStripInput, recipes: RecipeMap): Part | null {
  const { rating, locale, words } = input;
  if (!rating || !words.headline) return null;
  const averageText = rating.average.toLocaleString(intlLocale(locale));
  const headline = taggedText("reviews-headline", words.headline(rating.count, rating.average, averageText), HEADLINE_TEXT_CLASS, recipes);
  const children = [headline, ratingStars(rating, averageText, input, recipes), ...ratingNote(rating, input, recipes)];
  return taggedBox("reviews-rating", "div", HEADLINE_BOX_CLASS, children, recipes);
}

/** The average, its stars, the caption under them («με βάση 84 κριτικές») and the note; null without a rating. */
function ratingBox(input: ReviewsStripInput, recipes: RecipeMap): Part | null {
  const { rating, locale } = input;
  if (!rating) return null;
  // A missing or malformed `asOf` drops the date and keeps the caption: a bad date never hides the rating.
  const caption = renderBasedOn(input.basedOn, rating.count, formatMonthYear(rating.asOf, locale));
  const averageText = rating.average.toLocaleString(intlLocale(locale));
  const score: Part[] = [ratingStars(rating, averageText, input, recipes)];
  if (caption) score.push(taggedText("reviews-caption", caption, REVIEWS_CAPTION_CLASS, recipes));
  score.push(...ratingNote(rating, input, recipes));
  const average = taggedText("reviews-average", averageText, REVIEWS_AVERAGE_CLASS, recipes, "span");
  return taggedBox("reviews-rating", "div", REVIEWS_RATING_CLASS, [average, taggedBox("reviews-score", "div", "", score, recipes)], recipes);
}

/** The carousel's words, with one dot name per slide. */
function carouselLabels(quotes: readonly Quote[], words: ReviewsStripWords): CarouselLabels {
  return { ...words.carousel, dots: quotes.map((_, index) => words.goToPage(index + 1)) };
}

/** The quotes' cards inside the shared carousel, revealed as one block. */
function carouselBox(cards: Part[]): Part {
  const carousel: Part = { id: "reviews-carousel", kind: "box", children: [{ id: "reviews-slides", kind: "box", children: cards }] };
  return { id: "reviews-carousel-reveal", kind: "box", children: [carousel] };
}

/**
 * 'single' (RS-UI-S08): one large quote at a time in the shared carousel, moved only by its dots and never by itself; a lone
 * quote is its card alone. Featured reviews and testimonials alike.
 */
function singleQuotesBox(quotes: Quote[], input: ReviewsStripInput, sharedUrls: ReadonlySet<string>, recipes: RecipeMap): Part {
  const gap = REVIEWS_RHYTHM[input.rhythm].grid;
  const cards = quotes.map((quote, index) => singleQuoteCard(`reviews-quote-${index}`, quote, input, sharedUrls, recipes));
  if (cards.length === 1) return taggedBox("reviews-single", "reveal", gap, cards, recipes);
  const labels = carouselLabels(quotes, input.words);
  recipes["reviews-carousel"] = { className: gap, carousel: { perView: "single", pager: "dots", autoplay: false, labels } };
  recipes["reviews-carousel-reveal"] = { className: "", tag: "reveal" };
  return carouselBox(cards);
}

/** The cards fading in one after the other, in a box with these classes. */
function revealedGrid(cards: Part[], className: string, recipes: RecipeMap): Part {
  const revealed = cards.map((card, index) => {
    recipes[`${card.id}-reveal`] = { className: "", tag: "reveal", delay: staggerDelay(index, REVIEWS_STAGGER_SECONDS) };
    return { id: `${card.id}-reveal`, kind: "box", children: [card] } satisfies Part;
  });
  return taggedBox("reviews-grid", "div", className, revealed, recipes);
}

/**
 * 'list' (RS-UI-C04): the cards stacked, the first three shown and the rest inside a native disclosure under a button.
 * Nothing fades in or moves by itself.
 */
function listQuotesBox(cards: Part[], input: ReviewsStripInput, recipes: RecipeMap): Part {
  const items = cards.map((card) => taggedBox(`${card.id}-item`, "li", "", [card], recipes));
  recipes["reviews-list"] = { className: REVIEWS_LIST_CLASS, tag: "ul", role: "list" };
  const children: Part[] = [{ id: "reviews-list", kind: "box", children: items.slice(0, LIST_SHOWN) }];
  if (items.length > LIST_SHOWN) {
    recipes["reviews-more-list"] = { className: REVIEWS_MORE_LIST_CLASS, tag: "ul", role: "list" };
    const label = taggedText("reviews-more-label", input.words.moreReviews, REVIEWS_MORE_SUMMARY_CLASS, recipes, "summary");
    const rest: Part = { id: "reviews-more-list", kind: "box", children: items.slice(LIST_SHOWN) };
    children.push(taggedBox("reviews-more", "details", REVIEWS_MORE_CLASS, [label, rest], recipes));
  }
  return taggedBox("reviews-grid", "div", REVIEWS_RHYTHM[input.rhythm].grid, children, recipes);
}

/**
 * The quotes: one at a time (`single`), else the featured reviews in the shared carousel (autoplay, its pause button; it
 * takes the rhythm's gap as its own top margin), else a grid of cards fading in one after the other. `headline` is always the
 * grid, four tiles across from `lg` (three with five quotes).
 */
function quotesBox(quotes: Quote[], input: ReviewsStripInput, recipes: RecipeMap): Part {
  const { rhythm, layout } = input;
  const gap = REVIEWS_RHYTHM[rhythm].grid;
  const sharedUrls = sharedSourceUrls(quotes);
  if (layout === "single") return singleQuotesBox(quotes, input, sharedUrls, recipes);
  const cards = quotes.map((quote, index) => quoteCard(`reviews-quote-${index}`, quote, input, sharedUrls, recipes));
  if (layout === "list") return listQuotesBox(cards, input, recipes);
  if (layout === "headline") return revealedGrid(cards, `${gap} ${HEADLINE_GRID_CLASS[cards.length > 4 ? 5 : 4]}`, recipes);
  const featured = input.rating ? input.rating.featuredReviews.length > 0 : false;
  if (layout === "auto" && featured) {
    const easy = input.easy ? { easy: input.easy } : {};
    recipes["reviews-carousel"] = { className: gap, carousel: { perView: "reviews", autoplay: true, labels: carouselLabels(quotes, input.words), ...easy } };
    recipes["reviews-carousel-reveal"] = { className: "", tag: "reveal" };
    return carouselBox(cards);
  }
  // The plain testimonials of the classic rhythm keep the classes they always had; the rest pin the grid's column.
  const pinColumn = rhythm === "compact" || layout !== "auto";
  return revealedGrid(cards, reviewsGridClass(gap, pinColumn), recipes);
}

/** One «all reviews on {platform}» link per listed platform the business has a page on (once each, in order); with `linkStyle: group`, one card holding them as buttons. */
function platformLinks(input: ReviewsStripInput, recipes: RecipeMap): Part | null {
  const { presence, allOn, words } = input;
  const platforms = [...new Set(input.reviewSources ?? [])].flatMap((key) => {
    const url = Object.hasOwn(presence, key) ? presence[key as keyof Presence] : null;
    return url ? [{ key: key as keyof Presence, url }] : [];
  });
  if (platforms.length === 0) return null;
  // Without {platform} in the text every link would read alike, so the platform joins the link's accessible name.
  const textNamesPlatform = !allOn || allOn.includes("{platform}");
  const group = input.linkStyle === "group";
  const card = input.linkStyle === "card";
  const links = platforms.map(({ key, url }): Part => {
    const name = words.platformName(key);
    const text = allOn ? allOn.replace(/\{platform\}/g, () => name) : name;
    const id = `reviews-platform-${key}`;
    const wordsNamePlatform = textNamesPlatform ? undefined : `${text} — ${name}`;
    // A group button shows only the platform's name, so its accessible name is the full link text (the visible name is in it).
    const groupName = allOn ? (textNamesPlatform ? text : wordsNamePlatform) : undefined;
    recipes[id] = {
      className: group ? REVIEWS_GROUP_BUTTON_CLASS : card ? REVIEWS_LINK_CARD_CLASS : REVIEWS_LINK_CLASS,
      tag: "a",
      newTab: true,
      ariaLabel: group ? groupName : wordsNamePlatform,
    };
    // A card or a button shows the platform's own icon before the words (where it has one) and the external-link mark after them.
    const label = wordsPart(`${id}-text`, group ? name : text, recipes);
    const mark = glyphPart(`${id}-external`, "external-link", REVIEWS_LINK_CARD_EXTERNAL_CLASS, recipes);
    const children = group || card ? [...cardIcon(id, key, recipes), label, mark] : [label];
    return { id, kind: "box", props: { link: { type: "link", href: url } }, children };
  });
  if (group) return groupCard(input, links, recipes);
  const row = card ? REVIEWS_PLATFORM_CARDS_CLASS : REVIEWS_PLATFORM_LINKS_CLASS;
  return taggedBox("reviews-links", "reveal", `${REVIEWS_RHYTHM[input.rhythm].links} ${row}`, links, recipes);
}

/** The `group` look: one card with the title line (only when `linksTitle` has words) and the row of platform buttons under it. */
function groupCard(input: ReviewsStripInput, buttons: Part[], recipes: RecipeMap): Part {
  const title = input.linksTitle?.trim();
  const buttonRow = taggedBox("reviews-group-buttons", "div", REVIEWS_GROUP_BUTTONS_CLASS, buttons, recipes);
  const inside = title ? [taggedText("reviews-group-title", title, REVIEWS_GROUP_TITLE_CLASS, recipes), buttonRow] : [buttonRow];
  const card = taggedBox("reviews-group", "div", REVIEWS_GROUP_CARD_CLASS, inside, recipes);
  return taggedBox("reviews-links", "reveal", REVIEWS_RHYTHM[input.rhythm].links, [card], recipes);
}

/** The platforms that have a glyph of their own on a link card (the rest show the external-link mark alone). */
const PLATFORM_CARD_GLYPHS: Readonly<Partial<Record<keyof Presence, PresetGlyph>>> = { google: "google", doctoranytime: "doctoranytime" };

/** The parts' own icon that stands in for a preset glyph (the drawn glyph is the recipe's). */
const GLYPH_STAND_IN_ICON = "lucide:arrow-right";

/** A glyph drawn alone, decorative: no `<span>` around it, and hidden from screen readers (the link's words name it). */
function glyphPart(id: string, glyph: PresetGlyph, className: string, recipes: RecipeMap): Part {
  recipes[id] = { className, tag: "fragment", glyph, glyphHidden: true };
  return { id, kind: "icon", props: { icon: GLYPH_STAND_IN_ICON } };
}

/** The platform's icon part for its card, or nothing. */
function cardIcon(id: string, key: keyof Presence, recipes: RecipeMap): Part[] {
  const glyph = Object.hasOwn(PLATFORM_CARD_GLYPHS, key) ? PLATFORM_CARD_GLYPHS[key] : undefined;
  return glyph ? [glyphPart(`${id}-icon`, glyph, REVIEWS_LINK_CARD_ICON_CLASS, recipes)] : [];
}

/** The links under the quotes: one per listed platform or, when none are listed, the site's own `/reviews` page. */
function linksBox(input: ReviewsStripInput, recipes: RecipeMap): Part | null {
  if ((input.reviewSources ?? []).length > 0) return platformLinks(input, recipes);
  // A link to a page that is not there would be the site's own 404.
  if (!input.reviewsRoutable || !input.cta) return null;
  const link = linkedBox("reviews-page", "/reviews", false, REVIEWS_LINK_CLASS, [wordsPart("reviews-page-text", input.cta, recipes)], recipes);
  return taggedBox("reviews-links", "reveal", `${REVIEWS_RHYTHM[input.rhythm].links} text-center`, [link], recipes);
}

/**
 * The section as a part tree, or null with no quote and no rating (a fresh client's home page then never asks «what
 * our patients say» and shows nobody).
 */
export function reviewsStripPreset(input: ReviewsStripInput): PresetTree | null {
  const quotes = stripQuotes(input);
  if (quotes.length === 0 && !input.rating) return null;
  const recipes: RecipeMap = { reviews: toneClass(input.tone), "reviews-inner": sectionContainer(REVIEWS_RHYTHM[input.rhythm].section) };
  const top: Part[] = [sectionHeadingBox("reviews-heading", { kicker: input.kicker || input.words.kicker, title: input.title }, recipes)];
  const rating = input.layout === "headline" ? headlineBox(input, recipes) : ratingBox(input, recipes);
  if (rating) top.push(rating);
  const inner: Part[] = [taggedBox("reviews-top", "reveal", "", top, recipes)];
  if (quotes.length > 0) inner.push(sizeScopeBox("reviews-size", input.size, [quotesBox(quotes, input, recipes)], recipes));
  const links = linksBox(input, recipes);
  if (links) inner.push(links);
  return { tree: { id: "reviews", kind: "box", children: [{ id: "reviews-inner", kind: "box", children: inner }] }, recipes };
}
