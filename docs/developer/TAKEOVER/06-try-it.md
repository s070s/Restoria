# Try it

On a copy, with no real account:

1. Clone any Restoria site repository (or a copy of the engine) into an empty temporary folder, install Node 24, run
   `npm ci`, `npm run optimize-media`, then `npm run dev` — *Correct looks like:* the site opens at http://127.0.0.1:3000
   with its pictures.
2. Run `npm run check -- --skip-build`, then `npm run check` — *Correct looks like:* every step prints `ok`; the first
   run exits with code 2 (it skipped the build, so it is not a pass), the second exits 0 and `out/` holds
   `build-info.json`.
3. Read steps 2–9 of [Take over the site](02-take-over-the-site.md) with a test Cloudflare account and a throwaway GitHub organization and say, for each step, who
   does it and what you would look at to know it worked — *Correct looks like:* you can name the screen for every
   "You should now see".
