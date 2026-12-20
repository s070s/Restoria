# Domain, HTTPS and the workers.dev address by hand

In the editor: «Λογαριασμοί και κλειδιά…» → «Ρυθμίσεις του τομέα για το κοινό» (Always Use HTTPS and the bot settings),
and «Παλιά εγγραφή www» when the www address has an old record ([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

The editor does all of this in one run: the site row's «⋯» → Connect domain… («Σύνδεση τομέα…») → Connect («Σύνδεση») (steps Always HTTPS («Πάντα HTTPS»), Close the temporary address (workers.dev)
(«Κλείσιμο της προσωρινής διεύθυνσης (workers.dev)»), wrangler setting («Ρύθμιση wrangler»)). Do the clicks below **only** when a step there says needs you («χρειάζεται εσάς»). (Checked against
Cloudflare's help pages 2026-10-30, not clicked.)

**Quick checklist**
- [ ] Domain is on Cloudflare (nameservers active)
- [ ] Always Use HTTPS is on
- [ ] workers.dev is disabled
- [ ] Version URLs (formerly Preview URLs) are disabled
- [ ] The old workers.dev address answers 404

1. Add the domain to Cloudflare: **Domains** → **Onboard a domain** → type the bare domain → **Continue** → choose the
   **Free** plan → review the DNS records → note the two nameservers (also on the domain's Overview page). Then change the
   nameservers at the registrar ([Papaki](04-nameservers-at-papaki.md) for a `.gr`). **Turn DNSSEC off at the registrar first**,
   and switch it on again once Cloudflare says «Active».
   You should now see: the domain's status «Active» (up to 48 hours; Cloudflare sends an email).
2. Always Use HTTPS: the domain → **SSL/TLS** → **Edge Certificates** → **Always Use HTTPS** on.
   You should now see: `http://<domain>` lands on `https://<domain>`.
3. workers.dev: **Workers & Pages** → the Worker → **Settings** → **Domains & Routes** → next to workers.dev press
   **Disable**. Below it, in **Version URLs** (formerly Preview URLs), press **Disable** as well; disabling workers.dev
   does not disable them.
   You should now see: the workers.dev address answers 404.

> **If it goes wrong:** you do not see «Always Use HTTPS»? Open **SSL/TLS** → **Overview**: the encryption mode must not
> be Off, or the option stays hidden. Your screen shows a **Domains** tab with «Worker URL» instead of **Domains & Routes**?
> Turn off both toggles there, Production and Preview. After the by-hand fix, run Connect domain… («Σύνδεση τομέα…») again: it writes
> `"workers_dev": false, "preview_urls": false` into the site's `wrangler.jsonc` and the guide ticks its steps.
