# SEO-affecting flags

Three fields do more than they look like they do.

**`identity.englishEnabled`** (default `true`, plan 39 A3) — the per-site English switch, “Αγγλική έκδοση” in the
editor. On, the site is built in Greek and English exactly as before. Off, the site is Greek only: the build
writes no `/en` pages (the locale layout's `generateStaticParams` and the `[slug]` route list only
`siteLocales()`; `prune-disabled-pages` and `audit-routes` double-check), `en` leaves every page's hreflang set,
the `sitemap.xml` and `og:locale:alternate`, and the ΕΛ/EN switch is not drawn. Old documents without the key
load with English on. `siteLocales()` is in [`src/lib/site-locales.ts`](../../../src/lib/site-locales.ts), the reader is
`getLocales()`.

**`identity.noindex`** (default `false`) — the pre-launch "live but unlisted" switch. The default stays
`false` on purpose: a document with no key is a site made before the field existed, already live, and must stay
as it is (plan 40 A21 did NOT change it). Instead no new site leaves the flag to it: every way to make one writes
`"noindex": true` into its document (`startHidden`, `src/lib/start-hidden.ts`: `createSite` for each source — a
copy of a launched site too — and «Αποθήκευση ως νέος ιστότοπος…»; the seeds and the intake import set it themselves),
and the pre-publish check `hidden_from_search` warns while a site that has its own domain is still hidden. When
true it emits `<meta name="robots" content="noindex, nofollow">` on every page **and** makes
`robots.txt` omit its `Sitemap:` line, so a noindexed site never advertises a "please index
these" list. `robots.txt` still says `Allow: /` in both states, deliberately: a crawler that
is blocked from fetching the page never reads the noindex, and can still list the bare URL
from an inbound link. The same flag also sets the `X-Robots-Tag: noindex, nofollow` header:
the build writes `out/_headers` from the `public/_headers` template and adds that line while
the flag is true (`scripts/emit-headers.mjs`, postbuild). Launch is this one switch
(`docs/developer/RUNBOOK/` §1).

**`pages[].enabled`** (default `true`) — set false and the site no longer serves that page:
its route calls `notFound()`, the build's prune step deletes its files (so the address answers
the site's 404 page with a real 404 status; `npm run audit-routes` checks it), and it is dropped
from `sitemap.xml`, the header and mobile menus and the footer's legal row (`src/lib/nav.ts`
builds them from `routablePages()`). A menu group whose pages are all disabled disappears with
them.
