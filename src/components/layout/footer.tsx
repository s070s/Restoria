import type { ReactNode } from "react";
import { Mail, MapPin, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { Copyright } from "@/components/layout/copyright";
import { FooterNewsletterGate } from "@/components/layout/footer-newsletter-gate";
import { FooterLanguageLink } from "@/components/layout/language-switcher";
import { drawFramePreset } from "@/components/parts/frame-drawing";
import { NewsletterForm } from "@/components/shared/newsletter-form";
import { SocialLinks } from "@/components/shared/social-links";
import type { Brand } from "@/lib/brand";
import type { BrandIconMode } from "@/lib/brand-colors";
import type { FooterLayout } from "@/lib/footer-layout";
import type { NavLink } from "@/lib/nav";
import { FOOTER_ADDRESS_ICON_CLASS, FOOTER_CONTACT_ICON_CLASS, FOOTER_LEGAL_PAGE_CLASS, FOOTER_SOCIAL_CLASS } from "@/lib/parts/frame-recipes";
import type { NewsletterPages } from "@/lib/footer-newsletter-pages";
import { footerColumnsPreset, footerPreset, type FooterMessages } from "@/lib/parts/presets/footer";
import type { ContactFacts, LegalIdentity } from "@/lib/readers";
import { socialLinkItems } from "@/lib/socials";
import type { Locale } from "@/lib/types";

/** The doctor's registration line (audit I6): `practice.registrationNo` and, for the locale, `practice.association`.
 *  Either may be null; `SiteShell` passes no object at all when both are. */
export interface PracticeRegistry {
  number: string | null;
  association: string | null;
}

export interface FooterProps {
  brand: Brand;
  /** `site.footer.blurb` for the locale — the short line under the wordmark.
   *  Empty omits the paragraph. */
  blurb: string;
  /** `site.footer.newsletter` (when enabled) for the locale, or `null` for no
   *  newsletter column — the grid then has three columns, not four. */
  newsletter: {
    title: string;
    body: string;
    consentText?: string;
    successMessage?: string;
    turnstileSiteKey?: string | null;
    /** `site.footer.newsletter.pages`, passed only when it limits the newsletter ("home-contact"); absent: every page (UXF-39). */
    pages?: NewsletterPages;
    /** The locale-stripped path of the page shown, passed with `pages` where it is known (the preview); else the router's path is read. */
    currentPath?: string;
  } | null;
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
  /** Pages flagged «Και στο υποσέλιδο» (`nav.inFooter`), drawn as a small link row above the legal row; absent or empty = no row. */
  footerLinks?: NavLink[];
  /** The menu's main pages (`topLevelLinks`), printed only inside `<noscript>`: without JavaScript the phone menu
   *  cannot open, so the footer lists them. Invisible whenever JavaScript runs. */
  mainLinks?: NavLink[];
  /** The «Ρυθμίσεις Cookies» control (`CookieSettings`), drawn in the legal row; `SiteShell` hands it in only while
   *  analytics is live, and absent draws nothing, not even an empty place. */
  cookieSettings?: ReactNode;
  /** The site's languages (`readers.getLocales()`); with two or more the footer links to the same page in the other one
   *  (UXF2-B6-C). Absent: no language link. */
  locales?: readonly Locale[];
  /** The locale-stripped path of the page shown, passed where it is known (the preview); else the router's path is read. */
  currentPath?: string;
  /** The preview's way to flip the editor's locale instead of navigating (see `LanguageSwitcher`'s `onSwitch`). */
  onLocaleSwitch?: (locale: Locale) => void;
  /** The locale being rendered. Every string above arrives pre-resolved for
   *  it; carried so the caller states which locale it resolved for. */
  locale: Locale;
  /** `site.footer.layout`, handed in only for «Μεγάλο όνομα» ("wordmark"); absent = the columns footer. */
  layout?: FooterLayout;
}

interface FooterIslandsInput {
  brand: Brand;
  contact: ContactFacts;
  newsletter: FooterProps["newsletter"];
  doctorAnytimeUrl?: string | null;
  brandIcons?: BrandIconMode;
  cookieSettings?: ReactNode;
  locales?: readonly Locale[];
  currentPath?: string;
  onLocaleSwitch?: (locale: Locale) => void;
}

/** The client components the footer's preset draws in its places (social row, newsletter form, year, language link, icons). */
function footerIslands({ brand, contact, newsletter, doctorAnytimeUrl, brandIcons, cookieSettings, locales, currentPath, onLocaleSwitch }: FooterIslandsInput) {
  return {
    social: (
      <SocialLinks
        urls={contact.social}
        messengers={contact.messengers}
        doctorAnytimeUrl={doctorAnytimeUrl}
        brandIcons={brandIcons}
        className={FOOTER_SOCIAL_CLASS}
      />
    ),
    newsletterForm: newsletter ? (
      <NewsletterForm consentText={newsletter.consentText} successMessage={newsletter.successMessage} turnstileSiteKey={newsletter.turnstileSiteKey} />
    ) : null,
    // A client component for the year alone — see copyright.tsx: rendered here it would freeze at build time.
    copyright: <Copyright name={brand.name} buildYear={new Date().getFullYear()} />,
    // Only when handed in: a site without analytics keeps the legal row's children exactly as they were.
    ...(cookieSettings ? { cookieSettings } : {}),
    // Only for a site in two or more languages; a one-language site keeps the footer's children exactly as they were.
    ...(locales && locales.length > 1
      ? { languageLink: <FooterLanguageLink className={FOOTER_LEGAL_PAGE_CLASS} locales={locales} pathname={currentPath} onSwitch={onLocaleSwitch} /> }
      : {}),
    phoneIcon: <Phone className={FOOTER_CONTACT_ICON_CLASS} />,
    mailIcon: <Mail className={FOOTER_CONTACT_ICON_CLASS} />,
    addressIcon: <MapPin className={FOOTER_ADDRESS_ICON_CLASS} />,
  };
}

/**
 * Site footer — a sync, prop-driven component since the 2026-09-12 preview design (Unit 2): the caller (`SiteShell`)
 * derives every prop from a `Readers` instance — the built site's, or the editor's draft. It renders identically under
 * RSC (the locale layout) and client React (the preview).
 *
 * Since plan 43 (D7 b) its markup is a preset (`presets/footer.ts`) drawn by the part renderer with only the kinds it
 * uses (`frame-drawing.tsx`); this component reads the messages once and hands in today's client components
 * (`SocialLinks`, `NewsletterForm`, `Copyright`).
 */
export function Footer({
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
  footerLinks,
  mainLinks,
  cookieSettings,
  doctorAnytimeUrl,
  brandIcons,
  locales,
  currentPath,
  onLocaleSwitch,
  layout,
}: FooterProps) {
  const t = useTranslations("footer");
  const tDays = useTranslations("days");
  const tCommon = useTranslations("common");
  const tChrome = useTranslations("chrome");
  // «Μεγάλο όνομα»'s call button says what the call band's does. This namespace stays on the server.
  const tCallBand = useTranslations("ctaBand");
  // The «{area}, {city}» line joins the parts that exist: one alone is shown as is, none draws nothing.
  const { area, city } = contact.address;
  let madeIn: string | null = null;
  if (showLocation) madeIn = area && city ? t("madeIn", { area, city }) : area || city || null;
  const messages: FooterMessages = {
    hoursTitle: t("hoursTitle"),
    contactTitle: t("contactTitle"),
    pagesTitle: t("pagesTitle"),
    linksTitle: t("linksTitle"),
    legalTitle: t("legalTitle"),
    closed: tCommon("closed"),
    vat: t("legal.vat"),
    doy: t("legal.doy"),
    gemi: t("legal.gemi"),
    registryNumber: tChrome("registryNumber"),
    days: Object.fromEntries(contact.hours.map((day) => [day.day, tDays(day.day)])),
    updated: lastUpdated ? t("updated", { date: lastUpdated }) : null,
    madeIn,
  };
  const islands = footerIslands({ brand, contact, newsletter, doctorAnytimeUrl, brandIcons, cookieSettings, locales, currentPath, onLocaleSwitch });
  // Whether the social row draws a circle: a contact column without it and without an e-mail hides whole on the contact page.
  const hasSocialLinks = socialLinkItems(contact.social, contact.messengers, doctorAnytimeUrl).length > 0;
  const columnsInput = { brand, blurb, newsletter, legalIdentity, contact, email, hasSocialLinks, registry, legalLinks, footerLinks, mainLinks, messages, islands };
  // The new look's two keys only when it is chosen, so the columns footer builds the input it always did.
  const input = layout === "wordmark" ? { ...columnsInput, layout, messages: { ...messages, call: tCallBand("call") } } : columnsInput;
  // Limited to some pages: the columns go into the client gate, which reads the page and keeps the set that fits it (UXF-39).
  if (newsletter?.pages) {
    const gated = (
      <FooterNewsletterGate
        pages={newsletter.pages}
        currentPath={newsletter.currentPath}
        withColumn={drawFramePreset(footerColumnsPreset(input, true), "h2")}
        withoutColumn={drawFramePreset(footerColumnsPreset(input, false), "h2")}
      />
    );
    return drawFramePreset(footerPreset({ ...input, islands: { ...islands, columnsGate: gated } }), "h2");
  }
  const preset = footerPreset(input);
  return drawFramePreset(preset, "h2");
}
