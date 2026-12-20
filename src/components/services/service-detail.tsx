import { ArrowRight, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { motionProps } from "@/components/parts/part-motion";
import { NewTabText } from "@/components/shared/new-tab-notice";
import { withImageMotion } from "@/components/shared/image-motion";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { Reveal } from "@/components/shared/reveal";
import { RichText } from "@/components/shared/rich-text";
import { FaqQuestion } from "@/components/services/faq-question";
import { AccordionOpenAll } from "@/components/shared/animation-runtime-lazy";
import { bandNumbers, lastBandPosition, withSectionBand } from "@/components/sections/section-band";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { ComponentDefaults } from "@/lib/animation/components";
import { OPEN_ALL_MIN_ITEMS } from "@/lib/easy-use";
import { elementMotion, hostAttributes } from "@/lib/animation/resolve";
import { withoutFrameBackground } from "@/lib/image-frame";
import { FREE_PHOTO_CLASS, SERVICE_PAGE_PHOTO_FREE_CLASS, SERVICE_PAGE_PHOTO_FREE_FILL_CLASS } from "@/lib/parts/recipes";
import type { ServicePage } from "@/lib/readers";
import { bookBandClass, type SectionLookTheme } from "@/lib/section-look";
import { staggerDelay } from "@/lib/reveal-delay";
import {
  SERVICE_TOC_MIN_SECTIONS,
  serviceSectionId,
  type ServiceExtras,
  type ServicePart,
  serviceTextHeadingId,
  type ServiceContentsEntry,
} from "@/lib/service-pages";

/** The step between two related-service cards' fade-ins (`staggerDelay` caps the total). */
const RELATED_STAGGER_SECONDS = 0.08;

export interface ServiceDetailProps {
  /** RS-ANIM-02 (design 4.3): the site's component defaults (`componentDefaults`), set only when the site sets some; the page's buttons and picture are of those kinds. */
  components?: ComponentDefaults;
  service: ServicePage;
  /** The curated or the next few other services (`curatedRelatedServices()`), already ordered. */
  related: readonly ServicePage[];
  /** The procedure-page fields (plan 36 WP3: titled parts, questions, note, reviewed date). Absent or all empty =
   * the page renders exactly as it did before them (pinned by service-detail-golden.test.ts). */
  extras?: ServiceExtras;
  homeLabel: string;
  /** What a service page calls the group it hangs under («Υπηρεσίες»): the middle crumb, the kicker above the name and the back link. */
  indexLabel: string;
  /** "/services" only when a routable `services` page exists (the doctor site has none: «Υπηρεσίες» is a non-link menu parent).
   * With null the middle crumb is plain text and the back link is left out. */
  indexHref: string | null;
  /** Already formatted ("30′" / "30 min"); null hides the line. */
  durationLabel: string | null;
  /** `site.header.cta` resolved for the locale; null = no booking button. */
  cta: { label: string; href: string } | null;
  /** `contact.phone` formatted for display + its `tel:` href; null = no phone button. */
  phone: { display: string; href: string } | null;
  /** Message-catalogue strings, passed in so this component reads no messages itself. */
  labels: { breadcrumb: string; other: string; bookTitle: string };
  /**
   * The site's look of sections (`theme.sections`, `serviceDetailProps` sets it only when the theme sets a background or a focus): the
   * page's blocks (intro, details, questions, booking call, other services) are then bands, as the sections of a section-built page.
   * Absent, the page is exactly what it was (pinned by service-detail-golden.test.ts).
   */
  look?: SectionLookTheme;
  /** RS-UI-C01 «Εύκολη χρήση» (`site.easyUse`): set only while on, so every other site's props are today's. */
  easy?: { show: string; hide: string; openAll: string; closeAll: string };
  /** RS-UI-C15 «Σε αυτή τη σελίδα»: links to the page's own headings, in place of the contents box. Set only while
   * «Εύκολη χρήση» is on and the page has three or more. */
  easyContents?: { title: string; entries: readonly ServiceContentsEntry[] };
}

/** The room under a band's content: the band's own padding, so the content does not touch the blend into the next band. */
const BAND_BOTTOM_SPACE = "pb-10 md:pb-14";

/** How a call-to-action href must be rendered: `site.header.cta.href` is content, so it can be a full URL, a
 * locale-relative path or a `tel:`/`mailto:`/`#` target — a bare `<a href="/contact">` would lose the locale prefix
 * and 404 in a static export, and the locale-aware `Link` would mangle a `tel:`. */
type CtaKind = "external" | "internal" | "plain";
export function ctaKind(href: string): CtaKind {
  if (/^https?:\/\//i.test(href)) return "external";
  if (href.startsWith("/") && !href.startsWith("//")) return "internal";
  return "plain";
}

const CTA_BUTTON = "h-auto min-h-12 rounded-full px-8 py-2 text-center text-sm tracking-wide whitespace-normal";

function CtaLink({ href, variant, children, components }: { href: string; variant?: "outline"; children: ReactNode; components?: ComponentDefaults }) {
  const kind = ctaKind(href);
  // The page's call to action is a button of the site's button kind (4.3): its attributes, none for a site that sets no animation.
  const site = components === undefined ? {} : { components };
  const motion = { ...hostAttributes(site), ...motionProps(elementMotion({ kind: "button", site, className: CTA_BUTTON })) };
  return (
    <Button asChild variant={variant} className={CTA_BUTTON}>
      {kind === "internal" ? (
        <Link href={href} {...motion}>
          {children}
        </Link>
      ) : kind === "external" ? (
        <a href={href} target="_blank" rel="noopener noreferrer" {...motion}>
          {children}
          <NewTabText />
        </a>
      ) : (
        <a href={href} {...motion}>
          {children}
        </a>
      )}
    </Button>
  );
}

const CRUMB_LINK = "inline-flex min-h-6 items-center transition-colors hover:text-gold";

/** The body text style, shared by the long text and every titled part. */
const BODY_TEXT = "space-y-6 text-base leading-relaxed text-muted-foreground md:text-lg";

/** The contents: a link to every titled part, drawn only from `SERVICE_TOC_MIN_SECTIONS` titled parts. */
function TableOfContents({ parts, title }: { parts: readonly ServicePart[]; title: string }) {
  const entries = parts.flatMap((part, index) => (part.heading ? [{ heading: part.heading, index }] : []));
  if (entries.length < SERVICE_TOC_MIN_SECTIONS) return null;
  return (
    <nav aria-label={title} className="mt-10 rounded-2xl border border-border bg-surface p-6">
      <p className="font-display text-lg">{title}</p>
      <ol className="mt-3 list-decimal space-y-1 pl-5">
        {entries.map(({ heading, index }) => (
          <li key={index}>
            <a href={`#${serviceSectionId(index)}`} className="inline-flex min-h-6 items-center transition-colors hover:text-gold">
              {heading}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** «Σε αυτή τη σελίδα»: real links (so underlined), each at least 44 px high; no script. */
function OnThisPage({ title, entries }: NonNullable<ServiceDetailProps["easyContents"]>) {
  return (
    <nav aria-label={title} className="mt-8 border-s-4 border-gold ps-4">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <ul className="mt-2 space-y-1">
        {entries.map((entry) => (
          <li key={entry.id}>
            <a href={`#${entry.id}`} className="inline-flex min-h-11 items-center text-gold underline underline-offset-4">
              {entry.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The titled parts after the long text: each an `<h2>` and its paragraphs; an untitled one is paragraphs only.
 * `html`'s `scroll-padding-top` keeps a part clear of the fixed header when the contents jump to it; `scroll-mt-6`
 * adds a gap above its title (header + gap = the 7rem `scroll-mt-28` gave on a computer before). */
function ServiceParts({ parts }: { parts: readonly ServicePart[] }) {
  return parts.map((part, index) => (
    <div key={index} id={serviceSectionId(index)} className="mt-10 scroll-mt-6">
      {part.heading ? <h2 className="text-2xl md:text-3xl">{part.heading}</h2> : null}
      {part.paragraphs.length > 0 ? (
        <div className={part.heading ? `mt-4 ${BODY_TEXT}` : BODY_TEXT}>
          <RichText paragraphs={part.paragraphs} subheadingAs={part.heading ? "h3" : "h2"} />
        </div>
      ) : null}
    </div>
  ));
}

/** The service's questions as native `<details>` (the `faq` section's own question), under one `<h2>`. */
function ServiceFaq({ extras, easy }: { extras: ServiceExtras; easy: ServiceDetailProps["easy"] }) {
  if (extras.faq.length === 0) return null;
  const questions = extras.faq.map((entry, index) => <FaqQuestion key={index} entry={entry} {...(easy ? { easy } : {})} />);
  return (
    <section aria-labelledby="service-faq" className="mt-10">
      <h2 id="service-faq" className="text-2xl md:text-3xl">
        {extras.labels.faq}
      </h2>
      <div className="mt-4">
        {easy && questions.length >= OPEN_ALL_MIN_ITEMS ? (
          <AccordionOpenAll openLabel={easy.openAll} closeLabel={easy.closeAll}>
            {questions}
          </AccordionOpenAll>
        ) : (
          questions
        )}
      </div>
    </section>
  );
}

/** The breadcrumb trail, with the one large back link «Εύκολη χρήση» puts before it on a phone. A plain function, called by `ServiceDetail`. */
function ServiceDetailBreadcrumb({
  backHref,
  indexHref,
  indexLabel,
  homeLabel,
  breadcrumbLabel,
  serviceName,
}: {
  backHref: string | null;
  indexHref: string | null;
  indexLabel: string;
  homeLabel: string;
  breadcrumbLabel: string;
  serviceName: string;
}) {
  const breadcrumbTrail = (
    <nav aria-label={breadcrumbLabel} {...(backHref ? { className: "max-md:sr-only" } : {})}>
      <ol className="flex min-w-0 flex-nowrap items-center gap-x-2 overflow-hidden text-sm text-muted-foreground">
        <li>
          <Link href="/" prefetch={false} className={CRUMB_LINK}>
            {homeLabel}
          </Link>
        </li>
        <li className="flex items-center gap-2">
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
          {indexHref ? (
            <Link href={indexHref} className={CRUMB_LINK}>
              {indexLabel}
            </Link>
          ) : (
            <span className="inline-flex min-h-6 items-center">{indexLabel}</span>
          )}
        </li>
        <li className="flex min-w-0 items-center gap-2">
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
          <span aria-current="page" className="truncate text-foreground/85">
            {serviceName}
          </span>
        </li>
      </ol>
    </nav>
  );
  return backHref ? (
    <>
      <Link href={backHref} className="inline-flex min-h-11 items-center gap-1 text-base text-foreground transition-colors hover:text-gold md:hidden">
        <span aria-hidden="true">‹</span> {indexLabel}
      </Link>
      {breadcrumbTrail}
    </>
  ) : (
    breadcrumbTrail
  );
}

/** The wide hero: the service photo, else the tinted panel with the pictogram. A plain function, called by `ServiceDetail`. */
function ServiceDetailHero({
  service,
  hero,
  free,
  sized,
  heroBoxClass,
  heroImageClass,
  heroMotion,
}: {
  service: ServicePage;
  hero: "photo" | "placeholder";
  free: boolean;
  sized: boolean;
  heroBoxClass: string;
  heroImageClass: string;
  heroMotion: ReturnType<typeof elementMotion>;
}) {
  return (
    <div className={heroBoxClass}>
      {hero === "photo" ? (
        withImageMotion(
          <ResponsiveImage
            src={service.image}
            url={service.imageUrl}
            alt={service.imageAlt}
            width={service.imageWidth}
            height={service.imageHeight}
            fill={!free || !sized}
            priority
            sizes="(max-width: 1024px) 100vw, 1024px"
            className={heroImageClass}
          />,
          heroMotion,
        )
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          {/* The page's first image either way, so the pictogram takes the page's one high priority (plan 40
              A18) like the photo does. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG pictogram, next/image is overkill */}
          <img
            src={service.placeholderUrl ?? undefined}
            alt=""
            loading="eager"
            fetchPriority="high"
            className="size-24 md:size-32"
          />
        </div>
      )}
    </div>
  );
}

/** The reviewed date, the booking panel and the site's note. A plain function, called by `ServiceDetail`. */
function ServiceDetailClosing({
  extras,
  cta,
  phone,
  bookTitle,
  site,
}: {
  extras: ServiceDetailProps["extras"];
  cta: ServiceDetailProps["cta"];
  phone: ServiceDetailProps["phone"];
  bookTitle: string;
  site: { components?: ComponentDefaults };
}) {
  return (
    <>
      {extras?.reviewed ? (
        <p className="mt-10 text-sm text-muted-foreground">
          {extras.labels.reviewed}: <time dateTime={extras.reviewed.iso}>{extras.reviewed.date}</time>
        </p>
      ) : null}
      {cta || phone ? (
        <div className="mt-10 w-fit max-w-full rounded-2xl border border-border bg-surface p-6 md:p-8">
          <p className="font-display text-2xl">{bookTitle}</p>
          <div className="mt-5 flex w-fit max-w-full flex-col items-stretch gap-3 max-sm:mx-auto sm:flex-row sm:items-center">
            {cta ? (
              <CtaLink href={cta.href} {...site}>
                {cta.label}
              </CtaLink>
            ) : null}
            {phone ? (
              <CtaLink href={phone.href} variant="outline" {...site}>
                {phone.display}
              </CtaLink>
            ) : null}
          </div>
        </div>
      ) : null}
      {extras?.note ? <p className="mt-8 text-sm text-muted-foreground">{extras.note}</p> : null}
    </>
  );
}

/** The other services: a heading with the link to the group, then one card each. A plain function, called by `ServiceDetail`. */
function ServiceDetailRelated({
  related,
  otherLabel,
  indexHref,
  indexLabel,
}: {
  related: readonly ServicePage[];
  otherLabel: string;
  indexHref: string | null;
  indexLabel: string;
}) {
  return (
    <section aria-labelledby="related-services" className="mx-auto mt-12 max-w-5xl px-4 md:mt-14 md:px-6">
      <div className="flex items-end justify-between gap-4">
        <h2 id="related-services" className="text-2xl md:text-3xl">
          {otherLabel}
        </h2>
        {indexHref ? (
          <Link
            href={indexHref}
            className="inline-flex min-h-6 shrink-0 items-center gap-1 text-sm text-gold transition-colors hover:text-gold-soft"
          >
            {indexLabel}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        ) : null}
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {related.map((other, index) => (
          <Reveal key={other.slug} delay={staggerDelay(index, RELATED_STAGGER_SECONDS)}>
            <Link
              href={other.path}
              prefetch={false}
              className="block h-full rounded-lg border border-border bg-surface p-5 transition-colors hover:border-gold/60"
            >
              <h3 className="font-display text-lg">{other.name}</h3>
              {other.description ? (
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                  {other.description}
                </p>
              ) : null}
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/**
 * One `practice.services[]` entry as its own page (`/services/<slug>`, plan 33): a breadcrumb (home › the services group ›
 * the service; the middle crumb is a link only when a `services` hub page exists), a wide rounded hero
 * (the service photo, else a tinted panel with the pictogram), the `<h1>`, the short description as the lede, the
 * optional long text, a booking panel and a few other services. Plan 36 WP3 adds the optional procedure-page parts
 * (`extras`): a table of contents from three titled parts, the titled parts, the questions, the reviewed date and the
 * site's one-line note after the booking panel. Presentational and props-only — the route
 * (`src/app/[locale]/services/[service]/page.tsx`) reads content and messages; nothing here imports a content module.
 *
 * Headings: `h1` (name) → `h2` (titled parts, questions, other services) → `h3` (the other services' cards). No
 * `<main>`: the route frames the page.
 * The hero and the `<h1>` are NOT wrapped in `Reveal` (a server-rendered `opacity:0` wrapper would hide the LCP).
 */
export function ServiceDetail({
  components,
  service,
  related,
  extras,
  homeLabel,
  indexLabel,
  indexHref,
  durationLabel,
  cta,
  phone,
  labels,
  look,
  easy,
  easyContents,
}: ServiceDetailProps) {
  const hero = service.imageUrl ? "photo" : service.placeholderUrl ? "placeholder" : null;
  // The hero photo is an image of the site's image kind (4.3); it loads at once, so only its own hover could apply, and it has no host.
  const site = components === undefined ? {} : { components };
  const heroMotion = elementMotion({ kind: "image", site, lazy: false });
  // «Ελεύθερη» (`imageFrame`): the whole photo, no frame. Only a photo hero is free (the pictogram stand-in keeps its tinted box).
  const free = hero === "photo" && service.imageFrame === "free";
  const sized = Boolean(service.imageWidth && service.imageHeight);
  const framedBoxClass = "relative mt-5 aspect-3/2 w-full overflow-hidden rounded-3xl border border-border bg-gold/10 md:aspect-21/10";
  // «Χωρίς φόντο» (`imageFrame: "plain"`): the framed box without its background fill.
  const plain = hero === "photo" && service.imageFrame === "plain";
  const heroBoxClass = !free
    ? plain
      ? withoutFrameBackground(framedBoxClass)
      : framedBoxClass
    : sized
      ? SERVICE_PAGE_PHOTO_FREE_CLASS
      : SERVICE_PAGE_PHOTO_FREE_FILL_CLASS;
  const heroImageClass = !free ? "object-cover" : sized ? FREE_PHOTO_CLASS : "object-contain";

  // «Εύκολη χρήση»: on a phone one large link back to the services page stands in for the trail, which screen
  // readers still get. With no such page there is nowhere to go back to, so the trail stays.
  const backHref = easy ? indexHref : null;
  const breadcrumb = ServiceDetailBreadcrumb({
    backHref,
    indexHref,
    indexLabel,
    homeLabel,
    breadcrumbLabel: labels.breadcrumb,
    serviceName: service.name,
  });

  const heroBlock = hero ? ServiceDetailHero({ service, hero, free, sized, heroBoxClass, heroImageClass, heroMotion }) : null;

  const oldContents = extras ? <TableOfContents parts={extras.parts} title={extras.labels.contents} /> : null;
  const intro = (
    <>
      <p className="kicker">{indexLabel}</p>
      <h1 className="mt-3 text-4xl leading-tight break-words text-balance md:text-5xl">{service.name}</h1>
      {service.description ? <p className="mt-4 text-lg leading-relaxed text-foreground/90 md:text-xl">{service.description}</p> : null}
      {durationLabel ? <p className="mt-4 text-xs tracking-widest text-gold case-labels">{durationLabel}</p> : null}
      {easyContents ? <OnThisPage {...easyContents} /> : oldContents}
    </>
  );
  const details = (
    <>
      {service.paragraphs.length > 0 ? (
        <div className={`mt-8 ${BODY_TEXT}`}>
          {/* Under the page's <h1>: a sub-heading of the long text is an <h2>, like the titled parts. */}
          <RichText paragraphs={service.paragraphs} subheadingAs="h2" {...(easyContents ? { subheadingId: serviceTextHeadingId } : {})} />
        </div>
      ) : null}
      {extras ? <ServiceParts parts={extras.parts} /> : null}
    </>
  );
  const faq = extras ? <ServiceFaq extras={extras} easy={easy} /> : null;
  const closing = ServiceDetailClosing({ extras, cta, phone, bookTitle: labels.bookTitle, site });
  const relatedBlock = related.length > 0 ? ServiceDetailRelated({ related, otherLabel: labels.other, indexHref, indexLabel }) : null;

  // Whether each block has anything in it: the intro always does.
  const drawn = [true, service.paragraphs.length > 0 || (extras?.parts.length ?? 0) > 0, (extras?.faq.length ?? 0) > 0, Boolean(extras?.reviewed || cta || phone || extras?.note), related.length > 0];
  const positions = look === undefined ? null : bandNumbers(drawn);
  if (look === undefined || positions === null) {
    return (
      <>
        <div className="mx-auto max-w-5xl px-4 md:px-6">
          {breadcrumb}
          <article>
            {heroBlock}
            <div className="mt-8 max-w-3xl md:mt-10">
              {intro}
              {details}
              {faq}
              {closing}
            </div>
          </article>
        </div>
        {relatedBlock}
      </>
    );
  }
  // The look of the sections (`theme.sections`): the page's own blocks are its bands, the intro, the details, the questions, the booking
  // call and the other services, each full width with the page's column inside, and a block with nothing in it has none.
  const column = (node: ReactNode, extraClass = "") => <div className={`mx-auto max-w-5xl px-4 md:px-6 ${BAND_BOTTOM_SPACE}${extraClass}`}>{node}</div>;
  // The booking card's band gets room for both blends (`bookBandClass`), only where the card sits in a soft alternate band.
  const bookSpace = cta || phone ? bookBandClass(look) : "";
  const lastBand = lastBandPosition(positions);
  const band = (block: number, node: ReactNode) => (drawn[block] ? withSectionBand(node, look, positions[block], true, positions[block] === lastBand) : null);
  return (
    <>
      <article>
        {band(0, column(<>{breadcrumb}{heroBlock}<div className="mt-8 max-w-3xl md:mt-10">{intro}</div></>))}
        {band(1, column(<div className="max-w-3xl">{details}</div>))}
        {band(2, column(<div className="max-w-3xl">{faq}</div>))}
        {band(3, column(<div className="max-w-3xl">{closing}</div>, bookSpace === "" ? "" : ` ${bookSpace}`))}
      </article>
      {band(4, <div className={BAND_BOTTOM_SPACE}>{relatedBlock}</div>)}
    </>
  );
}
