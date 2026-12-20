#!/usr/bin/env node
/**
 * Compares two built `out/` folders (RS-ANIM-02, design 9.3): the proof that a change to the engine left a site's static
 * export as it was.
 *
 *   node scripts/compare-out.mjs --strict <out A> <out B>        every file byte for byte (the random build id aside)
 *   node scripts/compare-out.mjs --placeholders <out A> <out B>  chunk names and the build id replaced first, JS sizes reported
 *
 * Strict mode (the default): the two folders must hold the same files with the same bytes, chunk names included. Two things
 * differ in any two builds by design and are set aside: `build-info.json` (it names the commit and the build time) is left out, and
 * the build id (Next's default one is random: the `_next/static/<id>/` folder and every place a file names it) is replaced by
 * `[BUILD_ID]` in file names and in text files before they are compared.
 *
 * Placeholder mode (for a change that touches client code, RS-ANIM-03 onwards): in text files (HTML, CSS, JSON, the `.txt`
 * payloads) the build id becomes `[BUILD_ID]` and each `/_next/static/<folder>/<name>.<ext>` chunk name becomes `[chunk N]`,
 * numbered in the order the file first names them, so a changed set or order of chunks still shows. The JavaScript under
 * `_next/static` is not compared byte for byte (its names carry its content hash): the chunks only one side has are listed
 * with their sizes and the total grows or shrinks by a delta, which the caller judges against its budget. Anything else that
 * differs fails.
 *
 * Exit code: 0 identical (placeholder mode: only JS differences, reported), 1 different, 2 bad usage.
 * Plain node on purpose (no TypeScript imports, no dependency), like `use-example.mjs`. The comparison is exported
 * (`compareOut`) for `src/lib/animation-compare-out.test.ts`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

/** Files that name the build itself (commit, time): different in any two builds, so never compared. */
const VOLATILE_FILES = ["build-info.json"];

/** The text files whose build id (and, in placeholder mode, chunk names) are replaced before they are compared. */
const TEXT_EXTENSIONS = new Set([".html", ".css", ".json", ".txt", ".xml", ".webmanifest", ".svg", ".js.map"]);
const STATIC_FOLDER = "_next/static/";
/** The folders of `_next/static` that hold chunks, as opposed to the build id folder. */
const CHUNK_FOLDERS = new Set(["chunks", "css", "media", "development"]);
const CHUNK_NAME = /\/_next\/static\/(chunks|css|media)\/([^"'\s)\\<>?#]+?)(\.[a-z0-9]+)(?=["'\s)\\<>?#]|$)/g;

/** @param {string} root @returns {Map<string, string>} relative POSIX path -> absolute path of every file under `root` */
function listFiles(root) {
  const files = new Map();
  const visit = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = join(folder, entry.name);
      if (entry.isDirectory()) visit(full);
      else files.set(posix.join(...full.slice(root.length + 1).split(sep)), full);
    }
  };
  visit(root);
  return files;
}

/** The build id of an export: the one folder of `_next/static` that is not a chunk folder, or null. */
export function buildIdOf(files) {
  for (const relative of files.keys()) {
    if (!relative.startsWith(STATIC_FOLDER)) continue;
    const folder = relative.slice(STATIC_FOLDER.length).split("/")[0];
    if (!CHUNK_FOLDERS.has(folder) && relative.slice(STATIC_FOLDER.length).includes("/")) return folder;
  }
  return null;
}

/** A text file with the build id and the chunk names replaced (placeholder mode). */
export function normalise(text, buildId) {
  const seen = new Map();
  const withChunks = text.replace(CHUNK_NAME, (_whole, folder, name, extension) => {
    const key = `${folder}/${name}${extension}`;
    if (!seen.has(key)) seen.set(key, seen.size + 1);
    return `/_next/static/${folder}/[chunk ${seen.get(key)}]${extension}`;
  });
  return buildId ? withChunks.split(buildId).join("[BUILD_ID]") : withChunks;
}

const isStaticScript = (relative) => relative.startsWith(STATIC_FOLDER) && relative.endsWith(".js");
const isText = (relative) => [...TEXT_EXTENSIONS].some((extension) => relative.endsWith(extension));
const BUILD_ID_PLACEHOLDER = "[BUILD_ID]";

/** `text` with the build id replaced (strict mode: nothing else changes). */
const withoutBuildId = (text, buildId) => (buildId ? text.split(buildId).join(BUILD_ID_PLACEHOLDER) : text);

/** The files of an export keyed by their path with the build id folder renamed, so two builds' files meet under one name. */
function byPlaceholderName(files, buildId) {
  const named = new Map();
  for (const [relative, full] of files) named.set(buildId ? relative.split(`/${buildId}/`).join(`/${BUILD_ID_PLACEHOLDER}/`) : relative, full);
  return named;
}

/** Whether two files match: text with the build id (and in placeholder mode the chunk names) replaced, anything else byte for byte. */
function sameContent(mode, relative, pathA, pathB, idA, idB) {
  const textual = isText(relative) || relative.endsWith(".js");
  if (!textual) return readFileSync(pathA).equals(readFileSync(pathB));
  // latin1 maps every byte to one character, so nothing is lost or re-encoded: invalid UTF-8 still compares byte for byte.
  const textA = readFileSync(pathA, "latin1");
  const textB = readFileSync(pathB, "latin1");
  if (mode === "placeholders") return normalise(textA, idA) === normalise(textB, idB);
  return withoutBuildId(textA, idA) === withoutBuildId(textB, idB);
}

