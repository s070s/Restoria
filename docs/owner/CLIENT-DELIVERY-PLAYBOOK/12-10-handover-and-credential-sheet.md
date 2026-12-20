# 10. Handover and credential sheet

In the editor: «Λογαριασμοί και κλειδιά…» → «Παράδοση ιστότοπου» (the whole handover as one run), and «Φύλλο συνδέσμων του
γιατρού» for the Doctor's page of links ([2.18](../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Who: the Owner. The site row «⋯» → **Handover guide… («Οδηγός παράδοσης…»)** lists every step in three groups, **Now («Τώρα»)**,
**After the domain («Μετά τον τομέα»)** and **Later («Αργότερα»)**, each done («έγινε») / automatic («αυτόματα») / needs you
(«χρειάζεται εσάς»); how it reads the steps and what each button does is in
[`EDITOR-GUIDE.md`](../EDITOR-GUIDE/04-2-everyday-work/15-213-handover-guide-οδηγός-παράδοσης.md) section 2.13.
There is no step for a failed-build alert: Cloudflare has no ready-made email alert for it (it offers event
subscriptions, optional, to decide later), so look at the card's badge or Publish status… («Κατάσταση δημοσίευσης…») after each publish.

**Quick checklist**
- [ ] Every step the editor checks is done («έγινε»)
- [ ] The steps only a person can do (Legal pages («Νομικές σελίδες»), Domain email («Email τομέα»)) ticked with their tick box «Έγινε» in the guide
- [ ] Print the handover pack… («Εκτύπωση πακέτου παράδοσης…») pressed at the real handover, then Mark as handed over («Σήμανση ως παραδομένο»)
- [ ] The file given to the Doctor, with what renews when
- [ ] The Doctor told to keep his own recovery details

1. Work down the guide until every checked step is done («έγινε»). The yes/no check for the whole handover is
   [`ACCESS-MODEL.md` §0b](../../developer/ACCESS-MODEL/01-0-doctor-and-owner--who-holds-what-and-how-to.md#0b-check-a-handover).
   You should now see: the guide says every step is done and makes **Print the handover pack… («Εκτύπωση πακέτου παράδοσης…»)** its main button. A step only a person can know says
   «Δεν έγινε ακόμη» until you tick it; Site details («Στοιχεία ιστότοπου») is done when nothing blocks a publish any more.
2. **The handover pack.** Press **Print the handover pack… («Εκτύπωση πακέτου παράδοσης…»)**, give him the printed pages, then press
   **Mark as handed over («Σήμανση ως παραδομένο»)** at the real handover. What the pack holds (his accounts, his guide
   `docs/doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md`, never a password) and what each button changes in Clients («Πελάτες») are in
   [`EDITOR-GUIDE.md`](../EDITOR-GUIDE/04-2-everyday-work/15-213-handover-guide-οδηγός-παράδοσης.md#handover-pack-πακέτο-παράδοσης) «Handover pack».
   You should now see: the print preview of the pack, then the client Handed over («Παραδόθηκε») in Clients («Πελάτες»).
3. Give him the file. State plainly what renews when (today only the domain, at his registrar with auto-renew on) and that there is no annual
   site or service fee. Tell him explicitly to keep his own recovery details (login email, 2FA backup codes, registrar
   account recovery) where he can find them: this system cannot recover a lost login for him, and the Owner keeps no copy
   of any credential after handover.
   You should now see: the Doctor knows who holds which account.

> **If it goes wrong:** the main button is not Print the handover pack… («Εκτύπωση πακέτου παράδοσης…») → a checked step is not done («έγινε»); open it. A grayed
> button on a site kept in its own folder → the settings' key does not reach its Cloudflare account.
