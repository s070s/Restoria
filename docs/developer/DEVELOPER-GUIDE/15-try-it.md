# Try it

Do these on your own clone. They need no real accounts and touch no real site.

1. **Run the check in its quick form.** In a window where `TEMP` and `TMP` are set ("First hour", step 4), run
   `npm run check -- --skip-build`. — *Correct looks like:* every line starts with `ok`, the run prints
   `SKIPPED (--skip-build)` and the exit code is `2`, not `0`.
2. **Edit a test site by hand.** Start `npm run editor`, make a site with New site… («Νέος ιστότοπος…») → Site without a client… («Ιστότοπος χωρίς πελάτη…») → Office example (complete, with sample texts), and
   in `data/sites/<slug>/content/content.json` change `contact.phone` to another valid number (for
   example `+302109876543`). Reload the editor page. — *Correct looks like:* the editor shows the new number, and
   `git status` in the `Restoria` folder shows nothing changed (`data/` is not tracked).
3. **See a refusal.** In the same site, type letters into the phone field of the contact settings and save.
   — *Correct looks like:* the editor refuses and names the phone field, and `content.json` still holds the old number
   (the rule is "Format-checked contact values" in `CONTENT-SCHEMA.md`).
