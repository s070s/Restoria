# A2. Device encryption

In the editor: «Λογαριασμοί και κλειδιά…» → «Εργασίες εκτός υπολογιστή» (a checklist you tick; [2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Time: 5 minutes, 30 if it must be turned on.

1. Start → Settings → **Privacy & security** → **Device encryption**.
2. If it is off, turn it on and save the recovery key in your password manager (not on this disk).
   You should now see: the page says «On».

Why: this PC holds the client list, the encrypted keys file and the backups' source. Windows 11 Home has no BitLocker
page; device encryption is the one that counts. Optional: make the scraping worker refuse an unencrypted drive (a terminal step: [the command](../../../developer/OWNER-COMMANDS/32-human-and-handover-steps--a2-device-encryption.md)).
