# 4f. Live smoke checks

Run these against a deployed site after a deploy that touched `wrangler.jsonc` or
`public/_headers`, after an engine upgrade of a site, and once its domain is attached (§1).
`<site>` is the site's origin.

> **Only against a test site, never a real client's live site.** Step 3 sends 25 real requests to the site's newsletter
> route, and we never contact the Doctor while testing. Use a test site you made for this, or a local build: run
> `npm run build`, then `npx wrangler dev`, and use `http://127.0.0.1:8787` as `<site>`.

```bash
# 1. Static headers: the CSP, Permissions-Policy, X-Frame-Options and HSTS lines, plus
#    X-Robots-Tag while the site is still noindex (none once it has launched)
curl -sI https://<site>/el | grep -i -E 'content-security|permissions-policy|x-frame|strict-transport|x-robots'

# 2. The site has no editor: /admin and the old editor API are gone
curl -s -o /dev/null -w '%{http_code}\n' https://<site>/admin
curl -s -o /dev/null -w '%{http_code}\n' https://<site>/api/draft

# 3. The public routes are throttled: 25 fast JSON POSTs, the tail should turn 429
for i in $(seq 1 25); do
  curl -s -o /dev/null -w '%{http_code} ' -X POST -H 'Content-Type: application/json' \
    -d '{}' https://<site>/api/newsletter
done; echo
```

- **1** prints `content-security-policy: object-src 'none'; base-uri 'self'; form-action 'self'; script-src 'self'
  'unsafe-inline' https://app.cal.com https://challenges.cloudflare.com https://static.cloudflareinsights.com`, the `permissions-policy` line and `x-frame-options: DENY`.
- **2** prints `404` twice: the static 404 page for `/admin`, and the Worker's JSON `404 not_found` for
  `/api/draft`. Anything else (a `200`, a `401`) means the site still carries the old editor: §2i.
- **3** prints a run of `403`s (the answer is `turnstile_failed`: `{}` carries no Turnstile token, and Brevo key… («Κλειδί
  Brevo…») always sets Turnstile up), so nothing reaches Brevo and no mail is sent — turning into `429`s after about
  20. A site with Brevo but no Turnstile key answers `400`s instead (`{}` is not an email), and a site whose
  newsletter is not set up `503`s. The limiter is
  per Cloudflare location and eventually consistent, so a `429` is expected but not
  guaranteed, and local `wrangler dev` may not enforce it at all.
