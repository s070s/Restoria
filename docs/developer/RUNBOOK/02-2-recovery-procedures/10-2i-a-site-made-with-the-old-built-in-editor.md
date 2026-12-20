# 2i. A site made with the old built-in editor

**Symptom:** a site's `wrangler.jsonc` still holds `DRAFT_KV`, `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `GITHUB_APP_ID`
or `GITHUB_REPO`, or `https://<domain>/admin` answers something other than `404`.

Client sites no longer ship an editor, so these settings do nothing. Sites already upgraded need nothing here; this is
only for a site still on an older engine. Its Cloudflare account may also hold the Worker secrets `BROKER_URL`,
`SITE_TOKEN`, `STAFF_EMAILS` and perhaps `GITHUB_APP_PRIVATE_KEY`, an Access application and a Zero Trust team, and the
KV namespace `<folder>-draft`.

1. **Upgrade the engine.** Site row «⋯» → Upgrade engine… («Αναβάθμιση μηχανής…»). The plan lists six lines, one per setting path
   (`kv_namespaces[0].binding`, `kv_namespaces[0].id`, `vars.CF_ACCESS_TEAM_DOMAIN`, `vars.CF_ACCESS_AUD`,
   `vars.GITHUB_APP_ID`, `vars.GITHUB_REPO`), each «wrangler.jsonc <path>: αφαιρείται — ο επεξεργαστής /admin
   καταργήθηκε», and drops nothing else. Press Upgrade («Αναβάθμιση»).
   You should now see: after the build, `https://<domain>/admin` answers `404`.
2. **A week later** (so a rollback to the old version still finds them), in the Doctor's Cloudflare: Zero Trust →
   Access → Applications → the site's application → Delete. Workers & Pages → the site's Worker → Settings → Variables
   and Secrets → delete the four secrets above. Storage & databases → Workers KV → `<folder>-draft` → Delete (check its
   keys first; it holds no draft you still need).
3. **Once for the whole Owner account, if not done yet (done 2026-11-19 for the GitHub Apps `restoria-publisher` and `restoria-publisher-s070s`):** delete the token broker Worker `restoria-token-broker`; in the
   GitHub organization, Settings → GitHub Apps → `restoria-publisher` → uninstall it, then its App settings → Advanced
   → Delete GitHub App; remove the old fields from Publish settings… («Ρυθμίσεις δημοσίευσης…») (the editor ignores them and drops them at
   the next save); and edit the key `restoria-control-plane` to remove *Workers KV Storage: Edit* and the three Access
   rows (`ACCESS-MODEL.md` §10 lists the permissions).
