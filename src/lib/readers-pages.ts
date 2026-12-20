import { localizedAddress } from "@/lib/address";
import {
  assertNoSampleContentOnIndexableSite,
  L,
  resolveSections as resolveSectionsIn,
  type ResolvedSection,
  type SectionEntry,
} from "@/lib/content-resolve";
import { buildFooterNav, buildHeaderNav, buildLegalNav, homeLabel } from "@/lib/nav";
import { resolvedPages, routablePages } from "@/lib/page-rules";
import type { ReaderBase, ServicePage } from "@/lib/readers";
import { defaultHomeSeoTitle, defaultSeoDescription, fallbackPageTitle, type SeoFacts } from "@/lib/seo";
import type { Content } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { serviceNavChildren } from "@/lib/service-pages";
import type { Locale } from "@/lib/types";

/** What the search texts of a page are written from when it has none of its own (`defaultHomeSeoTitle`). */
function seoFacts(content: Content, locale: Locale): SeoFacts {
  // The short name, not `seoSiteName`: the long one often holds the speciality already.
  const brand = L(content.identity.name, locale) ?? "";
  const specialty = content.vertical === "doctor" ? (L(content.practice.specialty, locale) ?? "") : "";
  return { brand: brand.trim(), specialty: specialty.trim(), city: localizedAddress(content.contact.address, locale).city.trim() };
}

/** The page's own text, or the written one when it has none; the text as it was (`undefined` too) when nothing can be written. */
function ownOrWritten(own: string | undefined, written: string | null): string | undefined {
  return own?.trim() ? own : (written ?? own);
}

/**
 * A page's search title and description, with a written one where the page has none of its own (plan 62): the home's
 * title, and every page's description, from the practice's name, speciality and city. A page with its own texts is
 * returned exactly as before.
 */
function pageSeo(base: ReaderBase, slug: string, locale: Locale) {
  const page = base.findPage(slug);
  const seo = page?.seo;
  const facts = seoFacts(base.content, locale);
  const topic = slug === "home" ? null : (L(page?.nav?.label, locale)?.trim() || fallbackPageTitle(slug));
  return {
    title: ownOrWritten(L(seo?.title, locale), slug === "home" ? defaultHomeSeoTitle(facts) : null),
    description: ownOrWritten(L(seo?.description, locale), defaultSeoDescription(facts, locale, topic)),
    ogImage: seo?.ogImage ?? null,
  };
}

/**
 * The slugs `routablePages()` serves: enabled pages that are section-built.
 * The one computation
 * `getNav` (the links that may be drawn) and `getServicesContext` (whether a
 * `/services` page exists to link to) share.
 */
function routableSlugSet(content: Content): Set<string> {
  return new Set(routablePages(resolvedPages(content), SECTION_TYPE_SET).map((page) => page.slug));
}

/**
 * The site's navigation for `locale` (engine-doctor-parity spec §1.5),
 * built from `pages[].nav` and `site.header.groups` and filtered to the
 * pages the site serves (`routablePages`, `src/lib/page-rules.ts`):
 * `header` (the desktop bar and the mobile sheet: links and menu groups as
 * `NavItem[]`; `home` only when `site.header.homeLink`), `legal` (the
 * footer's legal row), `homeLabel` (the mobile sheet's Home link, `""` when
 * `home` has no `nav`), `homeLink` (`site.header.homeLink`, for
 * `mobileNavItems`), and the `routableSlugs` themselves — a link that
 * appears only when a page exists (the reviews strip's) asks that rather than
 * `isPageEnabled`, which says nothing about whether a route renders.
 * A group whose `source` is `"services"` lists, after its own pages, one
 * child per service page (`/services/<slug>`, `getServicePages`). Resolved
 * here, on the server, because the navbar is a client component and must
 * not import content.
 */
function navFor(content: Content, getServicePages: (locale: Locale) => ServicePage[], locale: Locale) {
  const routableSlugs = routableSlugSet(content);
  const { groups, homeLink } = content.site.header;
  return {
    // `dynamicChildren`: generated group children by `source` — the service pages fill `services` (`[]` for a
    // document without services: `getServicePages` answers before computing anything).
    header: buildHeaderNav(content.pages, groups, routableSlugs, locale, {
      includeHome: homeLink,
      dynamicChildren: { services: serviceNavChildren(getServicePages(locale)) },
    }),
    legal: buildLegalNav(content.pages, routableSlugs, locale),
    footer: buildFooterNav(content.pages, routableSlugs, locale),
    homeLabel: homeLabel(content.pages, locale),
    homeLink,
    routableSlugs,
  };
}

/**
 * The page readers: sample guard, section resolving, a page with its search texts, the enabled check, the
 * navigation and the whole document. `getServicePages` is the service group's reader, which the navigation needs.
 */
export function pageReaders(base: ReaderBase, getServicePages: (locale: Locale) => ServicePage[]) {
  const { content, options, findPage } = base;

  /** The build's sample-content guard, skipped for the preview. */
  function guardSamples(kind: string, sampleCount: number): void {
    if (!options.assertSample) return;
    assertNoSampleContentOnIndexableSite(kind, sampleCount, content.identity.noindex);
  }

  /** A raw `SectionEntry[]` (a page's `sections[]`, a blog post's `body`)
   * resolved for the registry, `$ref`s followed in *this* content. */
  function resolveSections(entries: SectionEntry[], locale: Locale): ResolvedSection[] {
    return resolveSectionsIn(content, entries, locale);
  }

  /** A page's ordered, locale-resolved sections — the section registry
   * (`src/components/sections`) renders these in order, honoring `enabled`.
   * Hidden sections are not among them (`resolveSections`). */
  function getPage(slug: string, locale: Locale) {
    const page = findPage(slug);
    if (!page) return null;
    return {
      slug: page.slug,
      enabled: page.enabled,
      seo: pageSeo(base, slug, locale),
      sections: resolveSections(page.sections, locale),
    };
  }

  /** Whether a page is enabled, without resolving its (possibly heavy) content. */
  function isPageEnabled(slug: string): boolean {
    return findPage(slug)?.enabled ?? false;
  }

  /** The whole parsed document — for the `/admin` control surface (plan 15)
   * and the Worker, which read and write the full thing. */
  function getContent(): Content {
    return content;
  }

  return {
    guardSamples,
    resolveSections,
    getPage,
    isPageEnabled,
    routableSlugSet: () => routableSlugSet(content),
    getNav: (locale: Locale) => navFor(content, getServicePages, locale),
    getContent,
  };
}
