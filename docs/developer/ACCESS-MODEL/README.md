# Access Model

Last checked: 2026-12-05

Who may reach what, and where each account lives. Read it before any GitHub or Cloudflare sharing, invite or transfer
step, and when you take over a site. **Real addresses live only in account member lists and the Owner's editor
database, never in this repository.** Material that is private to the business that runs the sites (its own people,
organization settings, personal accounts) is in the owner documents of the Restoria repository, which a site repository
does not carry.

A client site ships **no editor**: no `/admin` page, no web login, no Cloudflare Access application or Zero Trust team,
no Workers KV draft store, no GitHub App and no token broker. The Doctor asks the Owner for changes; the Owner edits in
their local editor and publishes from their PC. The site's Worker only serves the pages, the forms and the newsletter.

## In this folder

<!-- docs-index:start -->
- [0. Doctor and Owner — who holds what, and how to check a handover](01-0-doctor-and-owner--who-holds-what-and-how-to.md)
- [1. People and roles](02-1-people-and-roles.md)
- [2. Rules](03-2-rules.md)
- [3. Surface × who](04-3-surface--who.md)
- [4. Where a site lives](05-4-where-a-site-lives.md)
- [5. Onboarding a Doctor at sale (invite, never transfer)](06-5-onboarding-a-doctor-at-sale-invite-never.md)
- [6. Revocation — the Doctor leaves, or another developer takes over](07-6-revocation--the-doctor-leaves-or-another.md)
- [7. Attached sites](08-7-attached-sites.md)
- [8. Control-plane scoping (design, not built)](09-8-control-plane-scoping-design-not-built.md)
- [9. Extra office people in the Doctor's Cloudflare account](10-9-extra-office-people-in-the-doctors-cloudflare.md)
- [10. Publishing credentials](11-10-publishing-credentials.md)
- [11. Ownership, license and colleagues](12-11-ownership-license-and-colleagues.md)
<!-- docs-index:end -->
