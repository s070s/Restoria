/**
 * The SEO checklist of plan 20 §3 task 10, one source for its two callers: `scripts/seo-checklist.mjs` (a static
 * export in `out/`, or a live site with `--base-url`) and the publishing control plane's post-deploy report (plan
 * 35, DESIGN §3 «Publish»: once the published commit is live, `publish/post-deploy-report.ts`).
 *
 * Per routable page × locale (`routablePages()` of `page-rules.ts` — the same list the sitemap, the navigation, the
 * prune step and `audit-routes` use — plus a doctor site's service pages, `readers.getServiceRoutes()`), the 9
 * checks:
 *  1. non-empty <title>
 *  2. non-empty <meta name="description">
 *  3. exactly one <h1>
 *  4. <link rel="canonical"> equals the page's own expected URL
 *  5. hreflang alternates present for each language the site is built in (`siteLocales()`: English only while
 *     `identity.englishEnabled` is on) and x-default
 *  6. the page's own URL appears somewhere in sitemap.xml (every locale has its own <loc>, plan 39 A9)
 *  7. at least one <script type="application/ld+json"> block that parses
 *  8. the page's <link rel="icon"> href resolves to a real file or response
 *  9. no Cloudflare Web Analytics script in the page as served (`consent`): the engine adds it only after the visitor
 *     accepts the cookie banner (`AnalyticsBeacon`), so one in the HTML was put there by Cloudflare's automatic setup
 *     at the edge and runs before consent. Only a live site can show this (plan 27 §3.5, todo p27-06): the editor's
 *     pre-publish checks run first, on the files, and stop a publish before anything is sent; this checklist runs
 *     after the build is live (`publish/post-deploy-report.ts`).
 * plus, on every page, `identity.noindex` matching whether the noindex robots meta tag is present; and one content
 * guard (plan 33): an indexable site must not still carry the reserved placeholder `contact.mobile`.
 *
 * And one WARNING, which fails nothing (plan 40 A23): a page of the document with no description of its own in a
 * language. Its `<meta name="description">` is then the home page's (or the engine's generic text), so the check
 * above (check 2) passes and the page still reads like every other one in a search result. `warnings` lists them; the
 * script prints them and exits 0 on them alone, and the post-deploy report adds a line for each.
 *
 * Nothing here reads a file or the network: the caller passes how a page, the sitemap and a favicon are loaded.
 */
import { ANALYTICS_BEACON_SRC } from "@/lib/consent";
import { L } from "@/lib/content-resolve";
import { isPlaceholderMobile } from "@/lib/messengers";
import { resolvedPages, routablePages } from "@/lib/page-rules";
import { createReaders } from "@/lib/readers";
import type { Content } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { siteLocales } from "@/lib/site-locales";
import type { Locale } from "@/lib/types";

export type SeoCheck =
  | "fetch"
  | "title"
  | "description"
  | "h1"
  | "canonical"
  | "hreflang"
  | "sitemap"
  | "json-ld"
  | "favicon"
  | "noindex-consistency"
  | "placeholder-mobile"
  | "consent"
  | "own-description";

export interface SeoFailure {
  /** `/el/services`, or `content/content.json` for the content guard. */
  readonly page: string;
  readonly check: SeoCheck;
  /** In English, for the script's output and the logs. */
  readonly detail: string;
}

interface SeoChecklistInput {
  readonly content: Content;
  /** The origin every canonical and sitemap URL must start with, without a trailing slash. */
  readonly baseUrl: string;
  /** A page's HTML, or `null` when it did not build or answer. */
  readonly loadPage: (pathname: string) => Promise<string | null>;
  /** `sitemap.xml`, or `""` when it is missing. */
  readonly loadSitemap: () => Promise<string>;
  /** Whether a favicon path (its query already removed) resolves. */
  readonly faviconResolves: (path: string) => Promise<boolean>;
}

export interface SeoChecklistResult {
  readonly failures: readonly SeoFailure[];
  /** What is worth a look and fails nothing: a page with no description of its own (`own-description`). */
  readonly warnings: readonly SeoFailure[];
  readonly pagesChecked: number;
}

/** The hreflang values every page must carry: the site's languages, then x-default. */
function requiredHreflangs(content: Content): string[] {
  return [...siteLocales(content.identity.englishEnabled), "x-default"];
}

/** Every page path the checklist visits, `/<locale><route>`, in order. */
export function seoChecklistPaths(content: Content): string[] {
  const readers = createReaders(content, { assertSample: false });
  // Not `ROUTE_PATH`'s keys: a doctor's /services has no entry there, and a slug the document has no HTML file
  // for must never be checked (the sitemap and the prune step follow the same list).
  const routes = [...routablePages(resolvedPages(content), SECTION_TYPE_SET), ...readers.getServiceRoutes()];
  return routes.flatMap(({ path }) => readers.getLocales().map((locale) => `/${locale}${path}`));
}

/**
 * The addresses (`/<locale><path>`) of the document's pages that have no `seo.description` of their own in that
 * language (blank or white space): the page shows the layout's description instead (the home page's, else the
 * engine's generic one, `[locale]/layout.tsx`). A doctor's service pages are left out: theirs comes from the
 * service's own text (`serviceMetaDescription`), and a service with none fails the description check already.
 */
