import assert from "node:assert/strict";
import { test } from "node:test";
import { seoChecklistPaths } from "@/lib/seo-checklist";
import { pickServerUrl } from "@/lib/build-variables";
import type { Content } from "@/lib/schema";
import { readSite, saveSiteContent } from "../lib/sites";
import { operationsWorkspace, provisionedSite, SLUG, URL_OF_SITE } from "./operations-fixture";
import { canonicalBaseUrl, passedSentence, postDeployReport, reportLines } from "./post-deploy-report";
import type { HttpFetch } from "./http";

/**
 * The post-deploy SEO report (plan 35, DESIGN §3 «Publish»): the shared checklist (`src/lib/seo-checklist.ts`)
 * against a fake live site. No network call is made: `fetch` is a fake that serves pages from memory.
 */

/**
 * A page that passes every check of the checklist, its canonical built the way the site's build builds it
 * (`pickServerUrl`): from the editor's `RESTORIA_PUBLIC_ORIGIN` when its trigger gives one, else from
 * `identity.domain` when the content has one, else from the workers.dev address.
 */
function goodPage(pathname: string, content: Content, publicOrigin?: string): string {
  const robots = content.identity.noindex ? '<meta name="robots" content="noindex, nofollow"/>' : "";
  const base = builtBase(content, publicOrigin);
  return [
    "<html><head>",
    `<title>Δρ Δοκιμή</title><meta name="description" content="Ιατρείο"/>${robots}`,
    `<link rel="canonical" href="${base}${pathname}"/>`,
    ...["el", "en", "x-default"].map((lang) => `<link rel="alternate" hrefLang="${lang}" href="${base}/el"/>`),
    '<link rel="icon" href="/favicon.ico?v=1"/>',
    '<script type="application/ld+json">{"@type":"Physician"}</script>',
    "</head><body><h1>Δρ Δοκιμή</h1></body></html>",
  ].join("");
}

/** The address the build names in canonicals and the sitemap (the build's own rule, `env.ts`). */
function builtBase(content: Content, publicOrigin?: string): string {
  return pickServerUrl({ explicit: undefined, publicOrigin, domain: content.identity.domain, fallback: URL_OF_SITE }) ?? URL_OF_SITE;
}

/**
 * A fake live site at `URL_OF_SITE` (workers.dev): every checklist page as `page(pathname)`, the sitemap listing
 * them under the address the build used, and the favicon.
 */
function liveSite(
  paths: readonly string[],
  content: Content,
  page: (pathname: string) => string | null,
  publicOrigin?: string,
): { fetch: HttpFetch; urls: string[] } {
  const urls: string[] = [];
  const fetch: HttpFetch = async (url) => {
    urls.push(url);
    const pathname = url.slice(URL_OF_SITE.length);
    if (pathname === "/sitemap.xml") return new Response(paths.map((path) => `<loc>${builtBase(content, publicOrigin)}${path}</loc>`).join(""));
    if (pathname === "/favicon.ico") return new Response("icon");
    const html = paths.includes(pathname) ? page(pathname) : null;
    return html === null ? new Response("not found", { status: 404 }) : new Response(html);
  };
  return { fetch, urls };
}

/**
 * The fixture site is blank: its home page and its three legal pages (AUD-24-d-001) have no description of their own,
 * which the checklist now warns about (plan 40 A23). The tests of a site that "passes every check" write one for each
 * page, so only what they are about can speak.
 */
function describeHome(): void {
  const { content, meta } = readSite(SLUG);
  const pages = content.pages.map((page) => ({ ...page, seo: { title: { el: "", en: "" }, description: { el: "Ιατρείο", en: "Office" }, ogImage: null } }));
  saveSiteContent(SLUG, { ...content, pages }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
}

test("a live site that passes every check reports one sentence saying so", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  describeHome();
  const content = readSite(SLUG).content;
  const paths = seoChecklistPaths(content);
  assert.ok(paths.includes("/el") && paths.includes("/en"), "both locales of the home page are checked");
  const site = liveSite(paths, content, (pathname) => goodPage(pathname, content));
  const lines = await postDeployReport(site.fetch)(SLUG, `${URL_OF_SITE}/`);
  assert.deepEqual(lines, [passedSentence(paths.length)]);
  assert.ok(site.urls.every((url) => url.startsWith(URL_OF_SITE)), "only the site's own pages are fetched");
  // Each page once, the sitemap once, and the icon every page links only once.
  assert.equal(site.urls.length, paths.length + 2, site.urls.join("\n"));
  assert.equal(site.urls.filter((url) => url.includes("favicon")).length, 1);
});

