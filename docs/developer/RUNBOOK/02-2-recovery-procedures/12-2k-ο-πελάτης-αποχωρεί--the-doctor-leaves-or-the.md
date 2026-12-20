# 2k. Ο πελάτης αποχωρεί — the Doctor leaves, or the Owner stops

**Symptom:** the Doctor wants to take everything, or the Owner can no longer run the service.

The site itself keeps serving in every case: it is a static site in the Doctor's own Cloudflare account, on his domain.
What stops is **editing, publishing and new builds**, because three things belong to the Owner:

| What | Why it stops | What replaces it |
|---|---|---|
| Editing and Publish («Δημοσίευση») | The site has no editor of its own: changes are made in the Owner's local editor and pushed with their `gh` login | The new developer edits `content/content.json` in git, or the Owner keeps doing it under a support arrangement |
| Every new build | The Worker's build reads the repository in the Owner's GitHub organization (a site made before the Doctor's own key also uses the Owner's key `restoria-deploy-<slug>`) | The repository moved to the new owner and a build key of the Doctor's own |
| Engine updates | Upgrade engine… («Αναβάθμιση μηχανής…») runs from the Owner's editor | The new developer merges engine versions by hand, or none |

**When the Doctor leaves (or asks to take everything):**
1. Follow [`TAKEOVER.md`](../../TAKEOVER/README.md) «Take over the site», step by step: move the repository (Transfer), make a new
   build key, reconnect the Worker's build and prove it, then delete the old key and remove the Owner's seat and the
   colleagues' seats last.
2. Give the new developer the same page.

The legal basis is term 7 of the client agreement (still a draft for the lawyer, with placeholder numbers): if the
Owner stops, or does not answer a written request for 30 days, the code is handed over and the repository moved within
15 days.

**When the Owner stops, or does not answer for 30 days.** The same steps, done by the Doctor's chosen developer, with
the Doctor as the account owner in Cloudflare (he is already its Super Administrator). The developer needs from the
Owner: the repository (term 7), the Brevo details, and a written list of what is set up (the editor's Handover guide… («Οδηγός
παράδοσης») for the site, and the Owner's accounts inventory). If the Owner cannot be reached, the repository transfer
needs the owner of the Owner's GitHub organization; keep a second owner (a lawyer or a trusted person) on the
organization for this reason (since 2026-11-19 the business user `restoria95` is its only owner; a second owner is optional and not set yet, decision D2 in OWNER-ACCOUNTS).

> **What not to do:** do not delete the Worker or its build trigger "to clean up". That takes the site down or stops
> its builds.
