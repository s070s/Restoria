# 1. What this is

A bilingual (EL/EN) marketing site, built with **Next.js 16** (App Router), exported as a
**fully static build** (`output: "export"`) — there is no server, no database, and no CMS
server. All content lives in one git-committed `content/content.json`, validated by
[`../src/lib/schema.ts`](../../../src/lib/schema.ts). A real Worker script,
[`../src/worker/index.ts`](../../../src/worker/index.ts), is `wrangler.jsonc`'s `main` and routes
`/api/*` to itself (`run_worker_first`), plus the self-hosted video under `/images/video/*`, which it
answers with HTTP byte ranges (`src/worker/video.ts`, §9); its `POST /api/forms/:formId` fully implements the
form pipeline (Turnstile verify, parse, resolve, validate with per-type length caps, upload
cap, attachment allow-list, compose + send email via the `send_email` binding), behind the
content flag `integrations.formDelivery.enabled` (default `false`: until it is `true` the route
answers `503 {"ok":false,"error":"delivery_disabled"}` before it parses anything, and it
stores nothing either way — the emailed notification is the only copy of a submission).
`POST /api/newsletter` (Turnstile-checked when the site has a Turnstile site key, like the forms; otherwise only rate-limited) is a separate route on the same script
(`src/worker/newsletter.ts`), calling Brevo's double opt-in API rather than sending an
owner-notification email. The Worker also has a `scheduled` handler (`src/worker/brevo-keepalive.ts` and `src/worker/brevo-idle-reminder.ts`, `runWeeklyCron`),
run weekly by `wrangler.jsonc`'s `triggers.crons`: Brevo deletes an API key unused for 90 days, so it makes
one read-only call with `BREVO_API_KEY` (`GET /v3/contacts/lists/{listId}`, only when the document has a Brevo
list and the Worker has the key), and when Brevo answers 401 or 403 it sends one Greek plain-text email through
`FORM_EMAIL` to the site's verified address; any other answer, a network error or the 10 s timeout is only
logged. The call uses `redirect: "manual"` (workerd rejects `"error"`), so a 3xx is only logged too. The Workers
free plan allows 5 cron triggers per account: a sixth site in one free account fails its `wrangler deploy` when the
schedules are set (the new version is already uploaded, the build shows failed), on every later deploy too; a
Doctor's account holds one site. The contact form calls the first
(`src/lib/submit.ts`'s `submitToWorker`), the newsletter form the second. The site's
form is the `contact-form` section — `DefinitionForm` over a `forms[]` entry, which shows only the notice and the contact lines
while the flag is off (grayed out in the editor preview). Real sends
on either route are still gated on provisioning (a destination address, Turnstile secret and
verified sending domain, then the flag above, for the first; a Brevo API key and list/template
config for the second — none set yet, §9, §10). There is no older Pages Functions convention alongside this anymore — a
`functions/api/` directory existed early in plan 23 but was deleted once both routes above
were ported and it had no caller left.

This repo is the **editor plus the doctor site engine**: the local multi-site editor and the
shared engine, with the fictional doctor example as its own `content/content.json`. Its one
vertical is `doctor`; clinic and pharmacy are planned (§8, "Adding a vertical"). This engine repo
is not Git-connected to any Worker. The first client site was the original proven
reference the deploy recipe was copied from; since 2026-10-04 it runs on this engine
(first at `ec6e8a6`), and the editor can attach it (§8, "Attaching an existing site").
