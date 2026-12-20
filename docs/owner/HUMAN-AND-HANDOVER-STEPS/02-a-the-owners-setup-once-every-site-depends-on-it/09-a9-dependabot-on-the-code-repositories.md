# A9. Dependabot on the code repositories

**Done 2026-11-19** (both engine repositories: Dependabot alerts and security updates on; they are private with no
collaborators). Time: 10 minutes.

1. For `restoria95/Restoria` and `restoria95/restoria-ingest`: Settings → Code security → switch «Dependency graph», «Dependabot
   alerts» and «Dependabot security updates» on.
2. The site repository `dr-deigmatias` is in `Restoria-Sites` since 2026-11-16, so A8's configuration applies (alerts on,
   security updates **off**).
   You should now see: the check (a terminal step: [the command](../../../developer/OWNER-COMMANDS/09-human-and-handover-steps--a9-dependabot-on-the.md)) returns a list (maybe empty), not 403.
