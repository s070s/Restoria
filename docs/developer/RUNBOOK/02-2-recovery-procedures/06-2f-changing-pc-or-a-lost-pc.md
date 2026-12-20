# 2f. Changing PC, or a lost PC

In the editor: «Λογαριασμοί και κλειδιά…» → «Νέος υπολογιστής» walks through the GitHub sign-in, the new key, the old keys and the mail password on the new PC.

**Symptom:** the PC with the editor is replaced, broken, stolen or reinstalled.

Only four things live on the editor's PC; everything per site lives in Cloudflare and GitHub. **Wipe the old PC only
after steps 1–4 are done on the new one.** If the PC is lost, do step 1 first and at once.

1. **Replace the control-plane Cloudflare key.** The key file (`%USERPROFILE%\.restoria\secrets.json`, or the file
   `RESTORIA_SECRETS_FILE` names) cannot be copied: on Windows it is encrypted for the current Windows user (DPAPI), so a
   copy on another PC or user is unreadable and the editor asks for the keys again. On the new PC create a new key and
   save it in Publish settings… («Ρυθμίσεις δημοσίευσης…») (and the mailbox's app password in Email settings («Ρυθμίσεις email»)), then delete the old key in
   Cloudflare (§2c, card B). A lost PC: delete the old key in Cloudflare at once.
   You should now see: Publish settings… («Ρυθμίσεις δημοσίευσης…») shows the check date and the number of accounts.
2. **Sign in to GitHub again.** Run `gh auth login` on the new PC (§2c, card E). On a lost PC, revoke its session on
   GitHub.
   You should now see: `gh auth status` names the business identity.
3. **Bring back the sites' working copies, `Restoria\data\sites\`** (not in the engine repository). Either copy the whole
   folder, or on the dashboard use Restore from GitHub… («Επαναφορά από GitHub…»), which restores every site from its private repository's
   `restoria-draft` branch.
   The editor pushes that branch a few minutes after a save, a publish, an import, a set-up, an upgrade or going
   offline or online, and on close. Each card says «Αντίγραφο ασφαλείας: πριν από N λεπτά»; sites with no backup yet are counted once in Need attention («Χρειάζονται προσοχή»):
   «Χωρίς αντίγραφο ασφαλείας: N ιστότοποι (ονόματα).» (a site published less than about 8 minutes ago is not named yet: its first backup is still due). The backup carries `site.json`'s publishing state too (the last publish, the domains detached while
   offline).
   You should now see: every site on the dashboard.
   A prospect's sample site (`prospect-…`, «Δείγμα — …») is not backed up until it is published: make it again from
   Clients («Πελάτες»). Changes made after the last backup exist only on the old PC.
4. **Bring back the editor's own data, which is in no site repository.** Fastest: the daily encrypted copy of the client list
   (§2o): `npm run client-restore -- --remote --into <new empty folder>` brings back `control-plane.db` and the client files as of
   the last night; copy them into place as §2o says (a `control-plane.db` already there is renamed first, with its `-wal` and `-shm`
   files). The rest of this point is the full list, and the monthly USB copy holds
   all of it. What lives only here: the database `Restoria\data\control-plane.db`
   (Clients («Πελάτες») with their tasks and email log, Colleagues («Συνεργάτες»), upgrade runs), the component library `data\library\` (and
   `library-backup.json`), the client files `data\clients\` that New client… → Choose file… («Νέος πελάτης…» → «Επιλογή αρχείου…») rebuilds a site from, the prospect
   samples `data\client-samples\`. The Owner's own encrypted backup keeps all
   of it (see his PC-backup manual `OWNER-PC-BACKUP.md`, in the Restoria repository only, «Put it back on a new or repaired PC»: which
   folder of the archive goes where, also on a packaged copy).
   You should now see: Clients («Πελάτες») lists your clients.

> **If it goes wrong:** working on one site from two PCs: when the other PC backed up after this one did, this one's
> backup waits (the card says so) instead of covering the newer copy. Move the site to the Trash («Κάδος») here (its changes
> stay there) and use Restore from GitHub… («Επαναφορά από GitHub…») to continue from the other PC's copy.

`data/repos/` (working copies of the site repositories) can be left behind: the editor clones them again when it needs
them. `data/audit/` (the action logs) is only a record: a new PC works without it.
