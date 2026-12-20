import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { SectionRenderer } from "@/components/sections";
import { withImageMotion } from "@/components/shared/image-motion";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { componentDefaults } from "@/lib/animation/components";
import { elementMotion } from "@/lib/animation/resolve";
import { getBlogIndex, getBlogPost } from "@/lib/blog";
import {
  builtReaders,
  getBlogSettings,
  L,
  mediaDimensions,
  mediaUrl,
  resolveSections,
  getLocales,
  getVertical,
} from "@/lib/content";
import { buildBlogPostJsonLd } from "@/lib/blog-structured-data";
import { BLOG_PLACEHOLDERS } from "@/lib/blog-path";
import { env } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { serializeJsonLd } from "@/lib/json-ld-serialize";
import { BLOG_BASE_PATH, type BlogPost } from "@/lib/schema";
import { articleOpenGraph, pathAlternates } from "@/lib/seo";
import { routeParam } from "@/lib/route-param";
import { mediaShareImage } from "@/lib/share-image";
import { siteLocaleMetadata } from "@/lib/site-metadata";
import { businessNodeId } from "@/lib/structured-data";
import type { Locale } from "@/lib/types";

/**
 * `output: "export"` hard-errors a dynamic route whose `generateStaticParams`
 * returns `[]` ("at least one route must be generated") — confirmed live,
 * not assumed, per this repo's `AGENTS.md`: the default fixture (`blog.
 * enabled: false`, empty `_index.json`) tripped exactly this on the first
 * build attempt. A slug that matches no real post falls through to this
 * page's own `notFound()` below, so one throwaway placeholder route keeps
 * the export valid without ever being linked from anywhere; the disabled
 * case then deletes it anyway (`prune-disabled-pages.mjs` removes the whole
 * `/blog` subtree when `blog.enabled` isn't `true`, and always deletes the
 * three placeholders when it is).
 */
const PLACEHOLDER_SLUG = BLOG_PLACEHOLDERS.post;

/**
 * Published posts only — `getBlogIndex()` already excludes `status: "draft"`
 * (see its own docs), and that exclusion is a public-route contract: a slug
 * absent here never gets a static HTML file under `output: "export"`, so a
 * draft can never leak in through a `generateStaticParams`-listed page even
 * if visited by direct URL.
 */
export function generateStaticParams() {
  const posts = getBlogIndex();
  if (posts.length === 0) return [{ slug: PLACEHOLDER_SLUG }];
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/blog/[slug]">): Promise<Metadata> {
  const { locale, slug: rawSlug } = await params;
  const slug = routeParam(rawSlug);
  const post = getBlogPost(slug);
  if (!post || post.status !== "published") return {};
  const loc = locale as Locale;
  return {
    title: L(post.seo?.title, loc) || L(post.title, loc),
    description: L(post.seo?.description, loc) || L(post.excerpt, loc),
    alternates: pathAlternates(loc, `${BLOG_BASE_PATH}/${post.slug}`, getLocales()),
    openGraph: articleOpenGraph((await siteLocaleMetadata(loc)).openGraph, {
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      image: mediaShareImage(builtReaders, post.coverImage),
      imageAlt: L(post.title, loc),
    }),
  };
}

