#!/usr/bin/env node
/**
 * First-load JavaScript budgets per route (plan 34, DESIGN §8.3), read from the file every `next build` writes:
 * `.next/diagnostics/route-bundle-stats.json` (`[{route, firstLoadUncompressedJsBytes, firstLoadChunkPaths}]`,
 * uncompressed bytes of the route's first-load chunks — not a count that includes the `noModule` polyfill), and, for a
 * budgeted route, from its built pages in `out/`: what the page's HTML loads is its scripts plus the chunks it preloads
 * (the contact form's chunks are preloads, not first-load), and the larger of the two numbers is the one budgeted.
 * Prints every route's number, then **exits non-zero** when a budgeted route is over its budget or missing, or when
 * the build has any `/admin` route: client sites ship no editor (plan 62 Phase 2; the editor's preview frame
 * `/admin/preview` lives in the control plane, which a client build never contains).
 *
 * Baselines, measured on `perf/task-5` (plan 36 task 5, 2026-10-04) after the forms, the toaster, the
 * hero and the carousel moved into their own chunks (`next/dynamic`) and the browser stopped
 * receiving other verticals' messages: `/admin` 465,669 B (framework floor `/` 453,740 B), `/admin/preview`
 * 1,247,816 B, public section routes 754,119 B (were 1,133,059 B), `/[locale]/services/[service]` 742,382 B
 * (were 1,062,065 B), `/[locale]/contact` 754,474 B (were 1,136,225 B).
 *
 * Ratcheted on `feat/plan36-followups` (2026-10-04) after `Reveal` dropped `motion` (CSS animation instead) and the
 * mobile menu's dialog moved to a chunk fetched on the first tap: public section routes 585,705 B,
 * `/[locale]/services/[service]` 573,466 B, `/[locale]/contact` 586,060 B, `/admin` 465,801 B, `/admin/preview`
 * 1,090,038 B.
 *
 * Headroom: public routes + 4 KiB (12 KiB until 2026-11-12). What is left in a public page is mostly the Next/React framework (~454 KB).
 * History before plan 36 (plan 34's 1.0-1.3 MB baselines and their raises) and the `/admin` and `/admin/preview`
 * budgets (dropped in plan 62, when client builds stopped containing them) are in git. A budget raise needs a
 * written reason in the commit message.
 *
 * Usage: npm run build && node scripts/bundle-budget.mjs
 *        node scripts/bundle-budget.mjs <stats.json> [out dir]   (to check some other build)
 * Run by CI after the build (the "Bundle budget" step of .github/workflows/ci.yml) and by the orchestrator
 * after each wave's build.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_ROOT = fileURLToPath(new URL("..", import.meta.url));
const STATS = path.resolve(process.argv[2] ?? path.join(SCRIPT_ROOT, ".next/diagnostics/route-bundle-stats.json"));
const OUT_DIR = path.resolve(process.argv[3] ?? path.join(SCRIPT_ROOT, "out"));
const LOCALES = ["en", "el"];
const KIB = 1024;

// Raised 2026-10-08 (plan 42 phase 1, +≈20 KB raw / ≈7 KB over the old headroom): the three optional phone menus
// («Μπάρα», «Καρτέλες», «Πάνω μπάρα») and the size wrapper ship in the navbar's client code. Lazy-loading them was
// tried and dropped: the golden tests could no longer draw those menus. Trimming site JavaScript is a listed later task.
// Lowered 2026-10-08 (plan 43, `perf/p43-site-js`): the message catalogues are precompiled at build time, so the ICU
// message parser left the browser (−31.9 KB), and the intro video player stopped pulling in the content path rules
// (−5.5 KB). Public pages went from 606,191 B to 568,669 B and the service page from 591,624 B to 559,865 B; the
// editor's frame dropped to 902,787 B. What is left is the Next/React framework (457,472 B) plus ≈111 KB of site code.
// Lowered 2026-11-12 (plan 42 audit item 7, `perf/p42-js`): public pages went from 573,609 B to 523,809 B and the service
// page from 563,490 B to 514,659 B (the framework floor is 457,659 B). The phone bar, top bar, tab bar, quick-actions bar,
// cookie banner, analytics beacon and pop-up opener load in their own chunks (−18.4 KB), and the header, the cookie banner,
// the consent card and the error page no longer import tailwind-merge, class-variance-authority or the Slot (−31.4 KB;
// `src/lib/class-names.test.ts` fails when one does again). The headroom is 4 KiB now, not 12: the gain is not ours to give back.
// Raised 2026-11-17 (RS-SITE-LOOK-01, +512 B on the public section and contact pages): the entrance animations of RS-ANIM-03..08
// had used the whole 4 KiB (main 4880639e: 527,886 B of 527,905 B), and the section focus adds its lazy loader to every
// page that may draw sections (+256 B; the focus code itself loads only on a site that turns it on). The service page is unchanged.
// Raised 2026-11-17 (RS-HEADER-POLISH, +3 KiB on every public page): the header now measures its row in the browser and
// picks the shape that fits (name and menu, logo and menu, burger), so no menu label or name ever wraps (`header-fit.ts`,
// about 2.6 KB on every page with a header). The headroom stays 4 KiB.
// Raised 2026-11-18 (RS-SECTION-LOOK-2, +512 B on the service page): the service page bands its blocks and draws the
// section focus, whose loader now also renders the `<noscript>` style that keeps every section sharp without JavaScript
// (the service page was 15 B over). The headroom stays 4 KiB.
// Raised 2026-11-18 (RS-SECTION-LOOK-2, +512 B on the public section and contact pages): no code reaches the browser, but
// Turbopack now puts the shared lazy-loader stubs in a chunk of their own (12,251 B became 1,119 B + 11,246 B: one more chunk
// wrapper, +114 B; the pages were 19 B over). The headroom stays 4 KiB.
// Measured differently 2026-11-19 (RS-REFACTOR-01): a budgeted route's number is now what its heaviest built page really loads, its
// scripts plus the chunks its HTML preloads (`loadedScriptBytes`), not only the first-load chunks. The contact page preloads its
// form chunks (zod and the form resolver 151,736 B, the toast library 45,122 B: 224 KB the budget never saw), and the home page
// preloads 44,996 B of lazy chunks. After the contact form lost zod and its second copy of the toast library (613,433 B, was
// 755,867 B) the baselines are those measured numbers: `homePage` 576,764 B and `contactPage` 613,433 B (+65 B each after the toast wrapper's chunk
// reference moved, so 576,829 B and 613,498 B). The section pages
// (+19 B) and the service page (+19 B) stay within their old baselines + headroom, so those baselines are unchanged.
// Raised 2026-11-21 (UXF-36, +1 KiB on the public section and service pages): the language switch now keeps the page's #hash
// on a click and names its language, and the announcement bar remembers a dismissal per announcement text across tabs
// (`announcement.ts`); both run on every public page (the section pages were 449 B over, the service page 526 B). The
// home and contact pages stay within their headroom. The headroom stays 4 KiB.
// Raised 2026-11-21 (UXF-37 and UXF-39, +3 KiB on the public section and contact pages, +1 KiB on the service page): links
// that open a new tab say so to a screen reader (the header's booking button, the phone bar's chip, rich-text links), the
// opening hours show today and whether the office is open now from the visitor's clock, and the map keeps its address
// placeholder under the frame (`MapBox`). The section pages were 2,450 B over, the contact page 2,156 B, the service page
// 759 B. The home page stays within its headroom. The headroom stays 4 KiB.
// Raised 2026-11-22 (UXF2-B6-A/B/C/D and UXF3, +3 KiB on the home, public section and contact pages, +1 KiB on the service
// page): the forms' field hints and privacy link, the open-now line that names the next change and the Owner's closed days,
// the footer's language link, the carousel's stop button, the review dates in words, and the print helper that opens folded
// answers on paper (`print-open-details.tsx`) run on every public page. Measured on main 5d39f5a4: the home page was 2,538 B
// over, the section pages 2,019 B, the contact page 2,076 B, the service page 638 B. The headroom stays 4 KiB.
// Raised again 2026-11-22 (UXF3-C14-V, +1 KiB on the home and service pages): the print helper and the closures' «έως και»
// line merged after that measured build. Measured on main 1246dae7: the home page was 408 B over, the service page 556 B.
// The headroom stays 4 KiB.
// Raised 2026-11-29 (final review, +512 B on the contact page): the form's send-error summary takes the page's heading
// level (h2 under a section that draws the h1, else h3), so a failed send no longer skips a level. Measured on main
// d79a3edc: the contact page was 34 B over. The headroom stays 4 KiB.
// Raised 2026-12-01 (live test fixes, +1.5 KiB on the home and public section pages, +2 KiB on the contact page, +2.5 KiB on
// the service page): every page's error boundaries now fetch a code file that failed to load right after a publish past the
// browser's cache and reload once (`chunk-recovery.ts`), and the phone bar draws its icon over one short line. Measured on
// main dca27815: the home page was 1,418 B over, the section pages 1,347 B, the contact page 1,630 B, the service page
// 2,081 B. The headroom stays 4 KiB.
// Raised 2026-12-03 (+512 B on the home and public section pages): the fixes of audits RS-AUD-20, -15 and -06 (pushed
// at 90d0b4f0) grew every public page's script a little. Measured by CI on 90d0b4f0, and the same on 12fa4721 (the
// RS-AUD-01 fixes add no site script): the home page was 233 B over, the section pages 219 B. The headroom stays 4 KiB.
// Raised 2026-12-04 (RS-AUD-02, +512 B on the contact page): the content schema's new check of blog category and tag
// names (`isWindowsSafeFileName`, AUD-02-d-003) ships with the schema the contact form loads. Measured by CI on main
// 31388ad2 and locally: the contact page was 93 B over. The headroom stays 4 KiB.
// Raised 2026-12-04 (RS-AUD-03, +128 B on the home and public section pages): long words now wrap inside their boxes
// (`min-w-0`, `[overflow-wrap:anywhere]`, wrapping button labels), and those class names ship in the pages' scripts.
// Measured locally on main 371acfa1: the home page was 54 B over, the section pages 40 B. The headroom stays 4 KiB.
// Raised 2026-12-05 (RS-AUD-05, +1 KiB on the contact page): the contact form holds a field's blur check until a press
// settles (`blur-check-gate.ts`, AUD-05-b-001), names the length limit in its too-long line (AUD-05-b-002) and shows the
// office's phone and e-mail under a failed send (AUD-05-b-004). Measured locally on main 65e06caf: the contact page was
// 590 B over. The headroom stays 4 KiB.
// Raised 2026-12-05 (RS-AUD-10, +128 B on the home and public section pages): the header's home link is a 44 px target
// (AUD-10-a-004) and the phone menu scrolls as one on a short screen (AUD-10-a-007); those class names ship in the pages'
// scripts. Measured locally on main a8efa544: the home page was 7 B over, the section pages 7 B under. The headroom stays 4 KiB.
// Raised 2026-12-05 (RS-AUD-12, +128 B on the home page): a review quote measures its clamp again when its box changes,
// so a zoom or text-spacing change after load keeps its «Περισσότερα» (AUD-12-e-001, a ResizeObserver in quote-text.tsx).
// Measured locally on main 1283e4e9: the home page was 5 B over. The headroom stays 4 KiB.
// Raised again 2026-12-05 (RS-AUD-12 round 2, +256 B on the home and public section pages, +128 B on contact): a style
// added after load (letter spacing alone) also re-measures the quote (a MutationObserver); the quote's code ships in the
// shared first-load script (+234 B). Measured locally on main 472cdac1: section pages 225 B over, home 111 B, contact 7 B.
// The headroom stays 4 KiB.
// Raised 2026-12-05 (RS-CODE-COMP, +2.5 KiB on the home and contact pages, +2 KiB on the public section pages, +1.5 KiB
// on the service page): long site components (header, footer, sections, carousel, newsletter fields, section focus) were
// split into small single-purpose parts with the same output; each part is one more function and one more props object
// in the pages' scripts. Measured by CI on main e7390607: the home page was 2,341 B over, the section pages 1,545 B, the
// contact page 2,201 B, the service page 1,465 B. The headroom stays 4 KiB.
const BASELINE = {
  homePage: 576_829 + 4 * KIB + 1536 + 512 + 128 + 128 + 128 + 256 + 2560,
  publicSections: 532_001 + 3 * KIB + 1536 + 512 + 128 + 128 + 256 + 2048,
  servicePage: 520_291 + 2 * KIB + 2560 + 1536,
  contactPage: 616_570 + 3 * KIB + 512 + 2048 + 512 + KIB + 128 + 2560,
};

const PUBLIC_HEADROOM = 4 * KIB;

/** route → [max bytes, why]. */
const BUDGETS = new Map([
  ["/[locale]", [BASELINE.homePage + PUBLIC_HEADROOM, "baseline + 4 KiB"]],
  ["/[locale]/[slug]", [BASELINE.publicSections + PUBLIC_HEADROOM, "baseline + 4 KiB"]],
  ["/[locale]/privacy", [BASELINE.publicSections + PUBLIC_HEADROOM, "baseline + 4 KiB"]],
  ["/[locale]/contact", [BASELINE.contactPage + PUBLIC_HEADROOM, "baseline + 4 KiB"]],
  ["/[locale]/services/[service]", [BASELINE.servicePage + PUBLIC_HEADROOM, "baseline + 4 KiB"]],
]);

