/**
 * Step 1 (GitHub) of plan 06 §3.3's one-click generate: create a new private
 * client repo, seeded from this engine repo's tracked tree, with the
 * intake-derived `content.json` + media committed and Restoria-only files
 * stripped. Every function here only *plans* `git`/`gh` invocations
 * (`CommandInvocation`s) — see `./types.ts`'s docblock
 * for why; the live runners are `publish/provision.ts` and `publish/upgrade.ts`
 * (plan 35).
 *
 * ── Why `git fetch` + `git read-tree -u --reset`, not `git archive | tar` ──
 * The hand-run process (`docs/developer/DEVELOPER-GUIDE/` "Set up a site by hand")
 * copies the engine with no history into a fresh `git init -b main`; an
 * older version did it with `git archive | tar`. This operator's own environment guardrails
 * (`.claude/CLAUDE.md`: "Windows: never `git archive | tar`") rule that out
 * on this Windows machine — piping this tree's archive through `tar`
 * mangles the Greek filenames under `content/media/` (mojibake), and this
 * engine repo's own content is bilingual Greek/English with Greek media
 * filenames throughout. `git read-tree -u --reset <tree-ish>` is the
 * alternative already proven in this exact workspace for exactly this kind
 * of move: `todos/p21-21` re-seeded `dr-deigmatias` from this engine with
 * `git fetch <path> main && git read-tree -u --reset $(git rev-parse
 * FETCH_HEAD)`, run from Git Bash (binary-safe redirection). This module
 * adapts that proven recipe to a *fresh*, still-historyless repo
 * (`git init -b main` first) instead of re-seeding an existing one — which
 * is what the by-hand recipe's step 1 ("no engine history") already
 * asked for: a brand-new repo's first commit *is* the seed, so there is no
 * separate "new history" step to add.
 */
import { RESTORIA_ONLY_PATHS } from "@/lib/site-repo-paths";
import { assertValidClientSlug } from "./slug";
import type { CommandInvocation } from "./types";

/**
 * Tracked paths that exist for the engine repo's own development and must
 * not ship in a client repo (`plans/01-branding-access-rename.md` §7's open
 * item, closed here): the engine's own two-vertical CI, and the plan-26
 * template-authoring library (style-kit migrations + the shared preset
 * media Restoria's own builder draws from — a client repo needs the ONE
 * preset it was built from, already composed into its own `content.json`/
 * `content/media/`, not the whole authoring library).
 *
 * `plans/` — named in the todo's own wording — needs no entry here: it is
 * git-excluded from this repo already (never tracked), so `git read-tree`
 * below never brings it over in the first place.
 *
 * `.github/dependabot.yml` (plan 35, DESIGN §1): a client repo never takes
 * dependency updates of its own — it gets them only through an engine upgrade —
 * so Dependabot must not open pull requests there.
 *
 * `src/app/(control-plane)` and the local editor's own scripts (plan 45, E7): the client list, provisioning and
 * publishing are the Owner's product (agreement §6), so a site repository — handed over or leaked — never carries
 * them. The site's build already ran without the control plane (`scripts/build-client.mjs`), and nothing it keeps
 * imports either (`src/lib/site-repo-paths.test.ts`). An engine upgrade removes them from existing sites.
 */
export { RESTORIA_ONLY_PATHS } from "@/lib/site-repo-paths";

export interface RepoSeedParams {
  readonly slug: string;
  /** The business GitHub identity's org (plan 28 rule 1/3) — never the
   *  operator's personal account. */
  readonly githubOrg: string;
  /** Absolute path to this engine repo's own working copy — the `git fetch`
   *  source. */
  readonly engineRepoPath: string;
  readonly engineBranch: string;
  /** Absolute path where the new client repo's working copy is created. */
  readonly targetPath: string;
}

/**
 * The ordered local `git` invocations that turn an empty `targetPath` into a
 * freshly seeded, history-of-one client repo: init, fetch the engine tree
 * without adding a permanent remote, materialize it, then strip the
 * Restoria-only paths. Stops short of `git add`/`git commit` (see
 * `planCommitCommands`) so a caller can write the seeded `content.json` and
 * media into the working tree in between, matching the by-hand recipe's step
 * order (seed the template, *then* replace `content.json`).
 */
export function planRepoSeedCommands(params: RepoSeedParams): CommandInvocation[] {
  assertValidClientSlug(params.slug);
  const init: CommandInvocation = {
    command: "git",
    args: ["init", "-b", "main"],
    cwd: params.targetPath,
    purpose: "start the new client repo with new history (DEVELOPER-GUIDE, set up a site by hand, step 1)",
  };
  return [init, ...planEngineTreeCommands(params)];
}

/**
 * The engine's tree read over the repository at `targetPath`: fetched, materialized, the Restoria-only paths
 * stripped. The seed runs it right after `git init`; a first publish resumed on its own earlier push runs it over
 * that push (`publish/provision-resend.ts`), so the new commit brings the engine's newer `main`.
 */
export function planEngineTreeCommands(params: RepoSeedParams): CommandInvocation[] {
  assertValidClientSlug(params.slug);
  const commands: CommandInvocation[] = [
    {
      command: "git",
      args: ["fetch", params.engineRepoPath, params.engineBranch],
      cwd: params.targetPath,
      purpose: "fetch the engine's tree without adding a permanent remote",
    },
    {
      command: "git",
      args: ["read-tree", "-u", "--reset", "FETCH_HEAD"],
      cwd: params.targetPath,
      purpose:
        "materialize the fetched tree into the working copy — the Windows-safe replacement for `git archive | tar` (see this module's docblock)",
    },
  ];
  for (const path of RESTORIA_ONLY_PATHS) {
    commands.push({
      command: "git",
      // `-f`: right after `read-tree` every file is staged (a new repository has no commit yet), and a plain `git rm`
      // refuses to remove it (found running the seed on real git). It removes exactly the same paths.
      args: ["rm", "-r", "-q", "-f", "--ignore-unmatch", path],
      cwd: params.targetPath,
      purpose: `strip Restoria-only path "${path}" (plans/01-branding-access-rename.md §7)`,
    });
  }
  return commands;
}

/** Stages and commits the seeded working tree — the new repo's one and only
 *  history entry (see this module's docblock). */
export function planCommitCommands(params: { readonly targetPath: string; readonly message: string }): CommandInvocation[] {
  return [
    {
      command: "git",
      args: ["add", "-A"],
      cwd: params.targetPath,
      purpose: "stage the seeded content.json + media + the stripped tree",
    },
    {
      command: "git",
      args: ["commit", "-m", params.message],
      cwd: params.targetPath,
      purpose: "the new repo's one seed commit",
    },
  ];
}

/** Points the freshly seeded local repo at its new GitHub remote and pushes
 *  it — the only network-touching `git` calls in this plan. */
export function planPushCommands(params: {
  readonly slug: string;
  readonly githubOrg: string;
  readonly targetPath: string;
}): CommandInvocation[] {
  assertValidClientSlug(params.slug);
  const remoteUrl = `https://github.com/${params.githubOrg}/${params.slug}.git`;
  return [
    {
      command: "git",
      args: ["remote", "add", "origin", remoteUrl],
      cwd: params.targetPath,
      purpose: "point the new local repo at its GitHub remote",
    },
    {
      command: "git",
      args: ["push", "-u", "origin", "main"],
      cwd: params.targetPath,
      purpose: "push the seeded history",
    },
  ];
}
