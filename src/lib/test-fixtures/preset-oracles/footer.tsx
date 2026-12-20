import { Mail, MapPin, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment } from "react";
import { Copyright } from "@/components/layout/copyright";
import { NewsletterForm } from "@/components/shared/newsletter-form";
import { SocialLinks } from "@/components/shared/social-links";
import { Link } from "@/i18n/navigation";
import type { Brand } from "@/lib/brand";
import type { BrandIconMode } from "@/lib/brand-colors";
import { formatRange, type TimeRange } from "@/lib/hours";
import type { NavLink } from "@/lib/nav";
import type { ContactFacts, LegalIdentity } from "@/lib/readers";
import { phoneDisplay, phoneHref } from "@/lib/shop-pure";
import { socialLinkItems } from "@/lib/socials";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The small gold label over each column (and the brand line): meta text, 13 px (audit I30). */
// The chrome constants of `@/lib/site-chrome` as they were, copied in as literals (sale audit D12).
const META_TEXT = "text-[0.8125rem]";
// UXF2-B6-D review (R7): a marker inside a pop-up's <dialog> does not count (`:not(dialog *)`).
const FOOTER_HOURS_COLUMN = "[body:has([data-page-hours]:not(dialog_*))_&]:hidden";
// UXF2-B6-D (B6-16): the address and phone rows hide on a page whose contact cards print them.
const FOOTER_ADDRESS_ROW = "[body:has([data-page-address]:not(dialog_*))_&]:hidden";
const FOOTER_PHONE_ROW = "[body:has([data-page-phone]:not(dialog_*))_&]:hidden";
// UXF2-B6-D review (R6): a column with no e-mail and no social row hides with the rows it has.
const FOOTER_PHONE_AND_ADDRESS_ROWS = "[body:has([data-page-phone]:not(dialog_*)):has([data-page-address]:not(dialog_*))_&]:hidden";
const FOOTER_GRID_WITHOUT_HOURS = {
  threeColumns: "md:[body:has([data-page-hours]:not(dialog_*))_&]:grid-cols-2",
  fourColumns: "lg:[body:has([data-page-hours]:not(dialog_*))_&]:grid-cols-3",
} as const;

const COLUMN_LABEL = cn(META_TEXT, "font-medium tracking-[0.25em] text-gold case-labels");

/**
 * A day's opening hours, «09:00-13:00, 17:00-20:00». Each range stays whole (`whitespace-nowrap`), so a narrow column
 * (the tablet footer) wraps only between ranges, never inside one as «17:00-» / «20:00»; the column is right-aligned,
 * so a wrapped second range still lines up with the other days' times.
 */
function DayRanges({ ranges }: { ranges: readonly TimeRange[] }) {
  return ranges.map((range, index) => (
    <Fragment key={index}>
      {index > 0 ? ", " : null}
      <span className="whitespace-nowrap">{formatRange(range)}</span>
    </Fragment>
  ));
}

/** The doctor's registration line (audit I6): `practice.registrationNo` and, for the locale, `practice.association`.
 *  Either may be null; `SiteShell` passes no object at all when both are. */
interface PracticeRegistry {
  number: string | null;
  association: string | null;
}

interface FooterProps {
  brand: Brand;
  /** `site.footer.blurb` for the locale — the short line under the wordmark.
   *  Empty omits the paragraph. */
  blurb: string;
  /** `site.footer.newsletter` (when enabled) for the locale, or `null` for no
   *  newsletter column — the grid then has three columns, not four. */
  newsletter: { title: string; body: string; consentText?: string; successMessage?: string; turnstileSiteKey?: string | null } | null;
  /** `site.footer.showLocation` — the "{area}, {city}" line at the bottom. */
  showLocation: boolean;
  /** `null` when the client set no legal identifiers — renders no block. */
  legalIdentity: LegalIdentity | null;
  contact: ContactFacts;
  /** `contact.email`, drawn as a mailto row under the phone (audit I6); null or empty = no row. */
  email?: string | null;
  /** The registry line over the legal line; null = none (a doctor who set neither field, or turned it off). */
  registry?: PracticeRegistry | null;
  /** `site.footer.showUpdated`: the build's «μήνας έτος» for the «Τελευταία ενημέρωση» line; null/absent = no line. */
  lastUpdated?: string | null;
  /** `presence.doctoranytime`: the practice's DoctorAnytime profile. Drawn as the FIRST circle of the social row, and
   *  only when it is an https URL. Passed in by SiteShell: components never read content. */
  doctorAnytimeUrl?: string | null;
  /** `site.footer.brandIcons`: the social row's circles in their apps' colours ("hover" / "always"); unset = "off". */
  brandIcons?: BrandIconMode;
  /** The legal row's links, from `pages[].nav` (`area: "legal"`) and already
   *  filtered to the pages the site serves. */
  legalLinks: NavLink[];
  /** The menu's main pages (`topLevelLinks`), printed only inside `<noscript>`: without JavaScript the phone menu
   *  cannot open, so the footer lists them. Invisible whenever JavaScript runs. */
  mainLinks?: NavLink[];
  /** The locale being rendered. Every string above arrives pre-resolved for
   *  it; carried so the caller states which locale it resolved for. */
  locale: Locale;
}

