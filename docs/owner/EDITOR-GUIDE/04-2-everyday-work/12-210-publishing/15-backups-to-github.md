# Backups to GitHub

Once Publish settings… («Ρυθμίσεις δημοσίευσης…») are saved, every editable site is copied by itself to its private GitHub repository (in
your organization; an attached site uses its own), on the branch `restoria-draft`, a little after you save and when
you leave the editor. Read-only folders are never backed up, and neither is a sample site («Δείγμα — …», folder
`prospect-…`, see 2.16) that was not published: it is throwaway and can be made again from the client's details.
(Rename it, or publish it, and it is backed up like any site.) The row's line says when the last backup arrived;
Publish ▾ («Δημοσίευση») → Backup (GitHub)… («Αντίγραφο ασφαλείας (GitHub)…») says the same, and why the next one is failing, if it is; it ends with when backups happen by themselves («Γίνεται αυτόματα λίγα λεπτά μετά από κάθε αποθήκευση και όταν κλείνετε τον επεξεργαστή.»). Its message has Back up now («Αντίγραφο ασφαλείας τώρα»): while the backup is sent the button reads Backing up… («Γίνεται αντίγραφο ασφαλείας…») and does not start a second one, and the result (The backup was sent, or why not) is said under the sentence; after a refusal the focus is on Close («Κλείσιμο»). Backups never build or
publish anything.
