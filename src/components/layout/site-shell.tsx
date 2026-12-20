import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Footer, type PracticeRegistry } from "@/components/layout/footer";
import { MobileActionBar } from "@/components/layout/mobile-action-bar-lazy";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar-lazy";
import { Navbar } from "@/components/layout/navbar";
import { AnalyticsBeacon } from "@/components/shared/analytics-beacon-lazy";
import { CookieConsentBanner } from "@/components/shared/cookie-consent-banner-lazy";
import { CookieSettings } from "@/components/shared/cookie-settings";
import { Toaster } from "@/components/ui/sonner";
import { analyticsActive } from "@/lib/analytics-gate";
import { contactSkipPaths } from "@/lib/contact-skip";
import { L } from "@/lib/content-resolve";
import { siteMonthYear } from "@/lib/format";
import { localizedCta } from "@/lib/localized-href";
import { headerCta, mobileNavItems, topLevelLinks } from "@/lib/nav";
import type { Readers } from "@/lib/readers";
import { TAB_BAR_TOAST_OFFSET } from "@/lib/mobile-layout";
import { MAIN_CONTENT_ID } from "@/lib/site-chrome";
import { isFloatingMenuBar } from "@/lib/theme-shape";
import type { Locale } from "@/lib/types";

interface SiteShellProps {
  /** The content to read the chrome from — the built site's (`builtReaders`)
   *  or, in the live preview, the editor's draft. */
  readers: Readers;
  locale: Locale;
  /**
   * The locale-stripped path being shown ("/" for home). Omitted by the
   * locale layout — a layout in a static export has no pathname, so Navbar
   * falls back to `usePathname()`; the live preview always passes it,
   * because its own URL is /admin/preview.
   */
  currentPath?: string;
  /**
   * true on the built site: mounts the consent banner and the (consent-gated)
   * Cloudflare beacon. false in the preview: same origin as the site, so the
   * operator's own consent decision would otherwise leak into the preview,
   * and no beacon may ever fire from an editor surface.
   */
  analytics: boolean;
  /** Passed through to `AnnouncementBar` — see its `forceVisible`. */
  forceAnnouncementVisible?: boolean;
  /**
   * true in the live preview: the theme CSS is a plain `<style>` React updates in place. A hoisted one (`href` +
   * `precedence`) is never re-rendered once it is in `<head>`, so a colour or text-style edit showed only after a
   * reload. The built site keeps the hoisted element.
   */
  liveTheme?: boolean;
  /** Passed through to `LanguageSwitcher` — see its `onSwitch`. */
  onLocaleSwitch?: (locale: Locale) => void;
  children: ReactNode;
}

/**
 * Everything around a page: the client's theme tokens, the navbar (with the
 * announcement bar inside it), the page itself, the footer, the mobile action
 * bar, the toaster and — on the built site only — consent + analytics.
 *
 * One composition for two hosts (2026-09-12 preview-fidelity design, Unit 2):
 * `[locale]/layout.tsx` renders it as a server component with the built
 * content, `/admin/preview`'s `PreviewApp` renders it in client React with
 * the draft. Deliberately NOT `"use client"`: `readers` is an object of
 * functions and cannot cross the server→client prop boundary, and nothing
 * here needs the browser — the pieces that do are already client components.
 *
 * `JsonLd` is not here on purpose: it is server-only (reads `env`, which
 * throws at import without a domain) and invisible, so the layout renders it
 * beside this and the preview never does.
 */
/**
 * The doctor's registration number and medical association for the footer's registry line (audit I6), resolved for
 * the locale. null while `site.footer.showRegistry` is off (the default: opt-in), and when neither field is set, so
 * the footer draws no empty line.
 */
/** The toast area's offsets while the tab bar is on screen (on phones and from sonner's 600 px breakpoint up). */
const TOASTS_ABOVE_TAB_BAR = { mobileOffset: { bottom: TAB_BAR_TOAST_OFFSET }, offset: { bottom: TAB_BAR_TOAST_OFFSET } };

function practiceRegistry(readers: Readers, locale: Locale): PracticeRegistry | null {
  const content = readers.getContent();
  if (!content.site.footer.showRegistry) return null;
  const number = L(content.practice.registrationNo, locale)?.trim() || null;
  const association = L(content.practice.association, locale)?.trim() || null;
  if (!number && !association) return null;
  return { number, association };
}

/**
 * The second skip link's words (RS-UI-C12). A server-only message, read by a component of its own: on the site it is
 * drawn on the server and reaches the client header as plain text, and `SiteShell` itself calls no hook.
 */
