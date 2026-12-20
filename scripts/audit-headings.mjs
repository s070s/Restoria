#!/usr/bin/env node
/**
 * Heading-outline check for the static export.
 *
 * Reads `out/` after a build and asserts, per page, that there is exactly one
 * `<h1>` and that no heading skips a level on the way down. Both are objective
 * defects rather than per-client judgement calls, so unlike `audit-content`
 * this one **exits non-zero** when it finds them.
 *
 * Why a script and not a one-off sweep: the last regression came from a shared
 * component (the footer's headings, and Radix's accordion hard-defaulting its
 * triggers to `h3`), so it reappeared on every page at once and on pages nobody
 * was editing at the time. A per-page assertion over the built HTML is the only
 * thing that catches that.
 *
 * Usage: npm run build && npm run audit-headings
 *        node scripts/audit-headings.mjs <dir>   (to check some other export)
 */
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve(process.argv[2] ?? "out");

if (!fs.existsSync(OUT)) {
  console.error("audit-headings: no out/ — run `npm run build` first.");
  process.exit(1);
}

/** Every .html file under out/, as paths relative to it. */
function pages(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) pages(full, acc);
    else if (entry.name.endsWith(".html")) acc.push(full);
  }
  return acc;
}

let failures = 0;
let redirects = 0;
let passthrough = 0;
const files = pages(OUT).sort();

for (const file of files) {
  const html = fs.readFileSync(file, "utf8");
  const route = path.relative(OUT, file).split(path.sep).join("/");

  // The root locale-redirect shim renders no content, so it has no outline to
  // check. Detected by its meta refresh rather than by filename.
  if (/<meta[^>]+http-equiv="refresh"/i.test(html)) {
    redirects++;
    continue;
  }

  // Next copies public/ into out/ verbatim, so a static .html asset dropped
  // there — a site-verification file, a vendor widget — would otherwise reach
  // this BLOCKING gate with no <h1> and turn CI permanently red for something
  // that is not a page.
  //
  // The discriminator is the framework runtime, not the presence of a <main>
  // or of any heading: every page Next renders links its own /_next/ assets,
  // while a hand-dropped file does not. Keying off <main> instead would have
  // quietly exempted 404.html and _not-found.html, which are real pages this
  // gate should keep watching; keying off "has no headings" would exempt
  // exactly the regression the gate exists to catch.
  if (!html.includes("/_next/")) {
    passthrough++;
    continue;
  }

  const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
  const problems = [];

  const h1s = levels.filter((l) => l === 1).length;
  if (h1s !== 1) problems.push(`${h1s} <h1> (expected exactly 1)`);
  if (levels.length > 0 && levels[0] !== 1) {
    problems.push(`starts at <h${levels[0]}>`);
  }
  for (let i = 1; i < levels.length; i++) {
    if (levels[i] > levels[i - 1] + 1) {
      problems.push(`skips <h${levels[i - 1]}> \u2192 <h${levels[i]}>`);
    }
  }

  if (problems.length > 0) {
    failures++;
    console.log(`FAIL  ${route}`);
    console.log(`      outline: ${levels.map((l) => `h${l}`).join(" ")}`);
    for (const p of [...new Set(problems)]) console.log(`      - ${p}`);
  }
}

const checked = files.length - redirects - passthrough;
console.log(
  `\nHeading outline: ${checked} page(s) checked, ${redirects} redirect shim(s) and ` +
    `${passthrough} non-page file(s) skipped, ${failures} with problems.`,
);
process.exit(failures > 0 ? 1 : 0);
