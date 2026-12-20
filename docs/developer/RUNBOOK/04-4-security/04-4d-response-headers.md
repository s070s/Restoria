# 4d. Response headers

`public/_headers` — Cloudflare's static-asset headers file, the static-export equivalent of
`next.config.ts`'s `headers()`, which doesn't run under `output: "export"` — puts these on
every static response (`/*`): `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`, a `Content-Security-Policy` of
`object-src 'none'; base-uri 'self'; form-action 'self'; script-src 'self' 'unsafe-inline' https://app.cal.com https://challenges.cloudflare.com https://static.cloudflareinsights.com`,
a `Permissions-Policy` switching off
camera, microphone, geolocation, payment and USB (for the page and every embed),
`Strict-Transport-Security: max-age=31536000` and, while `identity.noindex` is true,
`X-Robots-Tag: noindex, nofollow`. The file in `public/` is a template: the build writes
`out/_headers` from it and adds the robots line from the flag (`scripts/emit-headers.mjs`), so
never add that line by hand — the build drops it.

- **It is hardening, not full script-injection protection.** The `script-src` allows the site itself, inline
  scripts (the static export's hydration) and the three script hosts (Cal.com, Turnstile, Cloudflare Web
  Analytics; AUD-15-c-002). There is no `default-src`, `frame-src` or `connect-src`. A new third-party script host
  must be added to `public/_headers` and `headers.test.ts`. Because inline scripts are allowed, the protection
  is also in the code: JSON-LD is escaped on output (`src/lib/json-ld-serialize.ts`), and
  `theme.tokens` — the other place content becomes markup, a `<style>` element — is validated
  at parse and again at render (`< > { } ;` and backslash refused, names limited to
  `--kebab-case`; `src/lib/theme.ts`).
- **No frame exception.** No rule frees a path from `X-Frame-Options: DENY`: a client site ships no editor, so it
  has no preview frame, and no page of it may be framed. (The editor's own preview, `/admin/preview`, exists only in
  the local editor, which sends its own frame headers.) **Never add `frame-ancestors` to the `/*` rule.**
  `src/worker/headers.test.ts` pins this, the exact `/*` CSP and the Permissions-Policy
  features, so an edit that breaks one fails `npm test`.
- **The Worker's own answers get theirs from code.** `_headers` never reaches them (Cloudflare
  documents this), so every `/api/*` JSON response is built by one helper,
  `src/worker/response.ts`, which adds `X-Content-Type-Options: nosniff` and
  `Cache-Control: no-store`. A
  test fails if a Worker file builds a JSON response by hand.
