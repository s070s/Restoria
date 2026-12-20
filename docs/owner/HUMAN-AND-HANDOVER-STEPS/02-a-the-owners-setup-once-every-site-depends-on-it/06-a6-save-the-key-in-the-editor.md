# A6. Save the key in the editor

In the editor: «Λογαριασμοί και κλειδιά…» → «Νέο κλειδί Cloudflare» saves the key and proves it works
([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

**Done 2026-11-19:** the editor holds the business key and publishes as `restoria95`.

1. Editor → My sites («Οι ιστότοποί μου») → More («Περισσότερα») (⋯) → Publish settings… («Ρυθμίσεις δημοσίευσης…»).
2. Cloudflare key («Κλειδί Cloudflare»): paste the key from A5. GitHub organization («Οργανισμός GitHub»): `Restoria-Sites`. GitHub account («Λογαριασμός GitHub»): the business user `restoria95` (A21; the machine's `gh` default account does not matter).
3. Press Save («Αποθήκευση»), even if nothing seems changed.
   You should now see: the line «Αποθηκεύτηκε · ελέγχθηκε <date> · λογαριασμοί: N», and Key permissions («Άδειες κλειδιού») with ✓ on all 11 rows.

Why: the editor encrypts the keys file for your Windows user, reads your Cloudflare email, counts the accounts and
checks the key's permissions.

> **If it goes wrong:** a ✗ names the missing permission: fix it as in A5 and press Save («Αποθήκευση») again. After any change to the
> key in Cloudflare, Save («Αποθήκευση») with the key field **empty** checks the stored key again; no new paste is needed. «Το Cloudflare
> δεν δέχτηκε το κλειδί» means a wrong or cut-off paste: copy the whole value again.
