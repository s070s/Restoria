# Before the first client — once per computer

In the editor: «Λογαριασμοί και κλειδιά…» → «Πρώτη ρύθμιση της επιχείρησης» (or «Νέος υπολογιστής»), «Νέο κλειδί Cloudflare» and
«Οργανισμός GitHub» ([2.18](../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)). The hand steps below are the fallback.

**Quick checklist**
- [ ] The business login is signed in to `gh` (the GitHub account the editor publishes with; a terminal step: [the commands](../../developer/OWNER-COMMANDS/28-client-delivery-playbook--before-the-first-client.md))
- [ ] The Cloudflare key `restoria-control-plane` exists with all 12 permissions
- [ ] The editor runs
- [ ] Publish settings… («Ρυθμίσεις δημοσίευσης…») is saved and shows the accounts

1. **GitHub CLI.** In Git Bash, check that the status shows the business login; then refresh it once with the workflow scope (the commands: [here](../../developer/OWNER-COMMANDS/28-client-delivery-playbook--before-the-first-client.md)).
   You should now see: your business login in the status.
2. **Your Cloudflare key.** Logged in as **you** (never as a Doctor), make the user token `restoria-control-plane` with
   its 12 permissions; the clicks, the permission checklist and the account choice are in
   [A5 of the human-steps file](../HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/05-a5-the-editors-cloudflare-key.md). Paste the key only into
   the editor (step 4).
   You should now see: `restoria-control-plane` in your API Tokens list.
3. **Start the editor.** Double-click the Desktop icon «Restoria» (or `Restoria.cmd`, [`EDITOR-GUIDE.md` §1](../EDITOR-GUIDE/03-1-starting-and-stopping.md)):
   the browser opens by itself.
   You should now see: the dashboard My sites («Οι ιστότοποί μου»). If it already runs, the icon only
   opens the browser. («editor: another editor (process …) is already starting or running on port 3200» appears only when started by command: use the tab you
   have.)
4. **Publish settings… («Ρυθμίσεις δημοσίευσης…»)** (dashboard, More («Περισσότερα»)): paste the key, fill the GitHub organization and your GitHub
   login → Save («Αποθήκευση»).
   You should now see: «Αποθηκεύτηκε · ελέγχθηκε <ημ/νία> · λογαριασμοί: N» and Key permissions («Άδειες κλειδιού») with a ✓ on every
   line.

> **If it goes wrong:** a ✗ on a line, or a later step that stops with a sentence naming a permission: the key lacks
> it. The fix is never a new key: My Profile → **API Tokens** → the key → **⋯** → **Edit** → add the permission →
> **Continue to summary** → **Update token** → Save («Αποθήκευση») again; nothing is pasted again. «Το Cloudflare δεν δέχτηκε
> το κλειδί…» now means only a wrong or deleted key. Lines under «Δεν τις χρειάζεται ο επεξεργαστής» may be removed from
> the key. The full account setup is in the human-steps file ([A5](../HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/05-a5-the-editors-cloudflare-key.md)).
