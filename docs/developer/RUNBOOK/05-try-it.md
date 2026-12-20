# Try it

On a local test site, with no real accounts and no real client. Never aim these at a client's live site.

1. **Roll back content with no terminal (§2b).** Start `npm run editor` with `RESTORIA_SITES_DIR` pointing at an empty
   temporary folder, make a site from the doctor example, change the office name (Office name, «Όνομα ιατρείου») and save, then open Version history… («Ιστορικό
   εκδόσεων…») and restore the first version. Do not press Publish («Δημοσίευση»). — *Correct looks like:* the old name returns in
   the preview, and a new save appears in the history.
2. **Run the smoke checks on a local build (§4f).** Run `npm run build`, then `npx wrangler dev`, and run the three
   commands of §4f against `http://127.0.0.1:8787`. — *Correct looks like:* `/admin` and `/api/draft` both print `404`,
   and the newsletter requests print `503` or `403`. A `429` may not appear locally, and that is fine.
3. **Find the right section from a symptom.** Without scrolling, use the "Find your symptom" table at the top to
   find the section for Publish failed («Αποτυχία δημοσίευσης») and for a lost PC. — *Correct looks like:* you land on §2l and §2f within
   a few seconds each.
