# Set up a site by hand (without the editor)

Normally «Πρώτη δημοσίευση…» does all of this (it seeds the repository from the engine, strips the Owner-only files
and fills in the names). Use this recipe only for a site kept outside the editor. It builds on "By hand (the
reference setup)" below, which has the `wrangler.jsonc`, the build and deploy commands and the build cache.

**Quick checklist**
- [ ] Copy the engine into a new folder named for the client, with no history
- [ ] Delete the Restoria-only files from the copy
- [ ] Put the client's facts into `content/content.json`
- [ ] Run the rename checklist
- [ ] Start a new git history
- [ ] Check the build, then set up the Worker (next section)

1. Clone the engine into a new folder named for the real client (never prefixed `demo-` or `template-`: a demo
   repository is the client repository from day one). Delete its `.git` folder, then run `git init -b main`.
   You should now see: the client's folder with the engine's files and `git log` saying there are no commits yet. No
   `node_modules` and no engine history came along.
2. Delete from the copy every path listed in `RESTORIA_ONLY_PATHS` (`src/lib/site-repo-paths.ts`): the editor's control
   plane, its scripts, `templates/`, and the Owner-only docs. A client repository never carries them.
   You should now see: no `docs/owner/` folder and no `src/app/(control-plane)` folder in the client's copy.
3. Edit `content/content.json`. A doctor site starts from the engine's own document (the fictional doctor example);
   `npm run use-example doctor` puts it back if the tree drifted. Replace its facts, wording and media with the
   client's. The contact page ends with a form that ships with delivery **off** (`integrations.formDelivery.enabled`
   is `false`, no Turnstile key): it builds and shows inert, and nothing can send until the site is provisioned.
   You should now see: `npm run dev` showing the client's name on `http://localhost:3000/el`.
4. Run the rename checklist: `package.json` `name`; `wrangler.jsonc` `name` (the only value that differs from the
   engine's copy, besides the `send_email` destination); the title and any old client's name in `README.md`; any
   media left over under `content/media/` or `public/`. The site name in the header, the footer and the redirect
   page is read from `identity.wordmark` / `identity.name`, so setting `identity` in step 3 is all it needs.
   You should now see: nothing printed by `git grep -i "<previous client name>"`.
5. Commit everything as the first commit, then run `npm run check`.
   You should now see: `All steps passed` and exit code 0 ("First hour", step 5).

> **If it goes wrong:** the build stops naming a field: fix that field in `content/content.json` (the rules are in
> `CONTENT-SCHEMA.md`). A previous client's name still shows on a page: search for it with `git grep -i` and set it
> through `identity`, not in code. A Pages-style `functions/` folder does **not** deploy under this flow; the real
> Worker script is `src/worker/index.ts` (the form and newsletter routes, §1).
