/**
 * Emit `out/_redirects` (plan 20 task 11) from `content.json`'s `redirects`
 * array — Cloudflare's Pages-inherited `/from /to 301` syntax, one line per
 * complete entry — and, first, the rule that sends the bare address `/` to the
 * default language's home (`/ /el 302`, plan 40 A15): the host answers it
 * before any page or script loads, so the visitor never waits for the
 * meta-refresh page `src/app/(root-redirect)/page.tsx`, which stays as the fallback for a host
 * that ignores this file. The file therefore always exists. A site that has a
 * row of its own for `/` keeps it, and the automatic line is left out. Last come
 * the permanent language-less page rules (`localeLessRedirectLines`: `/contact` → `/el/contact`, SEO-22; with the blog on also `/blog` and `/blog/*`, AUD-06-b-003) and the
 * permanent clean-address rules (`CLEAN_ADDRESS_REDIRECT_LINES`, SITE-012).
 *
 * Runs as `postbuild`, so `npm run build` covers it — after
 * `prune-disabled-pages.mjs`, though the two don't depend on each other.
 *
 *   npm run emit-redirects
 *   npx tsx scripts/emit-redirects.mjs [<repo-root>]   (the tests use the root argument)
 *
 * Runs through tsx, not bare node, so it can import `src/i18n/routing.ts` —
 * the single source of truth for the locale set — like
 * `prune-disabled-pages.mjs` already does.
 *
 * SPEC.md §6.5 lists 301 redirects as a standard feature; the static export
 * has no server-side redirect capability beyond this file. UNVERIFIED under
 * this repo's unified Workers static-assets flow specifically — only
 * `_headers` has been empirically proven working so far (plan 20 §4).
 * Re-verify `out/_redirects` is actually honored after the next real deploy
 * that uses this file (`curl -I https://<site>/` answers 302 with
 * `location: /el`); a passing build only proves the file was written
 * correctly, not that Cloudflare serves it.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { routing } from "../src/i18n/routing.ts";
import {
  CLEAN_ADDRESS_REDIRECT_LINES,
  MAX_DYNAMIC_REDIRECTS,
  MAX_REDIRECT_LINE_LENGTH,
  localeLessRedirectLines,
  MAX_STATIC_REDIRECTS,
  redirectCollisions,
  redirectLimits,
  redirectRule,
  redirectsRoot,
  rootRedirectLine,
} from "../src/lib/redirect-check.ts";

// An optional first argument overrides the repo root (the tests run this script against a temp directory).
const root = process.argv[2] ? resolve(process.argv[2]) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "out");
const outFile = join(outDir, "_redirects");

if (!existsSync(outDir)) {
  console.error("No out/ directory — run `next build` first.");
  process.exit(1);
}

const content = JSON.parse(
  readFileSync(join(root, "content", "content.json"), "utf8"),
);

const redirects = content.redirects ?? [];

/*
 * Self-redirect loop guard (plan 20 task 11 step 3): a `redirects[].from`
 * that equals — white space around it aside, since Cloudflare's parser trims
 * each line — a live, enabled page's own canonical path would have
 * Cloudflare redirect a real page away from itself. The rule itself is
 * `src/lib/redirect-check.ts` — the one the editor holds «Δημοσίευση» back
 * with (plan 34), so the two cannot disagree: every enabled page, and every
 * service page (`/<locale>/services/<slug>`, plan 33 — not a `pages[]` entry;
 * live whenever the document is a doctor's with services, whether or not a
 * `services` page exists; with no services the URL is a 404 and may be
 * redirected). A `from` is matched as Cloudflare matches it: a pattern
 * (`/*`, `/el/*`, `/el/:page`) that covers a live page is refused as well,
 * and so is a redirect over the editor's own address (`/admin`), which
 * would lock the owner out of the one place the row is taken back from,
 * and one over the folder of the site's own files (`/_next/`): the host
 * runs the redirects before it looks for a file, so every page, and the
 * editor, would lose its scripts and styles.
 */
const conflicts = redirectCollisions(content, routing.locales);
if (conflicts.length > 0) {
  console.error(
    "emit-redirects: refusing to build — redirects[].from takes over a live page's own path, the editor's, or the site's own files (/_next/):\n" +
      conflicts.map((r) => `  ${r.from} -> ${r.to}${r.path === r.from ? "" : `  (covers ${r.path})`}`).join("\n"),
  );
  process.exit(1);
}

/*
 * One line per rule (`redirectRule`): each end without the white space around
 * it — the same text the guard above compared. A row that is no rule (an
 * empty end, white space inside one: a row still being typed when the draft
 * was published) is left out and named, never written: Cloudflare splits a
 * line on white space, so its pieces could read as another rule.
 */
const lines = [];
const skipped = [];
for (const r of redirects) {
  const rule = redirectRule(r);
  if (rule) lines.push(`${rule.from} ${rule.to} ${r.permanent === false ? 302 : 301}`);
  else skipped.push(r);
}
if (skipped.length > 0) {
  console.warn(
    "emit-redirects: WARNING — left out, not a complete redirect (an empty path, or white space inside one):\n" +
      skipped.map((r) => `  ${JSON.stringify(r.from ?? "")} -> ${JSON.stringify(r.to ?? "")}`).join("\n"),
  );
}

/*
 * Rows the host will not apply (plan 40 A22): past its limits, a line too long, a path of a shape it drops. They
 * are still written — the host skips them with a warning only its own log shows — and named here, so the build log
 * says why a redirect does nothing. Never a failure: the editor and the publish check say the same.
 */
const IGNORED_WHY = {
  "static-limit": `over the limit of ${MAX_STATIC_REDIRECTS} rules without * or :name`,
  "dynamic-limit": `over the limit of ${MAX_DYNAMIC_REDIRECTS} rules with * or :name`,
  "too-long": `a line over ${MAX_REDIRECT_LINE_LENGTH} characters`,
  stars: "more than one * in the old path",
  names: "the same :name twice in the old path",
};
const { ignored } = redirectLimits(content);
if (ignored.length > 0) {
  console.warn(
    `emit-redirects: WARNING — the host will ignore ${ignored.length} redirect(s), so they do nothing:\n` +
      ignored.map((row) => `  redirect ${row.index + 1}: ${IGNORED_WHY[row.why]}`).join("\n"),
  );
}

// The bare address first, unless a row of the site answers it itself (a second rule for `/` would never apply).
const siteAnswersRoot = redirects.some(redirectsRoot);
const rootLine = siteAnswersRoot ? null : rootRedirectLine(routing.defaultLocale);
// The clean-address lines last (SITE-012): a site's own row for one of those addresses comes first and wins.
// The language-less address of every live page (SEO-22): after the site's own rows, which win for an address they name.
const localeLessLines = localeLessRedirectLines(
  content,
  routing.defaultLocale,
  redirects.flatMap((row) => redirectRule(row)?.from ?? []),
);
const written = [...(rootLine ? [rootLine] : []), ...lines, ...localeLessLines, ...CLEAN_ADDRESS_REDIRECT_LINES];
writeFileSync(outFile, written.join("\n") + "\n");
console.log(
  `emit-redirects: wrote ${lines.length} redirect(s)` +
    (rootLine ? ` and the root rule (${rootLine})` : ", the site's own rule for / included") +
    `, ${localeLessLines.length} language-less page rules and ${CLEAN_ADDRESS_REDIRECT_LINES.length} permanent clean-address rules to out/_redirects`,
);
