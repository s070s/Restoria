import type { Metadata, MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import type { RoutablePage } from "@/lib/page-rules";
import { BLOG_BASE_PATH } from "@/lib/blog-path";
import { TITLE_SEPARATOR } from "@/lib/seo-lengths";
import type { Locale } from "@/lib/types";

/**
 * Route path of every fixed route — a page slug with a route file of its own
 * — relative to a locale prefix (e.g. "about" -> "/el/about"). Single source of
 * truth behind `routePath()`, so the sitemap and every page's
 * canonical/hreflang metadata can't drift apart (plan 20). A route table, not
 * a site's page list: which pages exist is `pages[]`'s call, through
 * `routablePages()` in `src/lib/page-rules.ts`, and a slug with no entry here
 * is served at `/<slug>`.
 */
export const ROUTE_PATH = {
  home: "",
  about: "/about",
  gallery: "/gallery",
  contact: "/contact",
  privacy: "/privacy",
  terms: "/terms",
  cookies: "/cookies",
} as const;

type RouteSlug = keyof typeof ROUTE_PATH;

/**
 * Whether `slug` names one of `ROUTE_PATH`'s fixed routes. An own-key test on
 * purpose: a page's `slug` is a free string in content.json, and
 * `"constructor" in ROUTE_PATH` is true through the prototype chain.
 */
export function isRouteSlug(slug: string): slug is RouteSlug {
  return Object.prototype.hasOwnProperty.call(ROUTE_PATH, slug);
}

/**
 * The locale-relative path of any page slug (engine-doctor-parity spec §1.6):
 * a fixed route keeps its `ROUTE_PATH` entry (`home` is the locale root, ""),
 * every other slug — a doctor's `services`, a page a client added — is
 * `/<slug>`, which `src/app/[locale]/[slug]/page.tsx` serves. The one place
 * that decides it, so a page's canonical, the sitemap and the route list
 * (`routablePages()` in `src/lib/page-rules.ts`) agree by construction.
 */
export function routePath(slug: string): string {
  return isRouteSlug(slug) ? ROUTE_PATH[slug] : `/${slug}`;
}

/** Every locale the site may be built in; a site's own set is `siteLocales()` (`src/lib/site-locales.ts`). */
const ALL_LOCALES = routing.locales as readonly Locale[];

/** The relative href of each of `locales` for a path, plus `x-default` — the one place that
 * decides the default locale is both the sitemap's primary locale and the x-default
 * target, shared by `pathAlternates` (relative, for a page's own metadata)
 * and the sitemap builders below (absolute, for the sitemap). */
function localizedHrefs(path: string, locales: readonly Locale[]): Record<string, string> {
  const href = (loc: Locale) => `/${loc}${path}`;
  const hrefs: Record<string, string> = {};
  for (const locale of locales) hrefs[locale] = href(locale);
  hrefs["x-default"] = href(routing.defaultLocale as Locale);
  return hrefs;
}

/**
 * Self-referencing canonical + full hreflang set (each locale the site is built in, and x-default) for an
 * arbitrary path, resolved against the current locale — the same shape
 * `pageAlternates` below produces, but for a route outside `ROUTE_PATH`'s
 * closed set (plan 24: `/blog` and its `[slug]`/category/tag children,
 * none of which are `pages[]` entries and so have no `RouteSlug`).
 *
 * og:url is NOT set here — see `pageAlternates`' own note; the same
 * layout-level `openGraph.url: "./"` covers every route, this one included.
 */
export function pathAlternates(locale: Locale, path: string, locales: readonly Locale[] = ALL_LOCALES): Metadata["alternates"] {
  const hrefs = localizedHrefs(path, locales);
  return { canonical: hrefs[locale], languages: hrefs };
}

/**
 * Self-referencing canonical + full hreflang set (the site's locales and x-default) for a
 * page, resolved against the current locale. Every page's `generateMetadata`
 * should call this — previously `alternates` was set only once, in the
 * locale layout, so every page canonicalized to "/" (the noindex root
 * redirect) regardless of which page it actually was (plan 20 fix).
 *
 * Takes any page slug, not just a fixed route: a section-built page with no
 * fixed route (`services`) gets `/<slug>` from `routePath()`.
 *
 * og:url is NOT set here — it comes from the locale layout's `openGraph.url:
 * "./"`, which resolves to the same absolute URL as this canonical. Never add
 * `openGraph` to a page's `generateMetadata` without spreading the layout's
 * block: metadata merges shallowly and that page would lose og:url,
 * og:site_name, og:type and og:image.
 */
export function pageAlternates(locale: Locale, slug: string, locales: readonly Locale[] = ALL_LOCALES): Metadata["alternates"] {
  return pathAlternates(locale, routePath(slug), locales);
}

/**
 * The `<title>` template of every page but the home: `<topic> | <name>`. The name is the SHORT brand
 * name (`identity.name`), not `seoSiteName`: with the long site name the topic had ~10 characters to
 * itself before a search result cuts the title (~60). `og:site_name` keeps the long form.
 */
export const titleTemplate = (suffix: string): string => `%s${TITLE_SEPARATOR}${suffix}`;

/**
 * The `<title>` topic of a section-built page that has no `seo.title`: its menu label, else its slug as
 * words ("our-team" -> "Our team"). The layout's own default is the HOME's title, and a page that
 * inherited it would be indistinguishable from the home in a list of search results.
 */
export function fallbackPageTitle(slug: string, navLabel?: string | null): string {
  const label = navLabel?.trim();
  if (label) return label;
  const words = slug.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * What the search texts of a page are written from when the page has none of its own (plan 62): the practice's name,
 * its speciality and its city, all in the language of the page. A new site is published with these; a site with its
 * own texts is never touched, because they are used only where a page's own title or description is empty.
 */
export interface SeoFacts {
  /** The practice's name (`identity.name`). */
  brand: string;
  /** The doctor's speciality; `""` when the site has none. */
  specialty: string;
  /** The practice's city; `""` when the address has none. */
  city: string;
}

/** The sentence that ends a written description, per language. */
const DEFAULT_DESCRIPTION_CLOSING: Record<Locale, string> = {
  el: "Επικοινωνήστε μαζί μας για ραντεβού.",
  en: "Get in touch to book an appointment.",
};

/** «Δρ. Ιωάννου», «Δρ. Ιωάννου – Καρδιολόγος», «Δρ. Ιωάννου – Καρδιολόγος, Αθήνα»: the name with what is known. */
function brandWithPlace(facts: SeoFacts): string {
  const place = [facts.specialty, facts.city].filter(Boolean).join(", ");
  return place ? `${facts.brand} – ${place}` : facts.brand;
}

/** The home page's title when it has none of its own; `null` when the site has no name to write it from. */
export function defaultHomeSeoTitle(facts: SeoFacts): string | null {
  return facts.brand ? brandWithPlace(facts) : null;
}

/**
 * A page's description when it has none of its own; `null` when the site has no name to write it from. `topic` is
 * the page's menu name for every page but the home («Επικοινωνία»), so two pages never share one description.
 */
export function defaultSeoDescription(facts: SeoFacts, locale: Locale, topic: string | null): string | null {
  if (!facts.brand) return null;
  const opening = topic ? `${topic} – ${brandWithPlace(facts)}.` : `${brandWithPlace(facts)}.`;
  return `${opening} ${DEFAULT_DESCRIPTION_CLOSING[locale]}`;
}

/** `og:locale` values of the two site locales. */
const OG_LOCALE: Record<Locale, string> = { el: "el_GR", en: "en_US" };

/**
 * `og:locale` plus `og:locale:alternate` (every other locale the site is built in) for a page in
 * `locale`; spread into `openGraph`. A Greek-only site has no alternate.
 */
export function ogLocales(locale: Locale, locales: readonly Locale[] = ALL_LOCALES): { locale: string; alternateLocale: string[] } {
  const others = locales.filter((other) => other !== locale);
  return { locale: OG_LOCALE[locale], alternateLocale: others.map((other) => OG_LOCALE[other]) };
}

/**
 * The share image of a page: a site-relative URL plus whatever is known about the file. Dimensions
 * come from the media pipeline (`mediaDimensions()`), which only knows `content/media/` files, so a
 * file outside it has none; the type comes from the extension.
 */
export interface ShareImage {
  url: string;
  width: number | null;
  height: number | null;
  type: string | null;
}

/**
 * The `openGraph.images` entry (and, derived from it by Next, the twitter card's image) for a
 * share image. `width`/`height` are only emitted as a pair and only when known: a guessed size is
 * worse than none. `alt` describes the picture: `<name> — <brand line>`.
 */
export function ogImageDescriptor(image: ShareImage, alt: string) {
  return {
    url: image.url,
    ...(image.width && image.height ? { width: image.width, height: image.height } : {}),
    ...(image.type ? { type: image.type } : {}),
    ...(alt ? { alt } : {}),
  };
}

/** The `openGraph.images` key, spread into `openGraph`: nothing at all when the site has no share image. */
function ogImages(image: ShareImage | null, alt: string): { images?: ReturnType<typeof ogImageDescriptor>[] } {
  return image ? { images: [ogImageDescriptor(image, alt)] } : {};
}

type OpenGraph = NonNullable<Metadata["openGraph"]>;

interface ArticleOpenGraphInput {
  /** `article:published_time`; `null` = the post has no publish date, so none is written. */
  publishedTime: string | null;
  /** `article:modified_time`. */
  modifiedTime: string;
  /** The post's raster cover; `null` = the site's card stays. */
  image: ShareImage | null;
  imageAlt: string;
}

/**
 * The `openGraph` of a blog post: the layout's block (`site`: `url`, `siteName`, both locales, the site card) as
 * an article, with its dates, and its cover as `og:image` when it has a raster one. A page-level `openGraph`
 * replaces the layout's whole object, so the post spreads it rather than starting empty.
 */
export function articleOpenGraph(site: Metadata["openGraph"], input: ArticleOpenGraphInput): Extract<OpenGraph, { type: "article" }> {
  return {
    ...site,
    type: "article",
    ...(input.publishedTime ? { publishedTime: input.publishedTime } : {}),
    modifiedTime: input.modifiedTime,
    ...(input.image ? { images: [ogImageDescriptor(input.image, input.imageAlt)] } : {}),
  };
}

/**
 * The robots rule of a site whose `identity.noindex` is on: "noindex, nofollow", the same words the build writes into
 * `_headers`' X-Robots-Tag (`scripts/emit-headers.mjs`). Every page, the "/" redirect and the 404 use it, so the meta
 * tags and the header never disagree (live test 2026-10-07: "/" said "noindex, follow").
 */
export function noindexRobots(): { index: false; follow: false } {
  return { index: false, follow: false };
}

interface LocaleMetadataInput {
  serverUrl: string;
  locale: Locale;
  /** The name after the `|` of every page's `<title>`. */
  titleSuffix: string;
  /** `og:site_name`. */
  siteName: string;
  /** The title and description a page without its own falls back to. */
  title: string;
  description: string;
  /** `null` = the site has no share image: no og:image is published. */
  image: ShareImage | null;
  imageAlt: string;
  /** `identity.noindex`. */
  noindex: boolean;
  /** The languages the site is built in (`siteLocales()`); omitted = every locale. */
  locales?: readonly Locale[];
}

/**
 * The metadata of the locale layout (`src/app/[locale]/layout.tsx`), which every page under
 * `/<locale>` inherits: the title template, the share image, og:locale and its alternate, and the
 * site-wide noindex switch. A pure function of its input so a test can pin it.
 */
export function localeMetadata(input: LocaleMetadataInput): Metadata {
  const { locale } = input;
  return {
    metadataBase: new URL(input.serverUrl),
    title: {
      default: input.title,
      template: titleTemplate(input.titleSuffix),
    },
    description: input.description,
    // Per-page generateMetadata calls override this with their own route
    // (plan 20) — this is just the layout-level fallback for "/".
    alternates: pageAlternates(locale, "home", input.locales),
    openGraph: {
      // og:url is NOT derived from metadataBase + the route in this Next
      // version. resolve-opengraph.js excludes `url` from its generic field
      // copy and then does `resolved.url = openGraph.url ? resolve(...) : null`,
      // so leaving it unset emits no tag at all — which is why og:image came
      // out absolute while og:url was missing entirely.
      //
      // "./" is what makes one line enough. A "./"-prefixed metadata url is
      // resolved against the page's *concrete* pathname
      // (`path.posix.resolve(pathname, "./")`) and then composed with
      // metadataBase — the same resolver the canonical goes through — and this
      // layout's openGraph is re-resolved on every page render. So each of the
      // 26 pages gets its own og:url, byte-identical to its own canonical, and
      // any page added later gets one for free.
      //
      // One exception: a page disabled via `pages[].enabled` calls notFound(),
      // which discards that page own generateMetadata — its canonical falls back
      // to this layout home value while og:url still resolves to the real
      // pathname, so the two disagree there. Contained while that page is a
      // 404; resolve it with the nav-filtering / real-404 work.
      //
      // Do NOT set `openGraph` in a page's generateMetadata: metadata merges
      // shallowly, so a page-level openGraph REPLACES this whole object and
      // would silently drop og:url, og:site_name, og:type and og:image from
      // that page. A page that needs its own block (a blog post's article card)
      // spreads this one through `articleOpenGraph`.
      url: "./",
      siteName: input.siteName,
      type: "website",
      // og:locale plus og:locale:alternate (the other locales the site is built in).
      ...ogLocales(locale, input.locales),
      // This block is home's og:image too (see the "./" comment above on why this
      // whole openGraph object doubles as home's) — so the chain reads home's own
      // seo.ogImage first (`resolveShareImage()`, src/lib/share-image.ts).
      ...ogImages(input.image, input.imageAlt),
    },
    // Site-wide noindex switch (plan 20) — defaults false, so a site that leaves
    // it unset stays indexable. Every page inherits this unless it sets its
    // own `robots` (only the "/" redirect page does).
    ...(input.noindex ? { robots: noindexRobots() } : {}),
  };
}

interface RootMetadataInput {
  serverUrl: string;
  /** The default locale: the language "/" redirects to, and the card it shares. */
  locale: Locale;
  siteName: string;
  /** The default locale home's title and description. */
  title: string;
  description?: string;
  /** `null` = the site has no share image: no og:image is published. */
  image: ShareImage | null;
  imageAlt: string;
  /** The languages the site is built in (`siteLocales()`); omitted = every locale. */
  locales?: readonly Locale[];
  /** `identity.noindex`; omitted = false. */
  noindex?: boolean;
}

/**
 * The metadata of the bare domain (`src/app/(root-redirect)/page.tsx`), the static meta-refresh page that sends "/"
 * to `/<default locale>`. Without it a link to the domain itself previewed as an empty card (no
 * title, no description, no image). It carries the default locale home's texts and share image;
 * og:url is the page it redirects to. No canonical (the root is not a page of its own), and
 * `noindex, follow`: the root never belongs in the index, but a crawler still follows the refresh to
 * the real page. While the whole site is noindex it says "noindex, nofollow" like every other page
 * (`noindexRobots`). Next derives the twitter card from `openGraph`.
 */
export function rootMetadata(input: RootMetadataInput): Metadata {
  const { locale, title, description } = input;
  return {
    metadataBase: new URL(input.serverUrl),
    title,
    ...(description ? { description } : {}),
    openGraph: {
      title,
      ...(description ? { description } : {}),
      url: `/${locale}`,
      siteName: input.siteName,
      type: "website",
      ...ogLocales(locale, input.locales),
      ...ogImages(input.image, input.imageAlt),
    },
    robots: input.noindex ? noindexRobots() : { index: false, follow: true },
  };
}

/**
 * Groups `identity.robotsExtra` lines (already validated to start with
 * `Disallow:`, `Allow:`, or `Crawl-delay:`) by directive into the shape
 * Next's `RobotsRuleBase.other` wants — an array per key emits one line per
 * entry, in the order given, preserving a duplicate `Disallow:` instead of
 * the single object key silently overwriting a prior value.
 */
function groupRobotsExtra(lines: string[]): Record<string, string[]> | undefined {
  if (lines.length === 0) return undefined;
  const grouped: Record<string, string[]> = {};
  for (const line of lines) {
    const separator = line.indexOf(":");
    const key = line.slice(0, separator);
    const value = line.slice(separator + 1).trim();
    (grouped[key] ??= []).push(value);
  }
  return grouped;
}

/**
 * robots.txt policy.
 *
 * `Allow: /` is emitted in BOTH states, and that is deliberate — do not
 * "fix" it to `Disallow: /` when the site is noindexed. robots.txt governs
 * CRAWLING; noindex governs INDEXING. This site asserts noindex twice — the
 * `<meta name="robots">` tag from the locale layout and the `X-Robots-Tag`
 * header the build adds to `out/_headers` from the same flag
 * (`scripts/emit-headers.mjs`) — and a crawler can only obey either
 * signal if it is allowed to fetch the page and read it. `Disallow: /` would
 * hide both, leaving URLs search engines can still list from inbound links
 * and can no longer be told to drop, and it would make launch far slower.
 *
 * What DOES flip is the `Sitemap:` line. A sitemap is a "please index these"
 * declaration and robots.txt is how search engines auto-discover it, so
 * advertising one while every page says noindex contradicts this project's
 * own rule — "never submit a `noindex` site" (docs/developer/RUNBOOK/ §1). Flipping
 * `identity.noindex` to false at launch restores the line automatically.
 *
 * `robotsExtra` (plan 20 task 12) appends narrow, editor-facing directives
 * after the mandatory `Allow: /` — never replacing it, and an empty/unset
 * array is byte-identical to this function's output before this parameter
 * existed. It cannot land after `Sitemap:` as such: Next's robots.txt
 * serializer (`resolve-route-data.js`, confirmed by reading it directly per
 * this repo's AGENTS.md — the type differs from older Next, e.g. the
 * `other` passthrough this relies on) always renders the whole `rules` block
 * — User-Agent, Allow, Disallow, Crawl-delay, then `other` — before the
 * file-level `Sitemap:` line, for every rule, with no override point. So the
 * real order is `Allow: /`, then `robotsExtra`'s lines, then `Sitemap:` —
 * still strictly after the mandatory allow, and `Sitemap:` still always
 * comes last, but not literally after `Sitemap:` as an earlier note assumed.
 */
export function robotsPolicy({
  baseUrl,
  noindex,
  robotsExtra = [],
}: {
  baseUrl: string;
  noindex: boolean;
  robotsExtra?: string[];
}): MetadataRoute.Robots {
  const other = groupRobotsExtra(robotsExtra);
  const rules = { userAgent: "*", allow: "/", ...(other ? { other } : {}) };
  return noindex ? { rules } : { rules, sitemap: `${baseUrl}/sitemap.xml` };
}

/** `ROUTE_PATH`'s keys in declaration order — the order the sitemap lists the fixed routes in. */
const ROUTE_ORDER: readonly string[] = Object.keys(ROUTE_PATH);

/** A slug's place in that order; a slug with no fixed route sorts after all of them. */
function routeRank(slug: string): number {
  const index = ROUTE_ORDER.indexOf(slug);
  return index === -1 ? ROUTE_ORDER.length : index;
}

/**
 * Sitemap entries for the pages a site serves — `routablePages()` of
 * `src/lib/page-rules.ts`, the same list the navigation, `seo-checklist`, the
 * prune step and `audit-routes` use (engine-doctor-parity spec §1.6). Listing
 * exactly the routable pages keeps the sitemap's old invariant from both
 * sides: a disabled page, or a legal page with no section, is never advertised
 * (its route is a 404), and a page with no route file never is either — while
 * a section-built page with no fixed route (a doctor's `/services`) is listed
 * at `/<slug>`, which iterating `ROUTE_PATH`'s own keys never could.
 *
 * Order: `ROUTE_PATH`'s order for the fixed routes, then any other page in the
 * order it was given, whatever order `pages[]` holds them in. The emitted
 * order stays stable that way, whatever order the document lists its pages in.
 */
export function sitemapEntries({
  baseUrl,
  pages,
  locales = ALL_LOCALES,
  dates = {},
}: {
  baseUrl: string;
  pages: readonly RoutablePage[];
  /** The languages the site is built in (`siteLocales()`). */
  locales?: readonly Locale[];
  /** The day each page last changed, by page slug (`pageLastModified`, page-dates.ts): printed as its `<lastmod>`. A
   *  page with no entry prints none — there is no date to give, and the build clock is not one. */
  dates?: Readonly<Record<string, string>>;
}): MetadataRoute.Sitemap {
  return [...pages]
    .sort((a, b) => routeRank(a.slug) - routeRank(b.slug))
    .flatMap(({ slug, path: route }) => locales.map((locale) => ({ slug, route, locale })))
    .map(({ slug, route, locale }): MetadataRoute.Sitemap[number] => ({
      // One <url> per locale, each with the full set of alternates (plan 39 A9): a crawler that reads only
      // the <loc> lines finds every language. Every locale is explicitly prefixed (plan 14 task 5 — no
      // middleware to rewrite "/" → "/el" in a static export).
      url: `${baseUrl}/${locale}${route}`,
      // `lastModified` only from the ledger of real changes (`dates`, page-dates.ts), never the build clock. It
      // was `new Date()`, which in a static export is the build clock — so every page claimed to have changed on
      // every build, whether or not a word of it had. A <lastmod> that is wrong for every URL is worse than none:
      // it is the field crawlers use to decide what to re-fetch. The ledger's dates move only when a page's own
      // content does, so out/sitemap.xml still differs between builds only where a page really changed.
      ...(dates[slug] ? { lastModified: dates[slug] } : {}),
      changeFrequency: "monthly",
      priority: slug === "home" ? 1 : 0.7,
      // x-default is the default locale (plan 20 — matches pageAlternates' convention).
      alternates: { languages: absoluteHrefs(baseUrl, localizedHrefs(route, locales)) },
    }));
}

/** `hrefs` (`localizedHrefs`) with the site's address in front of each. */
function absoluteHrefs(baseUrl: string, hrefs: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(hrefs).map(([language, href]) => [language, `${baseUrl}${href}`]));
}

/** A sitemap address as Next writes it: `<loc>` and `href` are printed as given, so a category or tag with a space, a
 *  non-ASCII letter or an `&` is percent-encoded like the page's canonical link, and `&` / `'` are XML-escaped. */
function sitemapHref(url: string): string {
  return encodeURI(url).replace(/&/g, "&amp;").replace(/'/g, "&apos;");
}

/**
 * Sitemap entries for the `/blog` index (first) and the dynamic `/blog` routes (plan 24 §2 Task 10) — a
 * second, additive enumeration alongside `sitemapEntries` above, not a
 * widening of `ROUTE_PATH`/`RouteSlug`: blog posts/categories/tags don't
 * have fixed route keys the way `pages[]` slugs do. Reuses the same
 * `localizedHrefs` a page's own `pathAlternates()` call resolves against,
 * just prefixed with `baseUrl` and shaped for `MetadataRoute.Sitemap`
 * instead of `Metadata["alternates"]`.
 *
 * Callers are expected to already have filtered to what should be public —
 * `slugs` to published posts, `categories` to the declared taxonomy,
 * `tags` to the derived per-published-post union — the same way
 * `sitemapEntries` takes an already-filtered page set (`routablePages()`).
 * This function itself has no opinion on `blog.enabled`; the caller (`sitemap.
 * ts`) skips calling it at all when the blog is off, the same way a
 * disabled page never reaches `sitemapEntries`.
 */
export function blogSitemapEntries({
  baseUrl,
  slugs,
  categories,
  tags,
  locales = ALL_LOCALES,
}: {
  baseUrl: string;
  slugs: string[];
  categories: string[];
  tags: string[];
  /** The languages the site is built in (`siteLocales()`). */
  locales?: readonly Locale[];
}): MetadataRoute.Sitemap {
  // One <url> per locale, each with the full alternates (like `sitemapEntries`).
  const entries = (path: string, priority: number): MetadataRoute.Sitemap =>
    locales.map((locale) => ({
      url: sitemapHref(`${baseUrl}/${locale}${path}`),
      changeFrequency: "monthly",
      priority,
      alternates: {
        languages: Object.fromEntries(
          Object.entries(absoluteHrefs(baseUrl, localizedHrefs(path, locales))).map(([language, href]) => [language, sitemapHref(href)]),
        ),
      },
    }));
  return [
    ...entries(BLOG_BASE_PATH, 0.7),
    ...slugs.flatMap((slug) => entries(`${BLOG_BASE_PATH}/${slug}`, 0.6)),
    ...categories.flatMap((category) => entries(`${BLOG_BASE_PATH}/category/${category}`, 0.5)),
    ...tags.flatMap((tag) => entries(`${BLOG_BASE_PATH}/tag/${tag}`, 0.4)),
  ];
}
