import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

/**
 * The editor's preview follows the site's route rules. Apart from `page-routes.test.ts` because it reads the editor's
 * source, which a site repository does not carry (`scripts/site-keep-set.mjs`).
 */

const read = (...parts: string[]) => fs.readFileSync(path.resolve(...parts), "utf8").replace(/\r\n/g, "\n");

test("/admin/preview decides what renders for real with the shared rule and frame, not one of its own", () => {
  const preview = read("src", "app", "admin", "preview", "PreviewApp.tsx");
  assert.ok(preview.includes("isSectionBuiltPage(page.slug, page.sections, SECTION_TYPE_SET)"));
  assert.ok(preview.includes("pageFrameClass(page.slug, page.sections)"));
  assert.ok(!preview.includes("rendersForReal"), "the preview's own rule is back");
  assert.doesNotMatch(preview, /\bregistry\[/, "the preview reads the registry to decide a page");
  assert.doesNotMatch(preview, /import\s*\{[^}]*\bregistry\b[^}]*\}\s*from\s*"@\/components\/sections"/);
});
