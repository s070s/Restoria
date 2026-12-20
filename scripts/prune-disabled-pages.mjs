/**
 * Delete the static files Next emits for pages the site does not serve —
 * `pages[].enabled: false` entries, fixed routes the document has no routable
 * page for, the `[slug]` route's placeholder, plus the `/blog` subtree when
 * `blog.enabled` is false — and what the service-pages route
 * (`services/[service]`, plan 33) leaves behind when the site has no service
 * pages.
 *
 * Runs as `postbuild`, so `npm run build` covers it.
 *
 *   npm run prune-pages
 *   npx tsx scripts/prune-disabled-pages.mjs [<repo-root>]   (the tests use the root argument)
 *
 * Runs through tsx, not bare node, so it can import `src/i18n/routing.ts` —
 * the single source of truth for the locale set — and the page rules
 * (`src/lib/page-rules.ts`, the same `routablePages()` the sitemap and the
 * navigation use) rather than repeating them.
 *
 * Why this exists: `pages[].enabled` is honoured everywhere it can be — the
 * page calls `notFound()`, and `robots.txt`/`sitemap.xml` skip it — but a
 * static export still *writes a file* at that path. Cloudflare then serves it
 * with **HTTP 200**, which is a soft 404: the visitor sees the not-found UI
 * while search engines are told the URL is a real page and index it.
 *
 * "Not served" is wider than "disabled" (engine-doctor-parity spec §1.6):
 * every fixed route has a route file whatever the document holds, so a doctor
 * document — which has no `menu`, `order`, `gallery`, … page — would ship all
 * of them as soft 404s. `prunableSlugs()` names them: disabled pages, every
 * fixed route that is not routable, and `PLACEHOLDER_SLUG`, the one throwaway
 * `[slug]` page a document with no section-built page still emits (`output:
 * "export"` refuses an empty `generateStaticParams`). `npm run audit-routes`
 * is the check that this left exactly the routable pages behind.
 *
 * Next offers no way out of this. The route's only dynamic segment is
 * `[locale]`, declared by `src/app/[locale]/layout.tsx`, so a page cannot opt
 * out with its own `generateStaticParams` — returning `[]` from the page is
 * simply ignored and both locales are still generated (verified 2026-09-05).
 * Removing the files afterwards is what is left.
 *
 * With `not_found_handling: "404-page"` in `wrangler.jsonc`, the pruned paths
 * then serve `out/404.html` with a real 404 status.
 */
import { readFileSync, rmSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { routing } from "../src/i18n/routing.ts";
import { BLOG_PLACEHOLDER_PATHS } from "../src/lib/blog-path.ts";
import { prunableSlugs, resolvedPages, routablePages } from "../src/lib/page-rules.ts";
import { parseContent } from "../src/lib/schema.ts";
import { SECTION_TYPE_SET } from "../src/lib/section-types.ts";
import { siteLocales } from "../src/lib/site-locales.ts";
import { servicePruneSlugs } from "../src/lib/service-pages.ts";

// An optional first argument overrides the repo root (the tests run this script against a temp directory).
const root = process.argv[2] ? resolve(process.argv[2]) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "out");

if (!existsSync(outDir)) {
  console.error("No out/ directory — run `next build` first.");
  process.exit(1);
}

const content = parseContent(
  JSON.parse(readFileSync(join(root, "content", "content.json"), "utf8")),
);

// Disabled pages, every fixed route that is not routable and the `[slug]`
// placeholder — never "home" (the locale root: deleting it would take the whole
// site down, and a site with no home page is a content mistake, not a prune
// target). See `prunableSlugs()` in src/lib/page-rules.ts.
const rulePages = resolvedPages(content);
const disabled = prunableSlugs(rulePages, SECTION_TYPE_SET);
const routableSlugs = new Set(routablePages(rulePages, SECTION_TYPE_SET).map((page) => page.slug));

