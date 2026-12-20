# 2m. Remove a test or abandoned site completely

**Symptom:** a test site, or a client who left before launch, must disappear.

The editor's Move to trash… («Μεταφορά στον κάδο…») removes only this computer's copy, into the Trash («Κάδος»); the live site, its repository, its keys
and its domain stay where they are (§2e). Do these steps in order, only on the Owner's explicit decision; deleting is
never done "to clean up" a site that has a client (see §2k). Replace `<folder>` with the site's folder name. Do the
editor step last: the card tells you the names of the Worker, the repository and the domain.

**Quick checklist**
- [ ] Cloudflare, the Doctor's account: Worker and zone
- [ ] Cloudflare, the Owner's profile: the old deploy key
- [ ] GitHub: the repository
- [ ] The registrar: the domain
- [ ] The editor: Move to trash… («Μεταφορά στον κάδο…»), then Trash («Κάδος»)

1. **Cloudflare, the Doctor's account.** Workers & Pages → the Worker `<folder>` → Settings → Delete. Then Domains → the
   domain → «Remove site from Cloudflare» (only if the domain is not used for anything else). A site made before sites
   lost their editor also has a KV namespace `<folder>-draft` (Storage & databases → Workers KV → Delete) and an Access
   application (§2i).
   You should now see: the Worker is gone from Workers & Pages.
2. **Cloudflare, the Owner's profile** (only a site made before the Doctor's own key has a key there). My Profile → API
   Tokens → `restoria-deploy-<folder>` → Delete. A newer site's key is in the Doctor's profile (named `restoria-build` there; the editor registered it as
   `restoria-build-<folder>`) and goes with his account; delete it there too if the Doctor is logged in with you.
   You should now see: the key is gone from the list.
3. **GitHub.** `<org>/<folder>` → Settings → Delete this repository, or `gh repo delete <org>/<folder>` in Git Bash.
   You should now see: the repository address answers 404.
4. **The registrar.** Release or cancel the domain there (a free test domain: its dashboard).
5. **The editor.** Move to trash… («Μεταφορά στον κάδο…») on the card → Move to trash («Μεταφορά στον κάδο»), then Trash («Κάδος») → Delete forever («Οριστική διαγραφή») → type the site's name → Delete forever.
   You should now see: the site is gone from the dashboard and from the trash.

> **If it goes wrong:** if you deleted the editor copy first and forgot a name, open the Cloudflare and GitHub lists and
> look for `<folder>`; the card in the Trash («Κάδος») can be restored until you permanently delete it.
