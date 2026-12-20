import { localizedAddress } from "@/lib/address";
import { announcementTone, hasExpired } from "@/lib/announcement";
import { resolveBrand, type Brand } from "@/lib/brand";
import { L, type Loc } from "@/lib/content-resolve";
import type { Announcement, LegalIdentity, ReaderBase, Testimonial } from "@/lib/readers";
import { reviewerInitials } from "@/lib/reviewer";
import { localizedHref } from "@/lib/localized-href";
import { safeHref } from "@/lib/safe-urls";
import { siteLocales } from "@/lib/site-locales";
import { mobileBarItems, mobileBarSettings, siteActions, type MobileBarItem, type SiteActions } from "@/lib/site-actions";
import type { Locale } from "@/lib/types";

/* ---- Raw section shapes (what `pages[].sections[].props` holds before
   locale resolution). */

interface RawTestimonial {
  quote: Loc;
  author: string;
  /** A template fixture, never a real client's review. Blocks an indexable
   * build; see assertNoSampleContentOnIndexableSite. */
  sample?: boolean;
}

/** The identity and brand readers: blog switch, brand, locales, legal facts, SEO site name and testimonials. */
function brandReaders(
  { content, findSection }: ReaderBase,
  guardSamples: (kind: string, sampleCount: number) => void,
) {
  /** The `/blog` switch + routing config (plan 24 §2) — never localized. */
  function getBlogSettings() {
    return content.blog;
  }

  /** The client's wordmark, tagline and legal name for this locale. */
  function getBrand(locale: Locale): Brand {
    return resolveBrand(content.identity, locale);
  }

  function getIdentity() {
    return content.identity;
  }

  /** The languages the site is built in: Greek, plus English while `identity.englishEnabled` is on. */
  function getLocales() {
    return siteLocales(content.identity.englishEnabled);
  }

  /** Greek business-identity facts for the footer — `null` when unset, so the footer renders nothing rather than an
   * empty block. Only a seat («Έδρα») typed in is printed: the office address is not repeated there (Owner 2026-11-22,
   * replacing UXF-33's fallback). */
  function getLegalIdentity(locale: Locale): LegalIdentity | null {
    const legal = content.identity.legal;
    if (!legal) return null;
    const registeredAddress = legal.registeredAddress?.trim() ? legal.registeredAddress : null;
    return {
      legalName: legal.legalName ? (L(legal.legalName, locale) ?? null) : null,
      vatNumber: legal.vatNumber,
      doy: legal.doy,
      gemi: legal.gemi,
      registeredAddress,
    };
  }

  /** `<title>`-suffix site name (plan 20) — undefined when unset, so callers
   * supply their own default. */
  function getSeoSiteName(locale: Locale): string | undefined {
    // An emptied pair gives "": falls back like an unset one.
    return L(content.identity.seoSiteName, locale) || undefined;
  }

  /** The static quotes; like the featured reviews, each `author` leaves as initials (`src/lib/reviewer.ts`). */
  function getTestimonials(locale: Locale): Testimonial[] {
    const items = (findSection("reviews", "reviews")?.testimonials ?? []) as RawTestimonial[];
    guardSamples("testimonial", items.filter((t) => t.sample).length);
    return items.map((t) => {
      const testimonial: Testimonial = { quote: L(t.quote, locale) ?? "", author: reviewerInitials(t.author) };
      // `L` falls back to the Greek text when the English one is empty.
      const fellBack = locale !== "el" && !t.quote?.[locale] && Boolean(t.quote?.el);
      if (fellBack) testimonial.lang = "el";
      return testimonial;
    });
  }

  return { getBlogSettings, getBrand, getIdentity, getLocales, getLegalIdentity, getSeoSiteName, getTestimonials };
}

/** The notices readers: the site-wide banner, the call / book / directions actions and the mobile action bar. */
function noticeReaders({ content, now }: ReaderBase) {
  /**
   * The site-wide banner, or null when there is nothing to show. The expiry
   * check here is only a shortcut (at build: keep a stale banner out of the
   * bundle; in the preview: `now` is the browser clock) — `AnnouncementBar`
   * re-runs the same rule in the visitor's browser, the only clock that keeps
   * running after a deploy. The link is typed as any string, so only a safe one
   * (`safeHref`: a site path, `#anchor`, http(s), mailto or tel) survives — an
   * unsafe one leaves the message without a link.
   *
   * `tone` and `showFrom` (plan 34) are optional in the document; their
   * defaults are applied here (`"info"`, `null`). A start date still ahead does
   * NOT keep the banner out of the build — nothing rebuilds the site on that
   * day — so `showFrom` travels to `AnnouncementBar`, which hides the bar until
   * `hasStarted` in the visitor's browser.
   */
  function getAnnouncement(locale: Locale): Announcement | null {
    const a = content.announcement;
    if (!a?.enabled || !a.message) return null;
    if (hasExpired(a.showUntil, now())) return null;
    // Both languages empty is no message: the bar would be a coloured strip with only a close button.
    const message = L(a.message, locale) ?? "";
    if (!message.trim()) return null;
    const link = safeHref(a.link);
    return {
      message,
      // A site path typed with its language (`/el/contact`) loses it: the bar's `Link` adds the page's own.
      link: link ? localizedHref(link) : null,
      showUntil: a.showUntil,
      tone: announcementTone(a.tone),
      showFrom: a.showFrom ?? null,
    };
  }

  /**
   * Call / book / directions for `locale` (plan 34, `src/lib/site-actions.ts`) —
   * what the `cta-band` section and the mobile action bar link to, derived from
   * `contact.phone`, `site.header.cta`, `presence.doctoranytime`,
   * `presence.googleMaps` and the address of `locale` (`localizedAddress`). `book.label` is the header
   * button's own text when that button is the target (a clinic's «Ραντεβού»),
   * null for the DoctorAnytime fallback.
   */
  function getSiteActions(locale: Locale): SiteActions {
    return siteActions(
      {
        phone: content.contact.phone,
        address: localizedAddress(content.contact.address, locale).full,
        headerCta: content.site.header.cta,
        doctoranytime: content.presence.doctoranytime,
        googleMaps: content.presence.googleMaps,
      },
      locale,
    );
  }

  /**
   * The mobile action bar's buttons for `locale`, or `[]` when the bar is off —
   * the default of a document without `site.mobileBar` — or none of its buttons
   * has data. An item whose action has no data is left out.
   */
  function getMobileBar(locale: Locale): MobileBarItem[] {
    return mobileBarItems(mobileBarSettings(content.site.mobileBar), getSiteActions(locale), L(content.site.mobileBar?.bookLabel, locale));
  }

  return { getAnnouncement, getSiteActions, getMobileBar };
}

/** The identity, brand and notices readers, in one group. */
export function identityReaders(base: ReaderBase, guardSamples: (kind: string, sampleCount: number) => void) {
  return { ...brandReaders(base, guardSamples), ...noticeReaders(base) };
}
