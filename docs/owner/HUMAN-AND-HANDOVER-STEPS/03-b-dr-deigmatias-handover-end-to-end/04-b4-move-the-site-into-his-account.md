# B4. Move the site into his account

In the editor: «Λογαριασμοί και κλειδιά…» → «Παράδοση ιστότοπου» runs the whole handover, including the move of a site joined
from a folder ([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Time: 45 minutes plus a 4 to 5 minute build. (Clicked through with the test Doctor on 2026-11-16.)

**Quick checklist**
- [ ] His workers.dev subdomain noted
- [ ] Domain («Τομέας») changed (agent, on your go)
- [ ] Worker created from the repository in his account
- [ ] Build cache on, preview builds off
- [ ] The build token is **his** (made signed in as him)
- [ ] The new address shows the site; the agent's compare with the old one is identical

1. His subdomain: [Get into the Doctor's Cloudflare account](../01-shared-recipes/02-get-into-the-doctors-cloudflare-account.md) step 4.
2. Ask the agent, on your go, to make one commit on a branch, merged to `main` after the checks: `content.json` Domain («Τομέας») = `https://dr-deigmatias.<his subdomain>.workers.dev`
   (the editor uses it to find the site's account). Once his destination address is known (B10), type it in
   «Παραλήπτης φόρμας» and publish; there is no agent commit for it. A push to `main` is a production deploy. The old Worker (in the test run `gsotiro`'s, at the real
   handover `tester95`'s) keeps serving its last build until it is deleted (B14).
3. In his account, as you (Super Administrator): **Compute** → **Workers & Pages** → **Create application** → the Git
   option («Import a repository» / **Connect to Git** / **Continue with GitHub**) → **Connect GitHub**. GitHub asks to
   install «Cloudflare Workers and Pages»: switch the account picker to the **Restoria-Sites** organization → **Only
   select repositories** → `dr-deigmatias` → **Install & Authorize**. Back in Cloudflare pick `Restoria-Sites/dr-deigmatias`.
4. The setup screen: Project name `dr-deigmatias` (exactly the repository's name), Build command and Deploy
   command as in [the values](../../../developer/OWNER-COMMANDS/14-human-and-handover-steps--b4-move-the-site-into.md), Path `/`, no variables, Cloudflare Access off, **Enable Preview builds off** (so the
   editor's backup branch `restoria-draft` never starts a build), API token «Create new token» (name it `dr-deigmatias
   build token`) → **Deploy**. After the first build: Settings → **Builds** → the **Build cache** card (it sits after
   **Deploy Hooks**) → **Enable**. Preview builds can be checked later in the Builds tab: «Previews Base» → «Builds for
   Preview branches» off.
5. **The build token must be his.** The token made in step 4 belongs to **your** login: the Builds → API token card shows
   «Configured API token unavailable … may belong to another account member» when he looks, and builds would stop once
   your seat is removed. So, **signed in as him** (his password and code, on your screen): Settings → **Builds** → API
   token → **Create new token** → `dr-deigmatias build token (<his name>)` → select it → Save. Never press Create new
   token while signed in as yourself. Your own token from step 4 is deleted in B14.
   You should now see: `https://dr-deigmatias.<his subdomain>.workers.dev/el` shows the site; `/build-info.json` names the
   latest commit; the next publish builds with his token.
6. The agent compares the new address with the old one on every page (GET only); expect «76/76 identical».

> **If it goes wrong:** the Git repository line in **Settings** → **Builds** has **Manage** (it opens GitHub's
> installation settings); there may be no «Disconnect» button. If unsure, stop and ask. On the free plan one build runs at
> a time, so a second publish waits.
