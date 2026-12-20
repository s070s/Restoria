import { useTranslations } from "next-intl";
import { Star } from "lucide-react";
import { QuoteText, type QuoteTextLabels } from "@/components/home/quote-text";
import type { CarouselLabels } from "@/components/shared/carousel";
import { Carousel } from "@/components/shared/carousel-lazy";
import { NewTabText } from "@/components/shared/new-tab-notice";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "./section-heading";
import { SizeScope } from "@/lib/test-fixtures/size-scope";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { formatMonthYear, formatReviewDate, intlLocale } from "@/lib/format";
import type { ReviewsLayout } from "@/lib/media-layouts";
import { staggerDelay } from "@/lib/reveal-delay";
import { renderBasedOn, renderRatingNote } from "@/lib/rating-sources";
import type { Readers } from "@/lib/readers";
import type { Presence } from "@/lib/schema";
import { sectionContainer } from "@/lib/section-container";
import type { SectionSizing } from "@/lib/section-size";
import { toneClass, type SectionTone } from "@/lib/tone";
import type { Locale } from "@/lib/types";

/*
 * The FROZEN old markup of the `reviews-strip` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the
 * site now draws it from its preset, and `parts-equivalence-wave-d2.test.ts` keeps comparing it with this copy of
 * what `ReviewsStrip`, its `QuoteCard` and its `ReviewsCarousel` drew before. Its class strings are literal on
 * purpose (not the recipes), so a changed recipe shows up as a difference. Test code only; never change it.
 */

/** What one card shows. A testimonial has the first two; a featured review carries the rest. */
interface Quote {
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
  /** UXF2-B6-D (B6-11): the machine form of a date written in words (`date` then holds the words); unset = the date as stored. */
  dateIso?: string;
  /** UXF2-B6-D (B6-22): another quote of the strip links to the same address, so the link is named by the platform's page. */
  sharesProfile?: boolean;
}

/** A link to the review's own page only when it is an absolute web address — anything else is printed, not linked. */
const isWebUrl = (url: string) => /^https?:\/\//i.test(url.trim());

/** UXF2-B6-D: the quotes with each date in words (B6-11) and each shared profile address marked (B6-22). */
function withReviewDisplay(quotes: Quote[], locale: Locale): Quote[] {
  const counts = new Map<string, number>();
  for (const quote of quotes) {
    const url = quote.sourceUrl?.trim();
    if (url && isWebUrl(url)) counts.set(url, (counts.get(url) ?? 0) + 1);
  }
  return quotes.map((quote) => {
    const date = formatReviewDate(quote.date, locale);
    const url = quote.sourceUrl?.trim();
    return {
      ...quote,
      ...(date ? { date: date.text, dateIso: date.iso } : {}),
      ...(url && (counts.get(url) ?? 0) > 1 ? { sharesProfile: true } : {}),
    };
  });
}

function Stars({ value, className, score, count }: { value: number; className: string; score: string; count?: number }) {
  const t = useTranslations("home.reviews");
  // The average's row also says how many reviews are behind it (RS-UI-C05).
  const label = count === undefined ? t("starsOutOf", { value: score, max: 5 }) : t("ratingLabel", { value: score, max: 5, count });
  return (
    <div className="flex flex-wrap text-gold" role="img" aria-label={label}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={className} fill={i < Math.round(value) ? "currentColor" : "none"} />
      ))}
    </div>
  );
}

/**
 * One quote. A testimonial (a name and a sentence) is the engine's original card, untouched. A
 * featured review — the doctor fork's card — adds a centred caption block below the quote: the
 * author, then the star row, then the review's own date and the platform, linked to the review;
 * each of those is drawn only when the entry has it. The date/source line wraps (`flex-wrap`) and
 * the author shrinks and breaks (`min-w-0`, `break-words`) because on a phone an unbroken row makes
 * the whole page scroll sideways (the fork's p33-28 fix). A blank author (`reviewerInitials` gives
 * «» for a name with no letter) draws no author line.
 *
 * Its own module, not part of `reviews-strip.tsx`: the carousel (a client component) renders it too,
 * and the strip is a server component that must not be imported into the client bundle.
 */
