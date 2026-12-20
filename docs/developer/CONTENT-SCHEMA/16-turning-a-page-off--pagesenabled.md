# Turning a page off — `pages[].enabled`

Set `"enabled": false` on a page and it disappears completely:

| Surface | What happens |
|---|---|
| the page itself | `notFound()` |
| `sitemap.xml` / `robots.txt` | omitted |
| navbar (desktop + mobile) | link removed (a grouped page leaves its dropdown/accordion; a group left with no page disappears) |
| footer legal row | link removed |
| `out/<locale>/<slug>.*` | deleted after the build |
| the doctor's service pages (`/services/<slug>`) | not affected: they exist while the vertical is `doctor` and `practice.services[]` is non-empty, whether or not a `services` page exists — turning that page off (or having none) leaves them; only emptying `practice.services[]` removes them |

The chrome links were the gap until 2026-09-05: the header and the footer still linked
pages the site did not serve, straight into its own 404. `navbar.tsx` is a client component and cannot read `content.json` to filter
itself, so the links are resolved on the server — `readers.getNav()`, built by
[`src/lib/nav.ts`](../../../src/lib/nav.ts) from `pages[].nav` and filtered to the pages the site
serves (see "Navigation from content" below) — and handed down as props.

The file deletion is a **post-build step**
([`scripts/prune-disabled-pages.mjs`](../../../scripts/prune-disabled-pages.mjs), wired as
`postbuild`). A static export writes an HTML file for every route regardless, and
Cloudflare then serves it with **HTTP 200** — a soft 404 that search engines index as a
real page. Next offers no way out: the route's only dynamic segment is `[locale]`,
declared by the layout, so a page's own `generateStaticParams` returning `[]` is simply
ignored (verified). `wrangler.jsonc` sets `not_found_handling: "404-page"` so the
pruned paths then answer with `404.html` and a real 404 status.

The same step also deletes what the document never serves at all, not only what it switched
off: a fixed route (`about`, `gallery`, `cookies`, …) with no routable page in `pages[]` — the route
file still emits an HTML page for it — a legal page
(`privacy`, `terms`, `cookies`) with no section, and the throwaway `[slug]` page a document
with no section-built page still emits. The service-pages route leaves the same kind of
leftover (its `services/__no-services__` placeholder, or a stray `services.html` of a
`services` page that is off): with no service pages the prune step deletes that placeholder — or
the whole `out/<locale>/services/` subtree when the site has no `services` page either — and
while service pages exist it never removes the `services/` directory, only a stray
`services.html`/`services.txt`. "Routable" is the one rule the sitemap, the navigation,
`seo-checklist` and `npm run audit-routes` share (`routablePages()`, `src/lib/page-rules.ts`), and the audit is
what checks the build left exactly those pages.
