# Publishing from the editor (plan 35)

Workspace sites are published by the local editor; the operator's steps are in
the Owner's delivery playbook (Restoria repo only), the accounts and keys in `ACCESS-MODEL.md` §4 and §10, recovery
in `RUNBOOK.md` §2a and §2e–§2h. How it works:

- **Where builds run.** Cloudflare **Workers Builds**, in each site's own Cloudflare account
  (3,000 free build minutes a month per account; GitHub Actions' 2,000 a month would be shared by
  the whole org). The editor sets the build up through the Workers Builds REST API: the
  repository connection, a trigger for `main` only (`npm run build`, then
  `npx wrangler deploy --message "$WORKERS_CI_COMMIT_SHA"`, skipped while the build variable
  `RESTORIA_OFFLINE` is `true`; root `/`, build cache on), the build variable
  `RESTORIA_FALLBACK_SERVER_URL` (the site's `workers.dev` address, the canonical URL while
  `identity.domain` is empty), the build variable `RESTORIA_PUBLIC_ORIGIN` (the canonical URL over
  `identity.domain`: the `workers.dev` address until the planned domain is connected, then that
  domain — a planned domain is not an address yet; «Επισκευή δημοσίευσης…» notices a
  domain connected by hand in the dashboard, records it as `deploy.domain` and updates the
  variable, and the next build uses it) and the first build. Site repos carry no workflow; the seed strips the engine's `ci.yml` and
  `dependabot.yml` (`RESTORIA_ONLY_PATHS`), and since plan 45 (E7) the whole control plane `src/app/(control-plane)`
  and the local editor's own scripts and their tests: they stay the Owner's, and nothing a site keeps imports them
  (`src/lib/site-repo-paths.test.ts`). Since plan 53 (OPS-011) also the Owner's backup script
  `scripts/backup-owner-data.ps1` and his own manuals (`EDITOR-GUIDE.md`, the delivery playbook, `docs/owner/`, the Greek everyday guide),
  and the seed and the upgrade drop from the site's `package.json` the npm scripts that
  run a stripped file (`RESTORIA_ONLY_NPM_SCRIPTS`: `editor`, `editor:dev`, `shortcut`, `backup`, `package-editor`, `measure:reload`, `fleet-health`, `renewals`, `client-backup`, `client-backup:passphrase`, `client-restore`, `lint:editor-labels`, `typecheck`). Since RS-SITE-LEAN-FILES the engine also writes only the **keep set** to a site (`scripts/site-keep-set.mjs`, listed with `--table` or `--dropped`; §6): the seed and the upgrade remove from the site's repository the editor's own components (`src/app/admin`), the tests of editor code and every file nothing the site builds imports, so the editor preview, which runs from Restoria, shows the same. A site keeps README, this guide, TAKEOVER, ΟΔΗΓΟΣ-ΙΑΤΡΟΥ, CONTENT-SCHEMA, and
  ACCESS-MODEL and RUNBOOK, which TAKEOVER's steps point into. «Αναβάθμιση μηχανής…» keeps the site's own `content/` and
  `public/images/` but brings the engine's `content/examples/` (engine files its tests read), so `npm test` in a
  site repository passes; a test that needs a stripped path skips there (`src/lib/test-fixtures/site-repository.ts`).
  `emit-build-info.mjs` writes
  `out/build-info.json` with the commit taken from `WORKERS_CI_COMMIT_SHA`, else `GITHUB_SHA`,
  else `git rev-parse HEAD`; the editor compares it with the commit it pushed.
- **SWC's native addon on a Workers Build.** `@swc/core` (loaded by the next-intl plugin in `next.config.ts`)
  unpacks its Linux binary into a cache folder on first load and refuses a folder that another user could replace; on
  Cloudflare's build machines both of its default folders fail that check ("Failed to load native binding", every
  build from 2026-11-13). `scripts/build-client.mjs` therefore gives `next build`, only when `WORKERS_CI` is set on
  Linux, `SWC_NATIVE_BINDING_CACHE=<repo>/node_modules/.cache/swc-native-binding` and
  `SWC_NATIVE_BINDING_CACHE_SKIP_SECURITY_CHECK=1` (SWC's documented setting for build machines; the container runs
  alone). A build variable of the same name set in the dashboard wins; only the one it leaves unset is added
  (`scripts/native-binding-cache.mjs`).
