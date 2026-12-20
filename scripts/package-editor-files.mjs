/**
 * The rules of `npm run package-editor` that need no disk (plan 39 task 7): which tracked files go into the zip
 * for a colleague, how its name is made and what the marker file says. Pure, so
 * `src/lib/package-editor.test.ts` can check them; scripts/package-editor.mjs does the reading and writing.
 */

/** The file the launcher looks for: its presence marks a packaged copy (data goes to %USERPROFILE%\Restoria-data). */
export const PACKAGED_MARKER_NAME = "restoria-packaged.json";

/**
 * The engine's history in the zip (plan 53, OPS-001): a git bundle of `main`. A colleague's copy has no `.git` and no
 * access to the private engine repository, so «Πρώτη δημοσίευση…» and «Αναβάθμιση μηχανής…» read the engine from
 * this file instead (`publish/engine-source.ts`). A newer zip brings a newer bundle: that is the colleague's upgrade.
 */
export const ENGINE_BUNDLE_NAME = "restoria-engine.bundle";
/** The branch the bundle carries; the editor seeds and upgrades sites from it. */
export const ENGINE_BUNDLE_BRANCH = "main";

/** Why the zip must not be built from this branch, or `null`: the bundle carries `main`, so the files must be `main`'s. */
export function branchRefusal(branch) {
  if (branch === ENGINE_BUNDLE_BRANCH) return null;
  return `the checkout is on "${branch}". A colleague's copy is made from ${ENGINE_BUNDLE_BRANCH} only: switch to ${ENGINE_BUNDLE_BRANCH} and try again.`;
}

/**
 * Why the zip must not be built for this CI state of the commit, or `null` (plan 45 E1: only an engine commit that
 * passed CI reaches a site; a colleague cannot ask GitHub about the private engine, so the check is made here).
 */
export function ciRefusal(state) {
  if (state === "green") return null;
  if (state === "pending") return "CI of this commit is still running on GitHub. Try again when it has finished (about 6 minutes).";
  if (state === "failed") return "CI of this commit failed on GitHub. Fix the engine first.";
  if (state === "missing") return "this commit has no CI run on GitHub. Push main and wait for CI to pass.";
  return "GitHub could not tell whether CI passed (check `gh auth status` and the internet connection).";
}

/** Folders that are never part of a package, even if someone tracked a file in them. */
const EXCLUDED_FOLDERS = [
  ".git/",
  ".claude/", // the developer's agent settings
  ".github/", // CI of the Restoria repository
  ".next/",
  ".next-editor/",
  ".wrangler/",
  ".control-plane-stash/",
  "node_modules/",
  "out/",
  "dist/",
  "data/", // the sites, the repositories and the database of one computer
  "src/generated/",
];

/** Extensions of files that hold data or keys. */
const EXCLUDED_EXTENSIONS = [".pem", ".key", ".db", ".db-journal", ".sqlite"];

/**
 * Exact file names (lower case) that never go in: the publishing key file (code files like `secrets.ts` are not
 * touched by this exact match), the marker, and the developer's agent instructions.
 */
const EXCLUDED_FILE_NAMES = ["secrets.json", PACKAGED_MARKER_NAME, "claude.md", "agents.md"];

/** Files whose line endings must be Windows ones to be safe on a double-click (`.cmd` in particular). */
const WINDOWS_LINE_ENDING_EXTENSIONS = [".cmd", ".ps1"];

/** Builds the zip even when tracked files have uncommitted changes (`npm run package-editor -- --allow-dirty`). */
export const ALLOW_DIRTY_FLAG = "--allow-dirty";

/**
 * Why the zip must not be built, or `null` when it may. A colleague's copy must be exactly the commit its marker
 * names, so uncommitted changes to tracked files stop the build unless `--allow-dirty` was passed.
 */
export function dirtyRefusal(dirty, argumentsList) {
  if (!dirty) return null;
  if (argumentsList.includes(ALLOW_DIRTY_FLAG)) return null;
  return (
    "tracked files have uncommitted changes, so the zip would not match its commit. " +
    `Commit or stash them first, or run \`npm run package-editor -- ${ALLOW_DIRTY_FLAG}\` to package them as they are.`
  );
}

/** Files copied when they exist on disk, even if the repository does not track them yet. */
export const ALWAYS_INCLUDED_FILES = ["LICENSE"];

/** True when the tracked file (a path with `/` separators) goes into the package. */
export function isPackagedFile(path) {
  const lowerPath = path.toLowerCase();
  const fileName = lowerPath.split("/").pop() ?? "";
  if (EXCLUDED_FOLDERS.some((folder) => lowerPath.startsWith(folder))) return false;
  if (fileName.startsWith(".env") || fileName.startsWith(".dev.vars")) return false;
  if (EXCLUDED_FILE_NAMES.includes(fileName)) return false;
  return !EXCLUDED_EXTENSIONS.some((extension) => fileName.endsWith(extension));
}

/** The tracked paths that go into the package (sorted, so two runs on the same commit list the same files). */
export function selectPackagedFiles(trackedPaths) {
  return trackedPaths.filter(isPackagedFile).sort();
}

/** `.cmd` and `.ps1` files get Windows line endings (a Git checkout without autocrlf has plain ones). */
export function withPackageLineEndings(path, bytes) {
  const needsWindowsEndings = WINDOWS_LINE_ENDING_EXTENSIONS.some((extension) => path.toLowerCase().endsWith(extension));
  if (!needsWindowsEndings) return bytes;
  const text = bytes.toString("utf8").replace(/\r?\n/g, "\r\n");
  return Buffer.from(text, "utf8");
}

/** `Restoria-Editor-2026-10-06.zip`, from the local date. */
export function packageFileName(date) {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `Restoria-Editor-${year}-${month}-${day}.zip`;
}

/** The text of `restoria-packaged.json`: which commit the copy was made from, and when. */
export function packagedMarkerText({ commit, packagedAt, dirty }) {
  const marker = { commit, packagedAt: packagedAt.toISOString(), dirty };
  return `${JSON.stringify(marker, null, 2)}\n`;
}
