# 2c. Rotate credentials

| Secret | Where it lives | Card |
|---|---|---|
| `BREVO_API_KEY` | the site's Worker secret | below, A |
| Control-plane Cloudflare key `restoria-control-plane` | the Owner's secrets file | below, B |
| A site's build key `restoria-build-<slug>` | the Doctor's own Cloudflare login | below, C |
| An older site's key `restoria-deploy-<slug>` | the Owner's Cloudflare login | below, D |
| GitHub access | the `gh` login | below, E |
| Domain, registrar, Cal.com, Brevo account logins | client-owned | the Owner's client delivery playbook (Restoria repository); the operator has no standing access to rotate these after handover |
| The Doctor's own login and 2-factor backup codes | the Doctor | not the operator's to hold: a lost Doctor login is recovered through that provider's own process |

In the editor, the dialog «Λογαριασμοί και κλειδιά…» runs cards A, B, C and E below as step-by-step workflows (the Owner
manuals describe them; this page does not link there). Run it with «Έλεγχος» first: it only shows the steps. The hand steps
below stay as the fallback. The six-month routine of all four is «Ανανέωση όλων των κλειδιών».

**A. Replace the Brevo key.** Read by `src/worker/newsletter.ts` (`POST /api/newsletter`).
In the editor: «Λογαριασμοί και κλειδιά…» → «Ανανέωση κλειδιού Brevo» (new key, install, delete the old one).
1. In Brevo make a new key.
2. In the editor: the dashboard site row «⋯» → Brevo key… («Κλειδί Brevo…») → paste → Save («Αποθήκευση»).
   You should now see: «Ο ιστότοπος έχει ήδη κλειδί Brevo». The save writes the site Worker's secret after checking the
   Turnstile widget and secret; it is effective at once, with no redeploy.
3. Delete the old key in Brevo.
   (`.dev.vars` is only for local `wrangler dev` testing.)

**B. Replace the control-plane Cloudflare key** (also when changing PC, §2f). Until the new key is saved, every
publishing command answers `not_configured` or `provider_auth`; the live sites are not affected.
In the editor: «Λογαριασμοί και κλειδιά…» → «Ανανέωση κλειδιού Cloudflare» (type ΔΙΑΓΡΑΦΗ first: the old value stops
working at once), «Νέο κλειδί Cloudflare» when there is no key yet, «Κλειδί για όλους τους πελάτες» when it lacks a
permission, and «Καθαρισμός παλιών κλειδιών Cloudflare» to delete the old ones.
1. In Cloudflare: My Profile → API Tokens → Create Token → Create Custom Token, with the same permissions as the old one
   (`ACCESS-MODEL.md` §10). Copy it now: Cloudflare shows it only once.
2. In the editor: Publish settings… («Ρυθμίσεις δημοσίευσης…») → paste the new key → Save («Αποθήκευση»).
   You should now see: the check date and the number of accounts.
3. Only now delete the old key in Cloudflare (My Profile → API Tokens).

**C. Replace a site's build key** (the Doctor's own, made at his login). Until a working key is registered, builds of
that site fail and the last good version keeps serving. The key lives only in the Doctor's Cloudflare login; the editor
never stores the value. (Checked against Cloudflare's help pages 2026-10-30, not clicked.)
In the editor: «Λογαριασμοί και κλειδιά…» → «Κλειδί build του γιατρού» (one site) or «Ανανέωση κλειδιών build» (every site);
for a Doctor's own Cloudflare account first «Λογαριασμός Cloudflare του γιατρού».
1. The Doctor logs in to Cloudflare on your screen; he types his own password and 2-factor code. (At a takeover the new
   developer may instead log in as himself, with access to the Doctor's account.)
2. My Profile → API Tokens → Create Token → Create Custom Token. Name it `restoria-build`.
3. Add these four permissions as policies (Account policy, Zone policy; levels are only Read or Edit): Account · Account Settings · Read; Account · Workers Scripts · Edit; Account ·
   Workers R2 Storage · Edit; Zone · Workers Routes · Edit. (The screen may show a slightly different name, for example
   «Write» instead of «Edit». Pick the matching one. Cloudflare's own default build token has a few more: Workers KV
   Storage Edit, User Details Read, Memberships Read; if a first build fails with a permission error, add those.)
4. Account Resources: his account. Zone Resources: All zones from an account, the same account.
5. Continue to summary → Create Token → copy the key now (Cloudflare shows it only once) into a password manager.
6. In the editor: the site row «⋯» → Repair publishing… («Επισκευή δημοσίευσης…») → paste it into The Doctor's build key («Κλειδί κατασκευής του ιατρού») → Check key («Έλεγχος
   κλειδιού») → Repair («Επισκευή»).
   You should now see: the editor checks the key, registers it as the account's build key, and the build trigger
   switches to it.
7. Delete the old key in the Doctor's profile (My Profile → API Tokens).

Many sites: ⋯ → Check build keys («Έλεγχος κλειδιών κατασκευής») (its progress shows above the list, with the button «Διακοπή ελέγχου» beside it: it ends the check after the site being asked), then Repair in turn («Επισκευή με τη σειρά»); the sheet
for the Doctor: Print the build-key guide… («Εκτύπωση οδηγίας κλειδιού κατασκευής…»).

**D. An older site's deploy key `restoria-deploy-<slug>`** (a site made before sites got the Doctor's own key). The
editor no longer makes this key. While it exists the editor keeps using it.
1. To rebuild it, delete it under the user of the control-plane key (My Profile → API Tokens). An account-owned key
   from an older editor, under Account settings → Account API Tokens, is ignored and can simply be deleted.
2. On the site's row: «⋯» → Repair publishing… («Επισκευή δημοσίευσης…»). The step The site's build key («Κλειδί κατασκευής του ιστότοπου») shows needs you («χρειάζεται εσάς»).
3. Paste a Doctor's key as in card C.
   Between deleting the old key and registering the new one, builds of that site fail and the last good version keeps
   serving. Moving a site to the Doctor's key at its handover: [`TAKEOVER.md`](../../TAKEOVER/README.md) step 3.

**E. GitHub access.** The editor reads `gh auth token` per operation and never stores it. Publishing and backups wait
until `gh` is signed in again.
In the editor: «Λογαριασμοί και κλειδιά…» → «Ανανέωση σύνδεσης GitHub» (revokes the old sign-in, signs in again, makes
the account the default). A colleague who leaves: «Αφαίρεση συνεργάτη» or «Συνεργάτης: αποχώρηση».
1. Run `gh auth logout`, then `gh auth login` with the business identity.
2. Run `gh auth refresh -h github.com -s workflow`.
3. If the PC is lost, also revoke the old session in GitHub → Settings → Applications.
