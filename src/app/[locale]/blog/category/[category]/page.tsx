import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getAllCategories, getPostsByCategory } from "@/lib/blog";
import { BLOG_PLACEHOLDERS } from "@/lib/blog-path";
import { getBlogSettings } from "@/lib/content";
import { routeParam } from "@/lib/route-param";
import { renderTaxonomyArchive, taxonomyArchiveMetadata } from "../../taxonomy-archive";

/**
 * Same `output: "export"` constraint as the `[slug]` route's own
 * `PLACEHOLDER_SLUG` (see its docs) — the default fixture's
 * `blog.categories: []` would otherwise hard-error the build.
 */
const PLACEHOLDER_CATEGORY = BLOG_PLACEHOLDERS.category;

/** The DECLARED taxonomy (`blog.categories[]`) only — never whatever
 * strings happen to appear on posts (plan 24 §2 Task 5). */
export function generateStaticParams() {
  const categories = getAllCategories();
  if (categories.length === 0) return [{ category: PLACEHOLDER_CATEGORY }];
  return categories.map((category) => ({ category }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/blog/category/[category]">): Promise<Metadata> {
  const { locale, category: rawCategory } = await params;
  const category = routeParam(rawCategory);
  if (!getAllCategories().includes(category)) return {};
  return taxonomyArchiveMetadata("category", category, locale);
}

export default async function BlogCategoryPage({
  params,
}: PageProps<"/[locale]/blog/category/[category]">) {
  const { locale, category: rawCategory } = await params;
  const category = routeParam(rawCategory);
  setRequestLocale(locale);
  if (!getBlogSettings().enabled) notFound();
  // A post's categories[] can reference a category never added to (or since
  // removed from) blog.categories[] — an editor typo/stale reference. That
  // post still gets its own page (the [slug] route) regardless; this route
  // only ever serves the declared taxonomy, so an undeclared category 404s
  // here rather than getting a page synthesized for it.
  if (!getAllCategories().includes(category)) notFound();

  return renderTaxonomyArchive("category", category, locale, getPostsByCategory(category));
}
