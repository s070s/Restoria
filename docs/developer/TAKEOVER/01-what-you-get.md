# What you get

A site is one Git repository, `<org>/<slug>` (private). It is a static Next.js site: `content/content.json` is the
content, `src/` the engine, `public/` the images. There is no database. The site runs as a Cloudflare Worker with static
assets, in **the Doctor's own** Cloudflare account. His domain and his Cloudflare account were always his. The site
ships no editor of its own: until now the Doctor asked the Owner for changes. The repository also holds the Owner's
`LICENSE`: the Doctor may use the site and keeps his content, the code stays the Owner's product. The client agreement
(term 7) says what passes to the Doctor or his developer if the Owner stops.

| Thing | Where it is | After a takeover |
|---|---|---|
| Source code and history | the repository (`main` = what is online, `restoria-draft` = the Owner's editor backup) | Moved to your GitHub account or organization (a transfer, never a copy, so the history stays) |
| The live site and domain | the Doctor's Cloudflare account | Unchanged; the Doctor invites you as Administrator ([Take over the site](02-take-over-the-site.md), before step 1) |
| Build trigger (push to `main` → build → deploy) | the Worker's Settings → Builds, in the Doctor's account | Reconnected to the moved repository, with a key of your own |
| Changes to the site | `content/content.json` in the repository | You edit and push (Day one, step 4); there is no web editor and no login to hand over |
| Newsletter (Brevo) | the Doctor's Brevo account and the Worker's Brevo key; its bot check is the Turnstile widget `<domain> forms` in the Doctor's Cloudflare account (secret `TURNSTILE_SECRET_KEY`, site key in `content.json`) | Unchanged; to change its key or the Turnstile secret without the editor, see [What stops working](04-what-stops-working-when-the-owner-leaves.md) |
