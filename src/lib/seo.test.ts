import assert from "node:assert/strict";
import { test } from "node:test";
import contentJson from "../../content/content.json";
import {
  hasFixedRoute,
  LEGAL_SLUGS,
  resolvedPages,
  routablePages,
  type RoutablePage,
} from "@/lib/page-rules";
import { parseContent } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { blogSitemapEntries, ogLocales, pageAlternates, ROUTE_PATH, robotsPolicy, routePath, sitemapEntries } from "@/lib/seo";

const BASE = "https://example.test";

/** A routable page as `routablePages()` hands one over. */
const routable = (slug: string, sectionBuilt = false): RoutablePage => ({ slug, path: routePath(slug), sectionBuilt });
/** Every fixed route, in `ROUTE_PATH`'s order — what a document with each of those pages enabled serves. */
const FIXED_PAGES = Object.keys(ROUTE_PATH).map((slug) => routable(slug));

test("robotsPolicy withholds the sitemap while the site is noindexed", () => {
  assert.equal(robotsPolicy({ baseUrl: BASE, noindex: true }).sitemap, undefined);
});

test("robotsPolicy still allows crawling while noindexed", () => {
  // Deliberate, and this test exists to keep it that way: a blocked crawler
  // never fetches the page, so it never reads the meta robots tag or the
  // X-Robots-Tag header that are what actually keep a demo site out of the
  // index — and search engines can still list the bare URL from a backlink.
  const rules = robotsPolicy({ baseUrl: BASE, noindex: true }).rules as {
    allow?: string;
    disallow?: string;
  };
  assert.equal(rules.allow, "/");
  assert.equal(rules.disallow, undefined);
});

test("robotsPolicy advertises the sitemap once the site is indexable", () => {
  assert.equal(
    robotsPolicy({ baseUrl: BASE, noindex: false }).sitemap,
    `${BASE}/sitemap.xml`,
  );
});

test("robotsPolicy with no robotsExtra is byte-identical to before that parameter existed", () => {
  assert.deepEqual(
    robotsPolicy({ baseUrl: BASE, noindex: false }),
    robotsPolicy({ baseUrl: BASE, noindex: false, robotsExtra: [] }),
  );
  const rules = robotsPolicy({ baseUrl: BASE, noindex: false }).rules as Record<
    string,
    unknown
  >;
  assert.equal("other" in rules, false);
});

test("robotsPolicy appends robotsExtra lines after the mandatory Allow: /, never replacing it", () => {
  const policy = robotsPolicy({
    baseUrl: BASE,
    noindex: false,
    robotsExtra: ["Disallow: /staging/", "Crawl-delay: 5"],
  });
  const rules = policy.rules as { allow?: string; other?: Record<string, string[]> };
  assert.equal(rules.allow, "/");
  assert.deepEqual(rules.other, {
    Disallow: ["/staging/"],
    "Crawl-delay": ["5"],
  });
  assert.equal(policy.sitemap, `${BASE}/sitemap.xml`);
});

test("robotsPolicy groups a duplicate directive into one array instead of overwriting it", () => {
  const policy = robotsPolicy({
    baseUrl: BASE,
    noindex: false,
    robotsExtra: ["Disallow: /staging/", "Disallow: /tmp/"],
  });
  const rules = policy.rules as { other?: Record<string, string[]> };
  assert.deepEqual(rules.other?.Disallow, ["/staging/", "/tmp/"]);
});

test("sitemapEntries lists every routable page once per locale, home first", () => {
  const entries = sitemapEntries({ baseUrl: BASE, pages: FIXED_PAGES });
  assert.equal(entries.length, FIXED_PAGES.length * 2);
  assert.deepEqual(entries.slice(0, 2).map((entry) => entry.url), [`${BASE}/el`, `${BASE}/en`]);
  assert.equal(entries[0].priority, 1);
  assert.equal(entries[1].priority, 1);
});

test("sitemapEntries: every locale's <url> carries the full set of alternates (plan 39 A9)", () => {
  const entries = sitemapEntries({ baseUrl: BASE, pages: [routable("about")] });
  const expected = { el: `${BASE}/el/about`, en: `${BASE}/en/about`, "x-default": `${BASE}/el/about` };
  assert.deepEqual(entries.map((entry) => entry.url), [`${BASE}/el/about`, `${BASE}/en/about`]);
  for (const entry of entries) assert.deepEqual(entry.alternates?.languages, expected);
});

test("sitemapEntries for a Greek-only site: no en entry, no en alternate (plan 39 A3)", () => {
  const entries = sitemapEntries({ baseUrl: BASE, pages: [routable("about")], locales: ["el"] });
  assert.deepEqual(entries.map((entry) => entry.url), [`${BASE}/el/about`]);
  assert.deepEqual(entries[0].alternates?.languages, { el: `${BASE}/el/about`, "x-default": `${BASE}/el/about` });
  assert.ok(!JSON.stringify(entries).includes("/en"));
});

