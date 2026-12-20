/**
 * The image variant cache of `scripts/optimize-media.mjs` (plan 40 F4, todo p30-05).
 *
 * Encoding every photo's AVIF and webp files is the whole cost of the media step, and a publish that only changed
 * a phone number changes no photo. So each photo's finished variants are kept in one folder per photo,
 * `.next/cache/restoria-media/<key>/`, and the next build copies them back instead of encoding again. The key is a
 * hash of the photo's own bytes plus everything else that decides what an encode writes (`mediaCacheKey`), so a
 * stale entry can never be served: anything that changed simply has another key and misses.
 *
 * Why `.next/cache`: it is the folder CI systems are told to keep between Next.js builds: GitHub's `actions/cache`
 * keeps it (`ci.yml`), and Cloudflare's build cache is documented to restore it (not yet seen working for this
 * folder, docs/developer/DEVELOPER-GUIDE/ §9 item 6). `npm run build` (`scripts/build-client.mjs`) clears `.next` before
 * every client build, and `clearNextFolder` below is how this folder survives that.
 *
 * Inside an entry the files are named `<width>.<format>` (`400.webp`) and a `manifest.json` lists them with the
 * photo's size. Neutral names, so the same photo saved under two names shares one entry. An entry is built in a
 * temporary folder and renamed into place, so a build that stops half way never leaves an entry that looks whole.
 *
 * Plain node and no sharp, so `src/lib/media-cache.test.ts` can run it on a temp folder.
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Part of every key. Bump it when what an entry holds changes in a way the key's other parts do not show: a new
 * encoder option written in the encode calls without being listed in `optimize-media.mjs`'s `CACHE_SETTINGS`, or a
 * new layout of an entry. Old entries then miss and the next run removes them.
 */
export const MEDIA_CACHE_VERSION = 1;

/** The folder inside `.next/cache` that holds the entries (the CI cache step names the same path). */
export const MEDIA_CACHE_FOLDER = "restoria-media";

const MANIFEST_FILE = "manifest.json";

/** What a cached variant file may be called (`400.webp`): the manifest is read from a restored cache, so it is not trusted to name any other path. */
const VARIANT_FILE_NAME = /^\d+\.[a-z0-9]+$/;

/** Makes the names of the temporary folders of one run different from each other. */
let temporaryFolderCount = 0;

export function mediaCacheDir(root) {
  return join(root, ".next", "cache", MEDIA_CACHE_FOLDER);
}

/**
 * The entry's name: a hash of the photo's bytes and of `settings`, everything else that changes the bytes of its
 * variants (the widths, the encoder options, the versions of sharp and its encoders). SHA-1 only because it is a
 * short folder name; nothing here depends on it being secure.
 */
export function mediaCacheKey(sourceBytes, settings) {
  return createHash("sha1")
    .update(`${MEDIA_CACHE_VERSION}|${JSON.stringify(settings)}|`)
    .update(sourceBytes)
    .digest("hex");
}

function isPositiveWhole(value) {
  return Number.isInteger(value) && value > 0;
}

/** Whether a parsed `manifest.json` holds what a whole entry needs. */
function isUsableManifest(manifest) {
  const files = manifest?.files;
  if (!Array.isArray(files) || files.length === 0) return false;
  if (!files.every((name) => typeof name === "string" && VARIANT_FILE_NAME.test(name))) return false;
  const size = manifest.dimensions;
  return size === null || (isPositiveWhole(size?.width) && isPositiveWhole(size?.height));
}

/**
 * The cached entry for `key`, `{ files, dimensions }`, or null when there is none or it is damaged (no manifest,
 * a manifest that cannot be read, a listed file missing): the caller then encodes the photo again.
 */
export function readCacheEntry(cacheDir, key) {
  const entryDir = join(cacheDir, key);
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(join(entryDir, MANIFEST_FILE), "utf8"));
  } catch {
    return null;
  }
  if (!isUsableManifest(manifest)) return null;
  const everyFileThere = manifest.files.every((name) => existsSync(join(entryDir, name)));
  return everyFileThere ? { files: manifest.files, dimensions: manifest.dimensions } : null;
}

/** Copies the entry's files to `<outputStem>-<name>`, where the encoder would have written them. Throws when a copy fails. */
export function copyCacheEntry(cacheDir, key, entry, outputStem) {
  mkdirSync(dirname(outputStem), { recursive: true });
  for (const name of entry.files) copyFileSync(join(cacheDir, key, name), `${outputStem}-${name}`);
}

/**
 * Keeps the variants just written to `<outputStem>-<name>` as the entry for `key`. Does nothing when a whole entry
 * is already there; replaces a damaged one. Throws when the folder cannot be written: the caller turns that into a
 * warning, because a missing cache must never fail a build.
 */
export function storeCacheEntry(cacheDir, key, entry, outputStem) {
  if (readCacheEntry(cacheDir, key)) return;

  const entryDir = join(cacheDir, key);
  const workDir = `${entryDir}.tmp-${process.pid}-${temporaryFolderCount++}`;
  try {
    mkdirSync(workDir, { recursive: true });
    for (const name of entry.files) copyFileSync(`${outputStem}-${name}`, join(workDir, name));
    const manifest = { files: entry.files, dimensions: entry.dimensions };
    writeFileSync(join(workDir, MANIFEST_FILE), `${JSON.stringify(manifest)}\n`);
    rmSync(entryDir, { recursive: true, force: true });
    renameSync(workDir, entryDir);
  } catch (error) {
    // The same photo saved twice at once: whichever copy got there first is whole, so that one stays.
    if (!readCacheEntry(cacheDir, key)) throw error;
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

/**
 * Deletes every entry this run did not use (`usedKeys`), plus leftovers of a run that stopped half way. Keeps the
 * folder as big as the photos the site has now, however many photos were swapped over the years. Returns how many
 * it removed.
 */
export function pruneCache(cacheDir, usedKeys) {
  if (!existsSync(cacheDir)) return 0;
  let removed = 0;
  for (const name of readdirSync(cacheDir)) {
    if (usedKeys.has(name)) continue;
    rmSync(join(cacheDir, name), { recursive: true, force: true });
    removed += 1;
  }
  return removed;
}

/** Deletes everything inside `folder` except the one item called `keptName`. */
function removeAllExcept(folder, keptName) {
  if (!existsSync(folder)) return;
  for (const name of readdirSync(folder)) {
    if (name !== keptName) rmSync(join(folder, name), { recursive: true, force: true });
  }
}

/**
 * What `scripts/build-client.mjs` does to `.next` before a client build: clears it (so no stale route types from a
 * `next dev` run survive) but keeps this cache, which is the only thing in it the next build needs. Next's own
 * build cache is still cleared, as it always was.
 */
export function clearNextFolder(root) {
  const nextFolder = join(root, ".next");
  removeAllExcept(nextFolder, "cache");
  removeAllExcept(join(nextFolder, "cache"), MEDIA_CACHE_FOLDER);
}
