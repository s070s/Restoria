import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { builtReaders, getPage, getLocales } from "@/lib/content";
import { isSectionBuiltPage, pageFrameClass } from "@/lib/page-rules";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { pageAlternates } from "@/lib/seo";
import type { Locale } from "@/lib/types";
import { SectionRenderer } from "@/components/sections";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/contact">): Promise<Metadata> {
  const { locale } = await params;
  const [page, t] = await Promise.all([
    getPage("contact", locale as Locale),
    getTranslations({ locale, namespace: "meta.contact" }),
  ]);
  return {
    title: page?.seo.title || t("title"),
    description: page?.seo.description || t("description"),
    alternates: pageAlternates(locale as Locale, "contact", getLocales()),
  };
}

export default async function ContactPage({
  params,
}: PageProps<"/[locale]/contact">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const page = getPage("contact", locale as Locale);
  if (!page || !page.enabled) notFound();
  // The page is built from registry sections, in the shared frame; one with no visible registry section (every
  // section hidden or deleted) is not served.
  if (!isSectionBuiltPage("contact", page.sections, SECTION_TYPE_SET)) notFound();
  // The same title the page's `<title>` uses: the hidden h1 of a page whose heading has no text (`SectionRenderer`).
  const t = await getTranslations({ locale, namespace: "meta.contact" });
  return (
    <main className={pageFrameClass("contact")}>
      <SectionRenderer sections={page.sections} locale={locale as Locale} readers={builtReaders} pageTitle={page.seo.title || t("title")} />
    </main>
  );
}