/**
 * The FROZEN old markup of the site footer (test oracle, plan 43, D7 b): as it was before the site drew it from its
 * frame preset (presets/footer.ts), verbatim. Test code only.
 *
 * Site footer — a sync, prop-driven component since the 2026-09-12 preview
 * design (Unit 2): it used to be an `async` RSC reading `getContactFacts()`,
 * `getBrand()`, `getLegalIdentity()` and `isPageEnabled()` itself, which
 * client React cannot mount, so the live preview could never show it. The
 * caller (`SiteShell`) derives every prop from a `Readers` instance — the
 * built site's, or the editor's draft.
 *
 * Renders identically under RSC (the locale layout) and client React (the
 * preview): `useTranslations` works in both under next-intl v4, and the
 * only stateful pieces (`NewsletterForm`, `Copyright`) are already
 * `"use client"`.
 */
export function FooterOracle({
  brand,
  blurb,
  newsletter,
  showLocation,
  legalIdentity,
  contact,
  email,
  registry,
  lastUpdated,
  legalLinks,
  mainLinks,
  doctorAnytimeUrl,
  brandIcons,
}: FooterProps) {
  const t = useTranslations("footer");
  const tDays = useTranslations("days");
  const tCommon = useTranslations("common");
  const tChrome = useTranslations("chrome");
  // Hidden when `legal` is null or every field in it is null — a client
  // with no legal identifiers set gets no empty block, just nothing.
  const legalIdentityLine = legalIdentity
    ? [
        legalIdentity.legalName,
        legalIdentity.vatNumber ? `${t("legal.vat")} ${legalIdentity.vatNumber}` : null,
        legalIdentity.doy ? `${t("legal.doy")} ${legalIdentity.doy}` : null,
        legalIdentity.gemi ? `${t("legal.gemi")} ${legalIdentity.gemi}` : null,
        legalIdentity.registeredAddress,
      ]
        .filter((part): part is string => Boolean(part))
        .join(" · ")
    : "";

  // «Αρ. Μητρώου ΠΙΣ-12345 · Ιατρικός Σύλλογος Αθηνών», or whichever of the two exists.
  const registryLine = registry
    ? [registry.number ? `${tChrome("registryNumber")} ${registry.number}` : null, registry.association]
        .filter((part): part is string => Boolean(part))
        .join(" · ")
    : "";
  const hasPhone = contact.phone.trim() !== "";
  const hasAddressRow = [contact.address.street, contact.address.zip, contact.address.area].some((part) => part.trim() !== "");
  const hasSocialLinks = socialLinkItems(contact.social, contact.messengers, doctorAnytimeUrl).length > 0;
  const contactColumnRule =
    email || hasSocialLinks ? undefined : hasPhone && hasAddressRow ? FOOTER_PHONE_AND_ADDRESS_ROWS : hasPhone ? FOOTER_PHONE_ROW : hasAddressRow ? FOOTER_ADDRESS_ROW : undefined;

  // Start the week on Monday for display.
  const week = [...contact.hours.slice(1), contact.hours[0]];

  // The grid follows the columns actually rendered: brand, hours and contact,
  // plus the newsletter when the client has one — one fewer on a page whose
  // body already lists the hours (`FOOTER_HOURS_COLUMN`).
  const gridClass = newsletter
    ? `mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-2 md:px-6 lg:grid-cols-4 ${FOOTER_GRID_WITHOUT_HOURS.fourColumns}`
    : `mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-3 md:px-6 ${FOOTER_GRID_WITHOUT_HOURS.threeColumns}`;

  return (
    <footer className="border-t border-border bg-surface">
      <div className={gridClass}>
        <div className="min-w-0">
          {/* The brand line sits above the wordmark, styled like the other columns' labels. */}
          {brand.brandLine ? (
            <p className={COLUMN_LABEL}>
              {brand.brandLine}
            </p>
          ) : null}
          <p className={brand.brandLine ? "font-display text-2xl tracking-wide mt-4" : "font-display text-2xl tracking-wide"}>
            {brand.wordmark}
          </p>
          {blurb ? (
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              {blurb}
            </p>
          ) : null}
        </div>

        <div data-footer-hours="" className={`${FOOTER_HOURS_COLUMN} min-w-0`}>
          <h2 className={COLUMN_LABEL}>
            {t("hoursTitle")}
          </h2>
          <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
            {week.map((day) => {
              // A day ticked open but with no hours (a draft in the editor's preview) reads closed, as a saved one does.
              const showsHours = day.open && day.ranges.length > 0;
              return (
                <li key={day.day} className="flex justify-between gap-4">
                  <span className="shrink-0">{tDays(day.day)}</span>
                  <span className="text-right">
                    {showsHours ? <DayRanges ranges={day.ranges} /> : tCommon("closed")}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className={`${contactColumnRule ?? ""} min-w-0`.trim()}>
          <h2 className={COLUMN_LABEL}>
            {t("contactTitle")}
          </h2>
          <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
            {hasPhone ? (
              <li className={FOOTER_PHONE_ROW}>
                <a
                  href={phoneHref(contact)}
                  className="flex min-h-6 w-fit max-w-full items-center gap-2 [overflow-wrap:anywhere] transition-colors hover:text-gold"
                >
                  <Phone className="size-4 shrink-0" />
                  {phoneDisplay(contact)}
                </a>
              </li>
            ) : null}
            {email ? (
              <li>
                <a href={`mailto:${email}`} className="flex min-h-6 w-fit max-w-full items-center gap-2 [overflow-wrap:anywhere] transition-colors hover:text-gold">
                  <Mail className="size-4 shrink-0" />
                  {/* break-all: a long address must wrap inside a 288 px column at 320 px, not widen the page. */}
                  <span className="min-w-0 break-all">{email}</span>
                </a>
              </li>
            ) : null}
            <li className={`flex min-w-0 items-start gap-2 ${FOOTER_ADDRESS_ROW}`}>
              <MapPin className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0">
                {contact.address.street}
                <br />
                {contact.address.zip} {contact.address.area}
              </span>
            </li>
          </ul>
          <SocialLinks
            urls={contact.social}
            messengers={contact.messengers}
            doctorAnytimeUrl={doctorAnytimeUrl}
            brandIcons={brandIcons}
            className="mt-5"
          />
        </div>

        {newsletter ? (
          <div className="min-w-0">
            {newsletter.title ? (
              <h2 className={COLUMN_LABEL}>
                {newsletter.title}
              </h2>
            ) : null}
            {newsletter.body ? (
              <p className="mt-4 text-sm text-muted-foreground">
                {newsletter.body}
              </p>
            ) : null}
            <div className="mt-4">
              <NewsletterForm
                consentText={newsletter.consentText}
                successMessage={newsletter.successMessage}
                turnstileSiteKey={newsletter.turnstileSiteKey}
              />
            </div>
          </div>
        ) : null}
      </div>

      {registryLine || legalIdentityLine || lastUpdated ? (
        <div className="border-t border-border">
          {/* The plain `--muted-foreground`, not a tint of it: a site's footer shows only the colours of its palette. */}
          <div className={cn("mx-auto max-w-6xl space-y-1 px-4 py-4 text-center text-muted-foreground md:px-6", META_TEXT)}>
            {registryLine ? <p data-footer-registry="">{registryLine}</p> : null}
            {legalIdentityLine ? <p>{legalIdentityLine}</p> : null}
            {lastUpdated ? <p data-footer-updated="">{t("updated", { date: lastUpdated })}</p> : null}
          </div>
        </div>
      ) : null}

      {mainLinks && mainLinks.length > 0 ? (
        <noscript>
          <div className="border-t border-border">
            <nav
              className={cn("mx-auto flex max-w-6xl flex-wrap justify-center gap-x-5 gap-y-1 px-4 py-4 text-muted-foreground md:px-6", META_TEXT)}
              aria-label={t("pagesTitle")}
            >
              {mainLinks.map(({ slug, href, label }) => (
                <Link key={slug} href={href} className="inline-flex min-h-11 items-center whitespace-nowrap hover:text-gold">
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </noscript>
      ) : null}

      <div className="border-t border-border">
        <div
          className={cn(
            "mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-center text-muted-foreground md:flex-row md:px-6 md:text-left",
            META_TEXT,
          )}
        >
          {/* A client component for the year alone — see copyright.tsx.
              Rendering it here would freeze it at build time, and this site
              is a static export nobody rebuilds. */}
          <Copyright name={brand.name} buildYear={new Date().getFullYear()} />
          {legalLinks.length > 0 ? (
            <nav className="flex flex-wrap justify-center gap-x-5 gap-y-1" aria-label={t("legalTitle")}>
              {legalLinks.map(({ slug, href, label }) => (
                <Link
                  key={slug}
                  href={href}
                  className="inline-flex min-h-11 items-center whitespace-nowrap transition-colors hover:text-gold md:min-h-6"
                >
                  {label}
                </Link>
              ))}
            </nav>
          ) : null}
          {showLocation ? (
            <p>
              {t("madeIn", {
                area: contact.address.area,
                city: contact.address.city,
              })}
            </p>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
