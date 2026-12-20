# By hand (the reference setup)

Client repos deploy as Cloudflare Workers via the unified **Workers** static-assets flow —
not the older Pages UI, which has no "Build output directory" field. A client site is a
Worker `<slug>`, live at `https://<slug>.<subdomain>.workers.dev` (the site's own account in the
Doctor's Cloudflare, `docs/developer/ACCESS-MODEL/` §4 and §7),
deployed from `<owner>/<repo>`. **This engine repo deploys nothing**: its own `wrangler.jsonc` names
`restoria`, so even a manual deploy from here can't touch a client site. The setup, as proven on
the first client sites (originally copied from the first client's sibling repository in the workspace):

1. Cloudflare dashboard → Workers & Pages → **Git-connected** project, repo `<owner>/<repo>`,
   production branch `main`. **Re-pointing an existing Worker to another repo** (how the
   split was done): Settings → Builds → **Disconnect**, then **Connect** → GitHub → the new
   repo → same build/deploy commands, root `/`, non-production builds off, and keep the
   Worker's existing build API token (the dialog's "missing `email_routing_*` permissions"
   note concerns inbound Email Routing rules — irrelevant to the outbound `send_email`
   binding; ignore it). There is no change-repo control. Bindings, vars and secrets
   live on the Worker, not on the Git link, so nothing else moves — but Connect
   does **not** build by itself: push a commit to the new repo's `main` to get the first
   deploy (visible in the Deployments tab, and as a "Workers Builds" check on the commit in
   GitHub).
2. Committed `wrangler.jsonc`:
   ```jsonc
   { "$schema": "node_modules/wrangler/config-schema.json",
     "name": "<slug>", // "restoria" in this engine repo's copy — the only line that differs
     "compatibility_date": "2026-07-31",
     "main": "src/worker/index.ts",
     "assets": { "directory": "./out", "binding": "ASSETS",
       "not_found_handling": "404-page",
       "run_worker_first": ["/api/*", "/images/video/*", "/media/video/*"] } }
   ```
   `main` points at a real Worker script (plan 23 §3.6 task 2), but
   `run_worker_first` scopes it to `/api/*` and to the self-hosted video prefix
   `/images/video/*` and `/media/video/*` only — every other path is still served straight from
   static assets with zero Worker invocation, same as before this was added.
   The video prefixes are there because Workers Static Assets answers every request
   with the whole file (`200`, no `Accept-Ranges`) and Safari and every iPhone
   refuse a video that way: `src/worker/video.ts` answers `GET`/`HEAD` under it
   with byte ranges (`206`, `416`, `If-Range`, HEAD; the logic is the pure
   `src/lib/http-range.ts`). `src/worker/video.test.ts` reads `wrangler.jsonc`
   and fails when a `VIDEO_PREFIXES` entry is not listed, so code and config cannot drift
   apart; RUNBOOK §3 says how to check it live. The committed file also carries the Worker's other bindings:
   `send_email` → `FORM_EMAIL` (placeholder destination until h23-09, always equal to `vars.FORM_EMAIL_TO`, which the publish writes with it) and `ratelimits` →
   `PUBLIC_RATE_LIMIT` (the throttle on the two public POST routes). It holds no editor settings: a site has no web
   editor, so no KV namespace, no Access application and no GitHub App values. **A new site gets only `name`** (via
   `patchWranglerConfig`); the `send_email` destination stays the placeholder until the site has its own domain, and
   then `workers_dev` and `preview_urls` go off too. The rest of the template (`main`, `assets`, `send_email`,
   `ratelimits`) stays as committed. An existing client repo keeps its own values, so
   when pulling engine changes into one, merge `wrangler.jsonc` by hand (a new block such as `ratelimits`) rather than
   overwriting it. A site set up before plan 62 may still carry `DRAFT_KV` and the variables `CF_ACCESS_TEAM_DOMAIN`,
   `CF_ACCESS_AUD`, `GITHUB_APP_ID` and `GITHUB_REPO`; they do nothing now, and «Αναβάθμιση μηχανής…» removes them
   (§9, `publish/retired-settings.ts`). Setting a secret deploys a new Worker version on its own, no rebuild.
3. **Build command:** `npm run build`. **Deploy command:** `npx wrangler deploy`.
4. **`.nvmrc` (`24.22.1`) pins Node on Cloudflare's build image.** Cloudflare has no separate npm pin, so npm comes
   from that Node, and the lockfile needs npm 11 (§2 explains why).
5. The `*.workers.dev` subdomain ships **disabled by default**. Switch it on or off under the Worker → **Settings →
   Domains & Routes** (if your screen shows a «Domains» tab instead, use that): next to `workers.dev` click Enable or
   Disable. The section **Version URLs** (formerly Preview URLs) has its own switch: disabling `workers.dev` does not
   disable Version URLs (checked against Cloudflare's help pages 2026-10-30, not clicked).
6. **Build cache: off by default, turn it on** — **Settings → Build → Build cache →
   Enable**, per Worker, in the dashboard only (no `wrangler.jsonc` key exists for it).
   Cloudflare then reuses the npm download directory and Next's `.next/cache` across runs.
   It does **not** cache arbitrary directories, so `public/media-optimized/` (gitignored,
   rebuilt by `prebuild`) is not kept itself. But `optimize-media` keeps each photo's
   finished AVIF and webp files inside `.next/cache/restoria-media/` (p30-05), so with the
   cache on, a Publish that changed only text encodes no photo: the `optimize-media` line of
   the build log ends `(N cached, 0 encoded)` instead of `(0 cached, N encoded)`, and only
   copying remains. **That Cloudflare keeps this folder is unproven until a real Workers
   Build shows it** — read that log line on the second build of a site (the first client site
   after its re-seed is the first candidate). `scripts/build-client.mjs` clears `.next` before
   every build but keeps that one folder, and CI restores it with `actions/cache`
   (`.github/workflows/ci.yml`). Reference timings from an early site's first
   uncached build (2026-09-12): initializing 2s, cloning 3s, installing 39s, building 59s,
   deploying 11s. Cache limits: 10 GB per project; an artifact is purged 7 days after it
   was last read.

**⚠️ In a Git-connected client repo, every push to `main` triggers a production deploy.**
There is no staging branch or manual-approval gate in front of it — commit and push with that
in mind. A push to this engine repo's `main` deploys nothing.

**CI.** `.github/workflows/ci.yml` runs on every pull request to `main` and on every push to `main` that changes
more than documentation (it deploys nothing — Cloudflare's Git connection does that, and only in a client repo) as
**two jobs**, both on the fixed image `ubuntu-24.04` (not `ubuntu-latest`, which GitHub moves to 26.04 in October 2026; to move, try `ubuntu-26.04` on a branch first, then change both jobs). The first, `check`, runs on
Node 24, against the repo's own content (the fictional doctor example): `npm ci` → `npx next typegen` → `tsc --noEmit` → `npm run lint` →
`npm run lint:editor-labels` → `npm test` → `npm run audit-content` (a report, never a gate) →
restore the image variants cache (`actions/cache` on `.next/cache/restoria-media`, p30-05: the build's
`optimize-media` line then reads `(N cached, 0 encoded)` while the photos are unchanged) →
`npm run build`, whose `postbuild` ends with `audit-routes` and `audit-headings` (not repeated as steps since plan
53, OPS-015) → `node scripts/bundle-budget.mjs` (JavaScript per route against its budget, plan 39 A13: the route's first-load chunks, or what its heaviest built page in `out/` loads (its scripts plus the chunks its HTML preloads, no `noModule`), whichever is larger) → `node scripts/pinned-pages.mjs check` (the unchanged-sites check: the built doctor example against its record, RS-UPG-GUARD; a site repository without the script skips it). `audit-routes` proves the build emitted exactly the pages the doctor document serves. The same
sequence runs locally, once. **Docs-only pushes start no run** (`paths-ignore`: `**/*.md`, `docs/**`, `plans/**`,
the list `CI_SKIPPED_PATHS` in `scripts/engine-ci-state.mjs`, kept equal by `build-pipeline.test.ts`): the free
plan's 2,000 Actions minutes a month were 80% used. The upgrade's CI gate (`publish/engine-ci.ts`) and `npm run
package-editor` therefore judge a commit by the CI of the newest commit at or before it that changed anything else
(`lastCodeCommit`; the search follows `main`'s first-parent line, so it finds merges, never a merged branch's own
commits, which CI never ran on): a docs commit on top of red code stays refused. GitHub runs CI only on the newest
commit of a push, so when several commits are pushed together the code commit may have no run: both ask about each
first-parent commit from the commit down to the code commit (`ciCommitsArgs`, at most `CI_COMMITS_MAX`, all hold the
same code), newest first, and the first one with check runs answers; only when none has any is it «not checked». Pull requests always run, so a required check
never waits for a run that cannot start. The second job, `editor-e2e` (plan 45 E5), builds and starts the editor (`npm run editor`) on a
temp workspace under `/tmp/restoria-e2e` with no Cloudflare key file, then runs `node scripts/e2e-editor.mjs --runs 1`
in the runner's own `google-chrome` (`CHROME_PATH`, `E2E_NO_SANDBOX=1`; playwright-core is installed outside the
project into `/tmp`, `PLAYWRIGHT_CORE`). A Windows
run of the same script (the `scripts/e2e-editor.mjs` row in §6) is the check for the publish paths.

Manual fallback (Git-connect down, or no dashboard access): see [`RUNBOOK.md`](../../RUNBOOK/README.md) §2a, the one copy of
the commands. It must run from the client repo's folder, with `wrangler` signed in to the **site's own** Cloudflare
account (`docs/developer/ACCESS-MODEL/` §4).

A site ships **noindex** until launch (`identity.noindex: true` — which also withholds the
`Sitemap:` line from `robots.txt` and makes the build add `X-Robots-Tag` to `out/_headers`),
reverted at launch by flipping that one flag per `RUNBOOK.md` §1. The schema default stays `false` (a site made before
the field existed is live), so every new site writes `true` out (`startHidden`, plan 40 A21) and the pre-publish check
`hidden_from_search` reminds you while a site with its own domain is still hidden. The mirror check
`canonical_host_mismatch` (SEO-06; a warning naming «Τομέας») fires while a connected domain is not the host the build's
canonical links, sitemap and structured data would use: that is `pickServerUrl` over the editor's `RESTORIA_PUBLIC_ORIGIN`
(`PrePublishInput.publicOrigin`, a site made here only: `sitePublicOrigin`) and `identity.domain`, so it fires for an
attached site whose «Τομέας» still names workers.dev. `wrangler.jsonc`'s `main` is `src/worker/index.ts`, and it implements
its routes: the two the live forms call — `POST /api/forms/:formId` (Turnstile, parse,
validate, email send — the contact form) and `POST /api/newsletter` (Brevo
double opt-in — the newsletter form, a separate route since it's a different job than an
owner-notification email). The site has no editor, so there is no other API route: any other path under
`/api/` answers a JSON 404, and a known route asked with the wrong method a JSON 405.
Beside those routes it answers `GET`/`HEAD /images/video/*` with byte ranges for the
self-hosted intro video (`src/worker/video.ts`, checked first in the handler and apart from
every `/api/*` rule: no rate limit, read only).
Real sends on the first two are still gated on provisioning (destination address, Turnstile
secret, verified sending domain, a Brevo API key — none set yet, see §10), and the forms route
additionally on `integrations.formDelivery.enabled` in `content.json` — default `false`, and
until an operator sets it `POST /api/forms/:formId` answers `503 delivery_disabled` first,
before it parses the body (the newsletter route is not behind that flag; it answers `503
newsletter_unavailable` by itself until its Brevo list, template and key exist, and `502
newsletter_failed` when Brevo refuses). The forms route
persists nothing — no KV, no database — so the emailed notification is the only copy of a
submission.

Full client-delivery context for deploying a *new* client site the same way (domain attach,
indexing, handover) is in the Owner's delivery playbook (Restoria repo only).
