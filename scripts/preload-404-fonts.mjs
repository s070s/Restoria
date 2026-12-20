#!/usr/bin/env node
/**
 * Copies the home page's font preload tags into the 404 page (postbuild; AUD-13-b-003).
 *
 * Next 16 looks up global-not-found's font preloads under its layout path, but Turbopack files them under
 * `_not-found/page`, so the 404 page shipped none and its text swapped fonts late (AUD-13-b-003). The home page's
 * preload tags name the same files.
 *
 * A tag the 404 page already holds is not added again, so a second run changes nothing; a home page without font
 * preloads leaves the 404 page as it is.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SOURCE_PAGE = "index.html";
const NOT_FOUND_PAGES = ["404.html", "_not-found.html"];
const LINK_TAG = /<link\b[^>]*>/g;
const FONT_PRELOAD = /^(?=[^>]*\brel="preload")(?=[^>]*\bas="font")/;
const HEAD_START = /<head\b[^>]*>/;
const HEAD_END = "</head>";

/** Every `<link rel="preload" … as="font" …>` tag of `html`, in order. */
function fontPreloadTags(html) {
  return (html.match(LINK_TAG) ?? []).filter((tag) => FONT_PRELOAD.test(tag.slice("<link".length)));
}

/** `notFoundHtml` with the font preload tags of `sourceHtml` it lacks, before its first head link (or `</head>`). */
export function withFontPreloads(notFoundHtml, sourceHtml) {
  const missing = fontPreloadTags(sourceHtml).filter((tag) => !notFoundHtml.includes(tag));
  if (missing.length === 0) return notFoundHtml;
  const head = HEAD_START.exec(notFoundHtml);
  if (!head) return notFoundHtml;
  const headBodyStart = head.index + head[0].length;
  const headEnd = notFoundHtml.indexOf(HEAD_END, headBodyStart);
  if (headEnd === -1) return notFoundHtml;
  const firstLink = notFoundHtml.indexOf("<link", headBodyStart);
  const insertAt = firstLink !== -1 && firstLink < headEnd ? firstLink : headEnd;
  return notFoundHtml.slice(0, insertAt) + missing.join("") + notFoundHtml.slice(insertAt);
}

function main() {
  const outDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "out");
  const sourcePath = join(outDir, SOURCE_PAGE);
  if (!existsSync(sourcePath)) {
    console.error("No out/index.html — run `next build` first.");
    process.exit(1);
  }
  const sourceHtml = readFileSync(sourcePath, "utf8");
  let added = 0;
  for (const name of NOT_FOUND_PAGES) {
    const path = join(outDir, name);
    if (!existsSync(path)) continue;
    const original = readFileSync(path, "utf8");
    const updated = withFontPreloads(original, sourceHtml);
    if (updated === original) continue;
    added += fontPreloadTags(updated).length - fontPreloadTags(original).length;
    writeFileSync(path, updated);
  }
  console.log(`preload-404-fonts: added ${added} font preload tag(s) to the 404 page`);
}

// Only when run as a script: a test imports the function without touching out/.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
