# 4. The sign-up visit: the Doctor's Cloudflare account and build key

In the editor: «Λογαριασμοί και κλειδιά…» → «Λογαριασμός Cloudflare του γιατρού», then «Κλειδί build του γιατρού»
([2.18](../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)). The hand steps below are the fallback.

Who: the Doctor signs up; the Owner sends the message and makes the build key with him. About 5 minutes of the Doctor's
and 5 of the Owner's. The Doctor owns his account, so nobody invites him.

**Quick checklist**
- [ ] The Doctor has signed up with the office's mailbox and invited your Cloudflare email as Super Administrator
- [ ] You accepted the invitation and have his Account ID
- [ ] You made the Doctor's build key `restoria-build` with him (kept for stage 6)

1. In the editor: any site row «⋯» → Handover guide… («Οδηγός παράδοσης…») → step Cloudflare account («Λογαριασμός Cloudflare») → Copy («Αντιγραφή») → paste it into an
   email or Viber message to the Doctor. The message is Greek and the same for every client, so before his site exists
   copy it from any site's guide. It tells him to sign up at https://dash.cloudflare.com/sign-up with the office's
   email, to invite **your** Cloudflare email (the editor read it at Save («Αποθήκευση»); otherwise fill in «[το email σας
   στο Cloudflare]») as **Super Administrator**, and to send you his **Account ID**.
   You should now see: the Greek text on your clipboard, with the placeholders visible.
2. Accept the invitation from your mailbox. Whatever you do in his account, use a **private browser window** and check
   the account name at the top left first: your own account must never be the one you change.
   You should now see: his account name in the account switcher.
3. Put the Account ID in the client file or the new-client form (stage 5). With an «All accounts» key nothing else is
   needed; otherwise the editor shows the one-time Key for all clients («Κλειδί για όλους τους πελάτες») prompt.
4. **The Doctor's build key** (about 3 minutes, while you sit together). Every new site builds with a key made under the
   Doctor's **own** login, on your screen: he types his own password and 2FA, you never get them. The clicks and the four
   permissions are in [Make the Doctor's build key](../HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/01-make-the-doctors-build-key.md). Keep
   the key open or in a safe place until stage 6; the editor checks it, registers it as `restoria-build-<slug>` and never
   stores it. If the first build fails with a permission error, see
   [`ACCESS-MODEL.md` §4](../../developer/ACCESS-MODEL/05-4-where-a-site-lives.md).
   You should now see: `restoria-build` in the Doctor's API Tokens list.

> **If it goes wrong:** the Doctor cannot find the sign-up mail → check his spam folder; he must verify his email
> before he can invite anyone. The invitation is not in your mailbox → ask him to open Account settings → Members and check it is pending
> for the right email.
