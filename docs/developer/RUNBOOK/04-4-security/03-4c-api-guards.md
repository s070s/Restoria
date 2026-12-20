# 4c. API guards

A client site's Worker has two API routes, both public, and nothing else under `/api/*` (the site has no editor API).
Each route checks in a fixed order — the throttle, then the request's shape, then its size and body — and the two
public routes are throttled before anything else.

| Route | Who may call | Refusals, in the order they are checked |
|---|---|---|
| `POST /api/forms/:formId` | anyone | `429 rate_limited` → `503 delivery_disabled` (`integrations.formDelivery.enabled` is off) → `503 delivery_disabled` (no `TURNSTILE_SECRET_KEY`) → `403 forbidden_origin` (another site's page or `Origin`) → `415 unsupported_content_type` (not multipart or urlencoded) → `413 upload_too_large` (body over 11 MiB) → `400 parse_failed` → `403 turnstile_failed` → `404 form_not_found` → `400 validation_failed` → `400 undeclared_file` (a file under a key that is not one of the form's own file fields) → `413 upload_too_large` (over 10 MiB or 5 files) → `415 unsupported_file` → `502 send_failed` |
| `POST /api/newsletter` | anyone | `429 rate_limited` → `403 forbidden_origin` (another site's page or `Origin`) → `400 {"ok":false}` (not JSON) → `503 newsletter_unavailable` (no Brevo list, template, domain or `BREVO_API_KEY`; the body is not read) → `400 {"ok":false}` (a body over 4 KiB, or not JSON) → `403 turnstile_failed` (only on a site with `integrations.turnstile.siteKey` and the `TURNSTILE_SECRET_KEY` secret: no or a refused `turnstileToken`, checked before the address; a site without Turnstile skips this step and relies on the rate limit) → `400 {"ok":false}` (not an email) → `502 newsletter_failed` (Brevo refused or did not answer; «already subscribed» is a `200`) |

`502` is an upstream failing — Brevo or the mail send on a form (§2d). A wrong method is
`405 {"error":"method_not_allowed"}` with an `Allow` header on every route, the two public ones included (a
`GET /api/newsletter` too); anything else under `/api/*` is `404 {"error":"not_found"}` — both JSON, nosniff and
no-store (`src/worker/response.ts`). A route that throws answers `500 {"ok":false}` (no `error` code), never
Cloudflare's HTML error page.

**The local editor (`npm run editor`) is not on this list.** Its routes
(`/restoria/api/sites` with the publishing operations under `/restoria/api/sites/<slug>/`,
`/restoria/api/trash`, `/restoria/api/publish-settings[/accounts]`, `/restoria/api/publish-overview`,
`/restoria/api/backup/restore`, `/restoria/sites/<slug>/api/{draft,history,media}`)
exist only on a developer's machine: the editor's server binds `127.0.0.1`, every handler refuses a
non-loopback `Host` (`403 forbidden`) and every write without `Origin` = `http://<Host>`
(`403 forbidden_origin`), every editor page refuses to be shown inside another site's frame
(`X-Frame-Options: DENY`; the preview `/admin/preview` only inside the editor itself, and it too answers loopback
requests only), and `npm run build` strips the whole control plane from a client's export. **Never serve a dev server on
`0.0.0.0`**, nor the editor's own server (no `-H 0.0.0.0`, no LAN or phone testing against
it): the control plane trusts loopback.

**Starting the local editor.** `npm run editor` serves a production build of the editor
from `.next-editor/`. The first start, and the first after the engine's code changed (a `git pull`,
a merged branch), builds it first: about a minute on a fast PC, a few minutes on a slow laptop, then
«Ready»; later starts take a few seconds. If a start stops with a build error, run
`npm run editor:dev` to keep editing (the development server, slower but needs no build) and report
the error; deleting the `.next-editor/` folder forces a clean rebuild on the next start. If it says
`src/app/(control-plane) is missing`, a client build was interrupted: run `npm run build` once (it moves
`.control-plane-stash` back first) or move that folder back to `src/app/(control-plane)` by hand, and start again.

- **Cross-origin and non-JSON mutations (403, 415).** `POST /api/newsletter` refuses a request whose
  `Sec-Fetch-Site` is anything but `same-origin` or `none` (so `cross-site` and `same-site` both) or whose `Origin` —
  the literal `null` included — is not the Worker's own: `403 {"ok":false,"error":"forbidden_origin"}`; a body not
  declared `application/json` (`; charset=utf-8` is fine, `application/json-patch+json` is not) is its usual
  `400 {"ok":false}`. A header is judged only when it is sent, so a caller that sends neither (`curl`, a script)
  passes this check. Why: a cross-site `text/plain` form whose body happens to be valid JSON needs no CORS
  preflight (this Worker never answers one), so without the guards another site's page could sign addresses up
  from the visitor's browser (`src/worker/request-guards.ts`). The site's own signup form calls the API from its own
  origin as `application/json`. If it ever shows `forbidden_origin`, the browser's `Origin` differs from the URL the
  Worker receives (a second hostname, or a proxy in front of the same Worker): use the canonical hostname.
