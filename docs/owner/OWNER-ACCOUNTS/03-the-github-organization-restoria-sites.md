# The GitHub organization `Restoria-Sites`

In the editor: «Λογαριασμοί και κλειδιά…» → «Οργανισμός GitHub» checks the member settings below against GitHub and changes
the ones GitHub lets it change ([2.18](../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

It was a mock organization (`RestoriaTest03Oct`) renamed on 2026-10-06; GitHub redirects the old name for a while, and
Repair publishing… («Επισκευή δημοσίευσης…») on each site records the repository's new name. Its owner is the business GitHub user
`restoria95` (on the business Gmail, HUMAN-AND-HANDOVER-STEPS A21, 2026-11-19), the sole owner; the personal `s070s`
left it and is no collaborator anywhere. The organization holds only the client site repository `dr-deigmatias`
(Dependabot alerts on, security updates off). A colleague's account could become a second owner if there is one
(decision D2). **Still open:** 2FA on the business Gmail and on `restoria95` (GitHub and Cloudflare), then the organization setting «Require
two-factor authentication» (the Owner postponed both).

**Make a throwaway test organization (to try it).** GitHub: your picture → **Settings** → **Organizations** → **New
organization** → **Free** plan → a throwaway name (never the business name). Deleting it (its **Settings** → **Danger
zone** → **Delete this organization**) deletes every repository in it; move one you want to keep out first (repository
**Settings** → **Danger Zone** → **Transfer**). To rename a mock organization into a real one: **Settings** →
**General** → **Danger zone** → **Rename organization**.

**Member settings.** Organization **Settings** → **Member privileges**. Checked against GitHub's help pages
2026-10-30, not clicked; the headings may differ a little on your screen.

| Setting | Value | GitHub API field |
|---|---|---|
| Base permissions | **Write** | `default_repository_permission=write` |
| Repository creation | **on**, private repositories only (public creation shows as disabled; decision D14) | `members_can_create_repositories` |
| Repository forking → «Allow forking of private repositories» | **off** | `members_can_fork_private_repositories=false` |
| Repository deletion and transfer → «Allow members to delete or transfer repositories for this organization» | **off** | none (click only) |
| Repository visibility change → «Allow members to change repository visibilities for this organization» | **off** | none (click only) |
| Repository invitations → «Allow repository administrators to invite outside collaborators to repositories for this organization» | **off** | none (click only) |
| App access requests | **Members only** (it allowed members and outside collaborators) | none (click only) |
| «Allow repository administrators to install GitHub Apps» | **off** | none (click only) |

The Member privileges changes were made by the Owner on 2026-11-17 (visibility changes, delete or transfer, app access
requests, repository administrators installing apps); re-check them with the table. The Cloudflare app is a separate
step: **Only select repositories** (decision D3, done 2026-11-19), see
[`HUMAN-AND-HANDOVER-STEPS.md`](../HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/09-the-cloudflare-github-app-only-selected.md), with its
limitation: the app has one installation per organization, so every Cloudflare account linked to it can see every
repository it includes.

**Repository creation on the free plan.** The wish was "members may create private repositories only" (decision D14). The
page showed public creation as disabled on 2026-11-17, but GitHub documents that choice only for GitHub Enterprise Cloud, so
`members_can_create_public_repositories=false` may have no effect on the free organization and cannot be relied on. What the free plan can do: keep **Allow members to create repositories** on (a
colleague's editor creates a site's private repository with his own login, so he needs it), and rely on the editor,
which always creates private repositories; or turn it off, and then only an owner can create repositories, which means
the Owner makes the repository before a colleague's first publish. Decide when the first colleague joins. Never make a
client repository public.

The fields that do work, in one command (a terminal step in Git Bash, signed in as an organization owner; it changes only these settings): [the command](../../developer/OWNER-COMMANDS/19-owner-accounts--the-github-organization-restoria.md).

GitHub's "Update an organization" API has no field for visibility changes, repository deletion or transfer, or
outside-collaborator invitations, so those three stay clicks. Check afterwards with the check command in the same place.

**Allow the GitHub CLI if access is restricted.** Organization **Settings** → **Third-party Access** → **OAuth app
policy** → **Review** next to GitHub CLI → **Grant access**.

**No publishing App.** The editor publishes with the Owner's own `gh` login, so no GitHub App is registered for
publishing. The only GitHub App on the organization is Cloudflare's own «Cloudflare Workers and Pages» app, which
connects each Doctor's Cloudflare account to its repository (permissions seen on 2026-11-17: read metadata; read and write
administration, checks, code, deployments and pull requests).
