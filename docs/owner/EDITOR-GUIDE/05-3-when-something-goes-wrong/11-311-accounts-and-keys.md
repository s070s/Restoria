# 3.11 Accounts and keys

- **Work in the Doctor's account in a private browser window** and check the account name at the top left first.
- **«All accounts»** appears in Cloudflare's key settings only when your login belongs to two or more accounts.
  While your key covers only chosen accounts, Publish settings… («Ρυθμίσεις δημοσίευσης…») (and First publish… («Πρώτη δημοσίευση…»), for an account it
  does not reach) shows Key for all clients («Κλειδί για όλους τους πελάτες») with the exact clicks to switch it to «All accounts» once;
  after Save («Αποθήκευση») the note goes away and no Doctor's account needs a key edit again.
- **The organization was renamed.** Row «⋯» → Repair publishing… («Επισκευή δημοσίευσης…»). Its repository step records the new name.
- **Key refused** («Το Cloudflare δεν δέχεται πια το αποθηκευμένο κλειδί»): make a new key (the clicks are in
  [`owner/HUMAN-AND-HANDOVER-STEPS.md`](../../HUMAN-AND-HANDOVER-STEPS/README.md)), paste it in Publish settings… («Ρυθμίσεις δημοσίευσης…») →
  Save («Αποθήκευση»).
- **A missing key permission** («Το κλειδί Cloudflare του επεξεργαστή δεν έχει την άδεια «…»…», or a ✗ in Key permissions («Άδειες
  κλειδιού»)). Do not make a new key:
  1. In Publish settings… («Ρυθμίσεις δημοσίευσης…») read Key permissions («Άδειες κλειδιού»): it lists every permission, ✓ or ✗, with Cloudflare's exact
     names. A step that needs a missing one names it.
  2. If the key has «API Tokens → Edit» (the usual case), the list says the editor adds the rest itself: close the dialog
     and run «Λογαριασμοί και κλειδιά…» → «Κλειδί για όλους τους πελάτες». Nothing is done in Cloudflare, nothing is pasted.
  3. Only a key without «API Tokens → Edit»: Cloudflare → My Profile → API Tokens → the key → ⋯ → Edit → add the lines
     marked ✗ (as an Account, Zone or User policy; the levels are only Read or Edit) → Continue to summary → Update token.
     The key's value stays the same, so nothing is pasted again. Then press Save («Αποθήκευση») in Publish settings…
     («Ρυθμίσεις δημοσίευσης…») to check again.
  4. Run the step that needed the permission again.
  «Το Cloudflare δεν δέχτηκε το κλειδί…» now means only a wrong or deleted key.
- **Which account does the key reach?** In the API Tokens list the «Resources» column shows «1 Account, <email>»:
  that email is the **user**, not the account. Open the key → Edit → «Account Resources» to see the account.
