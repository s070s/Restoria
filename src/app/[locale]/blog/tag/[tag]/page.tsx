import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getAllTags, getPostsByTag } from "@/lib/blog";
import { BLOG_PLACEHOLDERS } from "@/lib/blog-path";
import { getBlogSettings } from "@/lib/content";
import { routeParam } from "@/lib/route-param";
import { renderTaxonomyArchive, taxonomyArchiveMetadata } from "../../taxonomy-archive";

/**
 * Same `output: "export"` constraint as the `[slug]`/`[category]` routes'
 * own placeholders (see their docs) — the default fixture has zero
 * published posts and so zero tags.
 */
const PLACEHOLDER_TAG = BLOG_PLACEHOLDERS.tag;

/**
 * Unlike categories there is no declared tag list — `getAllTags()` is
 * already the union of every PUBLISHED post's `tags[]` (built on
 * `getBlogIndex()`, which excludes drafts), so a tag used only by a draft
 * never appears here and gets no archive page (plan 24 §2 Task 6).
 */
export function generateStaticParams() {
  const tags = getAllTags();
  if (tags.length === 0) return [{ tag: PLACEHOLDER_TAG }];
  return tags.map((tag) => ({ tag }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/blog/tag/[tag]">): Promise<Metadata> {
  const { locale, tag: rawTag } = await params;
  const tag = routeParam(rawTag);
  if (!getAllTags().includes(tag)) return {};
  return taxonomyArchiveMetadata("tag", tag, locale);
}

export default async function BlogTagPage({
  params,
}: PageProps<"/[locale]/blog/tag/[tag]">) {
  const { locale, tag: rawTag } = await params;
  const tag = routeParam(rawTag);
  setRequestLocale(locale);
  if (!getBlogSettings().enabled) notFound();
  // Guards the placeholder param and any direct-URL guess the same way —
  // only a tag at least one published post actually carries is real here.
  if (!getAllTags().includes(tag)) notFound();

  return renderTaxonomyArchive("tag", tag, locale, getPostsByTag(tag));
}