- **Body caps (413).** The two public routes cap what they read, so a stranger cannot make the Worker buffer and
  parse an arbitrary body: `POST /api/newsletter` reads at most 4 KiB (a signup is
  `{"email":…}`, a few hundred bytes — `readJsonBodyCapped`, `src/worker/request-guards.ts`) and answers its usual
  `400 {"ok":false}` for more, and `POST /api/forms/:formId` at most 11 MiB (`readBytesCapped`,
  `MAX_FORM_BODY_BYTES` in `src/worker/forms.ts`), a `413 upload_too_large` before anything is
  parsed. A `Content-Length` over the cap is refused unread; otherwise the bytes are counted as they arrive and the
  stream is dropped at the cap (a chunked upload has no `Content-Length`, and a stated one can be false).
- **Uploads into a site (the local editor).** A photo written into a site's folder is checked first
  (`src/worker/staged-media.ts`, used by the editor's media route): a path under `content/media/` (at most three
  directories, names of letters, digits, `.` `_` `-`, no `..`, 220 characters at most, and no
  name Windows cannot hold — `con`, `prn`, `aux`, `nul`, `com1`–`com9`, `lpt1`–`lpt9` with any extension,
  or a name ending in a dot: Git for Windows would refuse to check out the site, ) ending
  in `png`, `jpg`, `jpeg`, `webp` or `gif` and naming the same image type the data URL
  declares; 25 MiB decoded at most; SVG is refused (it can carry a script). The bytes are
  checked too: a file must start with its type's magic number (PNG `89 50 4E 47 0D 0A 1A 0A`,
  JPEG `FF D8 FF`, GIF `GIF87a` or `GIF89a`, WebP `RIFF`, four size bytes, `WEBP`), so an empty
  file, an HTML page under an image name and a PNG saved as `photo.jpg` are all refused. That
  proves the file *starts* like that image, not that all of it decodes. Why: the build mirrors
  `content/media/` verbatim and the site serves each file with a content type chosen from its
  extension, so an `.html` file sent with an image data URL would go live as a page on the
  client's own origin, an unchecked path could overwrite `.github/workflows/*`, and a committed
  `.png`/`.jpg` that is not an image makes `scripts/optimize-media.mjs` fail the build at every
  build after it. A refused file is named in the editor; remove it or re-save it as the format its name says
  (PNG/JPEG/WebP/GIF).
- **The two public POST routes are throttled per IP (429).** `POST /api/forms/:formId` and
  `POST /api/newsletter` — the only routes anyone can call without logging in — answer
  `429 {"ok":false,"error":"rate_limited"}` with `Retry-After: 60` once one client has made
  more than 20 requests to that route within a minute (`src/worker/rate-limit.ts`; the
  `PUBLIC_RATE_LIMIT` binding under `ratelimits` in `wrangler.jsonc`, `limit` 20, `period` 60).
  A client is an IPv4 address or, for IPv6, the whole `/64` prefix (the first four groups): a
  network hands each customer a `/64`, so counting full addresses would give one visitor a fresh
  allowance per address. An IPv4-mapped address (`::ffff:203.0.113.7`) counts as the IPv4
  client it is. Each route counts separately, and the check runs first — before the body is
  read, Turnstile's outbound call or any Brevo call. The
  newsletter has Turnstile only when the site has a Turnstile key, so without this anyone could make Brevo send
  double-opt-in mails to arbitrary addresses from the client's domain and burn the free Brevo quota. The forms show
  their usual generic error toast on a 429. **Changing the limit is a `limit` edit in
  `wrangler.jsonc` plus a deploy** (`period` can only be 10 or 60) — do it if a real visitor
  reports being blocked (a shared office or hotel address, or one IPv6 `/64` shared by several
  visitors, is the realistic cause). Cloudflare's counters are per location and eventually
  consistent, so this stops one noisy client, not a distributed one. A `wrangler.jsonc` without
  the `ratelimits` block runs unthrottled without any error, so keep the block when copying the
  file; a limiter fault is logged (`wrangler tail`) and the request allowed, so the contact form
  never goes down with it.