export default async function BlogPostPage({
  params,
}: PageProps<"/[locale]/blog/[slug]">) {
  const { locale, slug: rawSlug } = await params;
  const slug = routeParam(rawSlug);
  setRequestLocale(locale);
  if (!getBlogSettings().enabled) notFound();

  const post = getBlogPost(slug);
  // A draft is reachable only by guessing its slug directly (never listed,
  // never statically generated) — still gated here so a request that
  // somehow reaches this component at runtime doesn't render it.
  if (!post || post.status !== "published") notFound();

  const loc = locale as Locale;
  const image = mediaUrl(post.coverImage);
  const imageDims = mediaDimensions(post.coverImage);
  const date = formatDate(post.publishedAt ?? post.updatedAt, loc);
  const sections = resolveSections(post.body, loc);
  const t = await getTranslations("blog");
  // The cover is a lazy image of the site's image kind with no host (4.3): only its scroll-linked effect can apply.
  const components = componentDefaults(builtReaders.content.theme);
  const coverMotion = elementMotion({ kind: "image", site: components === undefined ? {} : { components } });
  // The business is the post's author and publisher; its node is the site graph's, at the default language's home.
  const shareImage = mediaShareImage(builtReaders, post.coverImage);
  const jsonLd = buildBlogPostJsonLd({
    serverUrl: env.serverUrl,
    locale: loc,
    path: `${BLOG_BASE_PATH}/${post.slug}`,
    headline: L(post.title, loc),
    description: L(post.seo?.description, loc) || L(post.excerpt, loc),
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    image: shareImage ? `${env.serverUrl}${shareImage.url}` : null,
    publisherId: businessNodeId(`${env.serverUrl}/${routing.defaultLocale}`, getVertical()),
  });

  return (
    <main className="mx-auto max-w-3xl px-4 pt-24 pb-12 md:px-6 md:pt-28">
      <script
        type="application/ld+json"
        // Through serializeJsonLd, never a bare JSON.stringify: content strings must not be able to close the tag.
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <BlogPostPageHeader post={post} locale={loc} date={date} backLabel={t("allPosts")} />

      {image ? (
        <BlogPostPageCover post={post} image={image} imageDims={imageDims} coverMotion={coverMotion} />
      ) : null}

      {/* An article is not a page of the site: no section band and no focus fade (`theme.sections`). */}
      <SectionRenderer sections={sections} locale={loc} readers={builtReaders} look={false} />

      <BlogPostPageTags tags={post.tags} />

      <BlogPostPageNoComments post={post} text={t("noComments")} />
    </main>
  );
}

function BlogPostPageHeader({
  post,
  locale,
  date,
  backLabel,
}: {
  post: BlogPost;
  locale: Locale;
  date: string | null;
  backLabel: string;
}) {
  return (
    <header className="mb-10 text-center">
      <div className="mb-4">
        <Link href={BLOG_BASE_PATH} className="inline-flex min-h-6 items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-gold">
          <ChevronLeft aria-hidden="true" className="size-3.5 shrink-0" />
          {backLabel}
        </Link>
      </div>
      {post.categories.length > 0 ? (
        <div className="mb-4 flex flex-wrap justify-center gap-2">
          {post.categories.map((category) => (
            <Link key={category} href={`${BLOG_BASE_PATH}/category/${category}`} className="min-w-0 max-w-full">
              <Badge className="h-auto min-h-5 max-w-full py-0 whitespace-normal [overflow-wrap:anywhere] bg-gold text-primary-foreground case-labels tracking-widest">
                {category}
              </Badge>
            </Link>
          ))}
        </div>
      ) : null}
      <h1 className="text-4xl md:text-5xl">{L(post.title, locale)}</h1>
      {date ? (
        <p className="mt-4 text-xs tracking-widest text-gold case-labels">{date}</p>
      ) : null}
    </header>
  );
}

function BlogPostPageCover({
  post,
  image,
  imageDims,
  coverMotion,
}: {
  post: BlogPost;
  image: string;
  imageDims: ReturnType<typeof mediaDimensions>;
  coverMotion: ReturnType<typeof elementMotion>;
}) {
  return (
    <div className="relative mb-10 aspect-16/9 overflow-hidden rounded-lg">
      {withImageMotion(
        <ResponsiveImage
          src={post.coverImage}
          url={image}
          alt=""
          width={imageDims?.width ?? null}
          height={imageDims?.height ?? null}
          fill
          sizes="768px"
          className="object-cover"
        />,
        coverMotion,
      )}
    </div>
  );
}

function BlogPostPageTags({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null;
  return (
    <div className="mt-14 flex flex-wrap gap-2 border-t border-border pt-8">
      {tags.map((tag) => (
        <Link key={tag} href={`${BLOG_BASE_PATH}/tag/${tag}`} className="min-w-0 max-w-full">
          <Badge variant="outline" className="h-auto min-h-5 max-w-full py-0 whitespace-normal [overflow-wrap:anywhere] case-labels tracking-widest">
            {tag}
          </Badge>
        </Link>
      ))}
    </div>
  );
}

function BlogPostPageNoComments({ post, text }: { post: BlogPost; text: string }) {
  return (
    // SPEC.md §9.5: this stack has nowhere to store or moderate comments,
    // so a post says so plainly rather than leaving silence where a
    // comment box might otherwise sit — no comment UI exists anywhere in
    // src/components (plan 24 §2 Task 7).
    <p
      className={`text-center text-sm text-muted-foreground ${post.tags.length > 0 ? "mt-8" : "mt-14 border-t border-border pt-8"}`}
    >
      {text}
    </p>
  );
}
