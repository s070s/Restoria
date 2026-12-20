import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { SectionRenderer } from "@/components/sections";
import { builtReaders, getPage, L, getLocales } from "@/lib/content";
import {
  dynamicRouteSlugs,
  hasFixedRoute,
  isSectionBuiltPage,
  pageFrameClass,
  PLACEHOLDER_SLUG,
} from "@/lib/page-rules";
import { isEmptyMediaPage } from "@/lib/media-items";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { fallbackPageTitle, pathAlternates, routePath } from "@/lib/seo";
import type { Locale } from "@/lib/types";

/*
 * The pages of a document that no fixed route serves: a doctor's `services`, a
 * page a client added. Enabled `pages[]` entries with no fixed route whose
 * sections are all registry types (`dynamicRouteSlugs`, from the shared page
 * rules) — anything else has nothing to render here. Next prefers a static
 * segment, so `/about`, `/contact`, `/privacy`, … still reach their own
 * `page.tsx`; this route only ever sees the slugs `generateStaticParams` lists.
 */

/** Only the slugs `generateStaticParams` lists exist; any other is a 404. */
export const dynamicParams = false;

/** The slugs this route serves in `locale`, straight from the shared page rules. */
function servedSlugs(locale: Locale): string[] {
  const pages = builtReaders.content.pages.map((page) => ({
    slug: page.slug,
    enabled: page.enabled,
    sections: getPage(page.slug, locale)?.sections ?? [],
    socials: builtReaders.content.contact.socials,
  }));
  return dynamicRouteSlugs(pages, SECTION_TYPE_SET);
}

/**
 * `output: "export"` hard-errors a dynamic route whose `generateStaticParams`
 * returns `[]` ("at least one route must be generated"), and a document
 * whose every page has a fixed route has none. So a document with no such
 * page still returns one throwaway `PLACEHOLDER_SLUG` per locale;
 * the page calls `notFound()` for it and `prune-disabled-pages` deletes its
 * output — the same trick as the blog's `__no-posts__`.
 */
export function generateStaticParams() {
  return getLocales().flatMap((locale) => {
    const slugs = servedSlugs(locale);
    return (slugs.length > 0 ? slugs : [PLACEHOLDER_SLUG]).map((slug) => ({ locale, slug }));
  });
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const page = slug === PLACEHOLDER_SLUG ? null : getPage(slug, locale as Locale);
  if (!page) return {};
  // Page-level title and description only — `PageSeo` has no other keys, and
  // there is no messages fallback for a slug the template has never heard of.
  // A missing description leaves the layout's default in place (the home's, from
  // content); a missing title never does: the page is titled by its own menu
  // label (else its slug), so it is not a second copy of the home in a search result.
  const navLabel = L(builtReaders.content.pages.find((candidate) => candidate.slug === slug)?.nav?.label, locale as Locale);
  return {
    title: page.seo.title || fallbackPageTitle(slug, navLabel),
    ...(page.seo.description ? { description: page.seo.description } : {}),
    alternates: pathAlternates(locale as Locale, routePath(slug), getLocales()),
  };
}

export default async function SectionBuiltPage({ params }: PageProps<"/[locale]/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const page = slug === PLACEHOLDER_SLUG || hasFixedRoute(slug) ? null : getPage(slug, locale as Locale);
  if (!page || !page.enabled || !isSectionBuiltPage(slug, page.sections, SECTION_TYPE_SET)) notFound();
  // A «Πολυμέσα» page with no links yet is not served (it is also left out of the menu and the sitemap).
  if (isEmptyMediaPage(page.sections, builtReaders.content.contact.socials)) notFound();
  // The same title the page's `<title>` uses (`generateMetadata`): the hidden h1 of a page whose heading has no text (`SectionRenderer`).
  const navLabel = L(builtReaders.content.pages.find((candidate) => candidate.slug === slug)?.nav?.label, locale as Locale);

  return (
    <main className={pageFrameClass(slug)}>
      <SectionRenderer sections={page.sections} locale={locale as Locale} readers={builtReaders} pageTitle={page.seo.title || fallbackPageTitle(slug, navLabel)} />
    </main>
  );
}