- **Form delivery is a switch, and it ships off.** `POST /api/forms/:formId` answers `503
  {"ok":false,"error":"delivery_disabled"}` — before it parses the body, calls Turnstile or
  looks the form up, so a visitor posting straight to the route learns nothing — for as long as
  `integrations.formDelivery.enabled` in `content.json` is not `true` (default `false`, so a
  site that has no verified sending domain or Turnstile secret yet cannot start mailing by
  accident, and a page's contact-form section shows itself inert instead). The route stores
  nothing — no KV, no database — so the emailed notification is the only copy of a
  submission: if `send_email` fails the visitor gets `502 send_failed` and the message exists
  nowhere else. To see what the route is answering, `curl -i -X POST
  https://<site>/api/forms/contact`: a `503` with that body means the flag is off.
- **Form submissions are size- and type-capped.** Length caps (`400 validation_failed`, naming
  the field): message 5000 characters, text 500, email 254, phone 40, dropdown 100, date 10,
  checkbox 5, a file field's name 255, and 500 for an unlisted type (`MAX_CHARS`,
  `src/worker/forms.ts`). Attachments: only under the id of one of the form's own `type: "file"`
  fields (`400 undeclared_file` otherwise, a form of text fields takes no file at all); at most 5 files and 10 MiB in total (`413
  upload_too_large`, counted once the body is parsed, so they bound what is mailed — the count
  is there because an empty file adds nothing to the byte total), and only `pdf`, `png`,
  `jpg`/`jpeg`, `webp`, `gif` or `docx` whose declared type, when the browser declares one, is
  the one the extension stands for (`415 unsupported_file` otherwise: `x.pdf` sent as
  `text/html`, `x.pdf.exe`, a name with no extension). A file the browser knows no type for
  travels as `application/octet-stream`, which is not the extension's type, so it is refused too
  (the form's own check says so before sending, naming the formats: «Επιλέξτε έγγραφο PDF ή Word (.docx) ή φωτογραφία (JPG, PNG, WebP, GIF).»). Without the
  type list the contact form was a way to push `.exe`/`.html`/`.js` files into the owner's
  inbox from the client's own domain. Name and type are whatever the visitor's browser claimed
  and the bytes are not inspected, so treat an attachment like any email attachment. The name
  is also sanitized on the way out (last path segment only; ASCII letters, digits, `.` `_` `-`
  and space; 120 characters at most), so a Greek file name arrives as underscores with its
  extension intact — a form's `file` field still shows the original in the message body. To
  allow another type, add it to `ALLOWED_ATTACHMENTS` (extension → MIME type) in
  `src/lib/form-attachments.ts` (the form's file input and its check read it too) and deploy.
  A plain text value under a file field's id is not a file: the Worker answers `400 validation_failed`
  naming the field (`validateSubmission` takes the keys `parseSubmission` read as file parts, no default), so a required file
  field cannot be satisfied without a file part. The
  notification email is written in Greek (subject «Νέο μήνυμα — <form>», a checkbox as «Ναι»/«Όχι»). Underneath all of that the Worker reads at most 11 MiB of
  the request (the 10 MiB plus a MiB for the text fields and the multipart framing), and
  refuses more with the same `413 upload_too_large` before parsing anything (the body-caps
  bullet above).
- **Newsletter Turnstile.** `POST /api/newsletter` checks the Turnstile token the way the forms do
  (a missing or refused token is `403 turnstile_failed` and Brevo is never called), but only for a site that has
  `integrations.turnstile.siteKey` and the Worker secret `TURNSTILE_SECRET_KEY`. A site without them is protected
  by the per-IP throttle and Brevo's own double opt-in alone, so anyone can still make Brevo send a confirmation
  mail to an address of their choosing, only slowly. Brevo key… («Κλειδί Brevo…») sets both before it
  writes the Brevo key, and the publish check `newsletter_without_turnstile` warns about a newsletter form with
  Brevo set and no site key. A Brevo key set by hand (`wrangler secret put`) skips that: set the Turnstile key and
  secret by hand too, or save the key once through the dialog.
- **Known gap: the forms pipeline attaches any uploaded file, whatever field it arrives
  under.** `parseSubmission` keeps every file in one flat list, and neither the type
  allow-list, the size cap nor the email composer asks which field a file came in under — so
  the `contact` form, which declares no `file` field at all, still mails an allow-listed
  attachment to the owner if one is posted straight at the endpoint. The allow-list and the cap
  bound what can arrive; "a form with no file field takes no uploads" is not a guarantee.
  Closing it means giving `ParsedSubmission` a per-field file list instead of a flat one.
- **Content URLs are http(s) only and embeds are allow-listed ** The `Url` schema
  (`presence.*`, `contact.socials.*`) rejects anything that is not a full `http(s)` URL, so a
  `javascript:`, `data:`, `mailto:` or bare-host value cannot be saved from the editor, and an older
  saved version that holds one is refused when it is loaded. Links
  the editor can type into an `<a href>` (header CTA, hero CTAs, story CTA, announcement link,
  freeform links) go through `safeHref` in `src/lib/safe-urls.ts` and are dropped unless they
  are a site path, an anchor or an absolute http(s), mailto or tel URL; iframes (freeform video,
  map-embed) go through `safeEmbedSrc` and only draw for the YouTube/Vimeo hosts and Google Maps
  embed URLs listed there — anything else draws nothing. To allow another host, add it to
  `safe-urls.ts` with a test and deploy. The site-wide CSP deliberately carries no `frame-src`
  list (`src/worker/headers.test.ts` pins that), so this code list is the only embed gate.