- **The build key (the Doctor's own).** A new site builds with a key made under the Doctor's own Cloudflare login,
  named `restoria-build-<slug>`, so the Owner's login never reaches Cloudflare's limit of 50 keys per user. The Doctor
  signs in on the Owner's screen and types the password and the second step himself. The Owner makes the key under
  My Profile → API Tokens (the permissions are in `ACCESS-MODEL.md` §4) and pastes it into «Κλειδί κατασκευής του
  ιατρού» in «Πρώτη δημοσίευση…» (to replace a key that stopped working: «Επισκευή δημοσίευσης…»). «Έλεγχος κλειδιού»
  checks that it is active and reaches the site's account and its Workers; the editor then registers it and never
  stores it: it goes from the request straight to Cloudflare (`publish/doctor-build-key.ts`). The Owner's own
  Cloudflare key for the control plane is a different key (the Secrets bullet below).
- **Domain dates.** The dashboard card «Τομείς» warns 60, 30 and 7 days before a domain expires. The date comes from
  the public RDAP service for most domain endings (only the domain name leaves the computer) and is typed by hand for
  `.gr`, which has no RDAP; it is kept in the editor's local data, never in a site.
- **What the editor runs.** Only `fetch` to the Cloudflare and GitHub APIs (and to Google Fonts, below) and the
  programs `git` and `gh` (`publish/run-command.ts`, `shell: false`, so `.cmd` files such as `npm` or
  `wrangler` cannot start). Git authenticates with `gh auth git-credential` passed on the command
  line, never a global git setting. Every GitHub action — a `gh` call or a git command that talks to GitHub — acts as the
  `expectedGithubLogin` of the publish settings, whichever account `gh` has as its default: `publish/github-account.ts`
  (`githubAccountRunner`, applied by `auditedRunner` and the engine CI check) reads that account's key with
  `gh auth token --user <login>` (`readGithubToken`) and gives the command `GH_TOKEN` in its environment, which `gh` and
  `gh auth git-credential` use before any stored login. The token is never in an argument, a log or an audit line
  (the audit writes arguments, not the environment). `assertGithubLogin` stays as a defense: `GET /user` with that
  token must be the expected login. No `gh auth switch` is needed; an account missing from `gh` is a
  `provider_auth` sentence that tells to run `gh auth login` as it.
- **Fonts stored in the site (plan 39 A4).** Before «Δημοσίευση», «Αναβάθμιση μηχανής…» or the first push of
  «Πρώτη δημοσίευση…» (P6: the seed commit, and a resumed run's push, `working-copy.ts`/`provision-resend.ts`) stages the working copy,
  `publish/store-fonts.ts` stores every Google font the site's build asks for (`googleFontRequests`, the engine's
  default for an unset role included) in `content/fonts/`: one Google Fonts CSS API request per font with `text=` (the
  characters of Google's `latin` and `greek` subsets, `src/lib/stored-fonts.ts`) and a browser User-Agent, then each
  distinct woff2 file once (a variable family's weights share one file), named `<family>-<sha256 prefix>.woff2`, and
  the list `fonts.json`, and one `<family>-ofl.txt` per font (`publish/font-license.ts`: the copyright line and
  license address are read from the font file's name table, then the SIL Open Font License text follows; a font not
  under the OFL is not stored; a font stored earlier gets its file from its stored file, with no download). A font
  already stored with the current character set is kept (no download); the folder holds exactly what the document uses. Downloads stay in memory for the editor's run, so a plan's download serves
  its confirmed run and every other site with that font. When Google does not answer, nothing stops: the plan
  says which fonts were not stored, the build asks Google for those as before, and the next publish tries again.
  `remoteChangedPaths` ignores `content/fonts/` (it is made from the document again at every publish). P6 stores
  them without plan lines: the first build already loads them from the repository (plan 40). A font the engine
  carries (Unageo, §8 «Fonts») is never stored: the site has its file with the engine.
- **Code.** Everything lives in `src/app/(control-plane)/restoria/publish/` (stripped from client
  builds with the rest of the route group): contracts (`types.ts`, `errors.ts`, `plan.ts`),
  foundations (`secrets.ts`, `http.ts`, `run-command.ts`, `audit.ts`, `lock.ts`, `redact.ts`; `audit-actions.ts` is
  the one list of the log's action lines: `appendAudit` takes only an `AuditAction` made by its builders, and
  `auditSentence` in `lib/publish-copy.ts` has one Greek sentence per kind, so a new kind of line needs both, UXF-23), the
  Workers Builds calls (`builds.ts`), the provisioning runner (`provision*.ts`, `site-repo.ts`,
  `working-copy.ts`), the operations (`site-publish.ts`, `site-status.ts`, `site-rollback.ts`,
  `site-offline.ts`, with `operation-base.ts`, `workers-api.ts`, `live-build-info.ts` (the one reader of the
  live `/build-info.json`; `liveAddresses` lists where: the connected domain first, then workers.dev, so the
  status, the post-deploy report and the owner record's live commit keep working once workers.dev is turned off)), the pre-publish
  checks (`checks.ts`, fed from the site folder by `site-checks.ts`; a finding lists where it is
  in the editor's words, `field-places.ts`: the page's tab name, the section's outline name, the
  field's label from `editor-labels.el.ts` and the language, e.g. «Αρχική → 1. Κεντρική εικόνα → Όνομα ιατρού (ΕΛ και
  EN)», a dotted path only for a field no label names; each finding carries
  `clientData` from the one list `CLIENT_DATA_CHECKS`, and a test publish — request field `test`,
  part of the plan hash, recorded as `deploy.test` — turns those findings into warnings, refuses an
  indexable site, and fills test images into the pushed copy only, `test-images.ts`; **`example_leftovers`** (RS-UX-FIX-04, blocking and
  in `CLIENT_DATA_CHECKS`, so a test publish only warns) is fed `presetSite` — the doctor example and `handoff.unfilled` — only for a site
  with `handoff.fromPreset`, and for a plain example site (`site.json` `source.kind: "example"`, every part counted unfilled, UXF-29) or a copy of one (`source.kind: "duplicate"` whose `source.ref` is still an example site); never for a starter, a blank, an attached site or dr-deigmatias; it reads the document, never writes one:
  `siteLeftovers` (`lib/client-leftovers.ts`) keeps a part of the stored `unfilled` only while the document still holds the example's value there
  (`remainingUnfilled`: the value equals the example's; the biography, portrait, photos and services have their own rules; `pages` is
  covered by the marked texts) and finds the example's specialty words, placeholder sentences and fact texts (`exampleLeftovers`, the client's
  own words taken from the document's specialty, line, name and services), one row per editor place, each with the dotted path of
  its first field; the finding lists every row, not only `MAX_ITEMS`), the post-deploy SEO report
  (`post-deploy-report.ts`, the checklist of `src/lib/seo-checklist.ts` that
  `scripts/seo-checklist.mjs` runs too), the engine upgrade (`upgrade.ts`: the engine commit must have a green CI
  run, `engine-ci.ts`; a confirmed upgrade is built in the working copy before its push, `site-build.ts`, and its
  commit and push are publishing's own, so a push that timed out but landed counts; «Αναβάθμιση όλων…» is
  `upgrade-queue.ts`, see Routes), the colleagues' seats in the Doctor's Cloudflare account (`provision-colleagues.ts`),
  domains
  (`site-domain.ts`, `www-redirect.ts`), the library backup (`library-backup.ts`) and the GitHub backup
  (`backup*.ts`). `publish-checkout.ts` is the one module for the working copy `data/repos/<slug>`
  (its folder rule, its `origin`, git's failure sentences, the network timeout and the commit
  identity), and `builds.ts` the one description of every Workers Builds call, sent by
  `provision-builds.ts`. A site counts as set up (`isProvisioned`, `lib/deploy-settings.ts`) only
  once «Πρώτη δημοσίευση…» finished: Worker, build trigger, a commit on `main` and the address.
  The `deploy` block of `site.json` is read and written only through `lib/deploy-settings.ts`
  (`readSiteDeploy`, `updateSiteDeploy`; ids only, a secret-shaped value is refused).
- **Routes.** `POST /restoria/api/sites/<slug>/{provision|publish|rollback|offline|upgrade}` are the
  operations (the backup has `POST …/<slug>/backup` and `POST /restoria/api/backup/restore`),
  all behind the control plane's write guard. Others under `api/sites/<slug>/`: `attach`, `audit`, `brevo-key`, `components`,
  `domain`, `handover` (and `handover/checks`, `handover/verify`, `handover/preview`), `invite` and `status`. «Αναβάθμιση όλων…» is `GET|POST /restoria/api/upgrade-all`
  `{action: start|advance|upgrade|stop|resume}` (plan 40): a run kept in the control-plane database
  (`lib/upgrade-runs.ts`, tables `upgrade_runs`/`upgrade_run_sites`, migration 3) and moved by
  `publish/upgrade-queue.ts`. The editor process is its clock (plan 45, A-08): a background job
  (`ensureUpgradeDriver`, started by `start`/`upgrade`/`resume` and by a `GET` of a moving run; `advance` only
  answers) calls `stepUpgradeRun`,
  which does at most one site's dry run or confirmation
  (`upgradeSiteWithEngine`, the site route's own code, confirmed with the plan hash its check stored) under a
  two-minute lease and answers `nextInMs`. A step reads only the rows it needs (the first site in a state, a count,
  never the whole run; migration 9 indexes the sites by state) and, after the awaited dry run, writes the site's line,
  the run's move and the lease release in one transaction (`inTransaction`); no transaction is ever open across the
  dry run, so its cost per site does not grow with the fleet (RS-SCALE-13; `scripts/scale-fleet.mjs` step
  `upgrade_dry_run_pass`). The control-plane database runs `PRAGMA synchronous = NORMAL` under WAL
  (`configureConnection` in `lib/db.ts`): a commit does not wait for a disk flush; the file stays intact, and only a
  power cut or system crash can lose the last few commits. The job waits at most `DRIVER_HEARTBEAT_MS` between calls,
  and the dialog only reads the run every 3 s, so closing it never stops the run. A refusal that GitHub limited the
  requests (`isRateLimited`) makes the run wait `RATE_LIMIT_BACKOFF_MS`, doubled each time in a row up to
  `MAX_BACKOFF_MS` (migration 4: `backoff_until`, `backoff_count`), and then try the same site again. Upgrades go
  `PAUSE_BETWEEN_SITES_MS` apart, the
  first wave (`FIRST_WAVE_SITES`, test publishes first) must be online before the rest, at most
  `MAX_BUILDING_SITES` build at once, and each pushed commit is followed (`readUpgradeLiveState`: the live
  `/build-info.json`, else the Worker's builds) until online. The PC builds a pushed tree first (`site-build.ts`) and compares its pages only
  for a sample (RS-SCALE-03, RS-UPG-SAFE; `lib/upgrade-sample.ts`): the step that ends the check keeps the first wave, every site (in run order) with a feature
  no earlier sample site has (`buildSignature` lists them: section types, phone layout and menu, fonts, shape, motion,
  letter case, section look; never colors or texts; read from the working copy `data/repos/<slug>/content/content.json`
  before the write transaction opens) and `SAMPLE_SHARE` (2 percent) of the ready sites picked at random; the others get
  `local_build = 0` (migration 11) and `upgradeSiteWithEngine(…, { localBuild: false })` skips the build and the compare, so only their own
  Workers build checks them, and their engine stays `verifiedLive: null` (never a way back). A site whose working copy or content cannot be read counts as a feature of its own (`unreadable:<slug>`) and is compared. The run's view says
  `compared` per site once the check has ended. A sample site's pages that differ (`differs`) stop the run before its push. Its live
  compare (`scheduleLiveCompare`) is started at the push and asked again once the site is online: the next step is decided only after
  its answer, and a live difference (`live_differs`) stops the run.
  A failed build or `LIVE_TIMEOUT_MS` without it,
  an engine refusal or an engine change since the check, a site that did not build here, `not_configured` and
  `provider_auth` stop the run
  (`paused` + `stop_reason`). A run nobody moved for `STALE_RUN_MS` shows as stopped until «Συνέχεια». «Ρυθμίσεις δημοσίευσης…» (the Cloudflare key and the GitHub org and login) uses
  `GET|POST /restoria/api/publish-settings` and `GET /restoria/api/publish-settings/accounts`, and the
  dashboard reads every site's publishing facts from `GET /restoria/api/publish-overview`. Besides their own fields — `provision`
  `{accountId}`, `publish` `{rebuild?, importRemote?}`, `rollback` `{versionId}`,
  `offline` `{offline}` — each takes `{confirm?, planHash?, stepByStep?, typedConfirmation?}` (only `provision` and `offline`
  honor `stepByStep`: one step, then the new plan; the dialog shows «Βήμα-βήμα» for those two, `offersStepByStep`):
  without `confirm` it answers a plan
  (`{kind:"plan"}`, every step «υπάρχει ήδη» / «θα δημιουργηθεί» / «χρειάζεται εσάς», GET calls
  only — the HTTP clients run `readOnly`); with `confirm` and the same `planHash` it runs it, else
  `plan_changed`. A destructive step needs `typedConfirmation` equal to the slug. One operation per
  site at a time (`withSiteLock`, memory plus `data/repos/<slug>.lock`, stale after 15 minutes ⇒
  `busy`); a holder that is a backup or a cleanup of an idle working copy is waited for, up to a
  minute (`BACKUP_WAIT_MS`), by every operation except the backup itself, which never waits.
  Moving a site to the trash, restoring one and renaming one take the same lock for a
  moment (`withSiteLockAfterBackup`, the same wait), so they answer `busy` while a publishing
  operation of that folder name runs. Refusals are `SiteError`s with a Greek sentence (the ten publishing codes are in
  `LOCAL_ERROR_CODES`, sentences in `src/lib/publish-status.ts`) and the steps reached so far.
  Two routes are not operations: `POST …/<slug>/status` `{report?}` answers «Κατάσταση
  δημοσίευσης» at once, read-only (no plan, no lock; `report: true` adds the post-deploy SEO report
  once the published commit is live), and `GET …/<slug>/rollback` lists the Worker's versions for
  the rollback dialog, read-only.
- **Library and component routes** (under `src/app/(control-plane)/restoria/api/`):
  - `/restoria/api/library` — the saved components, list and save.
  - `/restoria/api/library/<id>` — one saved component.
  - `/restoria/api/library/<id>/update-sites` — bring the sites that use that component up to its newest version; `{dryRun: true}` answers the `plan` (the site components it would update) and writes nothing, `{slugs, version}` updates the planned sites to the plan's `toVersion` and answers 409 `stale` (`reason: "library_changed"`, nothing written) when the library's newest version is another one by then (the dialog then plans again). A `dryRun` that is not a boolean, and `slugs` that are not site folder names (`SLUG_PATTERN`, at most `MAX_UPDATE_SLUGS` = 500), answer 400. The dialog's sentences and labels are `lib/library-copy.ts`.
  - `/restoria/api/library-backup` — the library's backup to its private GitHub repository.
  - `/restoria/api/sites/<slug>/components` — the components of one site.
- **Steps are list-then-create.** Every step looks before it creates, so running a command again
  resumes it and changes nothing that is already right.
- **Secrets.** `publish/secrets.ts` reads `%USERPROFILE%\.restoria\secrets.json`
  (`RESTORIA_SECRETS_FILE` overrides it; what it holds, who can open it and how it is replaced:
  [`RUNBOOK.md`](../../RUNBOOK/03-3-operating-notes.md) §3); the `gh` token of `expectedGithubLogin` (`gh auth token --user`) is read per operation and kept in memory.
  On Windows `publish/secrets-protection.ts` encrypts the file through Windows'
  own PowerShell 5.1, data on stdin only. Under
  a test run the writer stays plain unless a test calls `setSecretsEncryptionForTests(true)`.
  Every secret is registered with `redact()`, and every text that leaves a module (errors, plans,
  logs, `data/audit/<slug>.jsonl`) goes through it. Agents never open `%USERPROFILE%\.restoria\`.
- **GitHub backup.** Each site's private repo gets the whole site folder on the branch
  `restoria-draft`, pushed as the settings' GitHub account a few minutes after saves and on close;
  the build trigger ignores that branch. A linked site and a prospect's sample that was never published
  (`lib/sample-site.ts`: folder `prospect-…`, name «Δείγμα — …», no finished first publish) are skipped:
  `backupSite` answers `sample`, the queue never schedules or resumes them, and no repository is made.
- **Tests never touch the network.** They pass a fake `fetch` (`HttpFetch`, recorded answers with
  pagination and errors) and a fake command runner; the engine upgrade uses real git on temp
  folders. Every test sets `RESTORIA_SECRETS_FILE`, `RESTORIA_AUDIT_DIR`, `RESTORIA_REPOS_DIR` and
  `RESTORIA_SITES_DIR` to temp paths — the default secrets path is refused under a test run.
  Live provider behavior is confirmed only in the supervised run h35-01, by the operator.
- **Emergency fallback:** building and deploying by hand when Workers Builds or the editor is down. The one copy of
  the commands is [`RUNBOOK.md`](../../RUNBOOK/README.md) §2a.

## Build speed (RS-P62-BUILDSPEED, 2026-12-01)

Measured on a test site with `scripts/build-phases.mjs` (3 builds per variant, medians). With the build cache on, a
build takes 62.4 s in total: initializing 21.3, cloning 7.3, installing 14.3, building 7.8, deploying 11.8. A change
was kept only if it saved at least 30 s; none did, so the engine is unchanged:

- **Build cache off (V1):** 105.6 s, 43 s slower; `build_caching_enabled: true` stays in `publish/builds.ts`.
- **No `restoria-draft` branch in the site repo (V2):** saves at most the whole cloning phase, 7.3 s; the backup stays
  on the site's own repository.
- **Site package files without the lint group (V3):** saves at most the whole installing phase, 14.3 s; sites keep the
  engine's package files.

The handoffs note `Restoria/docs/BUILD-SPEED.md` has the per-build numbers.
