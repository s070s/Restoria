/**
 * Whether the local editor's production build (`npm run editor`, scripts/editor.mjs) is out of date (plan 37, A-1;
 * content fingerprint since plan 54).
 *
 * The build takes a while, so the launcher rebuilds only when an input of the build changed since the last
 * successful editor build. The fingerprint is a SHA-256 of every input file's path and content, and of the
 * environment flags the build reads. Content, not modification time: a branch switch and back, a `git stash` and
 * `pop`, or a copy that only touches files leaves the fingerprint the same, and a generated file rewritten with the
 * same text does not count as a change. Hashing the ~12 MB of sources takes well under a second.
 *
 * The fingerprint lives in a small stamp file inside the build folder. The launcher removes it before every build
 * and writes it only after the build finished, so a failed or interrupted build is never reused.
 *
 * Plain node and pure apart from the file system, so `src/lib/editor-build-stamp.test.ts` can run it on a temp
 * folder.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Folders whose files go into the build: content/ also feeds the generated fonts and media sizes, and src/ holds
 * those generated files (`src/generated`, rewritten by the launcher and the client build only when they change).
 */
const SOURCE_FOLDERS = ["src", "content", "public"];

/** Single files at the repository root that change what the build makes. */
const SOURCE_FILES = [
  "next.config.ts",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "tsconfig.editor.json",
  "postcss.config.mjs",
];

/**
 * Copies of content/media/ the client build writes (scripts/optimize-media.mjs). `next start` serves public/ as it
 * is, and their source (content/) is already counted, so they never need a rebuild.
 */
const SKIPPED_FOLDERS = new Set(["public/media", "public/media-optimized"]);

/** Environment variables the build reads while it builds (next.config.ts, src/lib/editor-mode.ts). */
export const BUILD_VARIABLES = ["RESTORIA_EDITOR", "RESTORIA_EDITOR_BUILD", "NODE_ENV"];

/** Next writes the values of these variables into the browser code, so each one counts too. */
const BROWSER_VARIABLE_PREFIX = "NEXT_PUBLIC_";

/** The stamp file's name inside the editor's build folder. */
const STAMP_FILE = "restoria-editor-sources.json";

/** The `path<TAB>content hash` line of every source file under `root`, sorted, so the order of the disk never matters. */
export function sourceEntries(root) {
  const entries = [];
  for (const folder of SOURCE_FOLDERS) collectFolder(root, folder, entries);
  for (const file of SOURCE_FILES) {
    if (existsSync(join(root, file))) entries.push(fileEntry(root, file));
  }
  return entries.sort();
}

/** Adds every file under `root/folder` (forward-slash paths, so the fingerprint is the same on every system). */
function collectFolder(root, folder, entries) {
  const pending = [folder];
  while (pending.length > 0) {
    const relativeFolder = pending.pop();
    const absoluteFolder = join(root, relativeFolder);
    if (SKIPPED_FOLDERS.has(relativeFolder) || !existsSync(absoluteFolder)) continue;
    for (const item of readdirSync(absoluteFolder, { withFileTypes: true })) {
      const relativePath = `${relativeFolder}/${item.name}`;
      if (item.isDirectory()) pending.push(relativePath);
      else if (item.isFile()) entries.push(fileEntry(root, relativePath));
    }
  }
}

function fileEntry(root, relativePath) {
  const contentHash = createHash("sha256").update(readFileSync(join(root, relativePath))).digest("hex");
  return `${relativePath}\t${contentHash}`;
}

/** The `name=value` line of every build variable that is set, sorted. */
export function environmentEntries(environment) {
  const entries = [];
  for (const [name, value] of Object.entries(environment)) {
    const counted = BUILD_VARIABLES.includes(name) || name.startsWith(BROWSER_VARIABLE_PREFIX);
    if (counted && value !== undefined) entries.push(`${name}=${value}`);
  }
  return entries.sort();
}

/** One short value for the whole source tree and the environment the build runs with. */
export function sourcesFingerprint(root, environment = {}) {
  const lines = [...sourceEntries(root), ...environmentEntries(environment)];
  return createHash("sha256").update(lines.join("\n")).digest("hex");
}

/** The fingerprint the last successful editor build recorded, or null when there is none (or it is unreadable). */
function readStamp(buildFolder) {
  try {
    const stamp = JSON.parse(readFileSync(join(buildFolder, STAMP_FILE), "utf8"));
    return typeof stamp?.fingerprint === "string" ? stamp.fingerprint : null;
  } catch {
    return null;
  }
}

/** Records the fingerprint the build was made from (taken before the build, so edits made during it count). */
export function writeStamp(buildFolder, fingerprint) {
  writeFileSync(join(buildFolder, STAMP_FILE), `${JSON.stringify({ fingerprint })}\n`);
}

/** Forgets the last build's fingerprint; called before a build, so a build that fails or stops halfway never counts. */
export function clearStamp(buildFolder) {
  rmSync(join(buildFolder, STAMP_FILE), { force: true });
}

/**
 * Whether the editor must be built before it starts: no finished build in the folder (`BUILD_ID`), no stamp (never
 * built, or the last build failed), or sources that changed since.
 */
export function needsBuild(buildFolder, fingerprint) {
  if (!existsSync(join(buildFolder, "BUILD_ID"))) return true;
  return readStamp(buildFolder) !== fingerprint;
}
