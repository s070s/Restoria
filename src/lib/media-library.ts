/**
 * Build-time listing of committed media (plan 15 task 13 / SPEC.md §3.5) —
 * reads `content/media/**` directly off disk the same way `src/lib/blog.ts`
 * reads `content/blog/` (Server Components run on Node during `next build`,
 * with full `fs` access — confirmed against
 * `node_modules/next/dist/docs/01-app/02-guides/static-exports.md`'s "Server
 * Components" section per this repo's `AGENTS.md`, not assumed; `blog.ts`'s
 * own docblock already establishes the same precedent for this repo).
 *
 * There is no dedicated GET-media-list endpoint (`functions/api/…`) yet —
 * nothing in this plan pack currently owns one — and `getContent()`
 * (`src/lib/content.ts`) has no file-listing capability at all; it only ever
 * parses `content.json`, never touches `content/media/` itself. This is
 * therefore the "add a minimal client-side listing" fork the p15-13 todo
 * names, done at BUILD time and baked into `/admin`'s static HTML via
 * `page.tsx` — the same data-freshness contract every other `/admin` field
 * already has (accurate as of the last build/publish; a file uploaded this
 * session shows up via the separate in-memory "staged" list `media-library.
 * tsx` owns, not this one, until a real Publish + rebuild lands it here).
 *
 * `content/media/_index.json` (`schema.ts`'s `MediaIndex`) is optional
 * per-file metadata (alt text, dimensions) merged in when present — a media
 * file with no entry there still lists, just with `null` for that metadata,
 * matching `schema.ts`'s own "purely additive, never a gate" contract for
 * that file.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { mediaOriginalUrl } from "@/lib/media-optimize";
import { MediaIndex, type Localized } from "@/lib/schema";

const DEFAULT_MEDIA_DIR = join(process.cwd(), "content", "media");

export interface MediaLibraryEntry {
  /** "content/media/menu/gyros.jpg" — the same relative path every
   *  `photo`/`logo`/… field in `content.json` stores, and what
   *  `isOptimizableRaster()`/`scripts/optimize-media.mjs` key off at build
   *  time. */
  path: string;
  /** The served URL for the original, unmodified file (`mediaOriginalUrl()`). */
  url: string;
  sizeBytes: number | null;
  alt: Localized | null;
  width: number | null;
  height: number | null;
}

/** A malformed `_index.json` is metadata-only breakage, never a reason to
 * fail the whole browse view — every file still lists, just without
 * alt/dimensions until the index is fixed by hand. */
function readMediaIndex(dir: string): MediaIndex {
  const indexPath = join(dir, "_index.json");
  if (!existsSync(indexPath)) return {};
  try {
    return MediaIndex.parse(JSON.parse(readFileSync(indexPath, "utf8")));
  } catch {
    return {};
  }
}

/**
 * Every file under `content/media/` except its own `_index.json` metadata —
 * mirrors `scripts/optimize-media.mjs`'s `listMediaFiles()` filter exactly
 * (kept as a second, independent copy rather than a shared import: that
 * script is a build tool invoked via `tsx`, outside Next's module graph,
 * and reaching into it from app code would be the wrong direction of
 * dependency).
 */
export function listMediaLibrary(dir: string = DEFAULT_MEDIA_DIR): MediaLibraryEntry[] {
  if (!existsSync(dir)) return [];
  const index = readMediaIndex(dir);
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== "_index.json")
    .map((entry) => {
      const abs = join(entry.parentPath, entry.name);
      const rel = relative(dir, abs).split("\\").join("/");
      const path = `content/media/${rel}`;
      const meta = index[path];
      let sizeBytes: number | null = null;
      try {
        sizeBytes = statSync(abs).size;
      } catch {
        sizeBytes = null;
      }
      return {
        path,
        url: mediaOriginalUrl(path),
        sizeBytes: meta?.sizeBytes ?? sizeBytes,
        alt: meta?.alt ?? null,
        width: meta?.width ?? null,
        height: meta?.height ?? null,
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}