function ContactSkipLabel() {
  const t = useTranslations("skipLinks");
  return t("toContact");
}

export function SiteShell({
  readers,
  locale,
  currentPath,
  analytics,
  forceAnnouncementVisible,
  liveTheme = false,
  onLocaleSwitch,
  children,
}: SiteShellProps) {
  // The pages the header's second skip link shows on (RS-UI-C12).
  const contactPaths = contactSkipPaths(readers.getContent());
  // `contact` is coreShape, so this needs no vertical narrowing — the
  // navbar/footer only ever need the phone, address, hours and socials. The address in this page's language.
  const contact = readers.getContactFacts(locale);
  // Header links, the mobile sheet's Home label and the footer's legal row, from
  // `pages[].nav` and filtered to the pages the site serves (`readers.getNav`).
  const nav = readers.getNav(locale);
  // The header CTA, the footer copy and the header's logo and tagline switch
  // (`site.*`, `identity.logo`) — content, not messages-file text.
  const site = readers.getSite();
  const cta = localizedCta(headerCta(site.header.cta, locale, readers.getDoctorAnytimeBooking()));
  const footerNewsletter = site.footer.newsletter;
  const newsletter = footerNewsletter?.enabled
    ? {
        title: L(footerNewsletter.title, locale),
        body: L(footerNewsletter.body, locale),
        consentText: L(footerNewsletter.consentText, locale),
        successMessage: L(footerNewsletter.successMessage, locale),
        turnstileSiteKey: readers.getTurnstileSiteKey(),
        // Passed only when the site limits the newsletter to some pages (UXF-39), so every other site hands Footer its old props.
        ...(footerNewsletter.pages === "home-contact" ? { pages: footerNewsletter.pages, currentPath } : {}),
      }
    : null;
  // The phone-width quick actions (`site.mobileBar`, plan 34): `[]` while the
  // bar is off — the default — so a site that never turned it on gets exactly
  // the markup it always had.
  const mobileBar = readers.getMobileBar(locale);
  const showMobileBar = mobileBar.length > 0;
  const themeCss = readers.getThemeStyleSheet();
  // Never in the preview (`analytics` false): same origin as the site, and no
  // beacon may fire from an editor surface.
  const analyticsConfig = analytics ? readers.getAnalyticsConfig() : null;
  const brand = readers.getBrand(locale);
  // The phone menu's list (Home first) and its style (`site.header.mobileMenu`, plan 42; absent = the side panel).
  const mobileItems = mobileNavItems(nav.header, nav.homeLabel, site.header.homeLink);
  const tabBar = site.header.mobileMenu === "tabs";

  return (
    <>
      {/* The client's theme CSS: the palette overrides (content.json
          `theme.tokens`) and the typography (`theme.textStyles`,
          `theme.baseFontSize`, `system` font stacks — src/lib/theme.ts).
          Emitted only when they set some, and validated by schema.ts before
          it ever reaches this element. Every selector in it (`:root:root`,
          `:root h1`, `:root .kicker`) outranks globals.css wherever React
          places it, so this does not depend on stylesheet order; React 19
          hoists it into <head> on the built site, and the preview keeps a
          plain element it can update (`liveTheme`). */}
      {themeCss && liveTheme ? <style dangerouslySetInnerHTML={{ __html: themeCss }} /> : null}
      {themeCss && !liveTheme ? (
        <style
          href="theme-tokens"
          precedence="high"
          dangerouslySetInnerHTML={{ __html: themeCss }}
        />
      ) : null}
      <Navbar
        brand={brand}
        logoUrl={readers.mediaUrl(readers.getIdentity().logo)}
        logoSize={readers.mediaDimensions(readers.getIdentity().logo)}
        showBrandLine={site.header.showBrandLine}
        mobileLayout={site.header.mobileLayout}
        mobileMenu={site.header.mobileMenu}
        // Passed only when the site set it, so every other site hands Navbar its old props.
        {...(site.header.nameBesideLogo ? { nameBesideLogo: site.header.nameBesideLogo } : {})}
        items={nav.header}
        mobileItems={mobileItems}
        cta={cta}
        phone={contact.phone}
        // WhatsApp / Viber circles for the menu sheet (p33-26): DATA, because Navbar is a client component. Passed only
        // when there is a usable mobile, so a site without one hands Navbar exactly the props it always got.
        {...(contact.messengers.length > 0 ? { messengers: contact.messengers } : {})}
        // The sheet's chat circles follow the footer's brand-colour setting; unset hands Navbar its old props.
        {...(site.footer.brandIcons ? { brandIcons: site.footer.brandIcons } : {})}
        announcement={readers.getAnnouncement(locale)}
        currentPath={currentPath}
        forceAnnouncementVisible={forceAnnouncementVisible}
        // Passed only when the site chose the floating menu bar (`theme.shape`, DRK1112), so every other site hands Navbar its old props.
        {...(isFloatingMenuBar(readers.getContent().theme) ? { floating: true } : {})}
        {...(site.header.overHero === true ? { overHero: true } : {})}
        {...(contactPaths.length > 0 ? { contactSkip: { label: <ContactSkipLabel />, paths: contactPaths } } : {})}
        onLocaleSwitch={onLocaleSwitch}
        locales={readers.getLocales()}
      />
      {/* Banner and beacon exist only while analytics is live (`enabled` and a
          `beaconToken`, src/lib/analytics-gate.ts): the config alone says
          nothing, the schema prefaults one for every site — so a site with no
          token used to ask consent for tracking that did not exist. The banner
          sits right after the header, so a keyboard visitor reaches it before the
          page and the fixed box never covers a focused control behind it (WCAG
          2.4.11). It stays a fixed direct child of the body: print.css hides it. */}
      {analyticsActive(analyticsConfig) ? <CookieConsentBanner aboveActionBar={tabBar && showMobileBar} /> : null}
      {/* The skip link's target (navbar.tsx). Every route renders its own <main>, so the target is the wrapper around
          it; `tabIndex={-1}` lets the jump move keyboard focus here, and the outline is off because focus on the
          whole page draws nothing useful. */}
      <div id={MAIN_CONTENT_ID} tabIndex={-1} className="flex-1 outline-none">
        {children}
      </div>
      <Footer
        brand={brand}
        blurb={L(site.footer.blurb, locale)}
        newsletter={newsletter}
        showLocation={site.footer.showLocation}
        legalIdentity={readers.getLegalIdentity(locale)}
        contact={contact}
        email={readers.getContact().email?.trim() || null}
        registry={practiceRegistry(readers, locale)}
        // Rendered when the site is built, so «now» is the date of the publish that built it.
        lastUpdated={site.footer.showUpdated ? siteMonthYear(locale) : null}
        doctorAnytimeUrl={readers.getPresence().doctoranytime}
        brandIcons={site.footer.brandIcons}
        legalLinks={nav.legal}
        footerLinks={nav.footer}
        // The phone menu's top level again, for the footer's no-JavaScript row.
        mainLinks={topLevelLinks(mobileNavItems(nav.header, nav.homeLabel, site.header.homeLink))}
        // Withdrawing the analytics decision is as easy as giving it (ENGINE2-03). It sits in the footer's legal row,
        // not after the page's last element, where the phone's fixed bars would cover it; passed only while analytics
        // is live (the banner's and the beacon's gate), so a site without analytics hands Footer its old props.
        {...(analyticsActive(analyticsConfig) ? { cookieSettings: <CookieSettings /> } : {})}
        // The language link after the legal links: the same page in the other language at every width, also without JavaScript.
        locales={readers.getLocales()}
        currentPath={currentPath}
        onLocaleSwitch={onLocaleSwitch}
        locale={locale}
        // «Μεγάλο όνομα» only: every other site hands Footer its old props.
        {...(site.footer.layout === "wordmark" ? { layout: site.footer.layout } : {})}
      />
      {tabBar ? (
        <MobileTabBar
          items={mobileItems}
          currentPath={currentPath}
          cta={cta}
          phone={contact.phone}
          messengers={contact.messengers}
          brandIcons={site.footer.brandIcons}
          onLocaleSwitch={onLocaleSwitch}
          locales={readers.getLocales()}
        />
      ) : null}
      {/* With the tab bar, the quick actions sit right above it and a toast appears above the tab bar. */}
      {showMobileBar ? <MobileActionBar items={mobileBar} aboveTabBar={tabBar} /> : null}
      <Toaster theme="dark" position="bottom-center" {...(tabBar ? TOASTS_ABOVE_TAB_BAR : {})} />
      {/* The beacon exists only while analytics is live (see the banner above). */}
      {analyticsActive(analyticsConfig) ? (
        <AnalyticsBeacon
          enabled={analyticsConfig.enabled}
          beaconToken={analyticsConfig.beaconToken}
        />
      ) : null}
    </>
  );
}
