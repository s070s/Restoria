# Get into the Doctor's Cloudflare account

In the editor: «Λογαριασμοί και κλειδιά…» → «Λογαριασμός Cloudflare του γιατρού» ([how it runs](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).
The hand steps below are the fallback.

(Clicked through with the test Doctor on 2026-11-16.)

1. **He does:** sign up at https://dash.cloudflare.com/sign-up with his **office email**, turn 2FA on, and click the
   verification link in the email Cloudflare sends (a blue banner with **Resend verification email** shows until he
   does). Without a verified email he cannot invite anyone.
   You should now see (for him): his Cloudflare dashboard without the blue banner.
2. **He does:** in his account, **Account settings** → **Members** (observed 2026-12-01; older screens: left menu, at the
   bottom → Manage account → Members) → **Invite members** → type your **business** Cloudflare email (A4) → set the role
   (policy) **Super Administrator** and the scope **Entire account** (if the scope box shows «Entire account» in gray, it
   is only a placeholder: pick it) → **Invite members**. On an older screen: **Add permission policies** → scope **Entire
   account** → open **Overall roles** → tick **Super Administrator - All Privileges** → **Create policy** → **Invite members**.
   You should now see (for him): your email in the list with the state «Pending». The Members page has the columns
   Super admin, Groups, API access, 2FA and Status. Invite the colleague the same way where
   an Owner seat exists and there is a colleague.
3. **You do:** open the invitation in your mailbox and accept it with the link in the email. Work in his account only in a private window, and
   check the account name at the top left first.
   You should now see: his account in your account list; his Members page lists you as Super Administrator.
4. **He or you do:** **Compute** → **Workers & Pages** → the **Account details** panel on the right: copy the **Account
   ID** (or press Ctrl+K on the account home page and type «Copy account ID»), and note **Your subdomain** (press
   **Set up**/**Change** if empty).
   You should now see: a 32-character code and `<name>.workers.dev`. Paste the ID into his client record or the editor when asked.
5. If your key does not yet say «All accounts» (A5), widen it now: A5 step 5. Then Publish settings… («Ρυθμίσεις δημοσίευσης…») → Save («Αποθήκευση»)
   with the key field **left empty** (the stored key is kept and checked again).
   You should now see: «λογαριασμοί: N» counts his account too.

> **If it goes wrong:** no «Invite members» button means his email is not verified yet, or he is not the account's first
> user. Wrong account name at the top left: stop and switch account before you click anything. The editor says its key
> «has no access to this site's account»: step 5 was skipped.
