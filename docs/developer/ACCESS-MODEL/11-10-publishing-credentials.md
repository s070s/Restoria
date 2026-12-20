# 10. Publishing credentials

Done once by the developer. An agent never creates, reads, copies or pastes any of these keys, and never opens
`%USERPROFILE%\.restoria\` (also a rule in the repository's `CLAUDE.md`).

| Credential | Lives only in | Created by |
|---|---|---|
| Control-plane Cloudflare key (`restoria-control-plane`) | `%USERPROFILE%\.restoria\secrets.json` on the developer's PC (or the file `RESTORIA_SECRETS_FILE` names); what else it holds and how it is encrypted: [`RUNBOOK.md`](../RUNBOOK/03-3-operating-notes.md) §3 | The developer, once (below) |
| GitHub access | The `gh` login on the developer's PC; the editor asks `gh auth token` per operation and keeps the answer in memory only | `gh auth login` |
| Each new site's build key `restoria-build-<slug>` | The Doctor's own login (My Profile → API Tokens), limited to his account; the editor keeps the value in the encrypted publishing-keys file (`siteKeys` in `secrets.json`: Windows encryption, this user only; Owner decision 2026-12-09), so key rolls and repairs need no new paste (§4) | The Owner, while the Doctor is logged in on his screen |
| An older site's deploy key `restoria-deploy-<slug>` | The control-plane key's user (My Profile → API Tokens), limited to the site's account | The editor (provisioning), until the site's handover |
| The Doctor's «Λογαριασμοί» (logins and where his 2FA and recovery codes are kept; no password, no code) | The editor's local database (the client's «Πελάτες» record) and the client file `data/clients/<slug>.json` | The Owner, typed in «Νέος πελάτης…» or «Πελάτες» |

**The Cloudflare key.** My Profile → API Tokens → Create Token → Create Custom Token → name `restoria-control-plane` →
these permissions as policies, one per line (add each with «Start with an Account policy», «Zone policy» or «User
policy»; the levels are only Read or Edit). It is a user token (My Profile), not one of the account
tokens under Account settings, because Workers Builds needs a user token. The token screen may name some rows differently
(«Workers CI» for Workers Builds Configuration, «Dynamic URL Redirects» for Single Redirect): pick
the matching one.

- [ ] *User → API Tokens: Edit* (only an older site's deploy key is this user's own token; new sites use the Doctor's key, §4)
- [ ] *User → User Details: Read*
- [ ] *User → Memberships: Edit* (accepts a Doctor's invitation, «Λογαριασμός Cloudflare του γιατρού»)
- [ ] *Account → Workers Scripts: Edit*
- [ ] *Account → Account Settings: Edit* (reads the account; inviting colleagues, §11, needs Edit)
- [ ] *Account → Workers Builds Configuration: Edit*
- [ ] *Account → Turnstile: Edit* («Κλειδί Brevo…» makes the newsletter's bot check)
- [ ] *Zone → Zone: Edit* (for «Σύνδεση τομέα…»)
- [ ] *Zone → DNS: Edit*
- [ ] *Zone → Workers Routes: Edit*
- [ ] *Zone → Single Redirect: Edit* (the `www` → domain redirect)
- [ ] *Zone → Zone Settings: Edit* (Always Use HTTPS, «Σύνδεση τομέα…»)

Zone Resources: All zones from an account. Then Account Resources: «All accounts» is offered only when your login
belongs to two or more accounts; otherwise Include → the client account, and once your login belongs to two accounts
widen it (… → Edit → Account Resources → Include → All accounts → Update token; the value stays). In the API Tokens
list the «Resources» column shows «1 Account, <email>»: that email is the **user**, not the account. → Create → copy
it now (Cloudflare shows it once) and paste it **only** into the editor: «Περισσότερα» → «Ρυθμίσεις δημοσίευσης…» →
fill the GitHub organization and the GitHub login → «Αποθήκευση». Afterwards the dialog shows only «Αποθηκεύτηκε ·
ελέγχθηκε <ημ/νία> · λογαριασμοί: N», never the key. Saving checks that Cloudflare accepts the key and counts the
accounts it reaches; a wrong or expired key is refused then. It also reads the key's own record and shows «Άδειες
κλειδιού»: the list above with ✓ or ✗ per line, the Edit click path while one is missing, and the permissions the editor
does not use. A key without one of them is saved anyway; a command that needs it refuses with a Greek sentence naming
the permission. The fix is never a new key: Edit the key, add the missing permission, Continue to summary, Update
token, «Αποθήκευση» again; the value stays the same and nothing is pasted again.

**GitHub, once (Git Bash).** `gh auth status` must show the business login; then `gh auth refresh -h github.com -s
workflow`. Site repositories run no GitHub Actions (the seed strips the engine's CI workflow and Dependabot config), so
they use none of the organization's Actions minutes. The editor refuses to run when the `gh` login is not the one saved
in the settings, or when the organization is not an organization.

**Dependabot on site repositories: alerts only.** A new site repository gets GitHub's «Dependabot alerts» (the editor
switches them on at its creation; if GitHub refuses, the run only warns, and the by-hand path is repository Settings →
Security → enable Dependabot alerts). Pull requests for security updates are not wanted there: with many sites every
engine advisory would open one per site, and the fix is made once in the engine and brought to every site by the
engine upgrade.

**Changing PC.** Four things live only on the old PC: the control-plane Cloudflare key (create a new key and
delete the old one: the key file does not open on another PC), the `gh` login (`gh auth login` again, then the `workflow` refresh
above), the sites' working copies `Restoria\data\sites\` (copy them, or «Επαναφορά από GitHub…») and the editor's own
data. The steps, in order: [`RUNBOOK.md`](../RUNBOOK/02-2-recovery-procedures/06-2f-changing-pc-or-a-lost-pc.md) §2f.

Each site's own keys live in Cloudflare and GitHub. The copy of each site's build key and Brevo key in the key file
(`siteKeys`) stays on the old PC like the key file itself, so after a change of PC the first key roll of a site needs one new paste.
