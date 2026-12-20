# What stops working when the Owner leaves

- **The Owner's editing and publishing.** After a takeover, edit `content/content.json` in Git yourself, or agree a
  support arrangement with the Owner (the client agreement says how).
- **The Owner's build key** `restoria-deploy-<slug>` (only on a site made before the Doctor's own key; a newer site
  already builds with `restoria-build-<slug>` of the Doctor's login, which stays). Replace it (step 3) before the Owner
  deletes it, or builds fail.
- **The Owner's access to the repository and the Cloudflare account.** His seat (and his colleagues') stays until you
  remove it, so he could still change the site. Remove them when you take over (step 7).
- **The Brevo key and the Turnstile secret.** The Owner changed them in the editor ([`RUNBOOK.md`](../RUNBOOK/02-2-recovery-procedures/03-2c-rotate-credentials.md) §2c card A; [§4a](../RUNBOOK/04-4-security/01-4a-secrets-inventory.md)). Without it, you set the Worker's secrets yourself, with your seat. In the Doctor's Cloudflare account: **Workers & Pages** → the site's Worker → **Settings** → **Variables and Secrets** → `BREVO_API_KEY` → paste the new key, made in the Doctor's Brevo account → save. Or, in your clone, run `npx wrangler secret put BREVO_API_KEY`. For the Turnstile secret: **Turnstile** → the widget `<domain> forms` → **Rotate Secret Key** → put the new secret into `TURNSTILE_SECRET_KEY` the same way. A new secret needs no build: a new version of the Worker deploys by itself. Delete the old Brevo key in Brevo. Wrong or missing, the newsletter answers `503 newsletter_unavailable` and the forms answer `403 turnstile_failed`.
- **The site itself keeps running.** Visitors see no change; only new builds are affected.
