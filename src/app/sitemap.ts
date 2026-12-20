import type { MetadataRoute } from "next";
import { getAllCategories, getAllTags, getBlogIndex } from "@/lib/blog";
import { builtReaders, getBlogSettings, getContent, getLocales } from "@/lib/content";
import { env } from "@/lib/env";
import { pageLastModified } from "@/lib/page-dates";
import { readPageDatesFile } from "@/lib/page-dates-file";
import { resolvedPages, routablePages } from "@/lib/page-rules";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { blogSitemapEntries, sitemapEntries } from "@/lib/seo";

// Required for output: 'export' (plan 14 task 5) — this route has no
// dynamic input, so it's always statically renderable.
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  // The pages the site serves — the same `routablePages()` the navigation,
  // `seo-checklist`, the prune step and `audit-routes` use, so a page with no
  // HTML file is never listed and a section-built one with no fixed route
  // (a doctor's /services) is.
  //
  // Service pages (`/services/<slug>`, plan 33) are not `pages[]` entries and do not depend on a `services` page, so
  // they are appended here — the same `getServiceRoutes()` feeds `seo-checklist`, `audit-routes` and the redirect guard
  // (`[]` for a document without services); the prune step asks `servicePruneSlugs()` instead.
  const pages = sitemapEntries({
    baseUrl: env.serverUrl,
    pages: [...routablePages(resolvedPages(getContent()), SECTION_TYPE_SET), ...builtReaders.getServiceRoutes()],
    locales: getLocales(),
    // `<lastmod>` only from the ledger the editor keeps at publish (SEO-15), and only for a page it still vouches for.
    dates: pageLastModified(readPageDatesFile(process.cwd()), getContent()),
  });
  const blog = getBlogSettings();
  // Same "disabled advertises nothing" rule as a `pages[].enabled: false`
  // entry (never routable, so never listed above) — a disabled blog's
  // whole subtree is pruned from `out/` anyway (`prune-disabled-pages.mjs`),
  // so a sitemap entry for it would be advertising a 404.
  if (!blog.enabled) return pages;
  return [
    ...pages,
    ...blogSitemapEntries({
      baseUrl: env.serverUrl,
      // getBlogIndex() already excludes drafts (see its own docs) — the
      // same public-route contract every other blog entry point relies on.
      slugs: getBlogIndex().map((post) => post.slug),
      categories: getAllCategories(),
      tags: getAllTags(),
      locales: getLocales(),
    }),
  ];
}
