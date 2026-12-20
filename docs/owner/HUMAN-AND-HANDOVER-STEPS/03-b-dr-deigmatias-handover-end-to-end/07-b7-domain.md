# B7. Domain

In the editor: «Λογαριασμοί και κλειδιά…» → «Nameservers του τομέα», «Παλιά εγγραφή www», «Εγγραφές DKIM» and «Email του τομέα»
([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Time: 30 minutes plus up to 48 hours. Owner connects; the Doctor changes the nameservers.

1. If his domain has mail: the site row's «⋯» → Connect domain… («Σύνδεση τομέα…»). If it says «Υπάρχει email σε αυτόν τον τομέα», let it copy
   the listed records and add the DKIM keys from his email provider (DNS → Records) **before** the nameservers change.
   No MX records means no mailbox there: nothing to do for email.
2. For a `.gr`: send the nameserver message and let him change them ([Nameservers at Papaki](../01-shared-recipes/04-nameservers-at-papaki.md)).
3. When they are active, run Connect domain… («Σύνδεση τομέα…») again → Connect («Σύνδεση»). It adds the domain, `www.<domain>` (a 301 to the
   domain), Always Use HTTPS and turns workers.dev off. If Connect www («Σύνδεση www») says needs you («χρειάζεται εσάς»), delete the old `www`
   record in DNS → Records and run it again.
   You should now see: `https://www.<domain>/el` lands on `https://<domain>/el`; `http://<domain>` lands on `https://`;
   the workers.dev address answers 404; his email still works.
4. If the newsletter is on: set up the mail the same day ([Mail for a newsletter client](../01-shared-recipes/07-mail-for-a-newsletter-client.md)).
   For dr-deigmatias, whose «Τομέας» holds the workers.dev host: Connect domain… now writes the domain into «Τομέας» itself and says
   «Ο «Τομέας» άλλαξε από {old} σε {new}.» (UXF-25); check it in Site settings → Identity → Domain («Τομέας») → Publish («Δημοσίευση»), **before** B8.

> **If it goes wrong:** a step says needs you («χρειάζεται εσάς»): use [Domain, HTTPS and the workers.dev address by hand](../01-shared-recipes/03-domain-https-and-the-workersdev-address-by-hand.md).
> The domain box shows no red sentence before you type; on a second run the plan may say «είναι ενεργός και συνδεδεμένος».
