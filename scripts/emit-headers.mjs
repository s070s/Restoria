/**
 * Emit `out/_headers` (plan 36 WP1, audit finding I1) from `public/_headers` plus `identity.noindex`.
 *
 * `public/_headers` is the template: every header the site sends, except the one that keeps search engines out.
 * While `identity.noindex` is true this script adds `X-Robots-Tag: noindex, nofollow` to the site-wide `/*`
 * rule; once it is false the line is simply not there. So the one switch in `content.json` now drives all three
 * noindex signals: the `<meta name="robots">` tag (`localeMetadata`, seo.ts), robots.txt's `Sitemap:` line
 * (`robotsPolicy`, seo.ts) and this header. Launch no longer needs a hand edit of `public/_headers`.
 *
 * Runs as `postbuild`, after `next build` has copied `public/_headers` into `out/`; it overwrites that copy.
 *
 *   node scripts/emit-headers.mjs [<repo-root>]   (the tests use the root argument)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** The header line added to the `/*` rule while the site is noindexed (two-space indent: Cloudflare's format). */
export const ROBOTS_HEADER_LINE = "  X-Robots-Tag: noindex, nofollow";

/** The site-wide rule the robots line goes under. */
const SITE_WIDE_RULE = "/*";

// Any X-Robots-Tag header line, set or detached; the template must not decide this itself.
const ROBOTS_LINE = /^\s+!?\s*X-Robots-Tag\b/i;

/**
 * The `_headers` text to publish: the template with any X-Robots-Tag line removed, and the robots line added under
 * `/*` when `noindex` is true. Keeps the template's own line ending.
 * @param {string} template the text of `public/_headers`
 * @param {boolean} noindex `identity.noindex`
 * @returns {string}
 */
export function buildHeadersFile(template, noindex) {
  const lineEnding = template.includes("\r\n") ? "\r\n" : "\n";
  // An old copy of the file (a client repo that kept its hand-written line) must not outvote the switch.
  const lines = template.split(/\r?\n/).filter((line) => !ROBOTS_LINE.test(line));
  if (!noindex) return lines.join(lineEnding);

  const ruleIndex = lines.findIndex((line) => line.trim() === SITE_WIDE_RULE && !/^\s/.test(line));
  if (ruleIndex === -1) {
    throw new Error(`public/_headers has no "${SITE_WIDE_RULE}" rule to put the noindex header under.`);
  }
  lines.splice(ruleIndex + 1, 0, ROBOTS_HEADER_LINE);
  return lines.join(lineEnding);
}

/**
 * Write `<root>/out/_headers` from `<root>/public/_headers` and `<root>/content/content.json`.
 * @param {string} root the repo root
 * @returns {{ noindex: boolean }}
 */
export function emitHeaders(root) {
  const outDir = join(root, "out");
  if (!existsSync(outDir)) throw new Error("No out/ directory — run `next build` first.");

  const content = JSON.parse(readFileSync(join(root, "content", "content.json"), "utf8"));
  // schema.ts defaults `identity.noindex` to false, so only an explicit true keeps the site out of search.
  const noindex = content.identity?.noindex === true;
  const template = readFileSync(join(root, "public", "_headers"), "utf8");
  writeFileSync(join(outDir, "_headers"), buildHeadersFile(template, noindex));
  return { noindex };
}

function main() {
  // An optional first argument overrides the repo root (the tests run this against a temp directory).
  const root = process.argv[2] ? resolve(process.argv[2]) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
  try {
    const { noindex } = emitHeaders(root);
    const state = noindex ? "with X-Robots-Tag: noindex (identity.noindex is true)" : "without X-Robots-Tag (indexable)";
    console.log(`emit-headers: wrote out/_headers ${state}`);
  } catch (error) {
    console.error(`emit-headers: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

// Only when run as a script: a test imports the functions without writing anything.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
