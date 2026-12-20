import assert from "node:assert/strict";
import { test } from "node:test";
import type { RoutablePage } from "@/lib/page-rules";
import { auditRoutes, pageHtmlFile, RESERVED_STATIC_SEGMENTS } from "@/lib/route-audit";
import { routePath } from "@/lib/seo";

const LOCALES = ["el", "en"] as const;

const routable = (slug: string, sectionBuilt = false): RoutablePage => ({ slug, path: routePath(slug), sectionBuilt });
const DOCTOR = [routable("home", true), routable("about", true), routable("services", true), routable("contact", true)];
/** The files a doctor build should leave: `home` beside the locale directory, the rest inside it. */
const DOCTOR_FILES = LOCALES.flatMap((locale) => DOCTOR.map((page) => pageHtmlFile(locale, page)));

const audit = (builtFiles: readonly string[], routablePageList: readonly RoutablePage[] = DOCTOR, blogEnabled = false) =>
  auditRoutes({ routable: routablePageList, builtFiles, locales: LOCALES, blogEnabled });

test("pageHtmlFile: home is <locale>.html next to the locale directory, every other page <locale>/<path>.html", () => {
  assert.equal(pageHtmlFile("el", routable("home")), "el.html");
  assert.equal(pageHtmlFile("en", routable("services")), "en/services.html");
  assert.equal(pageHtmlFile("el", routable("about")), "el/about.html");
});

test("a build with exactly the routable pages passes", () => {
  assert.deepEqual(audit(DOCTOR_FILES), { missing: [], unexpected: [], collisions: [] });
});

test("a routable page with no HTML file is missing, in the locale it is missing from", () => {
  const built = DOCTOR_FILES.filter((file) => file !== "en/services.html");
  assert.deepEqual(audit(built).missing, ["en/services.html"]);
  assert.deepEqual(audit(built).unexpected, []);
});

test("a built page that is not routable is unexpected: a leftover soft 404 and the [slug] placeholder", () => {
  const built = [...DOCTOR_FILES, "el/menu.html", "en/menu.html", "el/__no-section-pages__.html"];
  assert.deepEqual(audit(built), {
    missing: [],
    unexpected: ["el/__no-section-pages__.html", "el/menu.html", "en/menu.html"],
    collisions: [],
  });
});

test("both set differences are reported together", () => {
  const built = [...DOCTOR_FILES.filter((file) => file !== "el/about.html"), "el/faq.html"];
  const result = audit(built);
  assert.deepEqual(result.missing, ["el/about.html"]);
  assert.deepEqual(result.unexpected, ["el/faq.html"]);
});

test("files outside the locales are not pages of the site: the root redirect, 404 pages and /admin", () => {
  const built = [...DOCTOR_FILES, "index.html", "404.html", "_not-found.html", "admin.html", "admin/preview.html"];
  assert.deepEqual(audit(built), { missing: [], unexpected: [], collisions: [] });
});

test("a locale name is a path segment, not a prefix: elsewhere.html is not an `el` page", () => {
  assert.deepEqual(audit([...DOCTOR_FILES, "elsewhere.html", "english/about.html"]).unexpected, []);
});

test("nested pages count: any .html under a locale directory that nothing accounts for is unexpected", () => {
  assert.deepEqual(audit([...DOCTOR_FILES, "el/services/extra.html"]).unexpected, ["el/services/extra.html"]);
});

test("an enabled blog's subtree is not compared: its routes are the blog's own", () => {
  const blogFiles = ["el/blog.html", "en/blog.html", "el/blog/first-post.html", "el/blog/category/news.html", "en/blog/tag/x.html"];
  assert.deepEqual(audit([...DOCTOR_FILES, ...blogFiles], DOCTOR, true), { missing: [], unexpected: [], collisions: [] });
});

test("a disabled blog has no subtree: any file it left is unexpected", () => {
  const blogFiles = ["el/blog.html", "el/blog/first-post.html"];
  assert.deepEqual(audit([...DOCTOR_FILES, ...blogFiles], DOCTOR, false).unexpected, blogFiles);
});

test("with the blog enabled only its own subtree is exempt, not a page that merely starts with `blog`", () => {
  assert.deepEqual(audit([...DOCTOR_FILES, "el/blogging.html", "el/blog-notes/a.html"], DOCTOR, true).unexpected, [
    "el/blog-notes/a.html",
    "el/blogging.html",
  ]);
});

test("a section-built page whose slug is a static route's name is a collision", () => {
  assert.deepEqual(RESERVED_STATIC_SEGMENTS, ["blog"]);
  const pages = [...DOCTOR, routable("blog", true)];
  const built = LOCALES.flatMap((locale) => pages.map((page) => pageHtmlFile(locale, page)));
  assert.deepEqual(audit(built, pages, true).collisions, ["blog"]);
  assert.deepEqual(audit(built, pages, false).collisions, ["blog"]);
});

test("a Greek-only site (expectedLocales) expects no /en file, and a stray /en file is reported", () => {
  const greekOnly = DOCTOR.map((page) => pageHtmlFile("el", page));
  const run = (builtFiles: readonly string[]) =>
    auditRoutes({ routable: DOCTOR, builtFiles, locales: LOCALES, expectedLocales: ["el"], blogEnabled: false });
  assert.deepEqual(run(greekOnly), { missing: [], unexpected: [], collisions: [] });
  assert.deepEqual(run([...greekOnly, "en.html", "en/about.html"]).unexpected, ["en.html", "en/about.html"]);
});
