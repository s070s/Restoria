# 3. Local setup from a clone

```bash
git clone https://github.com/restoria95/Restoria.git
cd Restoria
npm ci            # exact install from package-lock.json (needs Node 24)
```

`npm ci` also runs a `postinstall` step that creates two gitignored files when they are missing
(`src/generated/media-dimensions.json` as `{}` and `src/generated/fonts.ts`), so `npx tsc --noEmit` and `npm test`
work on a fresh clone. The build rewrites them (`optimize-media`, `scripts/generate-fonts.mjs`). `pretest` does the
same, so a tree that was never built or served can run its tests.

No `.env` file is required to start — see §4.

**Moving to a new PC.** A clone brings the engine, not the sites or the Cloudflare keys: those live only on the old PC.
The steps, in order: [`RUNBOOK.md`](../RUNBOOK/02-2-recovery-procedures/06-2f-changing-pc-or-a-lost-pc.md) §2f.
