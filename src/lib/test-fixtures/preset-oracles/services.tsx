import { ArrowRight, ChevronDown, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { Reveal } from "@/components/shared/reveal";
import { RichText } from "@/components/shared/rich-text";
import { SectionHeading } from "./section-heading";
import { SizeScope } from "@/lib/test-fixtures/size-scope";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { childHeading } from "@/lib/heading-level";
import { isOptimizableRaster } from "@/lib/media-optimize";
import { staggerDelay } from "@/lib/reveal-delay";
import type { SectionSizing } from "@/lib/section-size";
import {
  groupServices,
  hasPhoneRows,
  servicesGridClass,
  type ServicesLayout,
  type ServicesPhoneLayout,
} from "@/lib/services-layout";

/*
 * The FROZEN old markup of the `services` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site
 * now draws it from its preset, and `parts-equivalence-wave-d1.test.ts` keeps comparing it with this copy of what
 * `Services` drew before (every layout, the phone rows, groups, linked and unlinked cards). Its class strings are
 * literal on purpose (not the recipes), so a changed recipe shows up as a difference. Test code only; never change it.
 */

/** One `practice.services[]` entry with its `icon` path already resolved to
 * a public URL by the caller (`readers.mediaUrl(service.icon)`), so this
 * component needs no media resolver of its own. */
interface ServiceCard {
  slug: string;
  name: string;
  description: string;
  duration: number | null;
  iconSrc: string | null;
  /** The same `icon` with its `content/media/...` path and pixel size (`servicePhoto` in the registry), so a photo
   * stored as the icon is drawn from its small responsive variants. Unset: the plain `iconSrc` is drawn. */
  icon?: ServicePhoto | null;
  /** The locale-relative page of this service (`/services/<slug>`, from
   * `readers.getServicePages`). Unset or null when the site has no service
   * pages — the card is then the plain, unlinked block it always was. */
  href?: string | null;
  /** The service's own photo (`image`), resolved by the caller; the `photo-cards` layout draws it. */
  photo?: ServicePhoto | null;
  /** The heading this service is listed under (`group`); null or empty = not grouped. */
  group?: string | null;
  /** The service page's long text, split into paragraphs (`ServicePage.paragraphs`); the `accordion` layout shows it
   * in the opened row. Unset or empty: the opened row shows `description` instead. */
  body?: string[];
}

/** A service photo: its `content/media/...` path (for the responsive variants), URL, size and alt text. */
interface ServicePhoto {
  src: string;
  url: string;
  width: number | null;
  height: number | null;
  /** "" = decorative. */
  alt: string;
}

interface ServicesProps {
  services: ServiceCard[];
  /** "icon-cards" (default, today's cards), "photo-cards", "compact-list" or "accordion" (`resolveServicesLayout`). */
  layout?: ServicesLayout;
  /** «Διάταξη κινητού» (`resolveServicesPhoneLayout`): "same" (default, today's cards) or "rows" = one low row per
   * card below 640 px. Only the card layouts read it (`hasPhoneRows`). */
  phoneLayout?: ServicesPhoneLayout;
  kicker?: string;
  title?: string;
  /** Shared pictogram shown when a service has no `icon` of its own. */
  defaultIcon?: string | null;
  /** Show only the first N services (plan 36 WP4, audit I34); unset or 0 = all of them. */
  limit?: number;
  /** The services page (`getServicesContext().indexHref`): a shortened list links to it, «Όλες οι υπηρεσίες».
   * Null when the site has no such page — the list is then shortened with no link. */
  allServicesHref?: string | null;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** The cards' «Μέγεθος» (`sizeProp`); unset = today's cards. A small phone size puts two cards in a row. */
  size?: SectionSizing | null;
}

/** The first `limit` services, or all of them when `limit` is unset or 0. */
function firstServices<T>(services: T[], limit: number | undefined): T[] {
  return limit ? services.slice(0, limit) : services;
}

/**
 * The heading level of a card's title: one level below the section's own
 * heading. The section heading is an `h1` when this is a page's first
 * section (a page built from this section alone, like the engine's doctor
 * example's `/services`) and an `h2` otherwise (the home page), so the cards
 * are `h2` / `h3`. The cards used to be `h3` under an `h1`, a skipped level
 * that `scripts/audit-headings.mjs` (blocking, and run on the doctor example
 * in CI) fails.
 */
function serviceCardHeading(as: "h1" | "h2" | undefined): "h2" | "h3" {
  return as === "h1" ? "h2" : "h3";
}

/** The card box. Unlinked = the pre-plan-33 string, unchanged (nothing to click,
 * so no hover affordance either); linked adds the positioning context of the
 * stretched link, the `group` the icon and the "learn more" arrow react to, and
 * the hover / keyboard-focus response: a 3 px lift, a soft gold-tinted shadow
 * and a border tint over 300 ms ease-out. Literal strings (Tailwind scans source).
 *
 * Tailwind 4 writes `-translate-y-*` / `scale-*` to the individual `translate` /
 * `scale` properties (not `transform`), so the transition lists `translate`, and
 * the transforms exist only under `motion-safe:`; `motion-reduce:` drops the
 * transition, so a visitor who asks for less motion gets an instant colour change
 * and nothing moves. `hover:` is already wrapped in `(hover: hover)` by Tailwind 4,
 * so a touch screen never gets a sticky lift. */
const SERVICE_CARD_CLASS = "m-card flex h-full flex-col rounded-lg border border-border bg-surface p-6";
const SERVICE_CARD_LINKED_CLASS =
  "m-card group relative flex h-full flex-col rounded-lg border border-border bg-surface p-6 transition-[translate,box-shadow,border-color] duration-300 ease-out hover:border-gold/60 hover:shadow-lg hover:shadow-gold/10 focus-within:border-gold/60 focus-within:shadow-lg focus-within:shadow-gold/10 motion-safe:hover:-translate-y-[3px] motion-safe:focus-within:-translate-y-[3px] motion-reduce:transition-none";

/** The round pictogram badge: still on an unlinked card, a slight scale with the card's `group` on a linked one. */
const SERVICE_ICON_CLASS = "inline-flex size-14 items-center justify-center rounded-full bg-gold/10";
const SERVICE_ICON_LINKED_CLASS =
  "inline-flex size-14 items-center justify-center rounded-full bg-gold/10 transition-transform duration-300 ease-out motion-safe:group-hover:scale-110 motion-safe:group-focus-within:scale-110 motion-reduce:transition-none";

/** The full-width 4:3 photo panel of a card (ported from the dr-deigmatias fork, 2026-09-27): the photo is
 * cropped, never letterboxed, above the card text in its own `p-6` body. Still on an unlinked card, a 5 % zoom
 * with the card's `group` on a linked one, only under `motion-safe:`. DESIGN §10 P1: these land now, and the
 * services `photo-cards` variant (wave D, D1) draws them with the service's `image`, else its `icon`. */
const SERVICE_IMAGE_WRAP_CLASS = "relative aspect-4/3 w-full overflow-hidden bg-gold/10";
const SERVICE_IMAGE_CLASS = "size-full object-cover";
const SERVICE_IMAGE_LINKED_CLASS =
  "size-full object-cover transition-transform duration-300 ease-out motion-safe:group-hover:scale-105 motion-safe:group-focus-within:scale-105 motion-reduce:transition-none";

/** The photo card's box: the icon card without its padding (the photo panel runs edge to edge, the text sits in
 * its own `p-6` body) and with `overflow-hidden` so the panel keeps the rounded corners. */
const SERVICE_PHOTO_CARD_CLASS = "m-card flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface";
const SERVICE_PHOTO_CARD_LINKED_CLASS =
  "m-card group relative flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface transition-[translate,box-shadow,border-color] duration-300 ease-out hover:border-gold/60 hover:shadow-lg hover:shadow-gold/10 focus-within:border-gold/60 focus-within:shadow-lg focus-within:shadow-gold/10 motion-safe:hover:-translate-y-[3px] motion-safe:focus-within:-translate-y-[3px] motion-reduce:transition-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold";

/** A compact-list row: at least 56 px tall (a comfortable touch target), the whole row the link when linked. */
const SERVICE_ROW_CLASS = "flex h-full min-h-14 items-center gap-4 rounded-lg border border-border bg-surface px-5 py-3";
const SERVICE_ROW_LINKED_CLASS =
  "group relative flex h-full min-h-14 items-center gap-4 rounded-lg border border-border bg-surface px-5 py-3 transition-colors duration-300 ease-out hover:border-gold/60 focus-within:border-gold/60 motion-reduce:transition-none";

/**
 * «Γραμμές» on a phone (Owner decision O1, `hasPhoneRows`): the tokens each card part ADDS so that below `sm`
 * (640 px) a card is one low row — a 6rem square photo (or the icon) on the left, the title and one clamped line of
 * the description; the «learn more» cue and the duration are left out and the stretched title link keeps the whole
 * row clickable. Only `max-sm:` tokens, so a tablet and a computer draw the card as before; without «Γραμμές»
 * nothing is added and the markup is today's, byte for byte. Literal strings (Tailwind scans source).
 */
const SERVICE_ROWS_PHOTO_CARD_CLASS = "max-sm:flex-row max-sm:items-center";
const SERVICE_ROWS_IMAGE_WRAP_CLASS = "max-sm:aspect-square max-sm:w-24 max-sm:flex-none";
const SERVICE_ROWS_BODY_CLASS = "max-sm:min-w-0 max-sm:px-3.5 max-sm:py-2.5";
/** The icon card's row: a grid, the round icon spanning both text lines on the left (its own margin, so a card
 * without an icon gets no empty gap), the title over the description on the right in a shrinkable column. */
const SERVICE_ROWS_ICON_CARD_CLASS = "max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:items-center max-sm:p-4";
const SERVICE_ROWS_ICON_CLASS = "max-sm:row-span-2 max-sm:mr-4";
const SERVICE_ROWS_ICON_TEXT_CLASS = "max-sm:col-start-2";
const SERVICE_ROWS_TITLE_CLASS = "max-sm:mt-0 max-sm:text-lg max-sm:leading-snug";
const SERVICE_ROWS_TEXT_CLASS = "max-sm:mt-1 max-sm:line-clamp-1 max-sm:text-sm";
const SERVICE_ROWS_HIDDEN_CLASS = "max-sm:hidden";
/** A row's photo is 6rem wide on a phone; from `sm` it is the photo card's panel again. */
const SERVICE_ROWS_PHOTO_SIZES = "(max-width: 639px) 96px, (max-width: 1024px) 50vw, 33vw";
const SERVICE_PHOTO_SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";

/** `base` with the row tokens added when the cards are rows on a phone; `base` alone (today's string) otherwise. */
function withRows(base: string, rowTokens: string, rows: boolean | undefined): string {
  return rows ? `${base} ${rowTokens}` : base;
}

/** Seconds between two cards' reveal-on-scroll, every layout (the fork's 40 ms, down from 80 ms): the grid settles sooner. */
const SERVICE_REVEAL_STAGGER = 0.04;

/** The "learn more" arrow's nudge (the card is its `group`). */
const SERVICE_ARROW_CLASS =
  "size-4 transition-transform duration-300 ease-out motion-safe:group-hover:translate-x-1 motion-safe:group-focus-within:translate-x-1 motion-reduce:transition-none";

/** The title link of a linked card. `::after` stretches it over the whole card (one tab stop, one accessible
 * name = the service name, the full card is the click target); the focus ring is drawn on that `::after`, so
 * it surrounds the card, not just the title (the global `:focus-visible` outline is switched off on the link). */
const SERVICE_LINK_CLASS =
  "after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-gold";

/**
 * Straight render of `practice.services[]` (plan 17 §3). Ported from the
 * (now-frozen) `dr-deigmatias` fork's component of the same name; registered
 * in the section registry as `services` (`src/components/sections/index.tsx`),
 * which maps `readers.getPractice(locale).services` into `ServiceCard`s.
 * A card links to the service's own page (`/services/<slug>`, plan 33) when
 * the registry supplies an `href`.
 */
export function ServicesOracle({
  services: allServices,
  layout = "icon-cards",
  phoneLayout = "same",
  kicker,
  title,
  defaultIcon,
  limit,
  allServicesHref,
  as,
  size,
}: ServicesProps) {
  const t = useTranslations("services");
  const tSections = useTranslations("homeSections");
  // The accordion's rows share one `<details name>`, so opening one closes the others of this section only.
  // Called before the early return below: a hook runs on every render.
  const accordionName = `services-${useId()}`;
  const services = firstServices(allServices, limit);
  if (services.length === 0) return null;
  // Only a list that really leaves services out links to the full one.
  const allLink = services.length < allServices.length ? allServicesHref : null;
  const groups = groupServices(services);
  // Grouped, each group gets a heading one level under the section's, and its cards go one level further down;
  // the cards under no group heading stay one level under the section's, so no level is skipped.
  const grouped = groups.some((group) => group.heading !== null);
  const GroupHeading = childHeading(as ?? "h2");
  const rows = hasPhoneRows(layout, phoneLayout);
  const gridOf = (count: number) => servicesGridClass(layout, count, size?.phone === "small", rows);

  const cardsOf = (items: ServiceCard[], cardLevel: CardHeadingTag = serviceCardHeading(as)) =>
    items.map((service, index) => (
      <Reveal key={service.slug} delay={staggerDelay(index, SERVICE_REVEAL_STAGGER)}>
        {layout === "photo-cards" ? (
          <PhotoCard service={service} defaultIcon={defaultIcon} Heading={cardLevel} rows={rows} />
        ) : layout === "compact-list" ? (
          <ServiceRow service={service} Heading={cardLevel} />
        ) : layout === "accordion" ? (
          <AccordionRow service={service} defaultIcon={defaultIcon} Heading={cardLevel} name={accordionName} />
        ) : (
          <IconCard service={service} defaultIcon={defaultIcon} Heading={cardLevel} rows={rows} />
        )}
      </Reveal>
    ));

  return (
    <section className="mx-auto max-w-6xl px-4 section-y md:px-6">
      <SectionHeading kicker={kicker || t("kicker")} title={title} as={as} />
      <SizeScope size={size}>
        {grouped ? (
          groups.map((group) => (
            <div key={group.heading ?? ""} className="mt-10">
              {group.heading ? <GroupHeading className="font-display text-2xl md:text-3xl">{group.heading}</GroupHeading> : null}
              <div className={`mt-6 ${gridOf(group.items.length)}`}>{cardsOf(group.items, group.heading ? childHeading(GroupHeading) : undefined)}</div>
            </div>
          ))
        ) : (
          <div className={`mt-8 ${gridOf(services.length)}`}>{cardsOf(services)}</div>
        )}
      </SizeScope>
      {allLink ? (
        <div className="mt-8 text-center">
          <Button asChild variant="outline" className="m-button h-12 rounded-full px-8 text-sm tracking-wide">
            <Link href={allLink} prefetch={false}>
              {tSections("allServices")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      ) : null}
    </section>
  );
}

type CardHeadingTag = "h2" | "h3" | "h4";

/** The card's title: the stretched link when the service has a page, else plain text. */
function CardTitle({ service }: { service: ServiceCard }) {
  if (!service.href) return <>{service.name}</>;
  return (
    <Link href={service.href} prefetch={false} className={SERVICE_LINK_CLASS}>
      {service.name}
    </Link>
  );
}

/** The service's duration line and, on a linked card, the hidden «learn more» cue; both left out of a phone row. */
function CardFooter({ service, rows }: { service: ServiceCard; rows?: boolean }) {
  const t = useTranslations("services");
  const tCommon = useTranslations("common");
  return (
    <>
      {service.duration ? (
        <p className={withRows("mt-4 text-xs tracking-widest text-gold case-labels", SERVICE_ROWS_HIDDEN_CLASS, rows)}>
          {t("duration", { minutes: service.duration })}
        </p>
      ) : null}
      {service.href ? (
        // `mt-auto`: the cue sits at the card's bottom, so it lines up across a row of cards with longer and shorter texts.
        <span aria-hidden="true" className={withRows("mt-auto inline-flex items-center gap-1 pt-5 text-sm text-gold", SERVICE_ROWS_HIDDEN_CLASS, rows)}>
          {tCommon("learnMore")}
          <ArrowRight className={SERVICE_ARROW_CLASS} />
        </span>
      ) : null}
    </>
  );
}

interface CardProps {
  service: ServiceCard;
  defaultIcon?: string | null;
  Heading: CardHeadingTag;
  /** «Γραμμές»: the card is one low row on a phone (`SERVICE_ROWS_*`). */
  rows?: boolean;
}

/** The drawn size, in CSS pixels, of the icon card's round pictogram (`size-7`) and the photo card's fallback (`size-16`). */
const ICON_CARD_ICON_PX = 28;
const PHOTO_CARD_ICON_PX = 64;

interface ServiceIconProps {
  /** The resolved URL to draw (the service's own icon, else the shared one). */
  url: string;
  /** The service's icon with its media path and size; used only when it is the same file as `url`. */
  image?: ServicePhoto | null;
  sizePx: number;
  className: string;
}

/**
 * A service's pictogram, decorative (the card's title names the service), and never preloaded (plan 36 PERF §5.1):
 * an eager `<img>` makes React add a `<link rel=preload>` for it, and a site that stores its service PHOTOS as icons
 * then made every page download all of them (14.6 MB on dr-deigmatias). A raster photo goes through
 * `ResponsiveImage`, so a 28 px circle loads a 400 px AVIF instead of the original; an SVG pictogram stays a plain
 * lazy `<img>` with its drawn size, so the card does not shift when it arrives.
 */
function ServiceIcon({ url, image, sizePx, className }: ServiceIconProps) {
  const isPhoto = image && image.url === url && image.width && isOptimizableRaster(image.src);
  if (isPhoto) {
    return (
      <ResponsiveImage
        src={image.src}
        url={image.url}
        alt=""
        width={image.width}
        height={image.height}
        sizes={`${sizePx}px`}
        className={className}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static SVG pictogram, next/image is overkill
    <img src={url} alt="" width={sizePx} height={sizePx} loading="lazy" decoding="async" className={className} />
  );
}

/**
 * The service's own icon when it is a PHOTO (a raster file with a known size), as a decorative `ServicePhoto`;
 * null for an SVG pictogram, a missing icon or the shared default. A site that stores its service photos as icons
 * (dr-deigmatias, from the fork whose only card was the photo card) keeps that photo card in the default layout.
 */
function photoIcon(service: Pick<ServiceCard, "iconSrc" | "icon">): ServicePhoto | null {
  const icon = service.icon;
  if (!icon || !service.iconSrc || icon.url !== service.iconSrc || !icon.width) return null;
  if (!isOptimizableRaster(icon.src)) return null;
  return { ...icon, alt: "" };
}

/** Today's card (the default layout): the round pictogram, the title, the text. A photo stored as the icon is
 * drawn as the photo card instead (`photoIcon`): a photo squeezed into a 28 px circle shows nothing. */
function IconCard({ service, defaultIcon, Heading, rows }: CardProps) {
  const iconPhoto = photoIcon(service);
  if (iconPhoto) return <PhotoCard service={{ ...service, photo: iconPhoto }} defaultIcon={defaultIcon} Heading={Heading} rows={rows} />;
  const iconSrc = service.iconSrc ?? defaultIcon;
  const titleRowTokens = `${SERVICE_ROWS_ICON_TEXT_CLASS} ${SERVICE_ROWS_TITLE_CLASS}`;
  const textRowTokens = `${SERVICE_ROWS_ICON_TEXT_CLASS} ${SERVICE_ROWS_TEXT_CLASS}`;
  return (
    <div className={withRows(service.href ? SERVICE_CARD_LINKED_CLASS : SERVICE_CARD_CLASS, SERVICE_ROWS_ICON_CARD_CLASS, rows)}>
      {iconSrc ? (
        <span className={withRows(service.href ? SERVICE_ICON_LINKED_CLASS : SERVICE_ICON_CLASS, SERVICE_ROWS_ICON_CLASS, rows)}>
          <ServiceIcon url={iconSrc} image={service.icon} sizePx={ICON_CARD_ICON_PX} className="size-7" />
        </span>
      ) : null}
      <Heading className={withRows("mt-4 font-display text-2xl", titleRowTokens, rows)}>
        <CardTitle service={service} />
      </Heading>
      <p className={withRows("card-text mt-3 text-base leading-relaxed text-muted-foreground", textRowTokens, rows)}>
        {service.description}
      </p>
      <CardFooter service={service} rows={rows} />
    </div>
  );
}

/**
 * The photo card (ported from the dr-deigmatias fork, 2026-09-27): a full-width 4:3 panel above a `p-6` body.
 * The panel shows the service's photo, cropped; without one, its pictogram (else the shared one) centred on
 * the tinted panel; with neither, the tinted panel alone, so every card in the row lines up.
 */
function PhotoCard({ service, defaultIcon, Heading, rows }: CardProps) {
  const iconSrc = service.iconSrc ?? defaultIcon;
  return (
    <div className={withRows(service.href ? SERVICE_PHOTO_CARD_LINKED_CLASS : SERVICE_PHOTO_CARD_CLASS, SERVICE_ROWS_PHOTO_CARD_CLASS, rows)}>
      <div className={withRows(SERVICE_IMAGE_WRAP_CLASS, SERVICE_ROWS_IMAGE_WRAP_CLASS, rows)}>
        {service.photo ? (
          <ResponsiveImage
            src={service.photo.src}
            url={service.photo.url}
            alt={service.photo.alt}
            width={service.photo.width}
            height={service.photo.height}
            fill
            sizes={rows ? SERVICE_ROWS_PHOTO_SIZES : SERVICE_PHOTO_SIZES}
            className={service.href ? SERVICE_IMAGE_LINKED_CLASS : SERVICE_IMAGE_CLASS}
          />
        ) : iconSrc ? (
          <span className="flex size-full items-center justify-center">
            <ServiceIcon url={iconSrc} image={service.icon} sizePx={PHOTO_CARD_ICON_PX} className="size-16" />
          </span>
        ) : null}
      </div>
      <div className={withRows("flex flex-1 flex-col p-6", SERVICE_ROWS_BODY_CLASS, rows)}>
        <Heading className={withRows("font-display text-2xl", SERVICE_ROWS_TITLE_CLASS, rows)}>
          <CardTitle service={service} />
        </Heading>
        <p className={withRows("card-text mt-3 text-base leading-relaxed text-muted-foreground", SERVICE_ROWS_TEXT_CLASS, rows)}>{service.description}</p>
        <CardFooter service={service} rows={rows} />
      </div>
    </div>
  );
}

/** One compact-list row: the name (and the duration), with a chevron when the row leads to the service's page. */
function ServiceRow({ service, Heading }: Omit<CardProps, "defaultIcon">) {
  const t = useTranslations("services");
  return (
    <div className={service.href ? SERVICE_ROW_LINKED_CLASS : SERVICE_ROW_CLASS}>
      <div className="min-w-0 flex-1">
        <Heading className="font-display text-lg leading-snug break-words">
          <CardTitle service={service} />
        </Heading>
        {service.duration ? (
          <p className="mt-1 text-xs tracking-widest text-gold case-labels">
            {t("duration", { minutes: service.duration })}
          </p>
        ) : null}
      </div>
      {service.href ? <ChevronRight aria-hidden="true" className={`shrink-0 text-gold ${SERVICE_ARROW_CLASS}`} /> : null}
    </div>
  );
}

/** An accordion row: one `<details>` box. Every closed row has the same padding, border and radius, so closed and
 * open rows line up; the open one draws its border in the accent colour itself, never a see-through tint of it (a
 * colour the site's palette does not have). A name is 1rem on a phone, so most names keep the rows one line tall.
 * The panel's height animation lives in `globals.css` (`.service-accordion`): browsers that cannot animate it, and
 * visitors who ask for less motion, open it at once. */
const SERVICE_ACCORDION_CLASS =
  "service-accordion group rounded-lg border border-border bg-surface transition-colors duration-300 ease-out hover:border-gold/60 open:border-gold motion-reduce:transition-none";
/** The always-visible part, all of it clickable: the name over its one-line description, the chevron on the right.
 * A grid whose first column can shrink, so a long name wraps instead of widening the page. */
const SERVICE_ACCORDION_SUMMARY_CLASS =
  "grid min-h-16 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-lg px-5 py-4 md:px-6 [&::-webkit-details-marker]:hidden";
/** The opened panel: the photo card over the text on a phone, side by side (2 : 3) from `md`. */
const SERVICE_ACCORDION_PANEL_CLASS =
  "grid grid-cols-1 gap-6 border-t border-border px-5 pt-5 pb-6 md:grid-cols-5 md:gap-8 md:px-6";
/** The panel's photo card: the photo-cards layout's 4:3 panel in its own rounded, bordered box. */
const SERVICE_ACCORDION_IMAGE_CLASS = "block overflow-hidden rounded-lg border border-border md:col-span-2";
/** The panel photo's drawn width: the whole row on a phone, about 2/5 of the 72rem section from `md`. */
const SERVICE_ACCORDION_IMAGE_SIZES = "(max-width: 767px) 100vw, 420px";

interface AccordionRowProps extends CardProps {
  /** The `<details name>` the section's rows share (one open at a time). */
  name: string;
}

/**
 * One accordion row (`<details>`, no script): the summary names the service (a heading at the cards' level) with
 * its description on one line; the panel shows the service's photo card, its page text (else the description) and
 * a small «Περισσότερα →» link whose accessible name carries the service's name. The photo links to the same
 * page but stays out of the tab order and the accessibility tree, so each page is one tab stop. No page, no links.
 */
function AccordionRow({ service, defaultIcon, Heading, name }: AccordionRowProps) {
  const t = useTranslations("services");
  const body = service.body ?? [];
  const paragraphs = body.length > 0 ? body : [service.description];
  // A photo stored as the icon counts as the photo, as in the default layout (`photoIcon`).
  const photo = service.photo ?? photoIcon(service);
  const iconSrc = service.iconSrc ?? defaultIcon;
  const image = (
    <span className={`block ${SERVICE_IMAGE_WRAP_CLASS}`}>
      {photo ? (
        <ResponsiveImage
          src={photo.src}
          url={photo.url}
          alt={service.href ? "" : photo.alt}
          width={photo.width}
          height={photo.height}
          fill
          sizes={SERVICE_ACCORDION_IMAGE_SIZES}
          className={SERVICE_IMAGE_CLASS}
        />
      ) : iconSrc ? (
        <span className="flex size-full items-center justify-center">
          <ServiceIcon url={iconSrc} image={service.icon} sizePx={PHOTO_CARD_ICON_PX} className="size-16" />
        </span>
      ) : null}
    </span>
  );
  return (
    <details name={name} className={SERVICE_ACCORDION_CLASS}>
      <summary className={SERVICE_ACCORDION_SUMMARY_CLASS}>
        <Heading className="col-start-1 font-display text-base leading-snug break-words sm:text-lg md:text-xl">{service.name}</Heading>
        {/* Hidden while open: the panel shows the text in full, so the row never says the same thing twice. */}
        <span className="card-text col-start-1 mt-1 line-clamp-1 text-sm text-muted-foreground group-open:hidden">{service.description}</span>
        <ChevronDown
          aria-hidden="true"
          className="col-start-2 row-span-2 row-start-1 size-5 text-gold transition-transform duration-300 ease-out group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className={SERVICE_ACCORDION_PANEL_CLASS}>
        {service.href ? (
          <Link href={service.href} prefetch={false} tabIndex={-1} aria-hidden="true" className={SERVICE_ACCORDION_IMAGE_CLASS}>
            {image}
          </Link>
        ) : (
          <div className={SERVICE_ACCORDION_IMAGE_CLASS}>{image}</div>
        )}
        <div className="min-w-0 md:col-span-3">
          {service.duration ? (
            <p className="mb-3 text-xs tracking-widest text-gold case-labels">{t("duration", { minutes: service.duration })}</p>
          ) : null}
          <div className="max-w-prose space-y-4 text-base leading-relaxed break-words text-muted-foreground">
            <RichText paragraphs={paragraphs} subheadingClassName="text-lg md:text-xl" subheadingAs={childHeading(Heading)} />
          </div>
          {service.href ? (
            <p className="mt-5 max-w-prose text-right">
              <Link
                href={service.href}
                prefetch={false}
                aria-label={t("fullPageLabel", { name: service.name })}
                className="inline-flex min-h-6 items-center gap-1 text-sm font-medium text-gold underline-offset-4 hover:underline"
              >
                {t("fullPage")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </p>
          ) : null}
        </div>
      </div>
    </details>
  );
}
