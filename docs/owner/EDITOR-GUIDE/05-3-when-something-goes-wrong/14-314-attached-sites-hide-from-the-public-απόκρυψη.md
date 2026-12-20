# 3.14 Attached sites: Hide from the public… («Απόκρυψη από το κοινό…») refused

For a site attached with Edit here… («Επεξεργασία εδώ…»), Hide from the public… («Απόκρυψη από το κοινό…») can refuse: its Cloudflare build would put the site
back online on the next push. Nothing changed.

1. Read the message: it gives the exact build command to set in Cloudflare.
2. In Cloudflare: Workers → the site's Worker → Settings → Build → Deploy command: set it.
3. Choose Hide from the public… («Απόκρυψη από το κοινό…») again.
