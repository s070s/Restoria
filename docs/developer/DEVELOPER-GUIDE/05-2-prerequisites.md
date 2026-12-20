# 2. Prerequisites

Install:

- **Node.js 24** (ships npm 11 — the version the lockfile is built against; Node 22/npm 10
  resolves the tree differently and `npm ci` will reject the lockfile: a `@swc/helpers` peer conflict between `next` and
  `next-intl` comes out differently on npm 10; this is the one place that explains it). Check with `node -v`.
  `@types/node` is pinned to `^24` to match, and Dependabot is configured to never raise it
  past that on its own — the types track the runtime's major, so a higher pin would let code
  type-check against APIs Node 24 doesn't ship. If you bump `.nvmrc`, bump the types pin and
  the `dependabot.yml` ignore comment in the same change.
- **Git** and **Windows 11** (the supported system).
- A code editor (VS Code is fine).
- **GitHub CLI (`gh`)**: needed to clone the private repository ("First hour", step 2) and for publishing from the
  editor (§9). Install it (version 2.40 or newer) from cli.github.com, run `gh auth login` (as the account the Owner
  invited; for publishing, also once as the business account named in «Ρυθμίσεις δημοσίευσης…», written there exactly
  as GitHub shows it, same capitals — `gh`'s default account does not matter, the editor asks `gh` for that account's
  key, so no `gh auth switch`), then
  `gh auth refresh -h github.com -s workflow`. Start `npm run editor` from a new window afterwards
  — a running editor keeps the old `PATH`.

Accounts you'll eventually need (not for local dev — only when deploying or provisioning a
client site): **GitHub**, **Cloudflare**, **Brevo** (if the forms need to actually send
email). The Owner's delivery playbook (Restoria repo only) has the full per-client account list — this repo
doesn't need any of them just to run locally.
