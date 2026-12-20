# 9. Attach the domain, flip indexing on

In the editor: «Λογαριασμοί και κλειδιά…» → «Αγορά τομέα», «Nameservers του τομέα», «Ρυθμίσεις του τομέα για το κοινό» and
«Google και έλεγχοι» ([2.18](../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Who: the Doctor buys the domain; the Owner connects it, with the Doctor present for the Google steps. Never transfer
anything while we serve the site (stage 8).

**Quick checklist**
- [ ] The Doctor bought the domain
- [ ] Connect domain… («Σύνδεση τομέα…») run
- [ ] (A domain bought elsewhere) the two nameservers set at the registrar
- [ ] Legal details and pages in
- [ ] Hidden from search engines («Εκτός μηχανών αναζήτησης») turned off and published
- [ ] Rich Results and link preview checked
- [ ] Search Console verified and the sitemap sent

1. **Buy the domain.** The guide step Domain («Τομέας») → Copy («Αντιγραφή») of Message for the doctor: buying the domain («Μήνυμα για τον ιατρό: αγορά τομέα») → send it. He buys
   it in his account (**Domains** → **Register domains** → the name → his card; a `.gr` name at a Greek registrar, which
   Cloudflare does not sell).
   You should now see: the domain in his account (or at his registrar).
2. **Connect it.** The step's button (or the site row's «⋯») → **Connect domain… («Σύνδεση τομέα…»)**: it takes the domain from the site
   (otherwise it asks once, Domain («Τομέας»)) → **Σύνδεση**. Before the zone exists the plan reads the domain's public DNS (MX,
   TXT incl. SPF/DMARC, CNAME `mail`/`autodiscover`; never `www`) and lists each as a Domain address («Διεύθυνση του τομέα (εγγραφή DNS)»); the run copies the
   missing ones into the new zone, DNS only. **«Υπάρχει email σε αυτόν τον τομέα»** means the domain has MX: get the DKIM
   keys (`…._domainkey`) from his email provider and add them in Cloudflare (DNS → Records) **before** he changes the
   nameservers, or his email breaks. One run puts the domain on his account (run step D1), checks its DNS (D2), attaches
   it to the Worker (D3), attaches `www.<domain>` with a permanent (301) redirect to the bare domain (W1, W2), switches
   the build's `RESTORIA_PUBLIC_ORIGIN` to it (D4) and builds again (D5, 4–5 minutes). Right after the domain attaches
   the same run turns on Always Use HTTPS (D6), turns off the Worker's workers.dev and Version URLs (D7) and writes
   `"workers_dev": false, "preview_urls": false` into the site repository's `wrangler.jsonc` (D8) so no later build turns
   them on again; that push goes out as the GitHub login of the publishing settings only (any other login is refused), is in the site's Activity log… («Αρχείο ενεργειών…») and counts as the last publish when `main` was still your last publish from here (otherwise «Δημοσίευση» offers «Λήψη αλλαγών» first), so the row's retry, Build again («Νέα κατασκευή») and the publish window's «Νέα κατασκευή» build it. If `www` has an old
   record in Cloudflare (W1 needs you), W2 waits («Θα γίνει όταν συνδεθεί το www») until you delete it and run again. A site taken
   offline is refused here and has no «Σύνδεση τομέα…» in its menu: bring it back online first. A site with no domain keeps workers.dev. A step that needs a key permission the key lacks says
   needs you («χρειάζεται εσάς») with the permission's name; the same switches by hand are in
   [`HUMAN-AND-HANDOVER-STEPS.md`](../HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/03-domain-https-and-the-workersdev-address-by-hand.md).
   You should now see: the plan reading «είναι ενεργός και συνδεδεμένος» once it is attached.
3. **A domain bought elsewhere** stops at D2 «DNS σε αναμονή» with the two Cloudflare nameservers. The same guide step
   has **Message for the doctor: nameservers («Μήνυμα για τον ιατρό: nameservers»)**: Copy («Αντιγραφή»), replace its two «[… nameserver του Cloudflare]» with the two
   nameservers D2 shows, send it. Tell him to switch DNSSEC off at the registrar first if it is on, and to back up his
   mailbox settings: at Papaki, leaving its DNS ends its free email within 7 days. The message names the Papaki path; the clicks are in
   [`HUMAN-AND-HANDOVER-STEPS.md`](../HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/04-nameservers-at-papaki.md). Run Connect domain… («Σύνδεση τομέα…») again once the
   nameservers are in.
   You should now see: the domain «Active» in Cloudflare (its list may say «Invalid nameservers» for a while; that is
   stale).
4. **Legal details for the footer:** Site settings («Ρυθμίσεις ιστότοπου») → card Identity («Ταυτότητα») → Legal details («Νομικά στοιχεία») → tick
   Show legal details («Εμφάνιση νομικών στοιχείων») → επωνυμία, ΑΦΜ, ΔΟΥ, καταστατική έδρα (only when it differs from the office address; the first three give done («έγινε») in the guide, ΓΕΜΗ optional).
   Already done if New client… («Νέος πελάτης…») got them. The lawyer's privacy, terms and cookie texts go in with his details and he
   reads and approves them.
   You should now see: the footer showing the details after the next Publish («Δημοσίευση»).
5. **Flip indexing on**, only after the domain is connected and «Τομέας» holds it (check the canonical address and the sitemap
   name the domain): Site settings («Ρυθμίσεις ιστότοπου») → card Identity («Ταυτότητα») → turn off **Hidden from search engines («Εκτός μηχανών
   αναζήτησης»)** → **Δημοσίευση**. Ticking it (also Ctrl K → Hide («Απόκρυψη»)) changes the draft only; it takes effect after
   Publish («Δημοσίευση»). Off: `robots.txt` says `Allow: /`, the sitemap is on the domain and no page has `noindex`. On: every
   page has `noindex, nofollow` (meta tag and `X-Robots-Tag` header).
   You should now see: Publish status… («Κατάσταση δημοσίευσης…») with the SEO check passed.
6. **Check:** https://search.google.com/test/rich-results → the address → **Test URL** → «Local businesses» and
   «Organization» valid (a note about `priceRange` is normal for doctors). Link previews work out of the box: send the
   address to yourself on WhatsApp, or use opengraph.xyz.
   You should now see: both types valid, and a picture in the preview.
7. **Search Console**, only now that the real domain is connected, with the Doctor's Google account: Google gives a TXT record
   for a **Domain** property; the site row's «⋯» → Connect domain… («Σύνδεση τομέα…») → **Another domain or Google code… («Άλλος τομέας ή κωδικός Google…»)**
   puts it into the domain (run step G1). The Google clicks (verify, sitemap, the Owner's Restricted user) are in
   [`HUMAN-AND-HANDOVER-STEPS.md`](../HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/05-search-console-by-hand.md).
   You should now see: the sitemap «Success» in Search Console and the guide step «Search Console» done («έγινε»).
8. **Only trying it?** A free test domain: DigitalPlat FreeDomain (dash.domain.digitalplat.org); the steps are in the
   human-steps file.

> **If it goes wrong:** Connect domain… («Σύνδεση τομέα…») is grayed → the key does not reach his account. The domain stays on
> «DNS σε αναμονή» → the nameservers are not set yet. A page still says `noindex` → you forgot Publish («Δημοσίευση») after the
> tick.