/**
 * @param {string} outA @param {string} outB
 * @param {{ mode?: "strict" | "placeholders" }} [options]
 * @returns {{ mode: string; compared: number; identical: number; different: string[]; onlyA: string[]; onlyB: string[];
 *   ignored: string[]; scripts: { matched: number; onlyA: { file: string; bytes: number }[]; onlyB: { file: string; bytes: number }[]; bytesA: number; bytesB: number } | null; same: boolean }}
 */
export function compareOut(outA, outB, options = {}) {
  const mode = options.mode ?? "strict";
  const rawA = listFiles(outA);
  const rawB = listFiles(outB);
  const idA = buildIdOf(rawA);
  const idB = buildIdOf(rawB);
  const filesA = byPlaceholderName(rawA, idA);
  const filesB = byPlaceholderName(rawB, idB);
  const result = { mode, compared: 0, identical: 0, different: [], onlyA: [], onlyB: [], ignored: [], scripts: null, same: false };
  const scripts = { matched: 0, onlyA: [], onlyB: [], bytesA: 0, bytesB: 0 };
  const names = new Set([...filesA.keys(), ...filesB.keys()]);
  for (const relative of [...names].sort()) {
    if (VOLATILE_FILES.includes(relative)) {
      result.ignored.push(relative);
      continue;
    }
    const pathA = filesA.get(relative);
    const pathB = filesB.get(relative);
    if (mode === "placeholders" && isStaticScript(relative)) {
      const size = (path) => (path ? statSync(path).size : 0);
      scripts.bytesA += size(pathA);
      scripts.bytesB += size(pathB);
      if (pathA && pathB) scripts.matched += 1;
      else if (pathA) scripts.onlyA.push({ file: relative, bytes: size(pathA) });
      else scripts.onlyB.push({ file: relative, bytes: size(pathB) });
      continue;
    }
    if (!pathA) {
      result.onlyB.push(relative);
      continue;
    }
    if (!pathB) {
      result.onlyA.push(relative);
      continue;
    }
    result.compared += 1;
    const sameFile = sameContent(mode, relative, pathA, pathB, idA, idB);
    if (sameFile) result.identical += 1;
    else result.different.push(relative);
  }
  result.scripts = mode === "placeholders" ? scripts : null;
  result.same = result.different.length === 0 && result.onlyA.length === 0 && result.onlyB.length === 0;
  return result;
}

const KILOBYTE = 1024;
const MAX_LISTED = 40;

function listed(title, items) {
  if (items.length === 0) return [];
  const shown = items.slice(0, MAX_LISTED).map((item) => `  ${item}`);
  const more = items.length > MAX_LISTED ? [`  ... and ${items.length - MAX_LISTED} more`] : [];
  return [`${title} (${items.length}):`, ...shown, ...more];
}

/** The report as lines. */
export function report(result, outA, outB) {
  const lines = [`compare-out (${result.mode}): A = ${outA}`, `                         B = ${outB}`];
  lines.push(`files compared: ${result.compared}, identical: ${result.identical}`);
  if (result.ignored.length > 0) lines.push(`left out on purpose: ${result.ignored.join(", ")} (commit and build time differ in any two builds); the build id is replaced by ${BUILD_ID_PLACEHOLDER}`);
  lines.push(...listed("different", result.different), ...listed("only in A", result.onlyA), ...listed("only in B", result.onlyB));
  if (result.scripts) {
    const { matched, onlyA, onlyB, bytesA, bytesB } = result.scripts;
    const delta = bytesB - bytesA;
    lines.push(`JS chunks under _next/static: ${matched} named alike in both, ${onlyA.length} only in A, ${onlyB.length} only in B`);
    lines.push(...listed("JS only in A", onlyA.map((entry) => `${entry.file}  ${entry.bytes} B`)), ...listed("JS only in B", onlyB.map((entry) => `${entry.file}  ${entry.bytes} B`)));
    lines.push(`JS total: A ${bytesA} B, B ${bytesB} B, delta ${delta >= 0 ? "+" : ""}${delta} B (${(delta / KILOBYTE).toFixed(2)} KiB)`);
  }
  lines.push(result.same ? "RESULT: identical" : "RESULT: different");
  return lines;
}

function main(argv) {
  const mode = argv.includes("--placeholders") ? "placeholders" : "strict";
  if (argv.includes("--placeholders") && argv.includes("--strict")) {
    console.error("compare-out: choose --strict or --placeholders, not both");
    return 2;
  }
  const folders = argv.filter((argument) => !argument.startsWith("--"));
  const usage = "usage: node scripts/compare-out.mjs [--strict | --placeholders] <out folder A> <out folder B>";
  if (argv.includes("--help")) {
    console.log(usage);
    return 0;
  }
  if (folders.length !== 2) {
    console.error(usage);
    return 2;
  }
  const [outA, outB] = folders.map((folder) => resolve(folder));
  for (const folder of [outA, outB]) {
    if (!existsSync(folder) || !statSync(folder).isDirectory()) {
      console.error(`compare-out: ${folder} is not a folder`);
      return 2;
    }
  }
  const result = compareOut(outA, outB, { mode });
  console.log(report(result, outA, outB).join("\n"));
  return result.same ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
