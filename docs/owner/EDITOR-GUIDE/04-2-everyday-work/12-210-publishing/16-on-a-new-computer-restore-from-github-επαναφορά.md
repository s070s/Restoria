# On a new computer (Restore from GitHub… («Επαναφορά από GitHub…»))

**Quick checklist**
- [ ] Set up the computer (RUNBOOK §2f: a new Cloudflare key, the GitHub login).
- [ ] Old computer: make the backup once more.
- [ ] New computer: put the newest archive's items back before the editor first runs with data.
- [ ] Start the editor → Publish settings… («Ρυθμίσεις δημοσίευσης…») → type the key → save.
- [ ] Restore from GitHub… («Επαναφορά από GitHub…») → read the list → Restore («Επαναφορά»).

1. Set up the computer (RUNBOOK §2f: a new Cloudflare key, the GitHub login).
2. On the old computer make the backup once more. On the new one, before the editor first runs with data, put
   the newest archive's items back (RUNBOOK §2f point 4): Clients («Πελάτες»), Colleagues («Συνεργάτες»), the component library and the
   client files exist only there, not on GitHub.
3. Start the editor → Publish settings… («Ρυθμίσεις δημοσίευσης…») → type the key again → save it.
   Steps 1 to 3 need a terminal: [the commands](../../../../developer/OWNER-COMMANDS/02-editor-guide--on-a-new-computer-restore-from.md).
4. Dashboard → More («Περισσότερα») → Restore from GitHub… («Επαναφορά από GitHub…») → read the list → Restore («Επαναφορά»).
   You should now see: every site comes back from its backup. Sites already on this computer (from the archive) stay
   as they are: one line above the list counts them («3 ιστότοποι υπάρχουν ήδη σε αυτόν τον υπολογιστή…») and says that an
   older state of one comes back through Version history… («Ιστορικό εκδόσεων…»). The list has only the sites to fetch, each
   named by its folder name until it is fetched. No text of the list names a Git branch (branch names stay in the audit log).

> **If it goes wrong:** the key is the same wrong-key case as in 3.11. Another computer's newer backup is in 3.12.
