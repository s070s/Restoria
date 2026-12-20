/**
 * An engine commit reaches a site only after it passed CI (plan 45, E1): merges land on the engine's `main` first and
 * CI runs afterwards, and a site's own build does not run the unit tests, so «Αναβάθμιση μηχανής…/όλων…» asks GitHub
 * about the commit first. One read-only request through the command runner (`gh api …/commits/<sha>/check-runs`,
 * as the settings' GitHub account (`GH_TOKEN`, `github-account.ts`), never a token in an argument); tests pass a
 * fake runner.
 */
import { publishError } from "./errors";
import { githubAccountRunner } from "./github-account";
import { errorTail } from "./publish-checkout";
import type { PublishCommandRunner } from "./run-command";
import type { SiteError } from "../lib/site-error";
import { ui } from "@/lib/ui-text";
import { checkRunsApiPath, ciCommitsArgs, ciCommitsOf, ciStateDecides, ciStateOf as sharedCiStateOf, githubRepoOfRemote, lastCodeCommitArgs } from "../../../../../scripts/engine-ci-state.mjs";

/** What CI says about one engine commit. */
export type EngineCiState = "green" | "pending" | "failed" | "missing";

const SHA7 = 7;

const UNREADABLE_SENTENCE =
  "Δεν ήταν δυνατό να διαβαστεί ο αυτόματος έλεγχος (CI) της μηχανής στο GitHub. Τίποτα δεν άλλαξε. Ελέγξτε την πρόσβαση στο internet και τον λογαριασμό GitHub και δοκιμάστε ξανά.";
const NOT_ON_GITHUB_SENTENCE =
  "Η μηχανή δεν είναι συνδεδεμένη με αποθετήριο GitHub, οπότε δεν φαίνεται αν πέρασε τον αυτόματο έλεγχο (CI). Τίποτα δεν άλλαξε.";

/** `<owner>/<repo>` of the engine checkout's `origin`, or `null` when it is not a GitHub repository. */
export async function engineGithubRepo(run: PublishCommandRunner, enginePath: string): Promise<string | null> {
  const result = await run({ command: "git", args: ["remote", "get-url", "origin"], cwd: enginePath, purpose: "the engine's GitHub repository" });
  if (result.exitCode !== 0) return null;
  return githubRepoOfRemote(result.stdout);
}

/** The CI state of GitHub's check-runs answer; `null` when the answer is not one (`scripts/engine-ci-state.mjs`). */
export function ciStateOf(body: unknown): EngineCiState | null {
  return sharedCiStateOf(body);
}

/**
 * The newest commit at or before `sha` that changed something CI checks (plan 53, OPS-015): a documentation-only
 * push starts no CI run (`ci.yml`'s `paths-ignore`), so its code was checked on that commit. `sha` itself when git
 * cannot tell.
 */
export async function lastCodeCommit(run: PublishCommandRunner, enginePath: string, sha: string): Promise<string> {
  const result = await run({ command: "git", args: lastCodeCommitArgs(sha), cwd: enginePath, purpose: "the engine's last commit CI checks" });
  const found = result.stdout.trim();
  return result.exitCode === 0 && found !== "" ? found : sha;
}

/**
 * The commits whose CI answers for `sha`, newest first: `main`'s first-parent commits from `sha` down to `codeSha`
 * (`ciCommitsArgs`). GitHub runs CI only on the newest commit of a push, so the code commit may have no run while the
 * pushed head was checked with the same code. `[sha]` when git cannot tell.
 */
export async function ciCommits(run: PublishCommandRunner, enginePath: string, sha: string, codeSha: string): Promise<string[]> {
  const result = await run({ command: "git", args: ciCommitsArgs(sha, codeSha), cwd: enginePath, purpose: "the engine commits CI may have checked" });
  return ciCommitsOf(result.exitCode === 0 ? result.stdout : "", sha);
}

/**
 * What CI says about the code of `sha` of the engine checkout at `enginePath`: the CI of the newest commit among
 * `sha` and the commits down to the last code commit (`lastCodeCommit`, `ciCommits`) that has check runs; `missing`
 * when none has. Throws when GitHub cannot be asked.
 */
export async function readEngineCiState(run: PublishCommandRunner, enginePath: string, sha: string): Promise<EngineCiState> {
  const repo = await engineGithubRepo(run, enginePath);
  if (!repo) throw publishError("engine_dirty", { reason: "ci_unknown" }, NOT_ON_GITHUB_SENTENCE);
  const codeSha = await lastCodeCommit(run, enginePath, sha);
  const commits = await ciCommits(run, enginePath, sha, codeSha);
  const ask = githubAccountRunner(run);
  for (const commit of commits) {
    const result = await ask({
      command: "gh",
      args: ["api", "-H", "Accept: application/vnd.github+json", checkRunsApiPath(repo, commit)],
      cwd: enginePath,
      purpose: "the engine commit passed CI (read only)",
    });
    if (result.exitCode !== 0) throw publishError("provider_error", { provider: "github", stderr: errorTail(result) }, UNREADABLE_SENTENCE);
    let body: unknown;
    try {
      body = JSON.parse(result.stdout);
    } catch {
      body = null;
    }
    const state = ciStateOf(body);
    if (state === null) throw publishError("provider_error", { provider: "github", reason: "ci_answer" }, UNREADABLE_SENTENCE);
    if (ciStateDecides(state)) return state;
  }
  return "missing";
}

/** The refusal for an engine commit whose CI is not green. */
export function engineCiRefusal(state: Exclude<EngineCiState, "green">, sha: string): SiteError {
  const sha7 = sha.slice(0, SHA7);
  if (state === "pending") {
    const sentence = ui("Ο αυτόματος έλεγχος (CI) της μηχανής {sha7} στο GitHub τρέχει ακόμη. Τίποτα δεν άλλαξε. Δοκιμάστε ξανά όταν τελειώσει (περίπου 6 λεπτά).", { sha7 });
    return publishError("engine_dirty", { reason: "ci_pending", sha }, sentence);
  }
  if (state === "failed") {
    const sentence = ui("Ο αυτόματος έλεγχος (CI) της μηχανής {sha7} στο GitHub απέτυχε, οπότε η αναβάθμιση δεν γίνεται. Τίποτα δεν άλλαξε. Διορθώστε τη μηχανή και δοκιμάστε ξανά.", { sha7 });
    return publishError("engine_dirty", { reason: "ci_failed", sha }, sentence);
  }
  const sentence = ui("Η μηχανή {sha7} δεν έχει περάσει ακόμη τον αυτόματο έλεγχο (CI) στο GitHub, οπότε η αναβάθμιση δεν γίνεται. Τίποτα δεν άλλαξε. Δοκιμάστε ξανά όταν περάσει.", { sha7 });
  return publishError("engine_dirty", { reason: "ci_missing", sha }, sentence);
}

/**
 * The production check: GitHub is asked once per engine commit while it is not green yet; a green answer is kept
 * (a commit's passed CI does not change), so «Αναβάθμιση όλων…» asks once, not once per site.
 */
export function engineCiReader(run: PublishCommandRunner): (enginePath: string, sha: string) => Promise<EngineCiState> {
  const green = new Set<string>();
  return async (enginePath, sha) => {
    if (green.has(sha)) return "green";
    const state = await readEngineCiState(run, enginePath, sha);
    if (state === "green") green.add(sha);
    return state;
  };
}
