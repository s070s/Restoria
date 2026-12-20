# 4. Environment variables

Local dev needs **zero configuration** — content comes from the committed
`content/content.json`, and `NEXT_PUBLIC_SERVER_URL` (the canonical URL) defaults to
`http://localhost:3000` when unset. The other variables are set for you or are optional:
`RESTORIA_FALLBACK_SERVER_URL` and `RESTORIA_PUBLIC_ORIGIN` are set by the editor on a published
site's Workers Builds trigger, `RESTORIA_EDITOR` by `npm run editor`, and the `RESTORIA_*_DIR` /
`RESTORIA_SECRETS_FILE` ones only move the local editor's folders and files. Full table:
[`../README.md`](../../../README.md#environment-variables).

If you need to test against a different canonical URL locally (rare), create `.env.local`:

```
NEXT_PUBLIC_SERVER_URL=http://localhost:3000
```

**Never commit any `.env*` file** — `.gitignore` covers this, with one deliberate exception: `.env.example` is the committed template (`!.env.example`). The variables are listed in the README.

`BREVO_API_KEY` is a **separate concern**: it's a Cloudflare Worker secret, not a Next.js env
var (so is `TURNSTILE_SECRET_KEY`; where each lives is
[`RUNBOOK.md`](../RUNBOOK/README.md) §4a). It has no effect on `npm run dev` or `npm run build` at
all — see [`../README.md`](../../../README.md#environment-variables) for where it actually lives. If
you ever put it in a local `.dev.vars` (the file `wrangler dev` reads its secrets from), note
that `.dev.vars` is **not** covered by the `.env*` ignore rule — it has its own `.gitignore`
entry, alongside `.wrangler/` (wrangler's local state, created by the §9 manual-fallback
deploy).
