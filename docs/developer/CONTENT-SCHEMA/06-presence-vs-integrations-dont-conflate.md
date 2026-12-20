# `presence` vs `integrations` (don't conflate)

- **`presence`** — outbound platform-profile links, all optional URLs: `doctoranytime`,
  `google`, `googleMaps`, `xrysosOdigos` and `vrisko` (`PRESENCE_PLATFORMS`,
  `src/lib/presence-platforms.ts`). The `presence-links` section renders them and JSON-LD
  publishes every set one in `sameAs` ("this page is us").

  `contact.socials.*` (the eight platforms of "Social links" below) feed the same `sameAs`
  and the footer icons, so they're validated as full URLs too — a bare `@handle` fails
  the parse rather than publishing an invalid identity claim. Every one of these
  (`presence.*` as well) must be an `http://` or `https://` URL: `javascript:`, `data:`,
  `ftp:`, `mailto:` and app-link schemes fail the parse too — see "Links and embeds — URL
  rules" below. `linkedin` (a professional
  or office profile, mostly a doctor's) was stored by the doctor fork but **silently
  stripped** by this schema's parse until it was added: `parseContent` drops any key it
  does not know, so an editor publish would have written the stripped document back
  (which is why the platform list now lives in one module and a test holds the schema to
  it). Every set key is validated, published in `sameAs` and returned by
  `getContactFacts().social`; the footer draws each one.

  A new presence platform must be classified in `PRESENCE_ROLES`
  ([`src/lib/structured-data.ts`](../../../src/lib/structured-data.ts)) before it will
  compile: it is a total `Record` over `PRESENCE_PLATFORMS`. That guard exists
  because `json-ld.tsx` hand-wrote two of the keys into `sameAs` until
  2026-09-05, under a comment claiming it published all of them — so `doctoranytime`,
  `xrysosOdigos` and `vrisko` reached no consumer anywhere in the repo.
- **`integrations`** — functional hookups that drive a live feature: `calcom`
  (on-site booking — an **optional extra**, null unless enabled — plans 18/06),
  `brevo` (newsletter double opt-in — `listId` plus a `doiTemplateId`, Brevo's dashboard-
  configured DOI email template id; both null-by-default, and until `listId`, `doiTemplateId`
  and `identity.domain` are all set (plus the Worker secret `BREVO_API_KEY`) the route
  answers `503 newsletter_unavailable` and the form says the signup is not available — plan
  18 §3 task 4, plan 39; and `returnPage`, plan 39: the slug of the page Brevo's confirmation
  link opens, in the visitor's language — `null` (the default), `"home"` or a page the site
  no longer serves is the site's root; edited in «Φόρμες» → «Newsletter» as a dropdown of
  the site's pages), `turnstile` (the forms builder's bot-check site key — see
  "Forms — `forms[]`" below), `formDelivery` (`enabled`, default `false`, and the optional `recipient` — an email, used only by «Δημοσίευση» to write the Worker's `send_email` destination, never handed to a page; see "Form recipient" below — `enabled` is the flag that
  lets `POST /api/forms/:formId` actually send email; see "Delivery flag" under
  "Forms — `forms[]`" below), `analytics` (Cloudflare Web Analytics — `enabled` (default
  `true`) plus a `beaconToken` that defaults `null`; the beacon and the cookie-consent banner
  render only when both are set (`analyticsActive()`, `src/lib/analytics-gate.ts`), so an
  un-provisioned site loads no beacon and asks for no consent — plan 25 §3 task 1). Keys
  live in Pages env vars, not in `content.json`.