function QuoteCard({ quote, labels }: { quote: Quote; labels: QuoteTextLabels }) {
  const { stars } = quote;
  const t = useTranslations("home.reviews");
  const tCommon = useTranslations("common");
  const hasDate = Boolean(quote.date);
  const hasSource = Boolean(quote.source);
  if (stars === undefined && !hasDate && !hasSource) {
    return (
      <figure className="m-card flex h-full flex-col rounded-lg border border-border bg-background p-6">
        <blockquote lang={quote.lang} className="flex flex-1 flex-col justify-center text-center font-display text-lg leading-relaxed text-foreground/90 italic">
          <QuoteText text={quote.quote} labels={labels} />
        </blockquote>
        <figcaption className="mt-6 text-xs tracking-[0.2em] font-normal text-gold case-labels">
          {quote.author}
        </figcaption>
      </figure>
    );
  }
  return (
    <figure className="m-card flex h-full flex-col rounded-lg border border-border bg-background p-6">
      <blockquote lang={quote.lang} className="flex flex-1 flex-col justify-center text-center font-display text-lg leading-relaxed break-words text-foreground/90 italic">
        <QuoteText text={quote.quote} labels={labels} />
      </blockquote>
      <figcaption className="mt-6 flex flex-col items-center gap-2 text-xs tracking-[0.15em] text-gold case-labels">
        {quote.author ? <span className="min-w-0 max-w-full break-words text-center font-normal">{quote.author}</span> : null}
        {stars !== undefined ? <Stars value={stars} className="size-3.5" score={String(stars)} /> : null}
        {hasDate || hasSource ? (
          <span className="flex flex-wrap items-center justify-center gap-1 text-muted-foreground normal-case">
            {quote.dateIso ? <time dateTime={quote.dateIso}>{quote.date}</time> : quote.date}
            {hasSource ? (
              quote.sourceUrl && isWebUrl(quote.sourceUrl) ? (
                <span>
                  {"· "}
                  <a
                    href={quote.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-6 items-center transition-colors hover:text-gold"
                    {...(quote.sharesProfile
                      ? { "aria-label": `${t("sourceProfile", { source: quote.source ?? "" })} ${tCommon("opensInNewTab")}` }
                      : quote.author
                        ? { "aria-label": `${t("sourceLink", { source: quote.source ?? "", author: quote.author })} ${tCommon("opensInNewTab")}` }
                        : {})}
                  >
                    {quote.source}
                    {quote.sharesProfile || quote.author ? null : <NewTabText />}
                  </a>
                </span>
              ) : (
                <span>· {quote.source}</span>
              )
            ) : null}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

interface ReviewsCarouselProps {
  /** The featured reviews, already reduced to initials (`getRating()` does that): a full name never gets this far. */
  quotes: readonly Quote[];
  labels: CarouselLabels;
  /** «Περισσότερα» / «Λιγότερα» under a long quote. */
  quoteLabels: QuoteTextLabels;
  /** The gap above the carousel: the strip's rhythm (`mt-14` classic, `mt-10` compact). */
  className?: string;
}

/**
 * The featured reviews as a carousel: the shared `Carousel` (1 review on a phone, 2 from md, 3 from lg;
 * the stylesheet decides) with autoplay and its pause button, one server-rendered `QuoteCard` per slide.
 * Its server HTML is the one this component always rendered (`reviews-carousel.test.ts`, the goldens).
 */
function ReviewsCarousel({ quotes, labels, quoteLabels, className }: ReviewsCarouselProps) {
  return (
    <Carousel perView="reviews" autoplay labels={labels} className={className}>
      {quotes.map((quote, index) => (
        <QuoteCard key={`${quote.author}-${index}`} quote={quote} labels={quoteLabels} />
      ))}
    </Carousel>
  );
}

/** How many quotes the strip shows unless `limit` says otherwise — today's three. */
const DEFAULT_LIMIT = 3;

/**
 * The strip's two vertical rhythms (engine-doctor-parity spec §3.3): the section's
 * own padding, the gap above the quotes, the gap above the links. "classic" is the
 * engine's own; "compact" is the doctor fork's `section-y` / `mt-10` / `mt-8`.
 */
const RHYTHM = {
  classic: { section: "section-y", grid: "mt-10", links: "mt-8" },
  compact: { section: "section-y", grid: "mt-8", links: "mt-6" },
} as const;

export interface ReviewsStripOracleProps {
  locale: Locale;
  /** `readers.getRating()` — null when the site has no aggregate rating. */
  rating: ReturnType<Readers["getRating"]>;
  /** `readers.getTestimonials(locale)` — the static fallback quotes. */
  testimonials: ReturnType<Readers["getTestimonials"]>;
  /** `readers.getPresence()` — where each `reviewSources` link points. */
  presence: Presence;
  /** Whether `/reviews` is a page this site serves (`readers.getNav(locale).routableSlugs`) — the single
   * all-reviews link renders only then; a link to a page that is not there is the site's own 404. */
  reviewsRoutable: boolean;
  kicker?: string;
  title?: string;
  /** How many quotes to show (default 3) — the doctor fork shows 6. `0` leaves the average alone. */
  limit?: number;
  /** Small print under the caption, e.g. "per DoctorAnytime" when the average reflects one source; `{doctorAnytime}`
   * and `{google}` print that platform's count (`renderRatingNote`). */
  note?: string;
  /** The caption template — see `renderBasedOn`. Unset: no caption. */
  basedOn?: string;
  /** The text of the single `/reviews` link. Unset: no such link. */
  cta?: string;
  /** Ordered `presence` keys, one "all reviews on {platform}" link each (the fork: google, then doctoranytime).
   * Non-empty, it replaces the `/reviews` link; a key whose URL is unset draws no link. */
  reviewSources?: string[];
  /** The link text for a `reviewSources` key: `{platform}` is the platform's neutral name («Google»). Unset:
   * the link reads the platform name alone. */
  allOn?: string;
  /** "classic" (the default) is today's spacing; "compact" is the doctor fork's. */
  rhythm?: "classic" | "compact";
  /** "auto" (default): featured reviews scroll in a carousel, else the card grid; "grid": always the card grid;
   * "aggregate": the average, its caption, the note and the links only — no quotes (plan 34, DESIGN §5.2). */
  layout?: ReviewsLayout;
  /** "surface" (default) is today's tinted band; "plain" is the page background. */
  tone?: SectionTone;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** The quote cards' «Μέγεθος» (`sizeProp`); unset = today's cards. */
  size?: SectionSizing | null;
}

const LINK_CLASS = "inline-flex min-h-11 items-center text-xs font-medium tracking-[0.25em] text-gold case-labels transition-colors hover:text-gold-soft";

export function ReviewsStripOracle({
  locale,
  rating,
  testimonials,
  presence,
  reviewsRoutable,
  kicker,
  title,
  limit,
  note,
  basedOn,
  cta,
  reviewSources,
  allOn,
  rhythm = "classic",
  layout = "auto",
  tone = "surface",
  as,
  size,
}: ReviewsStripOracleProps) {
  const t = useTranslations("home.reviews");
  const tPresence = useTranslations("presence");
  const tCommon = useTranslations("common");
  const spacing = RHYTHM[rhythm];
  // `rating` is a destructured prop, i.e. already a local const, so it
  // narrows inside the star-map closure exactly as the old local did.
  // null when `asOf` is missing or malformed, which drops the date and keeps
  // the caption — a bad date must never suppress the rating itself.
  const ratingAsOf = rating ? formatMonthYear(rating.asOf, locale) : null;
  const caption = rating ? renderBasedOn(basedOn, rating.count, ratingAsOf) : null;
  // `{doctorAnytime}`/`{google}` in the note become each platform's own count (plan 36).
  const noteText = rating ? renderRatingNote(note, rating.sources) : null;

  const max = typeof limit === "number" && Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : DEFAULT_LIMIT;
  // Owner-curated Google reviews win when there are any (plan 04 §2); the
  // existing static testimonials are the fallback while none are featured
  // yet, not a permanent second content source.
  const featured = rating ? rating.featuredReviews : [];
  // Featured reviews are a carousel (a scroll-snap track that scrolls inside its own box: it cannot
  // widen the page, whatever a caption row holds). The plain testimonial fallback stays the card
  // grid, and `grid-cols-1` (= `minmax(0, 1fr)`) gives that grid a base column in the compact
  // (doctor) rhythm (plan 33, p33-28: `src/lib/mobile-overflow.test.ts` pins it). The classic
  // rhythm's testimonials keep the classes they always had.
  // The `grid` layout is new (plan 34), so it always pins its column; `auto` keeps today's classes.
  const pinColumn = rhythm === "compact" || layout !== "auto";
  const quotes: Quote[] = withReviewDisplay(
    layout === "aggregate"
      ? []
      : featured.length > 0
      ? featured.slice(0, max).map((review) => ({
          quote: review.text,
          author: review.author,
          stars: review.stars,
          date: review.originalDate,
          source: review.source ?? undefined,
          sourceUrl: review.sourceUrl,
          // A review is stored in the language its author wrote it, which is not recorded: the site's own language.
          lang: locale === routing.defaultLocale ? undefined : routing.defaultLocale,
        }))
      : testimonials.slice(0, max),
    locale,
  );

  // A fresh client has collected no quotes yet; without this the home page
  // asks "what our guests say" and then shows no guests.
  if (quotes.length === 0 && !rating) return null;
  const carousel = layout === "auto" && featured.length > 0;

  // The carousel's controls are named here, in the site's locale; one dot label per quote (a phone shows one a page).
  const carouselLabels: CarouselLabels = {
    region: t("carouselLabel"),
    previous: t("previous"),
    next: t("next"),
    pause: t("pause"),
    play: t("play"),
    dots: featured.length > 0 ? quotes.map((_, index) => t("goToPage", { n: index + 1 })) : [],
  };

  const quoteLabels = { more: t("showMore"), less: t("showLess"), open: t("quoteOpen"), close: t("quoteClose") };

  // One link per listed platform whose page the business has (once each, in the listed order) — or,
  // when none are listed, the single link to this site's own /reviews page, if there is one.
  const listed = (reviewSources ?? []).length > 0;
  const platforms = [...new Set(reviewSources ?? [])].flatMap((key) => {
    const url = Object.hasOwn(presence, key) ? presence[key as keyof Presence] : null;
    return url ? [{ key: key as keyof Presence, url }] : [];
  });
  const platformLabel = (key: keyof Presence) => {
    const name = tPresence(key);
    return allOn ? allOn.replace(/\{platform\}/g, () => name) : name;
  };
  // Without {platform} in the text every link would read alike, so the platform joins the link's accessible name.
  const textNamesPlatform = !allOn || allOn.includes("{platform}");

  return (
    <section className={toneClass(tone) || undefined}>
      <div className={sectionContainer(spacing.section)}>
        <Reveal>
          <SectionHeading
            kicker={kicker || t("kicker")}
            title={title}
            as={as}
          />
          {rating ? (
            <div className="mt-6 flex items-center justify-center gap-3">
              <span className="font-display text-4xl font-normal text-gold">
                {rating.average.toLocaleString(intlLocale(locale))}
              </span>
              <div>
                <Stars value={rating.average} className="size-4" score={rating.average.toLocaleString(intlLocale(locale))} count={rating.count} />
                {caption ? <p className="mt-1 text-xs text-muted-foreground">{caption}</p> : null}
                {noteText ? <p className="mt-0.5 text-xs text-muted-foreground">{noteText}</p> : null}
              </div>
            </div>
          ) : null}
        </Reveal>

        {quotes.length > 0 ? (
          <SizeScope size={size}>
            {carousel ? (
              // Owner-curated reviews: the carousel (`reviews-carousel.tsx`), whose controls and
              // labels are the client's; it takes the rhythm's gap as its own top margin.
              <Reveal>
                <ReviewsCarousel quotes={quotes} labels={carouselLabels} quoteLabels={quoteLabels} className={spacing.grid} />
              </Reveal>
            ) : (
              // A grid whose columns come only from a breakpoint variant has one implicit `auto` column
              // below it, as wide as its widest card's min-content, and the page scrolls sideways.
              // `grid-cols-1` pins it (see `pinColumn`). The classic rhythm's testimonial cards have no
              // caption row to outgrow a phone, and keep the classes they always had.
              <div className={`${spacing.grid} grid ${pinColumn ? "grid-cols-1 " : ""}gap-8 md:grid-cols-3`}>
                {quotes.map((quote, index) => (
                  <Reveal key={`${quote.author}-${index}`} delay={staggerDelay(index, 0.12)}>
                    <QuoteCard quote={quote} labels={quoteLabels} />
                  </Reveal>
                ))}
              </div>
            )}
          </SizeScope>
        ) : null}

        {listed ? (
          platforms.length > 0 ? (
            <Reveal className={`${spacing.links} flex flex-wrap justify-center gap-x-8 gap-y-2 text-center`}>
              {platforms.map(({ key, url }) => (
                <a
                  key={key}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={LINK_CLASS}
                  aria-label={textNamesPlatform ? undefined : `${platformLabel(key)} — ${tPresence(key)} ${tCommon("opensInNewTab")}`}
                >
                  {platformLabel(key)}
                  {textNamesPlatform ? <NewTabText /> : null}
                </a>
              ))}
            </Reveal>
          ) : null
        ) : reviewsRoutable && cta ? (
          <Reveal className={`${spacing.links} text-center`}>
            <Link href="/reviews" className={LINK_CLASS}>
              {cta}
            </Link>
          </Reveal>
        ) : null}
      </div>
    </section>
  );
}
