import { Reveal } from "@/components/shared/reveal";
import { withImageMotion } from "@/components/shared/image-motion";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import type { ComponentDefaults } from "@/lib/animation/components";
import { elementMotion, hostAttributes } from "@/lib/animation/resolve";
import { L } from "@/lib/content-resolve";
import { formatDate } from "@/lib/format";
import { staggerDelay } from "@/lib/reveal-delay";
import { BLOG_BASE_PATH, type BlogIndexEntry } from "@/lib/schema";
import type { Locale } from "@/lib/types";

/**
 * The post-card grid shared by `/blog`, `/blog/category/[category]` and
 * `/blog/tag/[tag]` — same card, same empty state, three listing routes
 * that differ only in which posts they hand it.
 */
export function PostGrid({
  posts,
  covers,
  locale,
  emptyMessage,
  readMoreLabel,
  components,
}: {
  posts: BlogIndexEntry[];
  /** Per-slug resolved cover url + intrinsic size — `blogCovers(posts)` in
   *  `@/lib/content`. Passed in so this component imports no content module. */
  covers: Record<string, { url: string | null; width: number | null; height: number | null }>;
  locale: Locale;
  emptyMessage: string;
  readMoreLabel: string;
  /** RS-ANIM-02 (design 4.3): the site's component defaults, set only when the site sets some; the covers are images of the image kind inside the card link, its host. */
  components?: ComponentDefaults;
}) {
  if (posts.length === 0) {
    return (
      <p className="py-24 text-center font-display text-xl text-muted-foreground">
        {emptyMessage}
      </p>
    );
  }

  const site = components === undefined ? {} : { components };
  const cardMotion = hostAttributes(site);
  const coverMotion = elementMotion({ kind: "image", site, hosted: true });
  return (
    <div className="grid gap-6 md:grid-cols-3">
      {posts.map((post, index) => {
        const cover = covers[post.slug];
        const date = formatDate(post.publishedAt ?? post.updatedAt, locale);
        return (
          <Reveal key={post.slug} delay={staggerDelay(index, 0.1)} className="min-w-0">
            <Link
              href={`${BLOG_BASE_PATH}/${post.slug}`}
              className="group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface"
              {...cardMotion}
            >
              <PostGridCover post={post} cover={cover} coverMotion={coverMotion} />
              <PostGridText post={post} locale={locale} date={date} readMoreLabel={readMoreLabel} />
            </Link>
          </Reveal>
        );
      })}
    </div>
  );
}

type PostCover = { url: string | null; width: number | null; height: number | null };

/** The card's cover image, drawn only when the post has a resolved cover url. */
function PostGridCover({ post, cover, coverMotion }: { post: BlogIndexEntry; cover: PostCover | undefined; coverMotion: Parameters<typeof withImageMotion>[1] }) {
  if (!cover?.url) return null;
  return (
    <div className="relative aspect-16/10 overflow-hidden">
      {withImageMotion(
        <ResponsiveImage
          src={post.coverImage}
          url={cover.url}
          alt=""
          width={cover.width}
          height={cover.height}
          fill
          sizes="(max-width: 768px) 100vw, 33vw"
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />,
        coverMotion,
      )}
    </div>
  );
}

/** The card's category badges, drawn only when the post has categories. */
function PostGridCategories({ categories }: { categories: string[] }) {
  if (categories.length === 0) return null;
  return (
    <div className="mb-3 flex flex-wrap gap-2">
      {categories.map((category) => (
        <Badge
          key={category}
          className="h-auto min-h-5 max-w-full py-0 whitespace-normal [overflow-wrap:anywhere] bg-gold text-primary-foreground case-labels tracking-widest"
        >
          {category}
        </Badge>
      ))}
    </div>
  );
}

/** The card's text block: categories, title, date, excerpt and the read-more label. */
function PostGridText({ post, locale, date, readMoreLabel }: { post: BlogIndexEntry; locale: Locale; date: string | null; readMoreLabel: string }) {
  return (
    <div className="flex flex-1 flex-col p-6">
      <PostGridCategories categories={post.categories} />
      <h2 className="font-display text-2xl [overflow-wrap:anywhere]">{L(post.title, locale)}</h2>
      {date ? (
        <p className="mt-1 text-xs tracking-widest text-gold case-labels">{date}</p>
      ) : null}
      <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
        {L(post.excerpt, locale)}
      </p>
      <span className="mt-4 text-xs tracking-widest text-gold case-labels">
        {readMoreLabel}
      </span>
    </div>
  );
}
