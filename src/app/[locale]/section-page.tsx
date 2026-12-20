import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { SectionRenderer } from "@/components/sections";
import { builtReaders, getPage, getLocales } from "@/lib/content";
import { isSectionBuiltPage, legalBandFrame, pageFrameClass } from "@/lib/page-rules";
import { resolveSectionBackground } from "@/lib/section-look";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { pageAlternates } from "@/lib/seo";
import type { Locale } from "@/lib/types";

/** The pages built from registry sections through this file's helpers. */
type SectionPageSlug = "about" | "gallery" | "privacy" | "terms" | "cookies";

/** The page's own title and description, else the translated defaults of `meta.<slug>`; shared by every page built from sections. */
export async function sectionPageMetadata(slug: SectionPageSlug, locale: string): Promise<Metadata> {
  const [page, t] = await Promise.all([
    getPage(slug, locale as Locale),
    getTranslations({ locale, namespace: `meta.${slug}` }),
  ]);
  return {
    title: page?.seo.title || t("title"),
    description: page?.seo.description || t("description"),
    alternates: pageAlternates(locale as Locale, slug, getLocales()),
  };
}

/**
 * A page built from registry sections, in the shared frame (about, gallery); one with no visible registry section (every
 * section hidden or deleted) is not served. Called from the page's own render, after `params` is read.
 */
export async function renderSectionPage(slug: SectionPageSlug, locale: string) {
  setRequestLocale(locale);
  const page = getPage(slug, locale as Locale);
  if (!page || !page.enabled) notFound();
  if (!isSectionBuiltPage(slug, page.sections, SECTION_TYPE_SET)) notFound();
  const t = await getTranslations({ locale, namespace: `meta.${slug}` });
  return (
    <main className={pageFrameClass(slug)}>
      <SectionRenderer sections={page.sections} locale={locale as Locale} readers={builtReaders} pageTitle={page.seo.title || t("title")} />
    </main>
  );
}

/**
 * A legal page (privacy, terms, cookies): served only from its `legal` section, in the frame the old LegalPage <main> had;
 * with no section there is nothing to fall back to.
 */
export async function renderLegalPage(slug: SectionPageSlug, locale: string) {
  setRequestLocale(locale);
  const page = getPage(slug, locale as Locale);
  if (!page || !page.enabled || !isSectionBuiltPage(slug, page.sections, SECTION_TYPE_SET)) notFound();
  // With a section background the reading column moves inside the band, so the band runs the full width.
  const bandFrame = legalBandFrame(slug, resolveSectionBackground(builtReaders.content.theme) !== null);
  const t = await getTranslations({ locale, namespace: `meta.${slug}` });
  return (
    <main className={bandFrame ? undefined : pageFrameClass(slug)}>
      <SectionRenderer sections={page.sections} locale={locale as Locale} readers={builtReaders} bandFrame={bandFrame} pageTitle={page.seo.title || t("title")} />
    </main>
  );
}
