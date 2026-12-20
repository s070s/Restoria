# 2.6 Hide the site from search engines (or show it)

1. Site settings («Ρυθμίσεις ιστότοπου») → card Identity («Ταυτότητα»).
2. Hidden from search engines («Εκτός μηχανών αναζήτησης»): ticked = Google is asked not to list the site. New sites start hidden.
3. Publish.

Ticking or unticking changes only the draft on this computer (Ctrl+K → Hide («Απόκρυψη») also finds it); it takes effect
after Publish («Δημοσίευση»). Unticked: `robots.txt` says `Allow: /`, the sitemap is on the domain and no page has `noindex`.
Ticked: every page has `noindex, nofollow` (the meta tag and the `X-Robots-Tag` header), while `robots.txt` still says
`Allow: /` on purpose, because crawlers must be able to read the `noindex`.

Link previews (WhatsApp, Facebook, Viber, LinkedIn, X…) work out of the box (a 1200×630 image and the og/twitter
tags). A quick check without a login: send the address to yourself on WhatsApp, or use opengraph.xyz.

Untick it only after the domain is connected, the legal details are in and the lawyer has checked the legal pages.
If you untick it before the site has its own domain, the publish window warns you.
