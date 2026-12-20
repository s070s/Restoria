# 1b. Already built into the engine (reference; nothing to do)

- Error boundaries (`[locale]/error.tsx`, `global-error.tsx`).
- **Security headers** via `public/_headers` (the static-export equivalent of `next.config.ts`'s `headers()`, which does
  not run under `output: "export"`): `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy`, and a `Content-Security-Policy` of `object-src 'none'; base-uri 'self'; form-action 'self'; script-src 'self'
  'unsafe-inline' https://app.cal.com https://challenges.cloudflare.com https://static.cloudflareinsights.com`. No frame exception: a client site ships no editor, so `X-Frame-Options: DENY` holds for every page. The
  `script-src` and what it allows are in §4d.
- **Cache headers:** `/_next/static/*` is `immutable` for a year (Next content-hashes those names). `/media/*` and
  `/media-optimized/*` get `max-age=3600, stale-while-revalidate=86400`, deliberately short because those file names
  are not hashed: a replaced photo can be up to about 25 hours late for someone who already has it cached. If the
  Doctor reports "I changed the photo and it is still the old one", that is the cache, not a failed deploy: a hard
  reload (Ctrl+Shift+R) shows it at once. HTML is not cached, so text and price changes are instant. Shorten
  `stale-while-revalidate` if a client swaps photos often.
- **Embed consent facades** (Maps and YouTube click-to-load, `consent-embed.tsx`). A `map-embed` loads on demand by
  default (`requireConsent: true` brings back the click-to-load card), so the privacy and cookie pages must disclose the
  automatic Google Maps load.
- A form privacy-consent checkbox (`consent` in `src/lib/schemas.ts`).
- No sideways scroll or cut-off text on phones: every route at 320, 360, 375 and 393 px with the snippet in
  `DEVELOPER-GUIDE.md` §10, before launch and after any layout change (`src/lib/mobile-overflow.test.ts` pins the
  classes).
- **Canonical and hreflang** per page (`pageAlternates` in `src/lib/seo.ts`) and a matching `og:url` (the locale
  layout's `openGraph.url: "./"`). A page disabled via `pages[].enabled` is the one exception (`docs/developer/CONTENT-SCHEMA/`).
- **`identity.noindex`** is one switch with three signals: the `<meta name="robots">` tag, no `Sitemap:` line in
  `robots.txt` (a hidden site must not advertise a list to index), and the header `X-Robots-Tag: noindex, nofollow`,
  which the build writes into `out/_headers` from the `public/_headers` template (`scripts/emit-headers.mjs`).
  `robots.txt` keeps `Allow: /` in both states.
- **HSTS:** `Strict-Transport-Security: max-age=31536000` on every page, with no `includeSubDomains` (a client's domain
  may have other sub-sites not on HTTPS) and no `preload`. Browsers ignore it on plain HTTP, so the domain also needs
  Always Use HTTPS (item 2).
- **CI** has two jobs: `check` (type-check, lint, tests, build, audits and the bundle budget on the committed doctor
  document) and `editor-e2e` (the editor in headless Chrome). A docs-only push starts no run
  (`.github/workflows/ci.yml`).
- **A build that would bake in `localhost` fails** instead of shipping it (`src/lib/env.ts`). It checks the resolved
  URL, so a leftover `NEXT_PUBLIC_SERVER_URL=http://localhost:3000` in a developer's `.env` (which wins over
  `identity.domain`) is caught too, and so is any non-https host. Cloudflare's builder has no `.env`, but the manual
  emergency deploy in §2a runs from a PC that may.
