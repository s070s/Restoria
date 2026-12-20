# 4. Editing and publishing

- **The draft** lives on the Owner's PC, in `data/sites/<slug>/`. It saves by itself and keeps a month of versions
  (`DEVELOPER-GUIDE.md` §8 «The local editor»). A copy is pushed to the branch `restoria-draft` of the site's private
  repository, which never builds (`RUNBOOK.md` §2f).
- **Publish is a commit, then a rebuild.** «Δημοσίευση» runs the pre-publish checks, then makes one commit of
  `content/content.json`, the photos and the stored fonts on the site repository's `main`, pushed with the Owner's own
  `gh` login (`publish/site-publish.ts`). Cloudflare Workers Builds then builds and deploys the site in a few minutes,
  and the editor waits for the new `/build-info.json`.
- **If `main` moved meanwhile** (a developer pushed), the publish is refused as `remote_changed`; «Λήψη αλλαγών» brings
  the change in first. Every refusal and its meaning: `RUNBOOK.md` §2g.
- **Credentials.** The editor holds two, both outside every repository: the Cloudflare key `restoria-control-plane` and
  the `gh` login (`ACCESS-MODEL.md` §10; on Windows the key file is encrypted for the Owner's Windows user). Each new
  site builds with its own key `restoria-build-<slug>`, made under the Doctor's Cloudflare login and belonging to his
  account (`ACCESS-MODEL.md` §4). No site Worker holds a publishing credential.
- **Who depends on whom.** Editing depends on the Owner: his PC, his keys and his GitHub login. The published site does
  not: the pages, the forms and the newsletter keep working without him (`RUNBOOK.md` §2k, `ACCESS-MODEL.md` §6,
  `TAKEOVER.md`). No credential expires on a calendar, so there is no yearly renewal step.