test("findings come back as Greek sentences naming the page; a page that does not answer is one", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const content = readSite(SLUG).content;
  const paths = seoChecklistPaths(content);
  const site = liveSite(paths, content, (pathname) => {
    if (pathname === "/en") return null;
    const html = goodPage(pathname, content);
    return pathname === "/el" ? html.replace(/<title>[^<]*<\/title>/, "<title></title>") : html;
  });
  const lines = await postDeployReport(site.fetch)(SLUG, URL_OF_SITE);
  assert.ok(lines.includes("Η σελίδα /el δεν έχει τίτλο σελίδας."), lines.join("\n"));
  assert.ok(lines.includes("Η σελίδα /en δεν απάντησε."), lines.join("\n"));
});

test("todo p27-06: a live page that loads Cloudflare's analytics before consent is a finding with the fix", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  describeHome();
  const content = readSite(SLUG).content;
  const paths = seoChecklistPaths(content);
  // What Cloudflare's automatic Web Analytics setup adds at the edge; the engine itself adds it only after «Αποδοχή».
  const edgeBeacon = '<script defer src="https://static.cloudflareinsights.com/beacon.min.js/v8c78df" data-cf-beacon=\'{"token":"t"}\'></script>';
  const site = liveSite(paths, content, (pathname) => goodPage(pathname, content).replace("</body>", `${edgeBeacon}</body>`));
  const lines = await postDeployReport(site.fetch)(SLUG, URL_OF_SITE);
  assert.ok(!lines.includes(passedSentence(paths.length)), lines.join("\n"));
  assert.ok(
    lines.includes("Η σελίδα /el φορτώνει τα στατιστικά Cloudflare πριν ο επισκέπτης πατήσει «Αποδοχή». Στο Cloudflare, στο Web Analytics του ιστότοπου, κλείστε την αυτόματη εγκατάσταση."),
    lines.join("\n"),
  );
});

/** The site's document with the planned domain `dr-dokimi.gr` in `identity.domain`; the saved document. */
function withPlannedDomain(): Content {
  const { content, meta } = readSite(SLUG);
  const withDomain: Content = { ...content, identity: { ...content.identity, domain: "dr-dokimi.gr" } };
  saveSiteContent(SLUG, withDomain, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  return readSite(SLUG).content;
}

test("a site set up here with a planned domain not connected yet is checked against its workers.dev address", async (t) => {
  // Test handover finding 18: its build got RESTORIA_PUBLIC_ORIGIN = the workers.dev address (`siteBuildVariables`).
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  describeHome();
  const saved = withPlannedDomain();
  const paths = seoChecklistPaths(saved);
  const site = liveSite(paths, saved, (pathname) => goodPage(pathname, saved, URL_OF_SITE), URL_OF_SITE);
  assert.deepEqual(await postDeployReport(site.fetch)(SLUG, URL_OF_SITE), [passedSentence(paths.length)]);
  // A build that still names the planned domain (a trigger set before this rule) is reported.
  const old = liveSite(paths, saved, (pathname) => goodPage(pathname, saved));
  const lines = await postDeployReport(old.fetch)(SLUG, URL_OF_SITE);
  assert.ok(lines.some((line) => line.includes("canonical")), lines.join("\n"));
});

test("a site set up here with its domain connected is checked against the domain, its pages fetched from workers.dev", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: "dr-dokimi.gr" });
  describeHome();
  const saved = withPlannedDomain();
  const origin = "https://dr-dokimi.gr";
  const paths = seoChecklistPaths(saved);
  const site = liveSite(paths, saved, (pathname) => goodPage(pathname, saved, origin), origin);
  assert.deepEqual(await postDeployReport(site.fetch)(SLUG, URL_OF_SITE), [passedSentence(paths.length)]);
  assert.ok(site.urls.every((url) => url.startsWith(URL_OF_SITE)), "fetched from the address that answers now");
});

