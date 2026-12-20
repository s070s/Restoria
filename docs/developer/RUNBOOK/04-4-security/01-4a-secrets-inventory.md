# 4a. Secrets inventory

The Worker secrets below are set per site against **that site's** Worker — by the editor (Brevo key… («Κλειδί Brevo…»)) or with
`npx wrangler secret put <NAME>` (a new version deploys by itself). None is ever in
`wrangler.jsonc`, a repo or a `.env*` file; the rest of the Worker's configuration — the
`send_email` destination — is plain and not secret. A site holds no secret that publishes: it has no editor.

- **`TURNSTILE_SECRET_KEY`** — `src/worker/turnstile.ts`. Brevo key… («Κλειδί Brevo…») writes it from the widget it
  creates or finds for the site's domain (the secret goes from Cloudflare's answer to the Worker only). To rotate it:
  Cloudflare dashboard → Turnstile → the widget `<domain> forms` → Rotate Secret Key, then delete the Worker secret
  (Worker → Settings → Variables and Secrets) and save the Brevo key again, which reads the new secret.
  If it is missing or wrong, every form submission answers `403 turnstile_failed`.
- **`BREVO_API_KEY`** — `src/worker/newsletter.ts`; rotation in §2c. If it is missing, the
  newsletter route answers `503 newsletter_unavailable` and sends nothing.
- **`.dev.vars`**, which `wrangler dev` reads its secrets from, is local only: git-ignored
  (`.dev.vars`, `.dev.vars.*` — the `.env*` rule does not match it) and never copied anywhere.

Publishing from the editor adds three more, none of them a Worker secret:
- **The control-plane Cloudflare key** — in `%USERPROFILE%\.restoria\secrets.json` (override:
  `RESTORIA_SECRETS_FILE`), outside every repo, written only by Publish settings… («Ρυθμίσεις δημοσίευσης…») with Save
  («Αποθήκευση»), which then shows the check date and the number of accounts and never the key again. It also holds the
  GitHub organization and the expected GitHub login, and two facts the check reads (not secret): whether the key covers
  «All accounts» and the email of its Cloudflare user. Never commit, paste or share it. On Windows the file is encrypted with DPAPI for the current Windows user
  (`publish/secrets-protection.ts`): another user or PC cannot read it, and a copy moved to
  a new PC needs the keys typed again. A plain file from before still reads and is encrypted at the next
  save (no plain backup is kept). On Linux/macOS (CI) it stays plain JSON with mode 0600. Rotating a key
  is unchanged (§2c): saving the new key rewrites the encrypted file. If Windows' password is reset by
  an administrator (not changed by the user), DPAPI can lose the file: type the keys again. The editor registers it, the `gh` token and every key Cloudflare returns for
  redaction, so none of them reaches a log, a plan, an error or `data/audit/`. Tests refuse the
  default path and always point `RESTORIA_SECRETS_FILE` at a temp file. Agents never open
  `%USERPROFILE%\.restoria\`. Rotation and changing PC: §2c, §2f.
- **The `gh` login's token** — held by the GitHub CLI; the editor asks for it per operation and
  keeps it in memory only. Git pushes use `gh auth git-credential` on the command line, never a
  global git setting.
- **Each new site's build key `restoria-build-<slug>`** — a user token made under the Doctor's own login (Workers
  Builds accepts only user tokens), limited to his account; the Owner pastes it into First publish… («Πρώτη δημοσίευση…»), the editor
  hands it straight to the build, and it is never on the PC, in `site.json` or a repo. Sites made before the Doctor's own key keep
  the Owner's `restoria-deploy-<slug>` (a user token of the control-plane key's user) until their handover.
