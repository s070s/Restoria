import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { FIXED_ROUTE_SLUGS } from "@/lib/page-rules";

/**
 * Wiring guards for "preview = site" (engine-doctor-parity spec §4.6): the
 * page rules in `src/lib/page-rules.ts` are the ONLY implementation the routes
 * and `/admin/preview` use. The rules themselves are tested in
 * `page-rules.test.ts`; a route or the preview quietly growing a rule of its
 * own again would pass every one of those, and no build runs in `npm test`,
 * so this reads the sources.
 */
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** A source file with its line endings normalised: the working tree is CRLF on Windows, LF in CI. */
function read(...parts: string[]): string {
  return fs.readFileSync(path.join(repoRoot, ...parts), "utf8").replace(/\r\n/g, "\n");
}

/** The source without its comments, so a sentence that names a function is not mistaken for a call. */
const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const routeSource = (segment: string) => read("src", "app", "[locale]", segment, "page.tsx");

/** The shared helper (`section-page.tsx`) each delegating route hands its page to: the rules those routes call live there. */
const SHARED_HELPER_OF_ROUTE: Record<string, "renderLegalPage" | "renderSectionPage"> = {
  privacy: "renderLegalPage",
  terms: "renderLegalPage",
  cookies: "renderLegalPage",
  about: "renderSectionPage",
  gallery: "renderSectionPage",
};

/** One helper of `section-page.tsx` (comments removed): from its `export function` (or `export async function`) up to the next export, so a guard cannot pass on another helper's code. */
function sharedHelperSource(name: string): string {
  const source = read("src", "app", "[locale]", "section-page.tsx");
  const asyncStart = source.indexOf(`export async function ${name}(`);
  const start = asyncStart >= 0 ? asyncStart : source.indexOf(`export function ${name}(`);
  assert.ok(start >= 0, `section-page.tsx has no exported function ${name}`);
  const next = source.indexOf("\nexport ", start + 1);
  return code(next < 0 ? source.slice(start) : source.slice(start, next));
}

/** The helper a route delegates to, or undefined when the route holds its own rules; a mapped route must name its own slug in the call. */
function delegatedHelper(slug: string): "renderLegalPage" | "renderSectionPage" | undefined {
  const helper = SHARED_HELPER_OF_ROUTE[slug];
  if (!helper) return undefined;
  assert.match(routeSource(slug), new RegExp(`${helper}\\(\\s*"${slug}"`), `${slug}/page.tsx does not call ${helper}("${slug}", …)`);
  return helper;
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

test("every fixed route checks the shared rule and renders section-built pages in the shared frame", () => {
  for (const slug of FIXED_ROUTE_SLUGS) {
    if (slug === "home") continue; // home always renders its sections; its <main> stays bare (next test)
    // A route that delegates (about, gallery, the legal pages) passes its slug on, and its own shared helper holds the rules.
    const helper = delegatedHelper(slug);
    const source = helper ? sharedHelperSource(helper) : routeSource(slug);
    const slugArgument = helper ? "slug" : `["']${slug}["']`;
    assert.match(source, new RegExp(`isSectionBuiltPage\\(\\s*${slugArgument}`), `${slug}/page.tsx does not call isSectionBuiltPage`);
    assert.ok(source.includes("SECTION_TYPE_SET"), `${slug}/page.tsx does not test against the registry's type set`);
    assert.match(source, new RegExp(`pageFrameClass\\(\\s*${slugArgument}\\s*\\)`), `${slug}/page.tsx does not use the shared frame`);
    assert.ok(source.includes("<SectionRenderer"), `${slug}/page.tsx does not render its sections`);
  }
});

test("the legal routes serve a page only from its sections — no section, no page — and never through the deleted LegalPage", () => {
  for (const slug of ["privacy", "terms", "cookies"]) {
    const source = routeSource(slug);
    assert.equal(delegatedHelper(slug), "renderLegalPage", `${slug}: the legal page is not drawn by the shared legal helper`);
    assert.ok(sharedHelperSource("renderLegalPage").includes("notFound()"), `${slug}: a page with no legal section must be a 404`);
    assert.ok(!source.includes("legal-page") && !source.includes("<LegalPage"), `${slug}: still imports LegalPage`);
  }
  assert.equal(fs.existsSync(path.join(repoRoot, "src", "components", "shared", "legal-page.tsx")), false);
});

test("About, Contact and Gallery serve a page only from its sections: no other layout to fall back to, a 404 instead", () => {
  for (const slug of ["about", "contact", "gallery"]) {
    const helper = delegatedHelper(slug);
    const source = helper ? sharedHelperSource(helper) : code(routeSource(slug));
    const slugArgument = helper ? "slug" : `"${slug}"`;
    assert.match(source, new RegExp(`if \\(!isSectionBuiltPage\\(${slugArgument}, page\\.sections, SECTION_TYPE_SET\\)\\) notFound\\(\\);`), slug);
    for (const gone of ["getShop(", "getGallery(", "hasOwnLayout", "getVertical("]) assert.ok(!source.includes(gone), `${slug}: ${gone}`);
  }
});

test("the [slug] route serves the shared rules' dynamic slugs, exports no other slug, and keeps the export valid with a placeholder", () => {
  const source = routeSource("[slug]");
  assert.match(source, /export const dynamicParams = false;/);
  assert.ok(source.includes("export function generateStaticParams"));
  assert.ok(source.includes("dynamicRouteSlugs("), "the slug list comes from page-rules");
  assert.ok(source.includes("PLACEHOLDER_SLUG"), "an empty list must fall back to the placeholder (an empty export list is a build error)");
  assert.ok(source.includes("pageFrameClass(slug)") && source.includes("isSectionBuiltPage(slug"));
});

test("the home route prints its <main> bare: the frame class is passed only when it is non-empty", () => {
  assert.ok(read("src", "app", "[locale]", "page.tsx").includes('<main className={pageFrameClass("home", page.sections) || undefined}>'));
});

test("the per-page legal reader is deleted and nothing reads it", () => {
  const needle = "getLegal" + "Pages";
  const hits = sourceFiles(path.join(repoRoot, "src")).filter((file) => fs.readFileSync(file, "utf8").includes(needle));
  assert.deepEqual(hits.map((file) => path.relative(repoRoot, file)), []);
});
