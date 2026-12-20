# B12. Go public

In the editor: «Λογαριασμοί και κλειδιά…» → «Google και έλεγχοι» ([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Time: 45 minutes.

1. First make sure Domain («Τομέας») in the same card holds the domain (B7 step 4), publish, and check that the canonical
   address and the sitemap name the domain, not the workers.dev address. Then untick Hidden from search engines («Εκτός μηχανών αναζήτησης») → Close («Κλείσιμο») → Publish («Δημοσίευση»). The change counts only
   after Publish («Δημοσίευση»). (Ticked, every page carries `noindex, nofollow`; `robots.txt` says `Allow: /` on purpose so crawlers
   can read the noindex.)
2. Publish status… («Κατάσταση δημοσίευσης…») shows the SEO check (or an agent runs the SEO check script: [the command](../../../developer/OWNER-COMMANDS/16-human-and-handover-steps--b12-go-public.md)).
3. https://search.google.com/test/rich-results → «Local businesses» and «Organization» valid.
4. Search Console with **his** Google account, now that the real domain is connected (decision D16): [Search Console by
   hand](../01-shared-recipes/05-search-console-by-hand.md), then URL inspection of the home page → Request indexing. He adds the Owner's business
   Gmail as a **Restricted** user (step 6 of that recipe). Then Bing and Cloudflare Crawler Hints: item 13 of the launch
   checklist in [`../developer/RUNBOOK.md`](../../../developer/RUNBOOK/README.md). Visitor statistics stay off (decision D12).
5. Facebook Sharing Debugger → **Scrape Again**; one WhatsApp or Viber tap **from your own phone** (never towards him).
   You should now see: `robots.txt` lists the sitemap; no `noindex` in the page source.
