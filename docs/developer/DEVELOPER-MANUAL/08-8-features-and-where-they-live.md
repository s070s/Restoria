# 8. Features and where they live

| Feature | Code | Documented in |
|---|---|---|
| Forms, Cloudflare email delivery, Turnstile | `src/worker/forms.ts`, `email.ts`, `turnstile.ts` | README «Deployment», `CONTENT-SCHEMA.md` «Forms» |
| Blog (a content collection outside `content.json`) | `src/lib/blog.ts`, `src/app/[locale]/blog/` | `CONTENT-SCHEMA.md` «Blog posts live outside content.json» |
| Analytics and cookie consent | `src/lib/analytics-gate.ts` | `RUNBOOK.md` §1 |
| Client list, pre-publish checks, handover pack | `restoria/` «Πελάτες», `publish/checks.ts`, `lib/handover-pack.ts` | the Owner's manuals |
| Environment variables | `.env`, `wrangler.jsonc` | README «Environment variables» |
| Where each secret lives, free-tier limits | the Worker secrets | `RUNBOOK.md` §3 and §4a |

Two traps worth knowing:

- The contact form's 10 MB upload limit only survives on the 25 MiB verified-destination `send_email` path, after the
  roughly 1.37 times growth of base64. The standard 5 MiB path fails outright. `wrangler.jsonc` therefore uses
  `destination_address` (singular); the publish writes it together with `vars.FORM_EMAIL_TO`, which must equal it.
- Cloudflare Web Analytics is not exempt from consent, so the cookie banner is required whenever analytics is on.

Not built: a client-facing intake form (the intake is the Owner's import, §7), blog comments, RSS and scheduling,
e-commerce, custom HTML embeds, stock-photo search, hosted mailboxes and in-app code editing. There is no hosted
Restoria: it is local-only by design.