test("blogSitemapEntries: one <url> per locale, and only the site's locales", () => {
  const blog = { baseUrl: BASE, slugs: ["post"], categories: ["news"], tags: [] };
  const both = blogSitemapEntries(blog);
  assert.deepEqual(both.map((entry) => entry.url), [`${BASE}/el/blog`, `${BASE}/en/blog`, `${BASE}/el/blog/post`, `${BASE}/en/blog/post`, `${BASE}/el/blog/category/news`, `${BASE}/en/blog/category/news`]);
  assert.deepEqual(both[3].alternates?.languages, { el: `${BASE}/el/blog/post`, en: `${BASE}/en/blog/post`, "x-default": `${BASE}/el/blog/post` });
  assert.deepEqual(both[1].alternates?.languages, { el: `${BASE}/el/blog`, en: `${BASE}/en/blog`, "x-default": `${BASE}/el/blog` });
  const greekOnly = blogSitemapEntries({ ...blog, locales: ["el"] });
  assert.deepEqual(greekOnly.map((entry) => entry.url), [`${BASE}/el/blog`, `${BASE}/el/blog/post`, `${BASE}/el/blog/category/news`]);
});

test("blogSitemapEntries: a category or tag with & or ' stays valid XML (AUD-02-d-004)", () => {
  const entries = blogSitemapEntries({ baseUrl: "https://x.gr", slugs: [], categories: ["Ουρολογία & Νεφρολογία"], tags: ["a'b"], locales: ["el"] });
  const category = entries.find((entry) => entry.url.includes("/category/"));
  assert.equal(category?.url, `https://x.gr/el/blog/category/${encodeURI("Ουρολογία & Νεφρολογία").replace(/&/g, "&amp;")}`);
  const everyHref = entries.flatMap((entry) => [entry.url, ...Object.values(entry.alternates?.languages ?? {})].filter((href): href is string => href !== undefined));
  for (const href of everyHref) assert.ok(!/&(?!amp;|apos;)/.test(href), href);
  assert.ok(entries.some((entry) => entry.url === "https://x.gr/el/blog/tag/a&apos;b"));
});

test("pageAlternates and ogLocales follow the site's locales", () => {
  assert.deepEqual(pageAlternates("el", "about", ["el"]), {
    canonical: "/el/about",
    languages: { el: "/el/about", "x-default": "/el/about" },
  });
  assert.deepEqual(pageAlternates("en", "about")?.languages, { el: "/el/about", en: "/en/about", "x-default": "/el/about" });
  assert.deepEqual(ogLocales("el", ["el"]), { locale: "el_GR", alternateLocale: [] });
  assert.deepEqual(ogLocales("el"), { locale: "el_GR", alternateLocale: ["en_US"] });
});

test("sitemapEntries omits a page that is not in the list, alternates included", () => {
  const entries = sitemapEntries({
    baseUrl: BASE,
    pages: FIXED_PAGES.filter((page) => page.slug !== "gallery"),
  });
  assert.equal(entries.length, (FIXED_PAGES.length - 1) * 2);
  // Not just the <loc> — the hreflang alternates must not resurrect it.
  assert.ok(!JSON.stringify(entries).includes("/gallery"));
});

test("sitemapEntries lists nothing for an empty page list", () => {
  // `routablePages()` leaves out a disabled page and one the document does not
  // have, so a page deleted from content.json stops being advertised too.
  assert.deepEqual(sitemapEntries({ baseUrl: BASE, pages: [] }), []);
});

test("sitemapEntries lists a section-built page with no fixed route at /<slug>, alternates included", () => {
  // The case iterating ROUTE_PATH's own keys could never reach: a doctor's /services.
  const [entry] = sitemapEntries({ baseUrl: BASE, pages: [routable("services", true)] });
  assert.equal(entry.url, `${BASE}/el/services`);
  assert.deepEqual(entry.alternates?.languages, {
    el: `${BASE}/el/services`,
    en: `${BASE}/en/services`,
    "x-default": `${BASE}/el/services`,
  });
  assert.equal(entry.priority, 0.7);
  assert.equal(entry.changeFrequency, "monthly");
});

test("sitemapEntries prints a lastModified only for a page whose date it is given (SEO-15); with none, nothing, as before", () => {
  const plain = sitemapEntries({ baseUrl: BASE, pages: FIXED_PAGES });
  assert.ok(plain.every((entry) => !("lastModified" in entry)), "no dates: no lastmod");
  assert.deepEqual(sitemapEntries({ baseUrl: BASE, pages: FIXED_PAGES, dates: {} }), plain);

  const dated = sitemapEntries({ baseUrl: BASE, pages: FIXED_PAGES, dates: { about: "2026-11-16" } });
  const byUrl = Object.fromEntries(dated.map((entry) => [entry.url, entry]));
  assert.equal(byUrl[`${BASE}/el/about`].lastModified, "2026-11-16");
  assert.equal(byUrl[`${BASE}/en/about`].lastModified, "2026-11-16", "both languages of the page");
  assert.ok(!("lastModified" in byUrl[`${BASE}/el`]), "a page with no date prints none");
});

