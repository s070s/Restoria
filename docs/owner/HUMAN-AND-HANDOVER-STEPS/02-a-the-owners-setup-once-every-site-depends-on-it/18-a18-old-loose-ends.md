# A18. Old loose ends

Small, in any order.

- Vercel: if the old project or Blob store exists on vercel.com, delete it.
- Optional: a private `restoria-plans` repository on the business GitHub. The monthly backup already copies `plans\` and `todos\`.
- Optional: the intake form (`intake-form\`) is not deployed; it needs your business Cloudflare account first.
- Optional, for Site settings («Ρυθμίσεις ιστότοπου») → Identity («Ταυτότητα») → Machine translation («Αυτόματη μετάφραση») → Translate empty («Μετάφραση κενών»): run LibreTranslate, point the editor at it and restart the editor (a terminal step: [the commands](../../../developer/OWNER-COMMANDS/33-human-and-handover-steps--a18-old-loose-ends.md)). Without it you type English by hand.
- restoria-ingest: find doctors with no website (a terminal step: [the commands](../../../developer/OWNER-COMMANDS/33-human-and-handover-steps--a18-old-loose-ends.md)) and make a demo site for one; the command writes the quick-start file for «Νέος πελάτης…» → «Επιλογή αρχείου…» (or, in its old-file form, «Από αρχείο…»), and the site is hidden and not published; steps in
  `restoria-ingest\MANUAL.md`. The first real scrape waits for the lawyer (A19).
