#!/usr/bin/env node
/**
 * Removes the old end-to-end run folders that `scripts/e2e-editor.mjs` used to leave in `data/e2e/` (RS-SIZE-SLIM):
 *
 *   node scripts/clean-e2e-leftovers.mjs [--dry-run] [--root <repository folder>]
 *
 * It removes ONLY the direct children of `<root>/data/e2e/` whose name is a 14-digit run stamp (`20261003172100`).
 * Everything else under `data/` (the sites, `control-plane.db`, the publish repositories and their backups, any other
 * file or folder of `data/e2e/`) is never opened, listed or changed. A stamp-named link (junction or symlink) is
 * unlinked, never followed. `--dry-run` only lists what would go. The default root is this script's repository.
 *
 * Exit code 0 on success; 1 when a folder could not be removed (it is named, the others are still removed); 2 when the root has no `data/e2e` folder, or that folder is a link or leads outside the root.
 */
import { lstatSync, readdirSync, realpathSync, rmSync, rmdirSync, unlinkSync } from "node:fs";
import { dirname, join, relative, resolve, isAbsolute } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** A run stamp: year, month, day, hour, minute, second as 14 digits (`runStamp` in `e2e-editor.mjs`). */
const STAMP_FOLDER = /^\d{14}$/;
const BYTES_PER_MB = 1024 * 1024;

/** The `data/e2e` folder of `root`, or throws a sentence when it is missing, a link, or not inside `root`. */
function e2eFolder(root) {
  const folder = join(resolve(root), "data", "e2e");
  let info;
  try {
    info = lstatSync(folder);
  } catch {
    throw new Error(`${folder} does not exist: nothing to clean.`);
  }
  if (info.isSymbolicLink() || !info.isDirectory()) throw new Error(`${folder} is not a plain folder: refusing to clean it.`);
  const fromRoot = relative(realpathSync(resolve(root)), realpathSync(folder));
  if (fromRoot.startsWith("..") || isAbsolute(fromRoot)) throw new Error(`${folder} leads outside ${root}: refusing to clean it.`);
  return folder;
}

/** The absolute paths of the stamp folders (and stamp-named links) in `<root>/data/e2e`, sorted. */
export function leftoverFolders(root) {
  const folder = e2eFolder(root);
  return readdirSync(folder)
    .filter((name) => STAMP_FOLDER.test(name))
    .map((name) => join(folder, name))
    .filter((path) => {
      const info = lstatSync(path);
      return info.isDirectory() || info.isSymbolicLink();
    })
    .sort();
}

/** Bytes of the files under `path`; links are counted as zero and never followed. */
function folderBytes(path) {
  const info = lstatSync(path);
  if (info.isSymbolicLink()) return 0;
  if (!info.isDirectory()) return info.size;
  return readdirSync(path).reduce((sum, name) => sum + folderBytes(join(path, name)), 0);
}

/** Unlinks a link without touching its target; a Windows junction needs `rmdir`. */
function removeLink(path) {
  try {
    unlinkSync(path);
  } catch {
    rmdirSync(path);
  }
}

/** The code of a failed removal (`EBUSY`, `EPERM`), or its message when it has none. */
function failureReason(error) {
  return error && typeof error === "object" && "code" in error ? String(error.code) : String(error);
}

/** Removes (or, with `dryRun`, lists) the stamp folders. Returns the removed paths, the paths it could not remove and the names it left alone. */
export function removeLeftovers(root, { dryRun = false } = {}) {
  const folder = e2eFolder(root);
  const targets = leftoverFolders(root);
  const removed = [];
  const failed = [];
  let bytes = 0;
  for (const path of targets) {
    const pathBytes = folderBytes(path);
    if (!dryRun) {
      try {
        if (lstatSync(path).isSymbolicLink()) removeLink(path);
        else rmSync(path, { recursive: true, force: true, maxRetries: 3 });
      } catch (error) {
        // A folder another program holds open stays; the rest is still cleaned.
        console.error(`kept ${path}: ${failureReason(error)}`);
        failed.push(path);
        continue;
      }
    }
    bytes += pathBytes;
    console.log(`${dryRun ? "would remove" : "removed"} ${path}`);
    removed.push(path);
  }
  const kept = readdirSync(folder).filter((name) => !removed.includes(join(folder, name)) && !failed.includes(join(folder, name)));
  console.log(`${dryRun ? "would free" : "freed"} ${(bytes / BYTES_PER_MB).toFixed(1)} MB in ${removed.length} folder${removed.length === 1 ? "" : "s"}; ${kept.length} other entr${kept.length === 1 ? "y" : "ies"} in data/e2e left alone.`);
  return { removed, failed, kept };
}

function main(argv) {
  let dryRun = false;
  let root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  for (let index = 0; index < argv.length; index++) {
    if (argv[index] === "--dry-run") dryRun = true;
    else if (argv[index] === "--root" && argv[index + 1]) root = resolve(argv[++index]);
    else {
      console.error(`Unknown argument ${argv[index]}. Use: node scripts/clean-e2e-leftovers.mjs [--dry-run] [--root <repository folder>]`);
      return 2;
    }
  }
  try {
    const { failed } = removeLeftovers(root, { dryRun });
    return failed.length > 0 ? 1 : 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(main(process.argv.slice(2)));