test("sitemapEntries keeps today's priority and change-frequency rules", () => {
  const byUrl = Object.fromEntries(
    sitemapEntries({ baseUrl: BASE, pages: FIXED_PAGES }).map((entry) => [entry.url, entry]),
  );
  assert.equal(byUrl[`${BASE}/el`].priority, 1);
  assert.equal(byUrl[`${BASE}/el/about`].priority, 0.7);
  assert.equal(byUrl[`${BASE}/el/contact`].priority, 0.7);
  for (const entry of Object.values(byUrl)) assert.equal(entry.changeFrequency, "monthly", entry.url);
});

test("sitemapEntries lists the fixed routes in ROUTE_PATH's order, then any other page in the order given", () => {
  // `pages[]` order is the author's, not the sitemap's: a document's sitemap.xml
  // stays the one it always was, and a page with no fixed route follows the
  // fixed ones.
  const shuffled = [
    routable("services", true),
    routable("contact"),
    routable("about"),
    routable("home"),
    routable("my-own-page", true),
    routable("privacy", true),
  ];
  assert.deepEqual(
    sitemapEntries({ baseUrl: BASE, pages: shuffled }).map((entry) => entry.url.slice(BASE.length)),
    ["/el", "/en", "/el/about", "/en/about", "/el/contact", "/en/contact", "/el/privacy", "/en/privacy", "/el/services", "/en/services", "/el/my-own-page", "/en/my-own-page"],
  );
  // Sorting works on a copy: the caller's list is not reordered.
  assert.deepEqual(shuffled.map((page) => page.slug), ["services", "contact", "about", "home", "my-own-page", "privacy"]);
});

/** content/content.json as the routes hand it over. */
const document = parseContent(contentJson);

test("every routable page of content/content.json has a path, and every enabled page with a fixed non-legal route is routable", () => {
  // The old test held ROUTE_PATH and pages[] to be two hand-maintained lists of
  // the same thing. `routablePages()` is now the one list, derived from the
  // document, so what is left to hold is that nothing routable lacks a path
  // and that no enabled page of a fixed route (other than a legal one) is dropped.
  const pages = resolvedPages(document);
  const routablePageList = routablePages(pages, SECTION_TYPE_SET);
  for (const entry of routablePageList) {
    assert.equal(typeof entry.path, "string", `${entry.slug} has no path`);
    assert.equal(entry.path, routePath(entry.slug));
  }
  const routableSlugs = new Set(routablePageList.map((entry) => entry.slug));
  for (const page of pages) {
    if (page.enabled && hasFixedRoute(page.slug) && !LEGAL_SLUGS.has(page.slug)) {
      assert.ok(routableSlugs.has(page.slug), `enabled page "${page.slug}" has a fixed route but is not routable`);
    }
  }
});

test("the sitemap of content/content.json is exactly its routable pages, in a stable order, each at the path its canonical uses", () => {
  const pages = routablePages(resolvedPages(document), SECTION_TYPE_SET);
  const entries = sitemapEntries({ baseUrl: BASE, pages });
  assert.deepEqual(
    entries.map((entry) => entry.url).sort(),
    pages.flatMap((page) => [`${BASE}/el${page.path}`, `${BASE}/en${page.path}`]).sort(),
  );
  // The order does not follow pages[]: ROUTE_PATH's order for the fixed routes, then the rest — so a
  // document's sitemap.xml is byte-for-byte the one it always was.
  const slugs = new Set(pages.map((page) => page.slug));
  const expectedOrder = [
    ...Object.keys(ROUTE_PATH).filter((slug) => slugs.has(slug)),
    ...pages.filter((page) => !hasFixedRoute(page.slug)).map((page) => page.slug),
  ];
  assert.deepEqual(
    entries.map((entry) => entry.url),
    expectedOrder.flatMap((slug) => [`${BASE}/el${routePath(slug)}`, `${BASE}/en${routePath(slug)}`]),
  );
  // The sitemap and a page's own metadata cannot disagree about where it lives.
  for (const page of pages) assert.equal(pageAlternates("el", page.slug)?.canonical, `/el${page.path}`);
});

test("every ROUTE_PATH is a locale-relative path, or the empty home root", () => {
  for (const [slug, route] of Object.entries(ROUTE_PATH)) {
    if (slug === "home") {
      assert.equal(route, "", "home is the locale root, so it contributes no segment");
    } else {
      assert.equal(route, "/" + slug, slug + " should route to /" + slug);
    }
  }
});
