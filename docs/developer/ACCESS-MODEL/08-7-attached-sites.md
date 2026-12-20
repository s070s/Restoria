# 7. Attached sites

A site that already runs from its own repository with a Git-connected Workers Builds (it was built before the business
organization existed, for example) is **attached** to the editor, not re-provisioned. The editor publishes an attached
site (`deploy.mode = "attached"`) only when the repository's owner is the settings' `githubOrg` **or**
`expectedGithubLogin` (the GitHub account the editor publishes with, `gh auth token --user`); any other owner is refused with a Greek sentence.
Rollback, offline, the engine upgrade, «Σύνδεση τομέα…» and «Οδηγός παράδοσης…» (with «Εκτύπωση πακέτου παράδοσης…») work for it
only if the publishing settings' Cloudflare key can reach its Cloudflare account; otherwise they stay off (with the
reason on the card) and are done in the Cloudflare dashboard. «Επεξεργασία εδώ…» turns a linked site into an attached
one; the menu offers everything but the set-up run, Repair publishing… («Επισκευή δημοσίευσης…») and «Πρόσκληση συνεργατών…» (their steps
would make a second Worker). The state of the Owner's own attached sites is in the Restoria repository's owner
documents.
