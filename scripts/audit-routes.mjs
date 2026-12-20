#!/usr/bin/env node
/**
 * Route audit for the static export (engine-doctor-parity spec §4.3).
 *
 * Reads `out/` after a build and asserts that the HTML pages under each locale
 * are exactly the pages the document serves — `routablePages()` of
 * `src/lib/page-rules.ts`, the same list the sitemap, the navigation,
 * `seo-checklist` and the prune step use, plus a doctor site's service pages
 * (`/services/<slug>`, `readers.getServiceRoutes()`: not `pages[]` entries, and
 * present whether or not a `services` page exists). Both directions are defects:
 *
 *   - built but not routable: a leftover soft 404. A static export writes a
 *     file for every route, Cloudflare answers it with HTTP 200 and search
 *     engines index it — the prune step (`prune-disabled-pages.mjs`) exists to
 *     stop that, and this is what proves it did. `audit-headings` cannot: the
 *     not-found UI has one `<h1>` and passes it.
 *   - routable but not built: the sitemap and the navigation link a page the
 *     build never wrote.
 *
 * The files compared are `out/<locale>.html` (home) and every `.html` under
 * `out/<locale>/`, recursively — minus the `blog` subtree when `blog.enabled`
 * (the blog's posts, categories and tags are enumerated by the sitemap, not by
 * `pages[]`). A `pages[]` slug that shadows a static route (`blog`) is reported
 * too: the `[slug]` route would emit the same file the static route does.
 *
 * Blocking, like `audit-headings`: exits 1 on any difference, printing both set
 * differences, and exits 1 with a "run build first" message when there is no
 * `out/`.
 *
 * Runs through tsx, not bare node, so it can import the page rules.
 *
 * Usage: npm run build && npm run audit-routes
 *        npx tsx scripts/audit-routes.mjs <dir>   (to check some other export)
 *        npx tsx scripts/audit-routes.mjs <dir> <repo-root>   (the tests use this: the document is read from
 *                                                             <repo-root>/content/content.json)
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { routing } from "../src/i18n/routing.ts";
import { resolvedPages, routablePages } from "../src/lib/page-rules.ts";
import { createReaders } from "../src/lib/readers.ts";
import { auditRoutes, RESERVED_STATIC_SEGMENTS } from "../src/lib/route-audit.ts";
import { parseContent } from "../src/lib/schema.ts";
import { SECTION_TYPE_SET } from "../src/lib/section-types.ts";

// The first argument is the export to check (`out/` by default). An optional second one overrides the repo root the
// document is read from — the tests run this script against a temp directory.
const root = process.argv[3] ? resolve(process.argv[3]) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(process.argv[2] ?? join(root, "out"));

if (!existsSync(outDir)) {
  console.error("audit-routes: no out/ — run `npm run build` first.");
  process.exit(1);
}

/** Every `.html` file under `dir`, as `out/`-relative posix paths. */
function htmlFiles(dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) htmlFiles(full, acc);
    else if (entry.name.endsWith(".html")) acc.push(relative(outDir, full).split(sep).join("/"));
  }
  return acc;
}

const content = parseContent(JSON.parse(readFileSync(join(root, "content", "content.json"), "utf8")));
const readers = createReaders(content, { assertSample: false });
const routable = [
  ...routablePages(resolvedPages(content), SECTION_TYPE_SET),
  // /services/<slug> (plan 33): out/<locale>/services/<slug>.html must exist for each, whether or not a `services` page
  // exists; a leftover services/__no-services__.html (the placeholder the prune step should have deleted) or a
  // leftover services.html without such a page is "unexpected". `[]` for a document without service pages.
  ...readers.getServiceRoutes(),
];

const builtFiles = [];
for (const locale of routing.locales) {
  // The locale's home is `out/<locale>.html`, next to the `out/<locale>/` directory of its other pages.
  if (existsSync(join(outDir, `${locale}.html`))) builtFiles.push(`${locale}.html`);
  const localeDir = join(outDir, locale);
  if (existsSync(localeDir)) htmlFiles(localeDir, builtFiles);
}

const siteLocales = readers.getLocales();
const { missing, unexpected, collisions } = auditRoutes({
  routable,
  builtFiles,
  // Every locale's files are looked at, but only the languages the site is built in are expected: a stray /en page
  // of a Greek-only site is reported as unexpected.
  locales: routing.locales,
  expectedLocales: siteLocales,
  blogEnabled: content.blog.enabled === true,
});

const expectedCount = routable.length * siteLocales.length;
if (missing.length === 0 && unexpected.length === 0 && collisions.length === 0) {
  console.log(
    `audit-routes: ${expectedCount} page(s) across ${siteLocales.length} locale(s) — the built pages are exactly the routable ones (${routable.map((page) => page.slug).join(", ")}).`,
  );
  process.exit(0);
}

console.error("audit-routes: the built pages do not match the routable pages.");
if (unexpected.length > 0) {
  console.error("\n  Built, but not routable (a soft 404 — the prune step should have removed it):");
  for (const file of unexpected) console.error(`    out/${file}`);
}
if (missing.length > 0) {
  console.error("\n  Routable, but not built (the sitemap and navigation list it):");
  for (const file of missing) console.error(`    out/${file}`);
}
if (collisions.length > 0) {
  console.error(
    `\n  A section-built page has the slug of a static route (${RESERVED_STATIC_SEGMENTS.map((s) => `/${s}`).join(", ")}) ` +
      `and would emit the same file: ${collisions.join(", ")}. Rename the page's slug.`,
  );
}
process.exit(1);
