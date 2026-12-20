# C7. Domain

In the editor: «Λογαριασμοί και κλειδιά…» → «Αγορά τομέα», then «Nameservers του τομέα» (and «Παλιά εγγραφή www» when «Σύνδεση τομέα…»
asks; [2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Time: 5 minutes plus up to 48 hours.

1. He buys the domain: Handover guide… («Οδηγός παράδοσης…») → Domain («Τομέας») → Message for the doctor: buying the domain («Μήνυμα για τον ιατρό: αγορά τομέα») → Copy («Αντιγραφή») → send. He pays with his own card and turns
   auto-renew **on** (decision D5).
2. The site row's «⋯» → Connect domain… («Σύνδεση τομέα…») → Connect («Σύνδεση»). If it says «Υπάρχει email σε αυτόν τον τομέα», add the DKIM keys first (B7).
3. For a `.gr`, or a domain bought elsewhere: send Message for the doctor: nameservers («Μήνυμα για τον ιατρό: nameservers») with the two nameservers filled in
   ([Nameservers at Papaki](../01-shared-recipes/04-nameservers-at-papaki.md)), and run Connect domain… («Σύνδεση τομέα…») again when they are active.
   You should now see: `https://www.<domain>/el` lands on `https://<domain>/el`.

The dashboard card Domains («Τομείς») warns you at 60, 30 and 7 days before expiry and when expired (Check now («Έλεγχος τώρα») checks again).

To see whom to nudge without opening each guide, use the dashboard card Handover board («Πίνακας παράδοσης»): per client the first open step, who holds it and since when, longest first. For sites with a planned domain that is not connected yet, Check again («Έλεγχος ξανά») reads the public DNS (nothing is written) and says whether the domain is not bought yet (the doctor buys it), is waiting for the registrar's nameserver change, or already points to Cloudflare; Open guide («Άνοιγμα οδηγού») then continues with Connect domain… («Σύνδεση τομέα…») on that site.
