#!/usr/bin/env node
/**
 * Whether `node_modules` still matches `package-lock.json` (plan 41): after an update brings a new lock file, the
 * double-click launcher (scripts/launch-editor.ps1) offers the same «npm ci» as a first run instead of building the
 * editor on old packages.
 *
 * npm writes `node_modules/.package-lock.json` (the "hidden lock file") at the end of every install, listing what it
 * really installed. The two files are compared by content, not by date: a fresh checkout or an unzipped copy has new
 * dates on unchanged files. A package marked optional in the lock file may be missing (it belongs to another
 * operating system).
 *
 * `node scripts/installed-packages.mjs` exits 0 when the packages match, 1 when they differ (it prints the first few
 * names) and 2 when nothing is installed yet. The comparison itself is pure, for `src/lib/installed-packages.test.ts`.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PACKAGES_MATCH = 0;
const PACKAGES_DIFFER = 1;
const PACKAGES_MISSING = 2;
/** How many changed names the command prints; the first few are enough to see why. */
const SHOWN_NAMES = 5;

/** True for a package npm may leave out on this computer. */
function mayBeMissing(entry) {
  return Boolean(entry.optional || entry.devOptional);
}

/**
 * The package paths (`node_modules/next`, …) where the installed packages differ from the lock file: missing, at
 * another version, or installed but no longer wanted. Empty when `npm ci` has nothing to change.
 */
export function findChangedPackages(lockFile, installedLockFile) {
  const wanted = lockFile.packages ?? {};
  const installed = installedLockFile.packages ?? {};
  const changed = [];
  for (const [path, entry] of Object.entries(wanted)) {
    // "" is the project itself, which the hidden lock file never lists.
    if (path === "") continue;
    const installedEntry = installed[path];
    if (!installedEntry) {
      if (!mayBeMissing(entry)) changed.push(path);
      continue;
    }
    if (installedEntry.version !== entry.version) changed.push(path);
  }
  for (const path of Object.keys(installed)) {
    if (!(path in wanted)) changed.push(path);
  }
  return changed;
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const installedLockFile = join(root, "node_modules", ".package-lock.json");
  if (!existsSync(installedLockFile)) {
    console.log("installed-packages: nothing is installed yet.");
    process.exit(PACKAGES_MISSING);
  }

  const changed = findChangedPackages(readJson(join(root, "package-lock.json")), readJson(installedLockFile));
  if (changed.length === 0) {
    console.log("installed-packages: node_modules matches package-lock.json.");
    process.exit(PACKAGES_MATCH);
  }
  console.log(`installed-packages: ${changed.length} packages differ, e.g. ${changed.slice(0, SHOWN_NAMES).join(", ")}.`);
  process.exit(PACKAGES_DIFFER);
}

// Run only as a command, not when a test imports the comparison.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
