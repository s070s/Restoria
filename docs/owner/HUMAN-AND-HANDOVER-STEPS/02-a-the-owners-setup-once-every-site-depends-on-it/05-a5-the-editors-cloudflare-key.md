# A5. The editor's Cloudflare key

In the editor: «Λογαριασμοί και κλειδιά…» → «Νέο κλειδί Cloudflare» (it opens the form with the permissions chosen and saves
the key you paste; [2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)). The hand steps below are the fallback.

**Done 2026-11-19:** the key `restoria-control-plane` exists under the business Cloudflare login (11 permissions, All
accounts, All zones) and the business login is Super Administrator in the mock Doctor's account `tester95`. The steps
stay as the recipe (a colleague makes his own key the same way, A16).

The key `restoria-control-plane` is the Owner's own key; the editor uses it to set up every site. It is **not** the
Doctor's build key ([see above](../01-shared-recipes/01-make-the-doctors-build-key.md)). It is a *user* token (My Profile), not an account token
(Account settings → API Tokens), because Cloudflare builds accept only user tokens. (Checked against Cloudflare's help pages
2026-10-30, not clicked.)

**Quick checklist** (12 permission rows; count them before you continue)
- [ ] Account: Workers Scripts · Edit
- [ ] Account: Account Settings · Edit
- [ ] Account: Workers Builds Configuration · Edit
- [ ] Account: Turnstile · Edit
- [ ] User: API Tokens · Edit
- [ ] User: User Details · Read
- [ ] User: Memberships · Edit
- [ ] Zone: Zone · Edit
- [ ] Zone: DNS · Edit
- [ ] Zone: Workers Routes · Edit
- [ ] Zone: Single Redirect · Edit
- [ ] Zone: Zone Settings · Edit

1. Log in as **you** (A4). Person icon → **My Profile** → **API Tokens** → **Create Token** → **Create Custom Token** /
   **Start from scratch** (older screens: next to **Custom token** press **Get started**).
2. Name it `restoria-control-plane`.
3. Add the 11 rows of the checklist above as policies: **Start with an Account policy**, **Start with a Zone policy**
   and **Start with a User policy** (observed 2026-12-01). Each row has a permission and a level; the levels are only
   **Read** or **Edit** (no «Write»). Leave Client IP address filtering untouched.
4. Zone Resources: Include → **All zones** (or All zones from an account while you have only one).
5. Account Resources: «All accounts» appears only once your login belongs to two or more accounts. Until then choose
   Include → your own account, and widen it when the first Doctor's account is added (Get into the Doctor's Cloudflare
   account). To widen: the key → **…** → **Edit**. The edit screen shows two policies, an **Account policy** and a
   **Zone policy**: press the pencil on the Account policy → **All accounts**; the pencil on the Zone policy → **All
   zones**. Keep every permission as it is → **Continue to summary** → **Update token** (the value stays). A «No access»
   popup in the zone picker can be ignored as long as Update token saves.
6. Press **Continue to summary** → **Create Token**.
   You should now see: the token value, **shown only once**. Press **Copy** now; paste it in A6.

Why the unusual rows: Turnstile is the newsletter's bot check; Single Redirect sends `www.` to the bare domain; Zone
Settings lets Connect domain… («Σύνδεση τομέα…») switch on Always Use HTTPS; User Details lets the editor learn your email; Memberships lets it accept a
Doctor's invitation («Λογαριασμός Cloudflare του γιατρού»; added 2026-12-10: an older key gets it from «Κλειδί για όλους
τους πελάτες»).

> **If it goes wrong:** the token screen may name some rows differently: «Workers CI» for «Workers Builds Configuration»,
> «Dynamic URL Redirects» for «Single Redirect», «Turnstile Sites Write» for «Turnstile · Edit», «DNS» for «DNS Edit». Pick the
> matching one. A row is missing? The editor tells you in A6: the dialog's Key permissions («Άδειες κλειδιού») shows each row with ✓ or ✗
> and what to do; once the key is saved, «Λογαριασμοί και κλειδιά…» → «Κλειδί για όλους τους πελάτες» adds a missing row itself.
> By hand: My Profile → API Tokens → the key → **…** → **Edit** → add the permission →
> **Continue to summary** → **Update token**. The value stays; press Save («Αποθήκευση») again. In the API Tokens list the
> «Resources» column shows your email: that is the user, not the account. Already have an older key? Compare it with the 12
> rows and add what is missing; rows for Workers KV Storage and the three Access rows are no longer needed.
