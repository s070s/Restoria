# 4e. Dependencies and CI

- **Dependabot** (`.github/dependabot.yml`) opens grouped pull requests, never auto-merged, for
  `npm` and for `github-actions`, both `semiannually`: for npm one PR for the coupled framework
  core (`next`, `react`, `react-dom`, `eslint-config-next`, `next-intl`) and one for every
  other minor/patch bump, with the majors of `eslint` and `@types/node` ignored (the
  reasons are in the file). Security updates ignore that schedule and arrive as their own
  immediate PRs — but only where **Dependabot alerts and Dependabot security updates are
  switched on**, a per-repo GitHub setting no file can enforce (confirm rather than assume). Check both on the engine repos (`Restoria` and
  `restoria-ingest`). **Site repositories get alerts only (Owner decision):** the
  engine's `dependabot.yml` is never copied to a site, and security-update pull requests are not wanted in hundreds of
  repositories; an engine fix is made once and brought to every site by Upgrade all… («Αναβάθμιση όλων…»). A client repo the editor
  creates (first publish P4, or its first GitHub backup) gets «Dependabot alerts» switched on through the API; when
  GitHub refuses, the run only warns (P4's line, or the backup's Activity log… («Αρχείο ενεργειών…»)) and you switch them on by hand:
  the repo → Settings → Advanced Security.
  The editor (`enableSecurityAlerts`, `publish/site-repo.ts`) switches on the alerts only.
- **`npm audit` before each release** (a go-live, a handover), following
  [`audit-exceptions.md`](../../audit-exceptions.md): a new high or critical advisory reachable in
  the shipped site or the Worker is fixed at once; anything else is recorded there with its
  reason and a re-review date. The Worker bundles `zod`,
  so an advisory against it is one that matters.
- **A push to `main` that changes only documentation starts no CI run** (`*.md`, `docs/`, `plans/`):
  the free GitHub plan has 2,000 Actions minutes a month and one run costs about 14. Pull requests always run. The list
  is `CI_SKIPPED_PATHS` in `scripts/engine-ci-state.mjs`; Upgrade engine… («Αναβάθμιση μηχανής…») and `npm run package-editor` then judge
  such a commit by the CI of the last commit that changed code (searched along `main`'s first-parent line: merges, not
  branch commits), so a docs-only head does not block them. GitHub runs CI only on the newest commit of a push, so
  when several commits are pushed together they ask about each commit from the head down to that code commit, newest
  first, and the first one with check runs answers; only when none has any is the commit «not checked».
- **Actions minutes, measured (RS-SCALE-11, 2026-11-17).** One CI run bills about 14 minutes: `check` 8.6 and
  `editor-e2e` 5.0 on average, each job rounded up to whole minutes (61 CI runs from 18 October to 17 November, 825
  minutes in all). The 2,000 free minutes a month are shared by every private repository of the GitHub login: on 1 to
  17 November it used 741 Linux minutes and 48 Windows minutes (Windows counts double), 708 of them for Restoria.
  - **Projection:** at November's own pace the month ends at about 1,480 minutes, under the allowance. A week of
    agent work like 11 to 17 November (47 runs, 683 minutes) would reach about 2,900 if it went on all month.
  - **The rule:** read the month's use before a busy stretch,
    `gh api "users/<login>/settings/billing/usage?year=<yyyy>&month=<m>"` (items with `product` `actions`). Above
    1,500 minutes, land several finished branches in one push instead of one push each. Minutes are never bought
    (Owner decision). If the allowance runs out, GitHub starts no run until the 1st of the next month, so Upgrade
    engine… («Αναβάθμιση μηχανής…») and `npm run package-editor` wait for a green run too.
- **CI is locked down.** `.github/workflows/ci.yml` gives the workflow token `contents: read`
  and nothing else, cancels a run that a newer push has superseded (`concurrency`), and pins
  every action to a full commit SHA with the release in a trailing `# vN` comment — a tag can
  be moved to other code, a SHA cannot, and the job runs `npm ci` and the build with the token
  in reach. The checkout also drops the token from `.git/config` (`persist-credentials:
  false`). Dependabot's `github-actions` ecosystem bumps the SHA and the comment together;
  review those PRs like any other dependency change, and never "fix" a pin by going back to a
  bare tag. If a run ever fails with "unable to resolve action", re-resolve the pin:
  `gh api repos/actions/<name>/git/ref/tags/<vN> -q .object.sha` (an annotated tag needs one
  more hop, `git/tags/<sha>`), then update the SHA and the comment.
