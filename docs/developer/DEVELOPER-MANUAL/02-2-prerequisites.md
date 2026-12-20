# 2. Prerequisites

- **Node.js and npm** as `package.json`'s `engines` field says (Node 24, which brings npm 11). The exact major matters
  to `npm ci`; see `DEVELOPER-GUIDE.md` §2.
- **git** and **`gh`** (the GitHub CLI, signed in): the editor publishes through `gh`.
- `wrangler` (Cloudflare's command-line tool) comes with `npm ci`. It is used by hand only for the emergency deploy
  (`RUNBOOK.md` §2a).
- Browser tests use the Chrome or Edge that is already installed. Only `restoria-ingest` needs Playwright's own
  Chromium (`npx playwright install chromium`).

Accounts and who owns what: `ACCESS-MODEL.md` §0, §4 and §6. Setting up a throwaway GitHub organization and a test
Cloudflare account: the Owner's accounts manual (`docs/owner/OWNER-ACCOUNTS/`, «Make a throwaway test organization» and
«A test Cloudflare account»).
