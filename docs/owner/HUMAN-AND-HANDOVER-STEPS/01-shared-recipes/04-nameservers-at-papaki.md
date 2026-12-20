# Nameservers at Papaki

In the editor: «Λογαριασμοί και κλειδιά…» → «Nameservers του τομέα» (it shows the two nameservers with copy buttons and
waits until the domain is active; [2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

For a `.gr` bought at Papaki, the **Doctor** changes the nameservers (he owns the account). Send him the ready Greek
message from the site row's «⋯» → Handover guide… («Οδηγός παράδοσης…») → Domain («Τομέας») → Message for the doctor: nameservers («Μήνυμα για τον ιατρό: nameservers») → Copy («Αντιγραφή»)
(fill in the two nameservers first). (Checked against Papaki's help pages 2026-10-30, not clicked.)

1. He logs in to Papaki → **Domains and products** → the domain → **Domain & DNS** → **DNS Configuration** → **Start DNS
   Modification** → **Proceed** → **Current Configuration**.
2. He enters the two Cloudflare nameservers and presses **Save**.
   You should now see: after 4 to 48 hours, Cloudflare shows the domain «Active»; then run Connect domain… («Σύνδεση τομέα…») again.

> **If it goes wrong:** the screen looks different, with a «Nameservers» tab and «Update Nameservers»? That is Papaki's
> old panel (behind «Previous Control Panel»): «Domain Names» → the domain → «Nameservers» → «Αλλαγή Nameservers». Until the nameservers are in, the canonical addresses and the sitemap use the workers.dev address on purpose. A locked domain must be unlocked first (`.gr` is
> exempt). **If his email is Papaki's free mail, leaving Papaki's DNS switches it off within 7 days:** he saves his
> mail first, and you copy his mail records in before the change (the editor says «Υπάρχει email σε αυτόν τον τομέα»).
