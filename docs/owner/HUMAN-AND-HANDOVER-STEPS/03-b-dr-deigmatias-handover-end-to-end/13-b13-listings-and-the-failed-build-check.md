# B13. Listings and the failed-build check

In the editor: «Λογαριασμοί και κλειδιά…» → «Καταχωρίσεις του ιατρείου» (step 1) and «Ειδοποίηση για αποτυχημένη δημοσίευση»
(the failed-build alert; [2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

(Checked against Google's and Cloudflare's help pages 2026-10-30, not clicked.)

1. **Doctor (30 minutes):** Google Maps → search the office → **Claim this business** → **Manage now** → choose a
   verification option. If it says already claimed, press **Request ownership**. Rename it to his real name (category
   «Ουρολόγος»), website = the new domain; update the DoctorAnytime link; same name, address and phone everywhere.
2. **Owner (about 2 minutes, an estimate):** Cloudflare sends **no ready-made email alert for a failed build** (its menu is **Alerts**; it
   offers optional "event subscriptions" with a queue and a small Worker: decide later). So after **every** publish look
   at the site row's status, the progress box and Publish status… («Κατάσταση δημοσίευσης…») (Publish failed («Αποτυχία δημοσίευσης») = the build failed).
   No uptime check per client: the guide's step «Έλεγχος δημοσιευμένου ιστότοπου» shows the last fleet health report for the site (C13).