test("an attached site (its build made elsewhere) is checked against identity.domain, as before", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { mode: "attached" });
  describeHome();
  const saved = withPlannedDomain();
  assert.equal(builtBase(saved), "https://dr-dokimi.gr", "the build names the domain");
  const paths = seoChecklistPaths(saved);
  const site = liveSite(paths, saved, (pathname) => goodPage(pathname, saved));
  assert.deepEqual(await postDeployReport(site.fetch)(SLUG, URL_OF_SITE), [passedSentence(paths.length)]);
  assert.equal(canonicalBaseUrl(null, `${URL_OF_SITE}/`), URL_OF_SITE);
  assert.equal(canonicalBaseUrl("dr-dokimi.gr", URL_OF_SITE, `${URL_OF_SITE}`), URL_OF_SITE);
});

test("UXF3-C6-02: the noindex finding quotes the setting by the name the editor shows, «Εκτός μηχανών αναζήτησης»", () => {
  const lines = reportLines([{ page: "/el", check: "noindex-consistency", detail: "" }], 1);
  assert.deepEqual(lines, ["Η σελίδα /el δεν ακολουθεί τη ρύθμιση «Εκτός μηχανών αναζήτησης»."]);
});

test("a long report is cut, with the rest counted", () => {
  const failures = Array.from({ length: 20 }, (_, index) => ({ page: `/el/p${index}`, check: "h1" as const, detail: "" }));
  const lines = reportLines(failures, 20);
  assert.equal(lines.length, 13);
  assert.equal(lines[12], "…και 8 ακόμη ευρήματα.");
});


// ---- plan 40 A23: a page with no description of its own --------------------------------------------------------------

const NO_OWN_DESCRIPTION = (page: string) => `Η σελίδα ${page} δεν έχει δική της περιγραφή για τις μηχανές αναζήτησης· δείχνει μια γενική.`;

test("A23: a page with no description of its own is a line after the passing sentence, never a failure", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace); // a blank site: its home page and its three legal pages have no description of their own
  const content = readSite(SLUG).content;
  const paths = seoChecklistPaths(content);
  const site = liveSite(paths, content, (pathname) => goodPage(pathname, content));
  const lines = await postDeployReport(site.fetch)(SLUG, URL_OF_SITE);
  const legalLines = ["privacy", "terms", "cookies"].flatMap((slug) => [NO_OWN_DESCRIPTION(`/el/${slug}`), NO_OWN_DESCRIPTION(`/en/${slug}`)]);
  assert.deepEqual(lines, [passedSentence(paths.length), NO_OWN_DESCRIPTION("/el"), NO_OWN_DESCRIPTION("/en"), ...legalLines]);
});

test("A23: the report puts failures first, then the warnings; the passing sentence leads only when nothing failed", () => {
  const warning = { page: "/el/about", check: "own-description" as const, detail: "" };
  const failure = { page: "/el", check: "h1" as const, detail: "" };
  assert.deepEqual(reportLines([], 3, [warning]), [passedSentence(3), NO_OWN_DESCRIPTION("/el/about")]);
  assert.deepEqual(reportLines([failure], 3, [warning]), ["Η σελίδα /el δεν έχει ακριβώς έναν κύριο τίτλο (h1).", NO_OWN_DESCRIPTION("/el/about")]);
  assert.deepEqual(reportLines([], 3), [passedSentence(3)], "no warnings: as before");
  assert.deepEqual(reportLines([], 3, [warning, warning]), [passedSentence(3), NO_OWN_DESCRIPTION("/el/about")], "a repeated line once");
});
