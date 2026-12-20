# Make the Doctor's build key

In the editor: «Λογαριασμοί και κλειδιά…» → «Κλειδί build του γιατρού» (one site) or «Ανανέωση κλειδιών build» (every
site); [how they run](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md). The hand steps below are the fallback.

The build key lets Cloudflare build this one site from its repository. It is made under the **Doctor's own** login, at
the sign-up visit, about 3 minutes. His password and 2FA code are typed by him, on your screen; you never see or keep them.
(Checked against Cloudflare's help pages 2026-10-30, not clicked.)

**Quick checklist**
- [ ] He is logged in to Cloudflare on your screen
- [ ] Token started and named `restoria-build`
- [ ] Four permissions chosen
- [ ] Account and zone resources set
- [ ] Token created and copied
- [ ] Pasted into the editor and checked

1. In the private window, with the Doctor logged in: click the person icon → **My Profile** → **API Tokens** → **Create
   Token** → in the template list choose **Create Custom Token** / **Start from scratch** (observed 2026-12-01).
   You should now see: a form with a token name and a permission area.
2. Name it `restoria-build`. That is its name in **his** API Tokens list; the editor registers it in his Worker's Builds
   settings as `restoria-build-<slug>`.
3. Add four permissions. The screen now adds them as policies: press **Start with an Account policy** (for the three
   Account rows) and **Start with a Zone policy** (for the Zone row); a **User** policy is added the same way
   (**Start with a User policy**). The levels are only **Read** or **Edit** (there is no «Write»):
   - Account · Account Settings · Read
   - Account · Workers Scripts · Edit
   - Account · Workers R2 Storage · Edit
   - Zone · Workers Routes · Edit
4. Account Resources: Include → his account. Zone Resources: Include → All zones from an account → the same account.
   Expiry: the screen offers No expiration, 7 days, 30 days, 90 days, 1 year or Custom. Leave **No expiration**: a key
   that expires stops every publish (our choice, unverified: confirm on the first real setup). Leave Client IP address
   filtering untouched (empty): Cloudflare's build addresses change.
5. Press **Continue to summary** → **Create Token**.
   You should now see: the token value, **shown only once**. Press **Copy** now.
6. In the editor: the site row's First publish… («Πρώτη δημοσίευση…») → paste into The Doctor's build key («Κλειδί κατασκευής του ιατρού») → press Check key («Έλεγχος κλειδιού»).
   You should now see: the key accepted. Without it, the step The site's build key («Κλειδί κατασκευής του ιστότοπου») says needs you («χρειάζεται εσάς»).

> **If it goes wrong:** the token screen may show other names for the same permission: «Workers
> CI» for «Workers Builds Configuration». Pick the matching one. If the first build fails with a permission message,
> Cloudflare's own default build token also carries Workers KV Storage · Edit and two User rows (User Details · Read,
> Memberships · Read); add them with **Edit token** → **Update token** and run the build again with Build again («Νέα κατασκευή»). The token value
> stays the same. Lost the value? Make a new token and paste it; delete the old one under My Profile → API Tokens.

> **This route is to be confirmed by test sites T1 and T2** ([Try it](../06-try-it.md)). Until it is, the fallback is the
> dashboard route proven on dr-deigmatias (B4 steps 3 to 5).

**Many sites: find and repair refused build keys (RS-SCALE-08).** A build key that was deleted or rolled makes the site's
next build fail with Cloudflare's «build token … deleted or rolled»; Build again («Νέα κατασκευή») cannot fix it. In the editor's
dashboard, ⋯ → Check build keys («Έλεγχος κλειδιών κατασκευής») asks Cloudflare, one site at a time and read-only, about
every set-up, published site. Each site whose last build failed for that reason appears under Need attention
(«Χρειάζονται προσοχή») with New key… («Νέο κλειδί…»), which opens Repair publishing… («Επισκευή δημοσίευσης…») for it;
Repair in turn («Επισκευή με τη σειρά») walks through all of them, opening the next site after one is repaired.
Print the build-key guide… («Εκτύπωση οδηγίας κλειδιού κατασκευής…», under Need attention or in ⋯) for the Doctor: one page in Greek and
one in English with the click paths above. The editor never logs or shows a key value; it keeps the key in its encrypted key file (Windows encryption, this
user only), so a later key roll or repair needs no new paste.
