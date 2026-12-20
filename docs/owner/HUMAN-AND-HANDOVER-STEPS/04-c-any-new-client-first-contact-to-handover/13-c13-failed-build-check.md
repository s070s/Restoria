# C13. Failed-build check

In the editor: «Λογαριασμοί και κλειδιά…» → «Ειδοποίηση για αποτυχημένη δημοσίευση» makes the alert
([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Time: about 2 minutes (an estimate). Cloudflare sends no ready-made failed-build email (B13). After each publish read the site row's status
and Publish status… («Κατάσταση δημοσίευσης…»); Publish failed («Αποτυχία δημοσίευσης») = the build failed. No uptime check is set up per client: read the note in the last report of the fleet health check (a terminal step: [the command](../../../developer/OWNER-COMMANDS/17-human-and-handover-steps--c13-failed-build-check.md); RUNBOOK, «Fleet health check»), which the Handover guide… («Οδηγός παράδοσης…») shows in its step «Έλεγχος δημοσιευμένου ιστότοπου». It says when the report was read and whether the live commit is the published one; with no report, or an old one, it says so and is not a pass (run the fleet health check).
