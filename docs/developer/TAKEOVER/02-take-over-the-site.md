# Take over the site

**Quick checklist**
- [ ] Agree who takes over and on what date; the Owner does a last publish
- [ ] Freeze: the Doctor knows changes wait
- [ ] The Owner transfers the repository to you
- [ ] The Doctor invites you into his Cloudflare account as Administrator, and you accept
- [ ] A build key of the Doctor's or your own login exists
- [ ] The build is reconnected to the moved repository
- [ ] A test build succeeds and names the new commit
- [ ] The Owner's old build key is deleted (older sites only)
- [ ] The Owner's and their colleagues' seats are removed from the Doctor's Cloudflare account
- [ ] The Owner closes their side
- [ ] You check the Doctor's account

Before you start, agree in writing who takes over (the Doctor, or a named developer) and the date. Give the Owner your
GitHub account (or organization) name and the email you use for Cloudflare. The Owner publishes once more and checks
that his status page says «Δημοσιευμένος» (with its tick).

The Doctor invites you into his Cloudflare account: the clicks of [`ACCESS-MODEL.md`](../ACCESS-MODEL/10-9-extra-office-people-in-the-doctors-cloudflare.md) §9, steps 1 and 2, with your email and the role **Administrator** (the role the Owner's colleagues hold; the read-only role of his office people changes nothing, so it cannot deploy code). You accept in the email Cloudflare sends. Steps 3, 4, 5 and 9 need this seat; without it the Doctor does them himself, logged in as himself.

1. **Freeze.** The Owner notes which accounts and domain the site uses (in the editor: the site's row «⋯» →
   «Οδηγός παράδοσης…» lists them) and tells the Doctor that changes wait until step 5 is done.
   You should now see: the Doctor knows nothing changes for a day or so; the live site keeps serving.
2. **Move the repository.** The Owner, in GitHub: the repository `<org>/<slug>` → **Settings** → **Danger Zone** →
   **Transfer** → your account or organization → type the repository name → **I understand, transfer this repository**.
   You accept in the email GitHub sends. Transfer, never copy: the history shows what was built. The branch
   `restoria-draft` moves with it. Then clone it to your PC: sign in once with `gh auth login` (the GitHub CLI), then
   `gh repo clone <your account>/<slug>`.
   You should now see: the repository under your name, with `main` and its history.
3. **Make a build key.** Cloudflare's builds accept only a key made under a person's login (a user token). Make it in
   the Doctor's Cloudflare login (he types his own password) or as yourself, with the Administrator seat above, with the clicks,
   the four permissions and the resources of [`RUNBOOK.md`](../RUNBOOK/02-2-recovery-procedures/03-2c-rotate-credentials.md) §2c card C, steps 1–5;
   keep the token in a password manager. A newer site already builds with such a key (`restoria-build-<slug>`) and you
   can skip this step (the Owner replaces that one with «Επισκευή δημοσίευσης…» → «Κλειδί κατασκευής του ιατρού»). Why it
   is the Doctor's own login: [`ACCESS-MODEL.md`](../ACCESS-MODEL/05-4-where-a-site-lives.md) §4.
   You should now see: the key in the API Tokens list.
4. **Reconnect the build.** You (or the Doctor), in the Doctor's Cloudflare account: **Workers & Pages** → the site's Worker → **Settings** →
   **Builds** → **Git repository** → **Manage** (or **Disconnect**, then connect again) so that it points at the moved
   repository. The «Cloudflare Workers and Pages» GitHub app must be authorized on your GitHub account first. Then
   the API token field on the same page → the key from step 3. Keep branch `main`, build cache on, and the variables
   `RESTORIA_FALLBACK_SERVER_URL` and `RESTORIA_PUBLIC_ORIGIN` as they are.
   You should now see: the Builds settings naming your repository and the new key.
5. **Prove it.** Push an empty commit to `main` of the moved repository (in your clone: `git commit --allow-empty -m "test build"`, then `git push`), or
   **Deployments** → **Retry deployment**.
   You should now see: a successful build in Deployments, and `https://<domain>/build-info.json` naming that commit
   after about 4–5 minutes.
6. **Delete the Owner's old build key** (only a site made with the Owner's `restoria-deploy-<slug>` has one). The
   Owner: My Profile → API Tokens → that key → **Delete**. Only after step 5 passed.
   You should now see: the key gone from his list; the next build still works.
7. **Remove the Owner's seat and their colleagues'.** The Doctor, in a private browser window, in his Cloudflare account:
   **Members** → the Owner's row → **⋯** → **Remove member** → confirm; the same for every colleague of the Owner
   (role Administrator). Do this last, because the steps before need it. The Doctor's own seat stays, and so do his
   office people (*Administrator Read Only*). Also remove the Owner and their colleagues from the repository's
   collaborators, if they are listed.
   You should now see: the Members list shows only the Doctor, you and the Doctor's office people.
8. **The Owner closes their side.** In the editor they move the site to the trash (the site's row «⋯» → «Μεταφορά στον κάδο…»; it goes to the editor's
   «Κάδος»; the published site and the moved repository stay as they are), update their records and the Doctor's
   credential sheet ([`ACCESS-MODEL.md`](../ACCESS-MODEL/06-5-onboarding-a-doctor-at-sale-invite-never.md) §5), stop invoicing and support, and tells the Doctor in writing what he now holds.
   You should now see: nothing changes on the live site.
9. **Check** ([`ACCESS-MODEL.md`](../ACCESS-MODEL/01-0-doctor-and-owner--who-holds-what-and-how-to.md#0b-check-a-handover) §0b, items 5–8). In the Doctor's account: Members lists no Owner or colleague login; Settings → Builds names the new
   repository and key; the latest Deployment succeeded; the domain is listed under the Worker's **Settings** →
   **Domains & Routes**.
   You should now see: all four true.

> **If it goes wrong:** the build fails with «The build token selected for this build has been deleted or rolled» →
> the key in Settings → Builds is not the one from step 3; paste the right one. The repository is not in the list of
> repositories to connect → authorize the GitHub app on the new account (step 4). Never remove the Owner's seat before
> step 5 passed: you would lose the way to fix the build.

What does not move: Brevo (the Doctor's own account and the Worker's Brevo key), the domain, the Doctor's mailbox DNS
records, and Google Business Profile and Search Console (his Google account). Later engine versions are the new
developer's job (Day one, step 6).
