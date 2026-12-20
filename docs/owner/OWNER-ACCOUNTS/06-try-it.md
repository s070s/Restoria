# Try it

1. Paper test of ACCESS-MODEL §0a: for ten things (the domain, the site repository, `restoria-build-<slug>`,
   `restoria-control-plane`, the Doctor's logins, the Cloudflare ↔ GitHub connection, the local copy, the Cloudflare
   account, the credential sheet, a colleague's key) say who holds each and who can delete it — *Correct looks like:* it
   matches the §0a table.
2. On a throwaway GitHub organization open **Member privileges** and compare each row of the table above with what you
   see; run the check command on it ([the command](../../developer/OWNER-COMMANDS/19-owner-accounts--the-github-organization-restoria.md)) — *Correct looks like:* you find which rows exist on the free plan, that
   no "private only" creation option is offered, and that the command prints your base permission `write`.
3. On the test Cloudflare account invite a second test email by hand (**Account settings** → **Members** → **Invite members** → role Administrator, scope **Entire account**) and remove it again — *Correct looks like:* it shows *pending*, then disappears from the list.
