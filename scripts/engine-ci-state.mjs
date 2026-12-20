/**
 * How the engine's CI answer is read (plan 45 E1), shared by the editor's upgrade gate
 * (`src/app/(control-plane)/restoria/publish/engine-ci.ts`) and `npm run package-editor` (plan 53, OPS-001), so both
 * accept exactly the same commits. Pure: the callers ask GitHub themselves.
 */

/** Conclusions that do not block: a skipped or neutral job is not a failure. */
const PASSING_CONCLUSIONS = new Set(["success", "neutral", "skipped"]);
/** `https://github.com/<owner>/<repo>(.git)` or `git@github.com:<owner>/<repo>(.git)`. */
const GITHUB_REMOTE = /github\.com[/:]([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/;
/** A commit has a handful of check runs; one page holds them all. */
const CHECK_RUNS_PER_PAGE = 100;

/**
 * The paths whose changes alone never start CI on a push to `main` (`.github/workflows/ci.yml`'s `paths-ignore`, plan
 * 53 OPS-015: documentation-only commits cost no Actions minutes). `build-pipeline.test.ts` keeps the two lists equal.
 */
export const CI_SKIPPED_PATHS = ["**/*.md", "docs/**", "plans/**"];

/**
 * The `git log` arguments that find the newest commit at or before `sha` that changed anything CI checks: a
 * documentation-only commit gets no CI run of its own, so its code is the code of that commit, and that commit's CI
 * is the answer for it. `--first-parent` keeps the search on `main`'s own commits: without it, a merge whose tree
 * equals its branch's tip is skipped in favour of that branch commit, which CI never ran on (live 2026-11-19: the
 * upgrade refused merge 4113fbfc, green, as "not checked" because it looked at branch commit fc2dddf0).
 * @param {string} sha
 * @returns {string[]}
 */
export function lastCodeCommitArgs(sha) {
  const excluded = CI_SKIPPED_PATHS.map((path) => `:(exclude,glob)${path}`);
  return ["log", "-1", "--first-parent", "--format=%H", sha, "--", ".", ...excluded];
}

/** How many of `main`'s newest commits are asked about at most: a push of more commits than this is not a normal one. */
export const CI_COMMITS_MAX = 20;

/**
 * The `git rev-list` arguments for the commits whose CI answers for `sha`: `main`'s first-parent commits from `sha`
 * down to `codeSha` (the commit `lastCodeCommitArgs` found), newest first, at most `CI_COMMITS_MAX`. They all hold the
 * same code, and GitHub runs CI only on the newest commit of a push (an earlier run may also be cancelled), so the
 * code commit alone can have no run although the pushed head was checked. `codeSha^@` (its parents, none for a root
 * commit) is the lower bound.
 * @param {string} sha
 * @param {string} codeSha
 * @returns {string[]}
 */
export function ciCommitsArgs(sha, codeSha) {
  return ["rev-list", "--first-parent", `--max-count=${CI_COMMITS_MAX}`, sha, "--not", `${codeSha}^@`];
}

/**
 * The commits `ciCommitsArgs` printed, newest first; `[sha]` when git printed none.
 * @param {string} gitOutput
 * @param {string} sha
 * @returns {string[]}
 */
export function ciCommitsOf(gitOutput, sha) {
  const commits = gitOutput.split(/\s+/).filter((line) => line !== "");
  return commits.length > 0 ? commits : [sha];
}

/**
 * Whether a commit's CI state ends the search: any answer with check runs does (green, pending or failed); `missing`
 * means this commit had none (or only skipped ones), so the next older commit is asked.
 * @param {"green" | "pending" | "failed" | "missing"} state
 * @returns {boolean}
 */
export function ciStateDecides(state) {
  return state !== "missing";
}

/**
 * `<owner>/<repo>` of a git remote address, or `null` when it is not a GitHub repository.
 * @param {string} remoteUrl
 * @returns {string | null}
 */
export function githubRepoOfRemote(remoteUrl) {
  const match = remoteUrl.trim().match(GITHUB_REMOTE);
  return match ? `${match[1]}/${match[2]}` : null;
}

/**
 * The `gh api` path that lists the check runs of `sha`.
 * @param {string} repo
 * @param {string} sha
 * @returns {string}
 */
export function checkRunsApiPath(repo, sha) {
  return `repos/${repo}/commits/${sha}/check-runs?per_page=${CHECK_RUNS_PER_PAGE}`;
}

/**
 * The CI state of GitHub's check-runs answer; `null` when the answer is not one.
 * @param {unknown} body
 * @returns {"green" | "pending" | "failed" | "missing" | null}
 */
export function ciStateOf(body) {
  if (typeof body !== "object" || body === null) return null;
  const runs = /** @type {{ check_runs?: unknown }} */ (body).check_runs;
  if (!Array.isArray(runs)) return null;
  if (runs.length === 0) return "missing";
  if (runs.some((checkRun) => checkRun?.status !== "completed")) return "pending";
  const allPass = runs.every((checkRun) => PASSING_CONCLUSIONS.has(String(checkRun?.conclusion)));
  if (!allPass) return "failed";
  // Only skipped or neutral jobs: nothing was actually tested.
  return runs.some((checkRun) => checkRun?.conclusion === "success") ? "green" : "missing";
}
