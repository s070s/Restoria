#!/usr/bin/env node
/**
 * `npm run package-editor`: builds `dist/Restoria-Editor-<yyyy-mm-dd>.zip` for a colleague (plan 39 task 7).
 *
 * Only the files Git tracks (`git ls-files`) go in: no `.git`, no `node_modules`, no `data/` (sites, repositories,
 * database), no `.env*`, no key files, no agent instructions (`CLAUDE.md`, `AGENTS.md`, `.claude/`; rules:
 * scripts/package-editor-files.mjs). It refuses to run while tracked files have uncommitted changes, unless
 * `--allow-dirty` is passed (`npm run package-editor -- --allow-dirty`). The zip also holds
 * `restoria-packaged.json` ({ commit, packagedAt, dirty }), which tells the launcher this is a packaged copy
 * whose data belongs under %USERPROFILE%\Restoria-data\, and `LICENSE` when the file exists.
 *
 * It also carries `restoria-engine.bundle` (plan 53, OPS-001): a git bundle of `main`, the engine's history that
 * «Πρώτη δημοσίευση…» and «Αναβάθμιση μηχανής…» read on a colleague's copy, which has no `.git` and no access to the
 * private engine repository (`publish/engine-source.ts`). So the zip is made only from `main`, and only once CI
 * passed on that commit (plan 45 E1; one read-only `gh api` call with the Owner's own login, as the upgrade asks).
 *
 * The zip is written by scripts/zip-writer.mjs (UTF-8 names), because `git archive | tar` and Compress-Archive
 * mangle Greek file names such as `docs/owner/ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/`. The colleague unzips it, double-clicks
 * `Restoria.cmd`, and the launcher installs what it needs.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRunsApiPath, ciCommitsArgs, ciCommitsOf, ciStateDecides, ciStateOf, githubRepoOfRemote, lastCodeCommitArgs } from "./engine-ci-state.mjs";
import {
  ALWAYS_INCLUDED_FILES,
  branchRefusal,
  ciRefusal,
  dirtyRefusal,
  ENGINE_BUNDLE_BRANCH,
  ENGINE_BUNDLE_NAME,
  PACKAGED_MARKER_NAME,
  packageFileName,
  packagedMarkerText,
  selectPackagedFiles,
  withPackageLineEndings,
} from "./package-editor-files.mjs";
import { buildZip } from "./zip-writer.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputFolder = join(root, "dist");

function stop(message) {
  console.error(`package-editor: ${message}`);
  process.exit(1);
}

/** Runs git in the repository and returns its output as bytes; stops with git's own message on failure. */
function runGit(argumentsList) {
  const result = spawnSync("git", argumentsList, { cwd: root, encoding: "buffer" });
  if (result.error) stop(`git could not be started (${result.error.message}).`);
  if (result.status !== 0) stop(`git ${argumentsList.join(" ")} failed: ${result.stderr.toString("utf8").trim()}`);
  return result.stdout;
}

/** The tracked paths. `-z` gives the raw UTF-8 names (without it git would quote the Greek ones). */
function listTrackedPaths() {
  return runGit(["ls-files", "-z"]).toString("utf8").split("\0").filter((path) => path !== "");
}

function readFileEntry(path) {
  const file = join(root, path);
  const data = withPackageLineEndings(path, readFileSync(file));
  return { name: path, data, modified: statSync(file).mtime };
}

function collectEntries(trackedPaths) {
  const paths = selectPackagedFiles(trackedPaths);
  for (const extraPath of ALWAYS_INCLUDED_FILES) {
    const isMissingFromList = !paths.includes(extraPath);
    if (isMissingFromList && existsSync(join(root, extraPath))) paths.push(extraPath);
  }

  const entries = [];
  for (const path of paths) {
    if (!existsSync(join(root, path))) {
      console.warn(`package-editor: skipped ${path} (tracked, but not on disk).`);
      continue;
    }
    entries.push(readFileEntry(path));
  }
  return entries;
}