if (!fs.existsSync(STATS)) {
  console.error(`bundle-budget: no ${path.relative(process.cwd(), STATS)} — run \`npm run build\` first.`);
  process.exit(1);
}

/** @type {{ route: string; firstLoadUncompressedJsBytes: number }[]} */
const rows = JSON.parse(fs.readFileSync(STATS, "utf8"));
if (!Array.isArray(rows)) {
  console.error("bundle-budget: route-bundle-stats.json is not the array this script expects.");
  process.exit(1);
}

const bytes = new Map(rows.map((row) => [row.route, row.firstLoadUncompressedJsBytes]));
const fmt = (n) => n.toLocaleString("en-US").padStart(11);
const failures = [];

/** The page names that have a route of their own in the stats file (`/[locale]/about`, `/[locale]/contact`, `/[locale]/blog`, …): `/[locale]/[slug]` does not draw them. */
const FIXED_PAGE_NAMES = new Set(
  [...bytes.keys()].map((route) => route.match(/^\/\[locale\]\/([^/[\]]+)$/)?.[1]).filter((name) => name !== undefined),
);

/** The built `.html` files, in `OUT_DIR`, that a route draws: every locale, every page of that route. */
function builtPagesOf(route) {
  const pages = [];
  for (const locale of LOCALES) {
    const folder = path.join(OUT_DIR, locale);
    const inFolder = (subfolder) => {
      const directory = path.join(folder, subfolder);
      if (!fs.existsSync(directory)) return [];
      return fs.readdirSync(directory).filter((name) => name.endsWith(".html")).map((name) => path.join(directory, name));
    };
    if (route === "/[locale]") pages.push(path.join(OUT_DIR, `${locale}.html`));
    else if (route === "/[locale]/contact") pages.push(path.join(folder, "contact.html"));
    else if (route === "/[locale]/privacy") pages.push(path.join(folder, "privacy.html"));
    else if (route === "/[locale]/[slug]") pages.push(...inFolder("").filter((file) => !FIXED_PAGE_NAMES.has(path.basename(file, ".html"))));
    else if (route === "/[locale]/services/[service]") pages.push(...inFolder("services"));
  }
  return pages.filter((file) => fs.existsSync(file));
}

