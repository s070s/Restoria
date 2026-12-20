# A22. Daily encrypted client backup

In the editor: «Λογαριασμοί και κλειδιά…» → «Προγραμματισμένες εργασίες» sets up the daily job in Windows
([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

The editor's client list lives on this PC only. The client backup command (a terminal step: [the commands](../../../developer/OWNER-COMMANDS/12-human-and-handover-steps--a22-daily-encrypted.md)) encrypts it and pushes it every day to a private
repository of the organization; the most you can lose is one day (what it does and how to restore:
[`../developer/RUNBOOK.md`](../../../developer/RUNBOOK/README.md) §2o). Time: 20 minutes. Do it after A8 (the organization exists) and A15 (the USB backup).
(Written from GitHub's help pages and the script's tests, not clicked.)

**Quick checklist**
- [ ] The private repository `restoria-client-backup` exists
- [ ] The backup passphrase is in the password manager and saved in the editor
- [ ] The first backup ran by hand
- [ ] The daily task exists and ran once
- [ ] A restore into an empty folder was tried

1. **Create the private repository.** Open github.com signed in as the business user `restoria95` → the **+** at the top right →
   **New repository** → Owner: **Restoria-Sites** → Repository name: `restoria-client-backup` → choose **Private** → leave
   «Add a README file», «Add .gitignore» and «Add license» **off** → **Create repository**.
   You should now see: an empty private repository with a lock icon, at `github.com/Restoria-Sites/restoria-client-backup`.
   (Every member of the organization can read a private repository of it: the passphrase in step 2 is what protects the archives. Any member with the base Write role can also overwrite or empty this
   repository; the monthly USB copy is the protection against that.)
2. **Make the passphrase.** In the password manager make a new entry «Restoria client backup passphrase» with a generated
   password of at least 24 characters (Latin letters, digits and symbols). **Save the entry before going on:** without the
   passphrase no backup opens, and a lost PC takes the saved copy with it. Then in PowerShell run the passphrase command (a terminal step: [the commands](../../../developer/OWNER-COMMANDS/12-human-and-handover-steps--a22-daily-encrypted.md)).
   Paste the passphrase when asked and again to confirm (nothing is shown while you type).
   You should now see: «the passphrase is saved in the editor's secrets file».
3. **Run the first backup by hand** (the same terminal step).
   You should now see: the line «pushed» for a file `restoria-clients-<date>.rcb`; on GitHub the repository shows that one file.
   If it says the repository was not found or is not private, go back to step 1; if it says the PC is not signed in, log in to GitHub
   as `restoria95` (A21 step 4).
4. **Create the daily task:** [`../developer/RUNBOOK.md`](../../../developer/RUNBOOK/README.md) §2o, «Schedule it with Windows Task Scheduler», steps 2 to 5. Then
   right-click the task → **Run**.
   You should now see: `data\client-backup\last-run.txt` ends with «pushed», and «Last Run Result» is `0x0`.
5. **Try a restore** into a new folder (§2o, «Restore»; a terminal step, the same link).
   You should now see: `control-plane.db` and `clients` in that folder; check the clients count with the check command of the same step. Then delete the folder.

> **If it goes wrong:** the task shows `0x1`: open `last-run.txt`, it names the cause in one sentence (§2o). The PC was off for
> days: the next start runs the task; look at the date of the newest file in the repository once a week.

---