// Service pages (plan 33). The doctor site has NO `/services` page: the service pages (`services/<slug>.html`) live in
// `out/<locale>/services/` on their own, and the `services` page (the "hub") is optional.
// `src/app/[locale]/services/[service]/page.tsx` always emits at least one page there: the real ones, or the
// placeholder `__no-services__` when there are none (`output: "export"` rejects an empty generateStaticParams).
// servicePruneSlugs() says what to delete:
//   service pages exist, hub routable       -> nothing
//   service pages exist, hub NOT routable   -> services.html + services.txt ONLY (`keepDirs`: the directory holds the pages)
//   no service pages, hub routable          -> just the placeholder services/__no-services__
//   no service pages, hub NOT routable      -> the whole `services` subtree (a doctor without services)
// `keepDirs` also stops the generic disabled-page rule below from rm -r'ing `services/` when the hub page is
// `enabled: false` while service pages exist — the one case where that rule would delete live pages.
const servicePlan = servicePruneSlugs({
  vertical: content.vertical,
  serviceCount: content.practice?.services?.length ?? 0,
  hubRoutable: routableSlugs.has("services"),
});
for (const slug of servicePlan.remove) if (!disabled.includes(slug)) disabled.push(slug);
const keepDirs = new Set(servicePlan.keepDirs);
// The plan's slugs are the engine's own, never a content value, so its two-segment placeholder
// (`services/__no-services__`) passes the single-segment guard below, which exists for the free strings of content.json.
const engineSlugs = new Set(servicePlan.remove);

// `blog` isn't a `pages[]` entry (schema.ts's own comment: "never as
// entries inside pages[]") — it's gated by `content.blog.enabled`, off by
// default. Same soft-404 problem as any other disabled page (plan 24 §2
// Task 3's "must not be generated at all"), same fix: the existing
// `${slug}`/`${slug}.html`/`${slug}.txt` target set below already handles
// a whole subtree recursively, so folding it into the same list is enough
// — no separate removal logic needed for the post/category/tag routes
// under it.
if (content.blog.enabled !== true && !disabled.includes("blog")) disabled.push("blog");
// With the blog on, its three routes still emit one throwaway page each when there is no post, category or tag to
// list (`output: "export"` refuses an empty `generateStaticParams`); the engine's own names, deleted when absent too.
if (content.blog.enabled === true) {
  for (const path of BLOG_PLACEHOLDER_PATHS) {
    disabled.push(path);
    engineSlugs.add(path);
  }
}

// A slug is a free string in content.json. One that is empty, "." / ".." or
// holds a path separator could make the recursive delete below leave
// `out/<locale>/` (a slug of ".." would name `out/` itself), so only a single
// plain path segment is ever pruned.
const isSingleSegment = (slug) => slug !== "" && slug !== "." && slug !== ".." && !/[\\/]/.test(slug);

const removed = [];
const prunedSlugs = [];

// A language the site is not built in (`identity.englishEnabled: false`) leaves nothing behind. The locale
// layout's `generateStaticParams` already skips it, so this only guards against a stray file.
const builtLocales = siteLocales(content.identity.englishEnabled);
for (const locale of routing.locales.filter((candidate) => !builtLocales.includes(candidate))) {
  for (const target of [join(outDir, `${locale}.html`), join(outDir, `${locale}.txt`), join(outDir, locale)]) {
    if (!existsSync(target)) continue;
    rmSync(target, { recursive: true, force: true });
    removed.push(target.slice(outDir.length + 1).split("\\").join("/"));
  }
}

// Files of Restoria's own editor that `public/` carries but no client site needs: the Desktop shortcut's icon.
const ENGINE_ONLY_FILES = ["restoria.ico"];
for (const name of ENGINE_ONLY_FILES) {
  const target = join(outDir, name);
  if (!existsSync(target)) continue;
  rmSync(target, { force: true });
  removed.push(name);
}

for (const slug of disabled) {
  if (!engineSlugs.has(slug) && !isSingleSegment(slug)) {
    console.warn(`prune-disabled-pages: skipped page slug "${slug}" — not a single path segment.`);
    continue;
  }
  for (const locale of routing.locales) {
    const targets = [join(outDir, locale, `${slug}.html`), join(outDir, locale, `${slug}.txt`)];
    // A slug in keepDirs loses only its page files: its directory holds pages that must survive.
    if (!keepDirs.has(slug)) targets.push(join(outDir, locale, slug));
    for (const target of targets) {
      if (existsSync(target)) {
        rmSync(target, { recursive: true, force: true });
        removed.push(target.slice(outDir.length + 1).split("\\").join("/"));
        if (!prunedSlugs.includes(slug)) prunedSlugs.push(slug);
      }
    }
  }
}

if (removed.length === 0) {
  console.log("prune-disabled-pages: every built page is one the site serves, nothing to remove.");
} else {
  console.log(
    `prune-disabled-pages: pruned ${prunedSlugs.join(", ")} — removed ${removed.length} file(s)`,
  );
  for (const path of removed) console.log(`  out/${path}`);
}
