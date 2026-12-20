# Day one

**Quick checklist**
- [ ] Read `README.md` and `docs/developer/DEVELOPER-GUIDE/`
- [ ] In your clone of the moved repository, install Node 24 and run `npm ci`
- [ ] `npm run dev` shows the site
- [ ] The checks pass
- [ ] A content change on a branch builds
- [ ] `build-info.json` names the live commit

1. **Read** `README.md` (its first paragraphs, Deployment, and «Changing code» under Maintaining) and
   `docs/developer/DEVELOPER-GUIDE/`. The README is the engine's: its editor parts (`npm run editor`, Getting started,
   Publishing from the editor) are not in a site repository.
   You should now see: you know where the content, the engine and the images are.
2. **Run it.** In your clone of the moved repository ([Take over the site](02-take-over-the-site.md), step 2), install
   Node 24 (the version in `.nvmrc`; a version manager such as nvm or mise installs it). Then `npm ci` (installs exactly
   the versions in the lock file), `npm run optimize-media` (copies the pictures from `content/media/` into
   `public/media/`; `npm run dev` does not, a build does) and `npm run dev`. Open http://127.0.0.1:3000.
   You should now see: the site with its pictures in your browser.
3. **Check before a change:** `npx next typegen` (writes the route types `tsc` needs on a fresh clone), `npx tsc --noEmit`,
   `npm run lint`, `npm test`, `npm run build`. A build outside
   Cloudflare needs the site's live address while `content.json` names no connected domain (Git Bash):
   `NEXT_PUBLIC_SERVER_URL=https://<live address> npm run build` (the `workers.dev` address until the domain answers).
   You should now see: every command ends without an error and the build leaves an `out/` folder holding
   `build-info.json`. `git status` then lists `src/app/apple-icon.png`, `src/app/favicon.ico` and `src/app/icon.svg` as changed
   (when the icon's file type differs, a new `icon.png` beside a deleted `icon.svg`). The build copies the site's own
   icons (`identity.icons` in `content.json`) over the template's, which the repository holds. They are the icons the live
   site already serves: commit them once and later builds leave the tree clean. Or put them back before each commit with
   `git restore src/app/` (and `git clean -f -- "src/app/icon.*"` when the type differs).
4. **Change content.** Edit `content/content.json` on a branch (it is checked against `src/lib/schema.ts`; an invalid
   edit fails the build), merge it, push to `main`. **A push to `main` is a production deploy.**
   You should now see: Cloudflare building in about 4–5 minutes.
5. **Check it is online.** Open `https://<domain>/build-info.json`; it names the commit that is live. The Doctor's
   Cloudflare account → Workers & Pages → the Worker → Deployments shows every build and its log.
   You should now see: your commit in `build-info.json`.
6. **Engine updates.** The Owner's editor brought them (Upgrade engine… («Αναβάθμιση μηχανής…»)). Without it the engine is yours: a later
   engine version is a manual merge. Merge `wrangler.jsonc` by hand and never overwrite it (its name, send-email address
   and domain settings belong to this site). GitHub's Dependabot alerts are normally on for the repository; the engine's
   own fixes no longer arrive by themselves, so run `npm audit` and update dependencies yourself from time to time.

> **If it goes wrong:** `npm ci` complains about the Node version → install the version in `.nvmrc`. The build says the
> site's address is missing → set `NEXT_PUBLIC_SERVER_URL` as in step 3.
