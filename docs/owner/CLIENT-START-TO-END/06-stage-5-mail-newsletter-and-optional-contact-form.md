# Stage 5. Mail, newsletter and (optional) contact form

The same day the domain goes live. Skip what the Doctor did not ask for.

## 5A. If the newsletter is on

The newsletter is optional. **Off:** the section is hidden and there is no Brevo account, key or step. **On:**

| Done | # | Step | Who | Where to click | Done looks like |
|---|---|---|---|---|---|
| ☐ | 5.1 | **Email Routing:** forward `info@<domain>` to his Gmail or Outlook inbox (no mailbox to run) | Owner, in his account | Compute → Email Service → Email Routing → onboard the domain → create the address `info` → destination = his verified address (unverified: confirm on first real setup); [HHS: mail](../HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/07-mail-for-a-newsletter-client.md) | A mail to `info@<domain>` reaches his inbox |
| ☐ | 5.2 | **Email Sending:** onboard the domain. The warning mail "the newsletter stopped" (sent from `no-reply@<Τομέας>`) only works after this | Owner, in his account | Compute → Email Service → Email Sending → Onboard Domain → Done. The page appears only once the domain is in the account | The domain shows as onboarded (5–15 minutes, up to 24 hours) |
| ☐ | 5.3 | **Brevo: authenticate the domain,** then add the sender `info@<domain>`. Reason: Gmail, Yahoo and Outlook's bulk-sender rules; Brevo shows «Freemail domain is not recommended» for a Gmail or Outlook sender | Owner, in his Brevo | Brevo → Senders, Domains & Dedicated IPs → Domains → Add a domain → put the DNS records into Cloudflare (DNS → Records) → Authenticate; then Senders → Add sender | The domain shows authenticated; the sender is verified (its code arrives at `info@<domain>`, which forwards to him) |
| ☐ | 5.4 | Check Brevo has approved the account (row 2.8). A new account cannot send before it is approved | Owner | the Brevo dashboard | No «pending approval» notice |
| ☐ | 5.5 | List, confirmation template (tag `optin`, sender `info@<domain>`), numbers into the editor | Owner, in his Brevo | [HHS Brevo recipe](../HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/06-set-up-the-doctors-newsletter-brevo.md) steps 2 to 4 | The amber newsletter line is gone |
| ☐ | 5.6 | Make his Brevo API key; paste it in **Brevo key…** («Κλειδί Brevo…») **after** «Τομέας» = the domain (the Turnstile check takes its hostname from «Τομέας» at that moment); then Publish («Δημοσίευση») once | Owner | recipe steps 5 and 6 | A line inside the dialog confirms; the plan lists only the Brevo and Turnstile settings |
| ☐ | 5.7 | **Check the secrets are there:** Workers & Pages → the site's Worker → Settings → Variables and Secrets must list `TURNSTILE_SECRET_KEY` and `BREVO_API_KEY` (names only; the values stay hidden). Without `TURNSTILE_SECRET_KEY` the contact form takes no message (its page says the form will be enabled soon) and the newsletter shows «unavailable»; secrets do not move when a site moves to another Cloudflare account | Owner, in his account | Cloudflare dashboard → Workers & Pages → the Worker → Settings | Both names are listed |
| ☐ | 5.8 | Test sign-up with **your own** address on the live site. Then open Cloudflare dashboard → Application security → Turnstile: the widget must **not** show «Siteverify isn't being called for <host> forms» | Owner | the footer of the live site; Application security → Turnstile | The confirmation mail arrives; your address is in his Brevo list; no Siteverify warning |

Publishing is **not** blocked while the newsletter has no list or template: the editor shows a yellow warning and the
form does not work until they exist.

## 5B. If the client wants a contact form (optional)

Off by default. While it is off the form answers 503; that is the intended state for a client without one. Do the steps
in this order, because each needs the one before ([HHS: contact form](../HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/08-if-the-client-wants-a-contact-form-optional.md)):

| Done | # | Step | Who | Done looks like |
|---|---|---|---|---|
| ☐ | 5.9 | His destination address verified (row 2.9, at the sign-up visit) | Doctor | «Verified» in Email Routing |
| ☐ | 5.10 | The domain is connected (stage 4) and **Email Sending → Onboard Domain** is done (row 5.2) | Owner | The domain shows as onboarded |
| ☐ | 5.11 | «Παραλήπτης φόρμας» holds the verified address (or «Email επικοινωνίας» is used), then «Δημοσίευση» writes it into `wrangler.jsonc` `send_email` | Owner | The build is live |
| ☐ | 5.12 | «Τομέας» = the domain; the Turnstile widget exists for that hostname (make it with Brevo key… («Κλειδί Brevo…») → Turnstile check only («Μόνο έλεγχος Turnstile»)) | Owner | Cloudflare dashboard → Application security → Turnstile («Turnstile widgets» list; buttons «Add widget manually», «Set up with Spin») shows a widget whose hostnames include the domain |
| ☐ | 5.13 | Switch «Αποστολή φορμών» on (Site settings → Forms («Φόρμες»)), Publish («Δημοσίευση») | Owner | the form answers instead of 503 |
| ☐ | 5.14 | Test with **your own** address | Owner | your mail reaches his inbox |

A contact form for a client **without** a newsletter makes its Turnstile widget with **«Μόνο έλεγχος Turnstile»** in
«Κλειδί Brevo…» (no Brevo key needed; «Τομέας» must be set first).

## 5C. Turnstile: required for every new client with a newsletter or a contact form

Owner decision 2026-11-17. The bot check only works when the widget lists **both** addresses of the site and the client's
Worker holds the secret. Do this **before the handover** (stage 8); the editor cannot read either one, so you confirm it:

| Done | # | Step | Who | Where to click | Done looks like |
|---|---|---|---|---|---|
| ☐ | 5.15 | The widget's **hostnames** are the site's workers.dev address **and** its own domain (without `www.`; one entry covers both) | Owner, in his account | Cloudflare dashboard → Application security → Turnstile → the site's widget (made by «Κλειδί Brevo…» or its «Μόνο έλεγχος Turnstile»; otherwise «Add widget manually») → Settings → Hostname Management → add the missing host → Save | The list shows `<worker>.<subdomain>.workers.dev` and `<domain>`; the widget no longer shows error 110200 |
| ☐ | 5.16 | `TURNSTILE_SECRET_KEY` is on **his** Worker | Owner, in his account | Workers & Pages → the site's Worker → Settings → Variables and Secrets. If missing: Add → Type: Secret → Variable name `TURNSTILE_SECRET_KEY` → Value = the widget's secret key (Turnstile → the widget → Settings → Secret key) → Deploy | The name is listed (the value stays hidden) |
| ☐ | 5.17 | **Confirm it in the editor** | Owner | the site row's «⋯» → Handover guide… («Οδηγός παράδοσης…») → «Μετά τον τομέα» → «Έλεγχος κατά των spam (Turnstile)» → «Επιβεβαίωση Turnstile» | The step shows «έγινε» and the publish check stops warning |

The editor never reads Cloudflare or a secret for this: the tick is stored in the site's `deploy` block with the addresses
it covered. A site with a newsletter or a placed contact form shows a yellow warning («δεν έχει επιβεβαιωθεί ότι το Turnstile είναι έτοιμο»,
in «Τι λείπει πριν τη δημοσίευση» and in the publish plan, check `turnstile_not_confirmed`) until the tick exists, and again when the site gains an
address later (a domain): repeat 5.15 and 5.17. The warning never blocks publishing. The step is part of row 8.1: the guide is
not complete while it is open.
