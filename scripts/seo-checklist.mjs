/**
 * Pre-publish SEO checklist (plan 20 §3 task 10).
 *
 * Runs the 8 checks plan 20 lists and the consent check (no analytics script
 * in a served page), per routable page × locale, plus the
 * whole-site noindex consistency and the placeholder-mobile content guard,
 * against either a static export in `out/` (default) or a live/preview
 * deployment:
 *
 *   npx tsx scripts/seo-checklist.mjs
 *   npx tsx scripts/seo-checklist.mjs --base-url=https://your-site.example.com
 *   npx tsx scripts/seo-checklist.mjs --base-url=https://dr-x.example.workers.dev  *     --content data/sites/dr-x/content/content.json
 *
 * `--content <path>` (or `--content=<path>`, relative to the current folder) names the
 * `content.json` the checks compare the pages with; without it the script reads the
 * `content/content.json` of the folder it lives in. Run from Restoria against a workspace
 * site, always pass the site's own document: Restoria's `content/content.json` is the
 * engine's, and comparing another site with it reports false noindex and missing-page
 * failures. The script warns when `--base-url` is given without `--content` and the address
 * is not the document's own domain. The editor's post-publish SEO check (plan 35) runs the
 * same checks with the right document and is the authoritative one.
 *
 * The checks themselves live in `src/lib/seo-checklist.ts` (`runSeoChecklist`),
 * the one source this script and the publishing control plane's post-deploy
 * report (plan 35, `publish/post-deploy-report.ts`) share; that module's
 * comment lists them. This script only loads the pages, the sitemap and the
 * favicon from `out/` or the live site, and prints the result. It is NOT wired
 * into `postbuild` and does not run automatically.
 *
 * A WARNING (a page with no description of its own, plan 40 A23) is printed
 * but fails nothing: the exit code is 1 on a failed check only.
 *
 * In local (`out/`) mode, the expected base URL is not re-derived from
 * content.json/env — it is read off the built home page's own canonical
 * link. That's deliberate: this script checks that a build is internally
 * consistent (every page agrees on the same origin and expected path), not
 * that it happens to match some independently-configured "correct" domain —
 * env.ts (src/lib/env.ts) already enforces that at build time.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { routing } from "../src/i18n/routing.ts";
import { parseContent } from "../src/lib/schema.ts";
import { runSeoChecklist } from "../src/lib/seo-checklist.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "out");

/** The value of `--name=value` or `--name value`, or null when the option is not given. */
function optionValue(name) {
  const args = process.argv.slice(2);
  const inline = args.find((arg) => arg.startsWith(`${name}=`));
  if (inline) return inline.slice(name.length + 1);
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith("--") ? args[index + 1] : null;
}

const baseUrlOption = optionValue("--base-url");
const liveBaseUrl = baseUrlOption ? baseUrlOption.replace(/\/+$/, "") : null;
const contentOption = optionValue("--content");
const contentFile = contentOption ? resolve(process.cwd(), contentOption) : join(root, "content", "content.json");

if (process.argv.includes("--content") && !contentOption) {
  console.error("--content needs the path of a content.json, e.g. --content data/sites/<slug>/content/content.json");
  process.exit(1);
}
if (!existsSync(contentFile)) {
  console.error(`No content.json at ${contentFile}.`);
  process.exit(1);
}

if (!liveBaseUrl && !existsSync(outDir)) {
  console.error("No out/ directory and no --base-url given — run `next build` first, or pass --base-url.");
  process.exit(1);
}

/** Fetches a path (live mode) or reads its built file (local mode). Returns null on a miss. */
async function loadPage(pathname) {
  if (liveBaseUrl) {
    const res = await fetch(`${liveBaseUrl}${pathname}`);
    return res.ok ? await res.text() : null;
  }
  const file = join(outDir, `${pathname.slice(1)}.html`);
  return existsSync(file) ? readFileSync(file, "utf8") : null;
}

async function loadSitemap() {
  if (liveBaseUrl) {
    const res = await fetch(`${liveBaseUrl}/sitemap.xml`);
    return res.ok ? await res.text() : "";
  }
  const file = join(outDir, "sitemap.xml");
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

async function faviconResolves(path) {
  if (liveBaseUrl) {
    const res = await fetch(`${liveBaseUrl}${path}`);
    return res.ok;
  }
  return existsSync(join(outDir, path.replace(/^\//, "")));
}

const content = parseContent(JSON.parse(readFileSync(contentFile, "utf8")));

/** The host without a leading `www.`, so `www.site.gr` and `site.gr` compare equal. */
function bareHost(host) {
  return host.toLowerCase().replace(/^www\./, "");
}

/**
 * Warns when a live site is checked against this folder's own document although the address is not that
 * document's domain: run from Restoria, that document is the engine's, not the site's (test handover finding 19).
 */
function warnIfOtherSite() {
  if (!liveBaseUrl || contentOption) return;
  const domain = content.identity.domain;
  if (domain && bareHost(new URL(liveBaseUrl).hostname) === bareHost(domain)) return;
  const sitesDir = join(root, "data", "sites");
  const hint = existsSync(sitesDir) ? " From Restoria: --content data/sites/<slug>/content/content.json." : "";
  console.warn(
    `seo-checklist: WARNING — checking ${liveBaseUrl} against ${contentFile} (domain: ${domain ?? "none"}). ` +
      `If that is another site's address, pass its own document with --content, or the noindex and page checks ` +
      `compare the wrong site.${hint}`,
  );
}
warnIfOtherSite();

let baseUrl = liveBaseUrl;
if (!baseUrl) {
  const homeHtml = await loadPage(`/${routing.defaultLocale}`);
  const canonical = homeHtml?.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (!canonical) {
    console.error(
      `Could not derive a base URL: the home page (/${routing.defaultLocale}) has no <link rel="canonical">.`,
    );
    process.exit(1);
  }
  baseUrl = new URL(canonical).origin;
}

const { failures, warnings, pagesChecked } = await runSeoChecklist({ content, baseUrl, loadPage, loadSitemap, faviconResolves });

if (warnings.length > 0) {
  console.warn(`seo-checklist: ${warnings.length} warning(s), nothing fails for them:`);
  for (const { page, check, detail } of warnings) console.warn(`  ${page} [${check}]: ${detail}`);
}

if (failures.length === 0) {
  console.log(`seo-checklist: ${pagesChecked} page(s) passed all 9 checks (base URL: ${baseUrl}).`);
  process.exit(0);
}

console.error(`seo-checklist: ${failures.length} failure(s) across ${pagesChecked} page(s) checked:`);
for (const { page, check, detail } of failures) {
  console.error(`  ${page} [${check}]: ${detail}`);
}
process.exit(1);
