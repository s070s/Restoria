# 4. Where a site lives

One private GitHub repository under the business organization (`<org>/<slug>`); one Cloudflare account **per site**,
signed up by the Doctor himself with the office's mailbox, who invites the Owner's login as Super Administrator
(§0a). Why a separate account: Cloudflare members see every Worker in an account, and per-Worker member scoping does
not exist on the free plan, so the only way to give a Doctor his Worker and nothing else is his own account. Hence, per
site: its own workers.dev subdomain, its own Worker secrets for the newsletter and the forms (`BREVO_API_KEY`,
`TURNSTILE_SECRET_KEY`), and `<org>/<slug>` as its repository. Nothing is shared across sites: no editor, no login
system, no Cloudflare key.

**Publishing from the editor.** The local editor does the per-site setup through the providers' APIs, from the
developer's **one GitHub identity** (the `gh` login) and **one Cloudflare identity** (the control-plane key, §10):

- **The repository** `<org>/<slug>` is private and created by the editor as soon as the site exists (or at the first
  publish). Its branch `restoria-draft` holds the GitHub backup of the whole site folder; its `main` holds what is
  published.
- **Builds run on Cloudflare Workers Builds inside the site's own account** (3,000 free build minutes a month per
  account, one build at a time, so the allowance grows with every client), not on GitHub Actions (2,000 minutes a month
  shared by the whole organization). The build trigger includes only `main`, so a backup push never builds or
  publishes.
- **The site's build key is the Doctor's own.** Workers Builds accepts only user tokens (a token made under a person's
  login), so every new site builds with a token made under the **Doctor's own Cloudflare login**. Cloudflare limits how
  many API tokens one user may hold (check the current number), so this keeps the Owner's login free of one token per
  site, and a Doctor's site does not depend on it. At the signup visit the Doctor logs in to Cloudflare on the Owner's
  screen (he types his own password and 2FA; the Owner never gets the password) and the Owner makes the key, named
  `restoria-build`, with four permissions and his account as the resource (the clicks and the permissions:
  [`RUNBOOK.md`](../RUNBOOK/02-2-recovery-procedures/03-2c-rotate-credentials.md) §2c, card C). The Owner pastes the key into «Κλειδί κατασκευής του
  ιατρού» in «Πρώτη δημοσίευση…» (or «Επισκευή δημοσίευσης…») and presses «Έλεγχος κλειδιού». The editor checks the
  key (active, reaches the site's account and its Workers), registers it as `restoria-build-<slug>` and keeps the
  value in the encrypted publishing-keys file (`siteKeys`, Windows encryption, this user only; Owner decision 2026-12-09),
  so key rolls and repairs need no new paste. Without a pasted key (and none kept) the first publish stops at the step
  «Κλειδί κατασκευής του ιστότοπου» with «χρειάζεται εσάς». The same file keeps each site's Brevo key.
- **Older sites** keep the Owner's `restoria-deploy-<slug>`, a user token of the user who owns the control-plane key,
  limited to the site's account. At their handover they switch to the Doctor's key the same way ([`TAKEOVER.md`](../TAKEOVER/README.md) step 3) and the
  Owner's old key is deleted. Cloudflare's docs say account-owned keys for builds are "coming soon"; when they work, the
  editor could make the key itself and the Doctor's login step would go.
- **No editor on the site.** The editor creates no `/admin`, no Access application, no KV namespace and no GitHub App
  installation; the site's Worker has no secret that publishes. The Doctor's extra office people, if he asks, are
  invited by hand to his account with a role that cannot deploy code (§5, §9).
- `site.json`'s `deploy` block keeps only ids (repository, account, Worker, trigger, token id); the providers stay the
  truth and no secret or address is ever written there.

Per site, the human steps are only: the Doctor signs up for his Cloudflare account and invites the Owner's login as
Super Administrator; the Owner picks his account in «Πρώτη δημοσίευση…» and, if Cloudflare asks for it on a fresh
account, authorizes its GitHub connection once; later the Doctor buys the domain in his own name and the nameservers are
set. **Known bottleneck at volume:** one signup and email verification per site. **Not yet checked:** the «Cloudflare
Workers and Pages» GitHub app has one installation on the organization, so a Doctor's login might list the other
clients' repositories when he opens «Import a repository». That would let him connect another client's repository to his
own Worker. Check it once with a test Doctor before the second real client.
