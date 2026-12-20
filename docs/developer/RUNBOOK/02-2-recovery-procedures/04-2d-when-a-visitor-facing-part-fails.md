# 2d. When a visitor-facing part fails

**Symptom:** the newsletter or the contact form fails, or Cloudflare itself has trouble.

There is no database and no server-rendered path: the **entire site is static**. If Cloudflare itself has an incident,
the site is down; there is no partial mode and no failover at this scale. Nothing already published is affected by the
failures below.

| What the visitor sees | Cause | What to do |
|---|---|---|
| The newsletter form asks to try again (`502 newsletter_failed`) | Brevo is down or refused | Wait. The form keeps the typed address. `wrangler tail` shows Brevo's answer |
| The newsletter says it is not available (`503 newsletter_unavailable`) | The Brevo key, list, template or domain is missing | §1a item 8 |
| The contact form fails (`502 send_failed`) | The mail send failed; the message exists nowhere else, because there is no database | Ask the visitor to send again. `wrangler tail` shows the cause |
| The contact form answers `503 delivery_disabled` while delivery is on | `TURNSTILE_SECRET_KEY` is missing | §1a item 8, then §4a |
| The contact form answers `403 turnstile_failed` | `TURNSTILE_SECRET_KEY` is wrong | §1a item 8, then §4a |
| A video does not play | A Worker error on the video route (an exceeded CPU or memory limit) fails that video only | Other pages are unaffected; see §3 «Self-hosted video» |
| Publish («Δημοσίευση») is refused after a GitHub outage | Publishing waits for GitHub | The local copy stays on the PC; try again later (§2g) |

A closed editor tab in the middle of a build loses nothing: the build runs on Cloudflare, and the card's Publish status… («Κατάσταση
δημοσίευσης…») shows when it is live.

A Google Fonts outage does not touch a site that stores its fonts (`content/fonts/`, written by the editor at First publish… («Πρώτη
δημοσίευση…»), Publish («Δημοσίευση») and Upgrade engine… («Αναβάθμιση μηχανής…»)). A site whose build still asks Google (published before, or a font
changed in the editor; the build log says `generate-fonts: WARNING … is not stored in content/fonts/`) fails to build
during such an outage, and the live site stays on its previous build. Publish it from the editor once Google answers,
which stores its fonts for every later build.
