import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { SectionRenderer } from "@/components/sections";
import { builtReaders, getPage, getLocales } from "@/lib/content";
import { pageFrameClass } from "@/lib/page-rules";
import { pageAlternates } from "@/lib/seo";
import type { Locale } from "@/lib/types";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const [page, t] = await Promise.all([
    getPage("home", locale as Locale),
    getTranslations({ locale, namespace: "meta.home" }),
  ]);
  return {
    // `absolute` opts out of the layout's `%s | siteName` template — the
    // home title already IS the full site branding string, so appending
    // the site name again would just repeat it (plan 20).
    title: { absolute: page?.seo.title || t("title") },
    description: page?.seo.description || t("description"),
    alternates: pageAlternates(locale as Locale, "home", getLocales()),
  };
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const page = getPage("home", locale as Locale);
  if (!page || !page.enabled) notFound();
  // The same title the page's `<title>` uses: the hidden h1 of a home whose heading has no text (`SectionRenderer`).
  const t = await getTranslations({ locale, namespace: "meta.home" });

  return (
    // A home opening with the hero has frame class "" — its `<main>` stays bare, so the
    // class is passed only when it is non-empty (`className=""` would print `class=""`).
    <main className={pageFrameClass("home", page.sections) || undefined}>
      <SectionRenderer sections={page.sections} locale={locale as Locale} readers={builtReaders} pageTitle={page.seo.title || t("title")} />
    </main>
  );
}
