# The double-click launcher (plan 39 task 7)

For people who do not use a terminal: `Restoria.cmd` (repository root) and the Desktop icon «Restoria»
(`npm run shortcut`) both run `scripts/launch-editor.ps1`. The script is saved as UTF-8 **with BOM** and
uses only Windows PowerShell 5.1 syntax (no `??`, no `&&`), so keep both when you edit it. In order, it:

1. when something already listens on port 3200, asks `GET /restoria` for the header `X-Restoria-Editor: 1`
   (`EDITOR_MARKER_HEADER`, sent by the editor's server through `next.config.ts`): with it, opens the browser and
   stops; without it (another program), shows a Greek message and opens nothing;
2. one start at a time: while another launcher holds the named mutex `Local\RestoriaEditorLauncher`, or an editor
   holds `.restoria-editor-3200.lock` (gitignored, written by `scripts/editor.mjs` through `scripts/editor-lock.mjs`
   with its process id; not in `.next-editor/`, which `next build` empties) and that process is a live `node`, it
   only shows «Άνοιγμα της Restoria…» (not on top, so the other window's questions stay visible) and opens the
   browser once the port answers. A lock whose process is gone, or is no longer `node` (Windows reuses process ids
   after a restart), is stale and taken over by both. `editor.mjs` itself refuses to start next to a live `node` lock
   holder on the same port, and lets go of the lock when its window is closed (SIGHUP/SIGBREAK) as on a normal exit;
3. checks Node ≥ 24, Git and `gh`; for what is missing it shows a Greek dialog with «Εγκατάσταση τώρα»
   (`winget install -e --id OpenJS.NodeJS.LTS` / `Git.Git` / `GitHub.cli`) and asks to start again afterwards
   (this window's PATH does not see a fresh install). winget's exit code is checked: a failed install is named in
   the message (0 and winget's «already installed» codes count as success). After a good install it reads the PATH
   again: when an older Node.js still comes first (nvm-windows, another installer), it names that `node.exe` and its
   version and says to remove or switch it, instead of offering the same install on every start (plan 53, OPS-013);
4. when `gh auth status` fails, offers a window running `gh auth login --web` (the token is never read or printed);
   «Αργότερα», or a login that does not finish, is only a warning: the editor opens, publishing needs the login;
5. when `node_modules/.package-lock.json` is missing (first run of a zipped copy) or no longer matches
   `package-lock.json` (`node scripts/installed-packages.mjs`: compares the two by content, exit 1 when they differ;
   another system's optional packages may be missing), offers `npm ci` in a visible window;
6. starts `scripts/editor.mjs` in a **minimized** window titled «Restoria — κλείστε αυτό το παράθυρο για
   τερματισμό» (`RESTORIA_WINDOW_TITLE`, kept by `editor.mjs` because `next` renames the console itself), shows
   «Άνοιγμα της Restoria…» until the port answers (20 minutes at most: the first build takes minutes) and opens the
   browser.

`-DryRun` prints every decision and opens no window (`powershell -File scripts/launch-editor.ps1 -DryRun`).
There is no `.exe`: an unsigned `.exe` is flagged by antivirus programs and needs a packaging dependency; the
shortcut's icon (`public/restoria.ico`, from `src/app/icon.svg` through `node scripts/make-icon.mjs`) looks and
works the same.

**Where the editor keeps its data.** In a normal checkout everything is under `data/` (gitignored). A **packaged
copy** (the folder holds `restoria-packaged.json`) is started by the launcher with these variables set to folders
under `%USERPROFILE%\Restoria-data\`, so replacing the program folder with a newer zip never touches the sites:

| What | Variable | Normal checkout | Packaged copy |
|---|---|---|---|
| The sites and the trash (`.trash/`) | `RESTORIA_SITES_DIR` | `data/sites/` | `%USERPROFILE%\Restoria-data\sites\` |
| Working copies of the site repositories (shallow clones, removed again when the site is idle: see «Disk per site» below), publish locks, backup history (`<slug>.backup.git`, packed after each backup: `git repack -d`, and `git gc --auto` when git finds it due) | `RESTORIA_REPOS_DIR` | `data/repos/` | `%USERPROFILE%\Restoria-data\repos\` |
| The publishing audit logs | `RESTORIA_AUDIT_DIR` | `data/audit/` | `%USERPROFILE%\Restoria-data\audit\` |
| The control-plane database `control-plane.db` | `RESTORIA_DATA_DIR` | `data/` | `%USERPROFILE%\Restoria-data\data\` |
| The slow-request log `logs/editor-slow.log` (one line per request or step of a second or more; see §10) | `RESTORIA_DATA_DIR` | `data/logs/` | `%USERPROFILE%\Restoria-data\data\logs\` |
| The engine's history read from the zip's bundle (`engine.git`, OPS-001; rebuilt from the bundle, never edit it) | `RESTORIA_DATA_DIR` | — (the checkout's own `.git`) | `%USERPROFILE%\Restoria-data\data\engine.git\` |
| «Πελάτες»' samples and email drafts (`client-samples/<id>/`) | `RESTORIA_DATA_DIR` | `data/client-samples/` | `%USERPROFILE%\Restoria-data\data\client-samples\` |
| The Owner's component library («Βιβλιοθήκη…», `library/`) | `RESTORIA_DATA_DIR` | `data/library/` | `%USERPROFILE%\Restoria-data\data\library\` |
| The domain dates of the dashboard card «Τομείς» (`domain-expiry.json`; the editor's local data, never in a site) | `RESTORIA_DATA_DIR` | `data/domain-expiry.json` | `%USERPROFILE%\Restoria-data\data\domain-expiry.json` |
| The Cloudflare key file | `RESTORIA_SECRETS_FILE` | `%USERPROFILE%\.restoria\secrets.json` | the same: it was never in the program folder |
| The editor's build (`.next-editor/`) | — | in the program folder | in the program folder; it is rebuilt after an update, never keep anything there |
| The `gh` login | — | `gh`'s own folder | the same |

A variable that is already set (by hand, in the environment) wins over the launcher's. The screenshots of
`scripts/e2e-editor.mjs` go to `E2E_OUT_DIR` (by default outside the program folder, see §6), never into `data/`.

**Disk per site (RS-SCALE-06; `publish/disk-budget.ts`).** What one typical site costs on the Owner's disk, measured
2026-11-19 with dr-deigmatias as the stand-in (its local repository, no GitHub and no token; MB = 1024 KB):

| Part | Before | After | How it was measured |
|---|---|---|---|
| Site folder `data/sites/<slug>` (`content/` and `public/images/`) | 63.3 MB | 63.3 MB | `du -sk` of a copy of `content/` and `public/images/` |
| Working copy `data/repos/<slug>` | 173.4 MB (full clone, 234 commits) | 0 MB when idle; 144.7 MB while a publish or an upgrade runs (shallow clone, 1 commit); a «Αναβάθμιση όλων…» run also keeps 144.7 MB for every site that waits for its upgrade after its check (see below) | `git clone --no-tags file:///…/dr-deigmatias` against the same with `--depth 1`, `du -sk` |
| Kept build cache `.next/cache` (only a site built on this PC, `site-build.ts`) | 108.9 MB | 0 MB (goes with the working copy) | `du -sk .next/cache` in dr-deigmatias |
| Backup history `<slug>.backup.git` | 63.1 MB | 62.9 MB (packed) | 3 backups of the site folder into a bare repository, `du -sk` before and after `git gc` |
| **One site, idle** | **299.8 MB** (408.7 MB with the cache) | **126.2 MB** | sum |
| **2,000 sites, idle** | **585 GB** (798 GB with the cache) | **246 GB** | sum × 2,000 |

The photos (JPEG, WebP, MP4) do not compress, so the backup history stays about as big as the site folder: `git gc` saves
only the older versions of `content.json`. A site with many saves gains more. The backup history is never removed: it may
hold a backup commit GitHub does not have yet (the only copy), and fetching it again at every backup would cost more than the disk.

How the working copy stays small:

- A new working copy is a shallow clone (`git clone --depth 1`, `publish-checkout.ts` `ensureClone`; every `fetchRemote` and the engine
  upgrade fetch with `--depth 1` too, so a fetch also turns an older full copy shallow). The one command that needs an older commit, `remoteChangedPaths` (what changed on GitHub since
  the last publish), fetches that commit alone (`git fetch --depth 1 origin <sha>`).
- After a publish or an upgrade that finished (`api/sites/[slug]/publish`, `api/sites/[slug]/upgrade` and the production
  «Αναβάθμιση όλων…»), `releaseIdleWorkingCopy` removes `data/repos/<slug>`. The next publish or upgrade clones it again.
  The bulk run's check phase dry-runs every site, and each dry run clones the copy: a check that finds nothing this run
  will upgrade (`up_to_date`, `needs_you`, `needs_typed`: `copyIsIdleAfter` in `upgrade-queue.ts`) releases it at once. A site
  whose check is `ready` keeps its copy (about 0.14 GB) until its confirmed upgrade, so a run keeps about 0.14 GB per site still
  waiting: up to 280 GB for 2,000 sites that all need the upgrade. The low-disk sweep (below) removes those idle copies too and
  the confirmed upgrade clones again, which is what bounds that peak.
- Readers that took the copy for a cache of GitHub clone or note what they need: the domain plan clones a missing copy to read
  D8 (`site-domain.ts` `ensureWranglerCopy`); an attached site's Worker name is noted at attach (`github.wranglerWorkerName`,
  read by `refreshAttachedWorker`; an older site without it falls back to the copy's file, then the repository's name); the
  pre-publish check `provisioning_placeholder` (`site-checks.ts`) runs only while a copy exists, since a copy is released only
  after a publish that passed it.
- It is removed only when a clone can bring everything back (`removeIdleWorkingCopy`): never the site folder or the backup
  history; never a copy with a changed, new or stashed file, or a commit on any local branch that `origin` does not hold; never a
  folder that is not a git repository; never while the site's lock (`lock.ts`) is held by a publish, an upgrade, a backup or
  any other operation: the cleanup takes the same lock. A folder is renamed to `<slug>.removing` before it is deleted, so a
  removal that stops halfway never leaves a broken copy under the site's name.
- `siteBuildSignature` (`upgrade-queue.ts`) reads a site's build features from its working copy, and from the site's own
  document (`readSite(slug).content`) when the cleanup removed the copy; a copy that exists but cannot be parsed still makes the
  site count as in the compared sample.

**Free-space warning.** `readDiskStatus` reads the free space of the emptiest drive among `RESTORIA_SITES_DIR` and
`RESTORIA_REPOS_DIR` (`fs.statfsSync`) into the publish overview (`disk`), and the dashboard shows a red line when it is
under `MIN_FREE_DISK_GB` = 20 GB (`lib/publish-copy.ts`). Reason for 20 GB: one site needs about 0.4 GB at its busiest (shallow
working copy 0.14 + build output 0.12 + image cache 0.11) and keeps about 0.13 GB for good. The room has to hold a
«Αναβάθμιση όλων…» wave of 3 builds (3 × 0.4 = 1.2 GB), 100 new sites (100 × 0.13 = 13 GB) and the copies of the sites that wait
for their upgrade in a bulk run before the sweep removes them: 20 − 1.2 − 13 = 5.8 GB, which is 41 sites at 0.14 GB
(1.2 + 13 + 41 × 0.14 = 19.9 GB). Under the limit, a dashboard refresh also removes the idle working copies of every site
(`sweepWhenDiskLow`), waiting ones included.
