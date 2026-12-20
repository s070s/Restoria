import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { linkPrefetch } from "@/i18n/link";

/**
 * MEDIA-16 (audit 38): the editor's preview kept a `<link rel=preload as=image href=/media/logo.svg>` for the
 * ENGINE's own example logo — not the previewed site's, which the page shows from its own media path — and the
 * browser warned in the console that it was never used.
 *
 * The cause, read from the editor's build: the navbar's links asked the server for the built site's home page ahead of
 * time (`next/link` prefetches the links in view), and that page's payload (`el.rsc`) lists the preloads of the
 * page — among them `HL["/media/logo.svg","image",{"fetchPriority":"high"}]` — which the browser carries out as soon as
 * the payload arrives. Plan 39's PAGES-03 fix (`src/i18n/link.tsx`: no prefetch in the preview) removed the request, and with
 * it the preload; the audit's check of MEDIA-16 (6 October, 17:42) was made before that fix (23:31). Nothing else in
 * the sources creates an image preload (no `next/image`, no `ReactDOM.preload`).
 *
 * What the fix depends on is pinned here: every link of the site goes through the one wrapper that knows the preview.
 */

const SRC = resolve(process.cwd(), "src");
/** The folders whose components the preview draws: the site's own, and the preview frame's. */
const PREVIEW_TREE = [join(SRC, "components"), join(SRC, "app", "admin", "preview")];
/** The two modules whose `Link` prefetches whatever the preview is: only `src/i18n/link.tsx` may use them. */
const UNGUARDED_LINK = /from\s+["'](?:next\/link|next-intl\/navigation)["']/;
const IMAGE_PRELOAD = /ReactDOM\.preload|from\s+["']next\/image["']|rel=["']preload["']\s+as=["']image["']/;

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
    .map((name) => join(folder, name));
}

test("MEDIA-16: no component the preview draws imports next/link or next-intl's Link: every link is the preview-aware wrapper", () => {
  const files = PREVIEW_TREE.flatMap(sourceFiles);
  assert.ok(files.length > 50, "the scan reads the site's components");
  const unguarded = files.filter((file) => UNGUARDED_LINK.test(readFileSync(file, "utf8")));
  assert.deepEqual(unguarded, [], "import { Link } from \"@/i18n/navigation\" instead: it does not prefetch in the preview");
  assert.equal(linkPrefetch(true, undefined), false, "inside the preview a link asks for no page ahead of time");
});

test("MEDIA-16: nothing in the preview's tree preloads an image on its own", () => {
  const preloading = PREVIEW_TREE.flatMap(sourceFiles).filter((file) => IMAGE_PRELOAD.test(readFileSync(file, "utf8")));
  // A preload added on purpose must not run in the preview (`useEditorSurface()`), or it names the example's file, not the site's.
  assert.deepEqual(preloading, []);
});
