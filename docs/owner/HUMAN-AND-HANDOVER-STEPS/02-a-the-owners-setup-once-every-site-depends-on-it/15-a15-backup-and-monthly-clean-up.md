# A15. Backup and monthly clean-up

In the editor: «Λογαριασμοί και κλειδιά…» → «Εργασίες εκτός υπολογιστή» (the monthly USB copy is a tick there) and, for the
old Cloudflare keys, «Καθαρισμός παλιών κλειδιών Cloudflare» ([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

The monthly encrypted backup of this PC to a USB stick is in [`OWNER-PC-BACKUP.md`](../../OWNER-PC-BACKUP.md); use the stick's real
drive letter, never assume `E:`. The daily encrypted copy of the client list is A22; the USB copy stays as the second place. The
same day, do the monthly clean-up:

1. The dashboard header's Clients («Πελάτες») button → the page's More («Περισσότερα») menu (⋯) → Clean up… («Εκκαθάριση…») → read the list (prospects without a site and with no activity for 12
   months) → confirm.
2. In the `restoria-ingest` folder run the purge as a dry run, read it, then run it for real (a terminal step: [the commands](../../../developer/OWNER-COMMANDS/10-human-and-handover-steps--a15-backup-and-monthly.md)).
   You should now see: the lists match; nothing else is deleted.
3. A person who asks to be erased now, and a prospect who becomes a client: the same terminal step ([the commands](../../../developer/OWNER-COMMANDS/10-human-and-handover-steps--a15-backup-and-monthly.md)).
Brevo keys need no monthly check: each site keeps its own key alive and emails the Doctor if it stops working
([the recipe](../01-shared-recipes/06-set-up-the-doctors-newsletter-brevo.md)). A Doctor who forwards that email needs a new key (recipe steps 5 and 6).
