import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PostGrid } from "@/components/blog/post-grid";
import { withSectionBand } from "@/components/sections/section-band";
import { SectionFocus } from "@/components/shared/section-focus-lazy";
import { hasSectionLook, resolveSectionFocus } from "@/lib/section-look";
import { getBlogIndex } from "@/lib/blog";
import { siteMotion } from "@/lib/animation/components";
import { blogCovers, builtReaders, getBlogSettings, getLocales } from "@/lib/content";
import { SECTION_HEADING_TITLE_CLASS } from "@/lib/parts/recipes";
import { BLOG_BASE_PATH } from "@/lib/schema";
import { pathAlternates } from "@/lib/seo";
import type { Locale } from "@/lib/types";

// v1: every published post listed unpaginated on this one page (plan 24 §2
// Task 3's "simpler v1" option). Revisit once a site actually has enough
// posts for pagination to matter.

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/blog">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta.blog" });
  return {
    title: t("title"),
    description: t("description"),
    alternates: pathAlternates(locale as Locale, BLOG_BASE_PATH, getLocales()),
  };
}

export default async function BlogIndexPage({
  params,
}: PageProps<"/[locale]/blog">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!getBlogSettings().enabled) notFound();

  const t = await getTranslations("blog");
  const posts = getBlogIndex();

  const theme = builtReaders.content.theme;
  const header = (
    <header className="mb-14 text-center">
      <p className="kicker">{t("kicker")}</p>
      <h1 className={SECTION_HEADING_TITLE_CLASS}>{t("title")}</h1>
      <p className="mx-auto mt-4 max-w-xl text-muted-foreground">{t("intro")}</p>
    </header>
  );
  const grid = (
    <PostGrid
      posts={posts}
      covers={blogCovers(posts)}
      locale={locale as Locale}
      emptyMessage={t("empty")}
      readMoreLabel={t("readMore")}
      {...siteMotion(theme, undefined)}
    />
  );

  if (!hasSectionLook(theme)) {
    return (
      <main className="mx-auto max-w-6xl px-4 pt-24 pb-12 md:px-6 md:pt-28">
        {header}
        {grid}
      </main>
    );
  }
  // The look of the sections (`theme.sections`): the title block and the list of posts are two bands, each full width with the page's column inside.
  return (
    <main>
      {withSectionBand(<div className="mx-auto max-w-6xl px-4 pt-24 pb-10 md:px-6 md:pt-28">{header}</div>, theme, 0, true, false)}
      {withSectionBand(<div className="mx-auto max-w-6xl px-4 pb-12 md:px-6">{grid}</div>, theme, 1, true, true)}
      {resolveSectionFocus(theme) !== null ? <SectionFocus /> : null}
    </main>
  );
}
