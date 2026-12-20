import type { RoutablePage } from "@/lib/page-rules";

/**
 * The pure half of `scripts/audit-routes.mjs` (engine-doctor-parity spec
 * §4.3): given the pages a site should serve (`routablePages()`) and the HTML
 * files a build left under `out/`, which are missing and which should not be
 * there. The script owns the file-system walk; this owns the comparison, so it
 * is unit-tested without a build.
 *
 * Why the comparison is worth a gate of its own: `audit-headings` cannot see a
 * leftover soft 404 (the not-found UI has one `<h1>` and passes), and the
 * prune step only removes what it knows to remove. A page that is built but not
 * routable is served with HTTP 200 and indexed; a routable page that is not
 * built is a link into the 404.
 */

/**
 * Static route segments under `[locale]/` that are not `pages[]` entries. A
 * section-built `pages[]` slug with one of these names would be listed by
 * `dynamicRouteSlugs()` and emit the same `<locale>/<segment>.html` the static
 * route does, so it is reported instead of built.
 */
export const RESERVED_STATIC_SEGMENTS: readonly string[] = ["blog"];

/** `out/`-relative path (posix) of a routable page's HTML in `locale`: `el.html` for home, `el/menu.html` otherwise. */
export function pageHtmlFile(locale: string, page: Pick<RoutablePage, "path">): string {
  return `${locale}${page.path}.html`;
}

/** Whether `file` (an `out/`-relative posix path) belongs to `locale`'s pages: `el.html`, or anything under `el/`. */
function inLocale(file: string, locale: string): boolean {
  return file === `${locale}.html` || file.startsWith(`${locale}/`);
}

/** Whether `file` is in a locale's blog subtree: `el/blog.html` or anything under `el/blog/`. */
function inBlogSubtree(file: string, locale: string): boolean {
  return file === `${locale}/blog.html` || file.startsWith(`${locale}/blog/`);
}

interface RouteAudit {
  /** Routable pages with no HTML file — the site links or lists a page the build never wrote. */
  missing: string[];
  /** HTML files under a locale that no routable page accounts for — soft 404s, or a route that should have been pruned. */
  unexpected: string[];
  /** `pages[]` slugs that shadow a static route (`RESERVED_STATIC_SEGMENTS`). */
  collisions: string[];
}

/**
 * Compare a build with the routable pages.
 *
 * @param routable    `routablePages()` of the document.
 * @param builtFiles  every `.html` file under `out/`, as `out/`-relative posix paths.
 * @param locales     `routing.locales`: the locales whose files are looked at.
 * @param expectedLocales the languages the site is built in (`siteLocales()`); default: all of `locales`. A file of a
 *                    locale outside it is unexpected.
 * @param blogEnabled `content.blog.enabled` — the blog's own routes (index, posts, categories, tags) are
 *                    enumerated by the sitemap, not by `pages[]`, so an enabled blog's subtree is not compared;
 *                    a disabled blog has none, and any file it left is unexpected.
 *
 * Only the files of a locale are compared (`el.html` and `el/**`): the root
 * redirect, `404.html`, `_not-found.html` and `/admin` are not pages of the site.
 */
export function auditRoutes({
  routable,
  builtFiles,
  locales,
  expectedLocales = locales,
  blogEnabled,
}: {
  routable: readonly RoutablePage[];
  builtFiles: readonly string[];
  locales: readonly string[];
  expectedLocales?: readonly string[];
  blogEnabled: boolean;
}): RouteAudit {
  const expected = new Set(expectedLocales.flatMap((locale) => routable.map((page) => pageHtmlFile(locale, page))));
  const built = new Set(
    builtFiles.filter((file) =>
      locales.some((locale) => inLocale(file, locale) && !(blogEnabled && inBlogSubtree(file, locale))),
    ),
  );
  return {
    missing: [...expected].filter((file) => !built.has(file)).sort(),
    unexpected: [...built].filter((file) => !expected.has(file)).sort(),
    collisions: routable
      .filter((page) => page.sectionBuilt && RESERVED_STATIC_SEGMENTS.includes(page.slug))
      .map((page) => page.slug),
  };
}
