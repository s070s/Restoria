import assert from "node:assert/strict";
import { test } from "node:test";
import { loadsBeaconBeforeConsent, runSeoChecklist, seoChecklistPaths, pagesWithoutOwnDescription } from "@/lib/seo-checklist";
import type { Content } from "@/lib/schema";
import { DOCTOR_EXAMPLE, loadContent } from "@/lib/test-fixtures/spec-harness";

/**
 * Plan 40 A23: a page with no description of its own shows the layout's (the home page's, else the engine's generic
 * text), so the plain "has a description" check passes and the page still reads like every other one in a search
 * result. The checklist now warns about it. A warning fails nothing: the script exits 0 on it, `failures` stay as they were.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

type Seo = NonNullable<Content["pages"][number]["seo"]>;
const BLANK_SEO: Seo = { title: { el: "", en: "" }, description: { el: "", en: "" }, ogImage: null };

/** The document with the page `slug`'s seo made of `seo` over a blank one (the example itself is never touched). */
function withSeo(slug: string, seo: Partial<Seo>, base: Content = DOCTOR): Content {
  return { ...base, pages: base.pages.map((page) => (page.slug === slug ? { ...page, seo: { ...BLANK_SEO, ...seo } } : page)) };
}
const described = (el: string, en: string) => ({ description: { el, en } });

/** A page that passes every check of the checklist, so only the content guard under test can speak. */
const goodPage = (pathname: string) =>
  [
    "<title>T</title>",
    '<meta name="description" content="D"/>',
    '<meta name="robots" content="noindex"/>',
    `<link rel="canonical" href="https://x.test${pathname}"/>`,
    ...["el", "en", "x-default"].map((language) => `<link rel="alternate" hrefLang="${language}" href="https://x.test/el"/>`),
    '<script type="application/ld+json">{}</script>',
    '<link rel="icon" href="/favicon.ico"/>',
    "<h1>H</h1>",
  ].join("");
const run = (content: Content) =>
  runSeoChecklist({
    content,
    baseUrl: "https://x.test",
    loadPage: async (pathname) => goodPage(pathname),
    loadSitemap: async () => seoChecklistPaths(content).map((path) => `https://x.test${path}`).join(" "),
    faviconResolves: async () => true,
  });

test("the example's pages all have a description of their own: nothing to warn about", async () => {
  assert.deepEqual(pagesWithoutOwnDescription(DOCTOR), []);
  const result = await run(DOCTOR);
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.warnings, []);
});

test("a page with no description is named in each language the site is built in", () => {
  const bare = withSeo("about", { title: { el: "Ο ιατρός", en: "The doctor" } });
  assert.deepEqual(pagesWithoutOwnDescription(bare), ["/el/about", "/en/about"]);
  const greekOnly: Content = { ...bare, identity: { ...bare.identity, englishEnabled: false } };
  assert.deepEqual(pagesWithoutOwnDescription(greekOnly), ["/el/about"], "no English page, no English warning");
});

test("the home page counts too, and white space is no description", () => {
  const blankHome = withSeo("home", described("   ", " "));
  assert.deepEqual(pagesWithoutOwnDescription(blankHome), ["/el", "/en"]);
});

test("an English page whose own description is blank shows the Greek one, which is a description of its own", () => {
  const greekOnlyText = withSeo("about", described("Το βιογραφικό του ιατρού.", ""));
  assert.deepEqual(pagesWithoutOwnDescription(greekOnlyText), []);
  const englishOnly = withSeo("about", described("", "The doctor's biography."));
  assert.deepEqual(pagesWithoutOwnDescription(englishOnly), ["/el/about"], "the Greek page has nothing, whatever the English says");
});

test("a doctor's service pages are never listed: their description comes from the service's own text", () => {
  assert.ok(DOCTOR.vertical === "doctor" && DOCTOR.practice.services.length > 0);
  const listed = pagesWithoutOwnDescription(withSeo("about", {}));
  assert.ok(listed.length > 0 && listed.every((path) => !path.includes("/services/")), listed.join(", "));
});

test("the checklist reports it as a warning of its own kind, and fails nothing", async () => {
  const result = await run(withSeo("about", {}));
  assert.deepEqual(result.failures, [], "the description tag is there (the layout's), so the existing check passes");
  assert.deepEqual(
    result.warnings.map((warning) => [warning.page, warning.check]),
    [["/el/about", "own-description"], ["/en/about", "own-description"]],
  );
  assert.match(result.warnings[0].detail, /no description of its own/);
  assert.equal(result.pagesChecked, seoChecklistPaths(DOCTOR).length);
});

test("a page that did not load is a failure only; its missing description is still said", async () => {
  const content = withSeo("about", {});
  const result = await runSeoChecklist({
    content,
    baseUrl: "https://x.test",
    loadPage: async (pathname) => (pathname === "/el/about" ? null : goodPage(pathname)),
    loadSitemap: async () => seoChecklistPaths(content).map((path) => `https://x.test${path}`).join(" "),
    faviconResolves: async () => true,
  });
  assert.deepEqual(result.failures.map((failure) => [failure.page, failure.check]), [["/el/about", "fetch"]]);
  assert.deepEqual(result.warnings.map((warning) => warning.page), ["/el/about", "/en/about"]);
});

// --- check 9: the analytics script is never in a page as served (plan 27 §3.5, todo p27-06) ---------------

/** The tag Cloudflare's automatic Web Analytics setup injects at the edge (a versioned path, single-quoted JSON). */
const EDGE_BEACON = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js/v8c78df7c7c0f484497ecbca7046644da1771523124516" data-cf-beacon='{"token": "abc"}'></script>`;

test("a served page that already loads Cloudflare's analytics script fails «consent» on every page", async () => {
  const result = await runSeoChecklist({
    content: DOCTOR,
    baseUrl: "https://x.test",
    loadPage: async (pathname) => goodPage(pathname).replace("</h1>", `</h1>${EDGE_BEACON}`),
    loadSitemap: async () => seoChecklistPaths(DOCTOR).map((path) => `https://x.test${path}`).join(" "),
    faviconResolves: async () => true,
  });
  const pages = seoChecklistPaths(DOCTOR);
  assert.deepEqual(result.failures.map((failure) => failure.check), pages.map(() => "consent"));
  assert.match(result.failures[0].detail, /static\.cloudflareinsights\.com before consent/);
});

test("a page without the script passes «consent»: the engine adds it only after Accept", async () => {
  const result = await run(DOCTOR);
  assert.ok(!result.failures.some((failure) => failure.check === "consent"));
});

test("loadsBeaconBeforeConsent: any path, quotes or scheme of the script's src; a mere mention is no script", () => {
  assert.equal(loadsBeaconBeforeConsent(EDGE_BEACON), true);
  assert.equal(loadsBeaconBeforeConsent("<script defer src='https://static.cloudflareinsights.com/beacon.min.js'></script>"), true);
  assert.equal(loadsBeaconBeforeConsent('<SCRIPT async src="//static.cloudflareinsights.com/beacon.min.js">'), true);
  assert.equal(loadsBeaconBeforeConsent("<p>We use static.cloudflareinsights.com only after you accept.</p>"), false);
  assert.equal(loadsBeaconBeforeConsent('<script src="https://static.cloudflareinsights.com.example.test/x.js"></script>'), false);
  assert.equal(loadsBeaconBeforeConsent('<script src="/_next/static/chunks/app.js"></script>'), false);
});
