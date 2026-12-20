#!/usr/bin/env node
/**
 * Flatten Next's prefetch segment files in `out/` (postbuild; found by the editor live test 2026-10-04).
 *
 * The client router prefetches a page's segments as `<page dir>/__next.<segment path with "/" as ".">.txt`
 * (`convertSegmentPathToStaticExportFilename`, next/dist/shared/lib/segment-cache/segment-value-encoding.js), e.g.
 * `/el/__next.$d$locale.__PAGE__.txt`. The static export builds that name from the build folder's file list, which on
 * Windows is `\`-separated, so only the first `/` becomes a dot: the file lands as the FOLDER `__next.$d$locale` holding
 * `__PAGE__.txt`, and every page of a local Windows build answers the prefetch with a 404. Linux builds (Cloudflare
 * Workers Builds) are right already; there this finds no such folder and changes nothing.
 *
 * Each file under a `__next.*` folder moves to the flat name the client asks for, and the emptied folders go.
 *
 * Then the `$` goes (plan 45, C7). Cloudflare answers a path holding `$` with a 307 to its `%24` spelling, so every
 * prefetch cost two requests. The client router's one line that builds the file name (minified into a chunk) also
 * turns `$` into `~`, which Cloudflare serves as it is, and each `$` file gets a `~` copy. The `$` files stay: a
 * returning visitor's browser may hold the old chunk (same name, cached for a year) and still asks for them. When the
 * line is not found (a Next upgrade changed it), nothing is changed and the build says so.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SEGMENT_PREFIX = "__next.";
/** The character Cloudflare redirects, and the one used instead (unreserved, never produced by Next's encoding). */
const REDIRECTED_CHARACTER = "$";
const SAFE_CHARACTER = "~";
/**
 * Next's `convertSegmentPathToStaticExportFilename` as minified into the client chunk, e.g.
 * `__next${e.replace(/\//g,".")}.txt` in backticks (next/dist/shared/lib/segment-cache/segment-value-encoding.js).
 * Group 1 is the minified variable. An already patched line no longer matches, so a second run changes nothing.
 */
const CLIENT_SEGMENT_NAME = /`__next\$\{([A-Za-z_$][\w$]*)\.replace\(\/\\\/\/g,"\."\)\}\.txt`/g;
/** Marks a chunk that may hold the line, so most chunks are not searched with the pattern at all. */
const CLIENT_SEGMENT_MARK = "`__next${";

/** `__next.$d$locale` + ["contact", "__PAGE__.txt"] → `__next.$d$locale.contact.__PAGE__.txt`. */
export function flatSegmentName(folderName, relativeParts) {
  return [folderName, ...relativeParts].join(".");
}

/** Every file under `dir`, as path parts relative to it. */
function filesUnder(dir, parts = []) {
  const found = [];
  for (const entry of readdirSync(join(dir, ...parts), { withFileTypes: true })) {
    const next = [...parts, entry.name];
    if (entry.isDirectory()) found.push(...filesUnder(dir, next));
    else found.push(next);
  }
  return found;
}

/** Flattens every `__next.*` folder below `outDir`; returns how many files moved. */
export function flattenSegmentFolders(outDir) {
  let moved = 0;
  for (const entry of readdirSync(outDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const folder = join(outDir, entry.name);
    if (!entry.name.startsWith(SEGMENT_PREFIX)) {
      moved += flattenSegmentFolders(folder);
      continue;
    }
    for (const parts of filesUnder(folder)) {
      const target = join(outDir, flatSegmentName(entry.name, parts));
      mkdirSync(dirname(target), { recursive: true });
      renameSync(join(folder, ...parts), target);
      moved += 1;
    }
    rmSync(folder, { recursive: true, force: true });
  }
  return moved;
}

/** A segment file name without `$`: `__next.$d$locale.txt` → `__next.~d~locale.txt`. */
export function safeSegmentName(name) {
  return name.replaceAll(REDIRECTED_CHARACTER, SAFE_CHARACTER);
}

/** `source` with the client's segment file name line also replacing `$`; `count` = how many lines changed. */
export function patchClientSegmentNames(source) {
  let count = 0;
  const patched = source.replace(CLIENT_SEGMENT_NAME, (_match, variable) => {
    count += 1;
    // A regular expression, not `replaceAll`, so even an older browser runs the patched line.
    const replaceDollar = `.replace(/\\${REDIRECTED_CHARACTER}/g,"${SAFE_CHARACTER}")`;
    return "`__next${" + variable + '.replace(/\\//g,".")' + replaceDollar + "}.txt`";
  });
  return { source: patched, count };
}

/** Every file below `dir` whose name passes `wanted`, as full paths. */
function filesWhere(dir, wanted) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...filesWhere(path, wanted));
    else if (wanted(entry.name)) found.push(path);
  }
  return found;
}

/** Patches the client router's chunks in `out/_next/static/chunks`; returns how many lines changed. */
export function patchClientChunks(outDir) {
  const chunksDir = join(outDir, "_next", "static", "chunks");
  if (!existsSync(chunksDir)) return 0;
  let changed = 0;
  for (const file of filesWhere(chunksDir, (name) => name.endsWith(".js"))) {
    const original = readFileSync(file, "utf8");
    if (!original.includes(CLIENT_SEGMENT_MARK)) continue;
    const { source, count } = patchClientSegmentNames(original);
    if (count === 0) continue;
    writeFileSync(file, source);
    changed += count;
  }
  return changed;
}

/** Copies every `__next.*` file whose name holds `$` to its `~` name; returns how many were copied. */
export function copySegmentFilesWithoutDollar(outDir) {
  const withDollar = filesWhere(outDir, (name) => name.startsWith(SEGMENT_PREFIX) && name.includes(REDIRECTED_CHARACTER));
  for (const file of withDollar) copyFileSync(file, join(dirname(file), safeSegmentName(basename(file))));
  return withDollar.length;
}

function main() {
  const outDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "out");
  if (!existsSync(outDir) || !statSync(outDir).isDirectory()) {
    console.error("No out/ directory — run `next build` first.");
    process.exit(1);
  }
  const moved = flattenSegmentFolders(outDir);
  console.log(`flatten-segment-files: ${moved === 0 ? "nothing to flatten" : `flattened ${moved} prefetch segment file(s)`}`);
  const patched = patchClientChunks(outDir);
  if (patched === 0) {
    console.warn("flatten-segment-files: WARNING the client router's segment file name was not found (did Next change it?); the prefetch files keep their $ names.");
    return;
  }
  const copied = copySegmentFilesWithoutDollar(outDir);
  console.log(`flatten-segment-files: the client asks for ~ instead of $ (${patched} place(s)); ${copied} prefetch file(s) copied to their ~ name`);
}

// Only when run as a script: a test imports the functions without touching out/.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
