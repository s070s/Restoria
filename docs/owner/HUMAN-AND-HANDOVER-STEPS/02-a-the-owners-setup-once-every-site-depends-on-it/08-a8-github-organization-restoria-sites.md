# A8. GitHub organization Restoria-Sites

In the editor: «Λογαριασμοί και κλειδιά…» → «Οργανισμός GitHub» (checks and sets the member settings, makes the private
backup repository; [2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)). The hand steps below are the fallback.

Rules and values: [`OWNER-ACCOUNTS.md`](../../OWNER-ACCOUNTS/README.md). Already done: base permission «Write»; the organization has
one owner, `restoria95`, and holds only the site repository `dr-deigmatias` (alerts on, security updates off). **Still
open, postponed by the Owner:** 2FA on `restoria95` (GitHub and Cloudflare), and only after that step 1 below (the
organization setting «Require two-factor authentication»; switched on earlier it would lock out an owner without 2FA). Open:

**Quick checklist**
- [ ] Two-factor authentication required
- [ ] Member privileges set
- [x] Cloudflare app on «Only select repositories» (2026-11-19)
- [ ] Dependabot configuration for site repositories

(Checked against GitHub's help pages 2026-10-30, not clicked.)

1. Org → **Settings** → **Authentication security** → tick «Require two-factor authentication» → **Save**.
2. Org → **Settings** → **Member privileges**. **Done by the Owner on 2026-11-17; re-check them.** Keep base permission
   **Write** and keep «Allow members to create repositories» **on** for private repositories (public creation shows as
   disabled; a colleague's first publish needs it; decision D14). Untick «Allow members to change repository
   visibilities», untick «Allow members to delete or transfer repositories», set **App access requests** to **Members
   only** (it allowed members and outside collaborators), untick «Allow repository administrators to install GitHub
   Apps», and also untick the option that lets administrators invite outside collaborators. Press **Save** under each
   block. (The headings may differ a little on your screen.)
3. The Cloudflare app: **Only select repositories**, not All:
   [The Cloudflare GitHub app: only selected repositories](../01-shared-recipes/09-the-cloudflare-github-app-only-selected.md). **Done
   by the Owner on 2026-11-19** (GitHub's API shows `repository_selection: "selected"`).
4. Dependabot for **site** repositories = alerts only (fixes go out once through the engine with Upgrade all… («Αναβάθμιση όλων…»)):
   org → **Settings** → **Code security** (newer pages: **Advanced Security**) → **Configurations** → **New
   configuration** → «Dependency graph» on, «Dependabot alerts» on, «Dependabot security updates» **off** → **Save** →
   apply it to all repositories and set it as the default for new ones.
   You should now see: the Member privileges page shows your choices, and the check (a terminal step: [the command](../../../developer/OWNER-COMMANDS/08-human-and-handover-steps--a8-github-organization.md)) prints «write» and `true`.

> **If it goes wrong:** the page showed public repository creation as disabled on 2026-11-17. If a screen does not let you
> stop members creating **public** repositories, that needs GitHub Enterprise Cloud and the free plan does not have it;
> turning off repository creation for members (owners only) is the free alternative. A
> single repository without the configuration: its **Settings** → **Security and quality** → **Advanced Security** →
> **Enable** next to Dependabot alerts.
