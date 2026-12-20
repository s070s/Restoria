# C8. Domain safety

In the editor: «Λογαριασμοί και κλειδιά…» → «Ρυθμίσεις του τομέα για το κοινό» ([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

The same Connect domain… («Σύνδεση τομέα…») run does Always Use HTTPS, turns workers.dev and the preview addresses off, and writes that into
`wrangler.jsonc`. Only if a step says needs you («χρειάζεται εσάς»): [Domain, HTTPS and the workers.dev address by hand](../01-shared-recipes/03-domain-https-and-the-workersdev-address-by-hand.md).
You should now see: `http://` lands on `https://`; the workers.dev address answers 404; the guide's two steps done («έγινε»).