/** The token `gh` holds for the GitHub account `login` (never printed), or `null` when `gh` has none for it. */
function githubTokenOf(login) {
  const result = spawnSync("gh", ["auth", "token", "--hostname", "github.com", "--user", login], { encoding: "utf8" });
  const token = result.error || result.status !== 0 ? "" : result.stdout.trim();
  return token === "" ? null : token;
}

/**
 * What CI says about the code of `commit` on GitHub (read only, as the engine repository's owner when `gh` holds a key
 * for that account, else as `gh`'s default login), or `unknown`: a
 * documentation-only commit has no CI run, and GitHub runs CI only on the newest commit of a push, so the commits
 * from `commit` down to the last one that changed code are asked, newest first (as the upgrade does).
 */
function readCiState(commit) {
  const repo = githubRepoOfRemote(runGit(["remote", "get-url", "origin"]).toString("utf8"));
  if (!repo) return "unknown";
  const codeCommit = runGit(lastCodeCommitArgs(commit)).toString("utf8").trim() || commit;
  const commits = ciCommitsOf(runGit(ciCommitsArgs(commit, codeCommit)).toString("utf8"), commit);
  const token = githubTokenOf(repo.split("/")[0]);
  const env = token ? { ...process.env, GH_TOKEN: token } : process.env;
  // Newest first: the first commit with check runs answers (GitHub runs CI only on the newest commit of a push).
  for (const candidate of commits) {
    const result = spawnSync("gh", ["api", "-H", "Accept: application/vnd.github+json", checkRunsApiPath(repo, candidate)], { cwd: root, encoding: "utf8", env });
    if (result.error || result.status !== 0) return "unknown";
    let state = null;
    try {
      state = ciStateOf(JSON.parse(result.stdout));
    } catch {
      state = null;
    }
    if (state === null) return "unknown";
    if (ciStateDecides(state)) return state;
  }
  return "missing";
}

/** The bundle of `main` as a zip entry; written to a temp folder first, because git writes it to a file. */
function engineBundleEntry(now) {
  const folder = mkdtempSync(join(tmpdir(), "restoria-bundle-"));
  try {
    const bundleFile = join(folder, ENGINE_BUNDLE_NAME);
    runGit(["bundle", "create", "-q", bundleFile, ENGINE_BUNDLE_BRANCH]);
    return { name: ENGINE_BUNDLE_NAME, data: readFileSync(bundleFile), modified: now };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function main() {
  const branch = runGit(["rev-parse", "--abbrev-ref", "HEAD"]).toString("utf8").trim();
  const wrongBranch = branchRefusal(branch);
  if (wrongBranch) stop(wrongBranch);
  const commit = runGit(["rev-parse", "HEAD"]).toString("utf8").trim();
  const dirty = runGit(["status", "--porcelain", "--untracked-files=no"]).toString("utf8").trim() !== "";
  const refusal = dirtyRefusal(dirty, process.argv.slice(2));
  if (refusal) stop(refusal);
  if (dirty) console.warn("package-editor: warning, --allow-dirty: the zip holds the tracked files as they are on disk.");
  const ciProblem = ciRefusal(readCiState(commit));
  if (ciProblem) stop(ciProblem);

  const now = new Date();
  const entries = collectEntries(listTrackedPaths());
  const markerText = packagedMarkerText({ commit, packagedAt: now, dirty });
  entries.push({ name: PACKAGED_MARKER_NAME, data: Buffer.from(markerText, "utf8"), modified: now });
  entries.push(engineBundleEntry(now));

  mkdirSync(outputFolder, { recursive: true });
  const zipFile = join(outputFolder, packageFileName(now));
  const zipBytes = buildZip(entries);
  writeFileSync(zipFile, zipBytes);
  console.log(`package-editor: ${entries.length} files, ${(zipBytes.length / 1024 / 1024).toFixed(1)} MB -> ${zipFile}`);
}

main();
