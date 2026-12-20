import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PostGrid } from "@/components/blog/post-grid";
import { Link } from "@/i18n/navigation";
import { siteMotion } from "@/lib/animation/components";
import { blogCovers, builtReaders, getLocales } from "@/lib/content";
import { SECTION_HEADING_TITLE_CLASS } from "@/lib/parts/recipes";
import { BLOG_BASE_PATH, type BlogIndexEntry } from "@/lib/schema";
import { pathAlternates } from "@/lib/seo";
import type { Locale } from "@/lib/types";

/** Which archive: the URL part (`blog/category/<name>`, `blog/tag/<name>`) and the translated kicker key of the same name. */
type ArchiveKind = "category" | "tag";

type MetaBlogTranslator = Awaited<ReturnType<typeof getTranslations<"meta.blog">>>;

/**
 * The metadata of one category or tag archive: its name as the title, a description that names it.
 * `translator` is for tests, which have no request to read the locale from.
 */
export async function taxonomyArchiveMetadata(kind: ArchiveKind, name: string, locale: string, translator?: MetaBlogTranslator): Promise<Metadata> {
  const t = translator ?? (await getTranslations({ locale, namespace: "meta.blog" }));
  return {
    title: name,
    // Each archive names itself, so the list, the categories and the tags never share one description (AUD-14-a-001).
    description: t(kind === "category" ? "categoryDescription" : "tagDescription", { name }),
    alternates: pathAlternates(locale as Locale, `${BLOG_BASE_PATH}/${kind}/${name}`, getLocales()),
  };
}

type BlogTranslator = Awaited<ReturnType<typeof getTranslations<"blog">>>;

/**
 * The page of one category or tag archive: a link back to the list, a kicker, the name and the grid of its posts.
 * `translator` is for tests, which have no request to read the locale from.
 */
export async function renderTaxonomyArchive(
  kind: ArchiveKind,
  name: string,
  locale: string,
  posts: BlogIndexEntry[],
  translator?: BlogTranslator,
) {
  const t = translator ?? (await getTranslations("blog"));
  return (
    <main className="mx-auto max-w-6xl px-4 pt-24 pb-12 md:px-6 md:pt-28">
      <header className="mb-14 text-center">
        <div className="mb-4">
          <Link href={BLOG_BASE_PATH} className="inline-flex min-h-6 items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-gold">
            <ChevronLeft aria-hidden="true" className="size-3.5 shrink-0" />
            {t("allPosts")}
          </Link>
        </div>
        <p className="kicker">{t(kind)}</p>
        <h1 className={SECTION_HEADING_TITLE_CLASS}>{name}</h1>
      </header>

      <PostGrid
        posts={posts}
        covers={blogCovers(posts)}
        locale={locale as Locale}
        emptyMessage={t("empty")}
        readMoreLabel={t("readMore")}
        {...siteMotion(builtReaders.content.theme, undefined)}
      />
    </main>
  );
}