/**
 * The JavaScript a page really loads: the scripts of its HTML and the chunks it preloads (`<link rel="preload"
 * as="script">`, `modulepreload`), without the `noModule` polyfill that modern browsers skip. The firstLoad number of
 * `route-bundle-stats.json` counts only the first group, so the form's chunks, which the contact page preloads, were
 * never in a budget. Returns `{ bytes, missing }`: the summed size of each distinct chunk, and chunks the page names
 * that `OUT_DIR` does not hold.
 */
function loadedScriptBytes(htmlFile) {
  const html = fs.readFileSync(htmlFile, "utf8");
  const chunkUrls = new Set();
  for (const match of html.matchAll(/<(script|link)\b[^>]*>/g)) {
    const [tag, name] = [match[0], match[1]];
    const attribute = (attributeName) => tag.match(new RegExp(`\\s${attributeName}="([^"]*)"`))?.[1];
    if (name === "script") {
      if (/\snoModule\b/i.test(tag)) continue;
      const source = attribute("src");
      if (source) chunkUrls.add(source);
      continue;
    }
    const rel = attribute("rel");
    const isScriptPreload = (rel === "preload" && attribute("as") === "script") || rel === "modulepreload";
    const href = attribute("href");
    if (isScriptPreload && href) chunkUrls.add(href);
  }
  let total = 0;
  const missing = [];
  for (const url of chunkUrls) {
    const pathname = url.split(/[?#]/)[0];
    if (!pathname.endsWith(".js")) continue;
    const file = path.join(OUT_DIR, decodeURIComponent(pathname));
    if (fs.existsSync(file)) total += fs.statSync(file).size;
    else missing.push(url);
  }
  return { bytes: total, missing };
}

/** The most JavaScript any built page of `route` loads: `{ bytes, page }`, or null when the build holds no such page. */
function heaviestPageOf(route) {
  let heaviest = null;
  for (const page of builtPagesOf(route)) {
    const { bytes: pageBytes, missing } = loadedScriptBytes(page);
    if (missing.length > 0) failures.push(`${path.relative(OUT_DIR, page)}: names chunks that ${path.basename(OUT_DIR)}/ does not hold (${missing.join(", ")})`);
    if (!heaviest || pageBytes > heaviest.bytes) heaviest = { bytes: pageBytes, page: path.relative(OUT_DIR, page).replaceAll("\\", "/") };
  }
  return heaviest;
}

/** Client sites ship no editor (plan 62): `/admin` and everything below it must be absent from the build. */
const isEditorRoute = (route) => route === "/admin" || route.startsWith("/admin/");

console.log("bundle-budget: uncompressed JS per route (first-load chunks, and for a budgeted route what its heaviest page loads: scripts and preloads, no noModule)");
for (const route of [...bytes.keys()].sort()) {
  const firstLoad = bytes.get(route);
  const budget = BUDGETS.get(route);
  const loaded = budget ? heaviestPageOf(route) : null;
  const size = loaded ? Math.max(firstLoad, loaded.bytes) : firstLoad;
  const mark = budget ? (size <= budget[0] ? "ok  " : "OVER") : "    ";
  const detail = loaded ? `  [first-load ${fmt(firstLoad).trim()} B; page ${loaded.page} loads ${fmt(loaded.bytes).trim()} B]` : "";
  console.log(`  ${mark} ${fmt(size)} B  ${route}${budget ? `  (budget ${fmt(budget[0]).trim()} B: ${budget[1]})` : ""}${detail}`);
  if (budget && size > budget[0]) failures.push(`${route}: ${size} B > ${budget[0]} B (${budget[1]})`);
  if (loaded && loaded.bytes < firstLoad) failures.push(`${route}: ${loaded.page} loads ${loaded.bytes} B, fewer than the route's first-load chunks (${firstLoad} B): the page and the stats file are from different builds`);
  if (budget && !loaded) failures.push(`${route}: no built page found in ${path.basename(OUT_DIR)}/ — run \`npm run build\` first.`);
}
for (const route of BUDGETS.keys()) {
  if (!bytes.has(route)) failures.push(`${route}: missing from ${path.basename(STATS)}`);
}
for (const route of bytes.keys()) {
  if (isEditorRoute(route)) failures.push(`${route}: an editor route in a client build (client sites ship no editor)`);
}

if (failures.length > 0) {
  console.error(`\nbundle-budget: ${failures.length} route(s) over budget, missing or not allowed:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`\nbundle-budget: every budgeted route is within budget (${BUDGETS.size} checked).`);