export function pagesWithoutOwnDescription(content: Content): string[] {
  const locales = siteLocales(content.identity.englishEnabled);
  const pages = routablePages(resolvedPages(content), SECTION_TYPE_SET);
  // The stored text, not `getPage().seo`: that one holds the description written for a page that has none (plan 62).
  const ownDescription = (slug: string, locale: Locale) => L(content.pages.find((page) => page.slug === slug)?.seo?.description, locale)?.trim();
  return pages.flatMap(({ slug, path }) =>
    locales.filter((locale) => !ownDescription(slug, locale)).map((locale) => `/${locale}${path}`),
  );
}

/** The JSON-LD finding of a page, or `null` when one block parses. */
function jsonLdProblem(html: string): string | null {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  const valid = blocks.filter((block) => {
    try {
      JSON.parse(block[1]);
      return true;
    } catch {
      return false;
    }
  }).length;
  if (valid > 0) return null;
  return blocks.length === 0 ? 'no <script type="application/ld+json"> block found' : "found ld+json block(s) but none parsed as valid JSON";
}

/** The host of the analytics script, in a `src` attribute of a served page's `<script>` (any path, any quotes). */
const BEACON_HOST = new URL(ANALYTICS_BEACON_SRC).host;
const BEACON_SCRIPT = new RegExp(`<script[^>]*\\ssrc=["']?(?:https?:)?//${BEACON_HOST.replaceAll(".", "\\.")}/`, "i");

/** Whether the page as served already loads the analytics script, before the visitor could accept it (check 9). */
export function loadsBeaconBeforeConsent(html: string): boolean {
  return BEACON_SCRIPT.test(html);
}

/** The checks of one page that need no network (1–7, 9 and the noindex consistency). */
function pageFailures(
  html: string,
  pathname: string,
  expectedUrl: string,
  sitemapXml: string,
  noindex: boolean,
  hreflangs: readonly string[],
): SeoFailure[] {
  const failures: SeoFailure[] = [];
  const fail = (check: SeoCheck, detail: string) => failures.push({ page: pathname, check, detail });

  if (!html.match(/<title>([^<]*)<\/title>/)?.[1]?.trim()) fail("title", "missing or empty <title>");
  if (!html.match(/<meta name="description" content="([^"]*)"/)?.[1]?.trim()) fail("description", "missing or empty meta description");
  const h1Count = (html.match(/<h1[ >]/g) ?? []).length;
  if (h1Count !== 1) fail("h1", `found ${h1Count} <h1> elements, expected exactly 1`);

  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (!canonical) fail("canonical", 'missing <link rel="canonical">');
  else if (canonical !== expectedUrl) fail("canonical", `canonical is "${canonical}", expected "${expectedUrl}"`);

  for (const hreflang of hreflangs) {
    if (!new RegExp(`<link rel="alternate" hrefLang="${hreflang}" href="[^"]+"`).test(html)) fail("hreflang", `missing hreflang="${hreflang}"`);
  }
  if (!sitemapXml.includes(expectedUrl)) fail("sitemap", `"${expectedUrl}" not found in sitemap.xml`);
  const jsonLd = jsonLdProblem(html);
  if (jsonLd) fail("json-ld", jsonLd);
  if (loadsBeaconBeforeConsent(html)) {
    fail("consent", `the served HTML already loads ${BEACON_HOST} before consent: turn off Web Analytics' automatic setup for this site`);
  }

  const hasNoindexMeta = /<meta name="robots" content="[^"]*noindex[^"]*"/.test(html);
  if (hasNoindexMeta !== noindex) {
    fail("noindex-consistency", `identity.noindex is ${noindex} but this page ${hasNoindexMeta ? "carries" : "lacks"} a noindex robots meta tag`);
  }
  return failures;
}

/** Run the checklist (see the module comment). */
export async function runSeoChecklist(input: SeoChecklistInput): Promise<SeoChecklistResult> {
  const { content, baseUrl } = input;
  const noindex = Boolean(content.identity.noindex);
  const failures: SeoFailure[] = [];
  const hreflangs = requiredHreflangs(content);
  // The WhatsApp/Viber demo number is in a range no real subscriber can own, so it is safe on a noindex demo,
  // but an INDEXABLE site must carry the doctor's real number.
  if (!noindex && isPlaceholderMobile(content.contact?.mobile)) {
    failures.push({
      page: "content/content.json",
      check: "placeholder-mobile",
      detail: "contact.mobile is the reserved placeholder number but identity.noindex is false: set the real number (or null) before indexing",
    });
  }

  const warnings: SeoFailure[] = pagesWithoutOwnDescription(content).map((page) => ({
    page,
    check: "own-description",
    detail: "no description of its own in this language, so a search result shows the home page's (or a generic) text",
  }));

  const sitemapXml = await input.loadSitemap();
  let pagesChecked = 0;
  for (const pathname of seoChecklistPaths(content)) {
    const html = await input.loadPage(pathname);
    if (html === null) {
      failures.push({ page: pathname, check: "fetch", detail: "page did not build or respond" });
      continue;
    }
    pagesChecked++;
    failures.push(...pageFailures(html, pathname, `${baseUrl}${pathname}`, sitemapXml, noindex, hreflangs));
    const favicon = html.match(/<link rel="icon" href="([^"]+)"/)?.[1];
    if (!favicon) failures.push({ page: pathname, check: "favicon", detail: 'missing <link rel="icon">' });
    // Next's cache-busting query string is not part of the file.
    else if (!(await input.faviconResolves(favicon.split("?")[0]))) {
      failures.push({ page: pathname, check: "favicon", detail: `favicon href "${favicon}" does not resolve` });
    }
  }
  return { failures, warnings, pagesChecked };
}
