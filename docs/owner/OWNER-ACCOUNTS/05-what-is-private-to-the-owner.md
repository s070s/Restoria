# What is private to the Owner

- **Sites kept outside the business accounts.** None since 2026-11-16: `dr-deigmatias` moved from the personal
  Cloudflare account `gsotiro` to a mock Doctor's account (`*.tester95.workers.dev`, a test run of the handover; the
  site is live there, and the business Cloudflare login is Super Administrator in it) and its
  repository from the GitHub user `s070s` to `Restoria-Sites`. The real handover to the Doctor is not done. The editor publishes an attached site only when the
  repository's owner is the settings' organization or the GitHub account named in Publish settings… (`restoria95`) (ACCESS-MODEL §7). It does not follow GitHub's
  redirect after a move: re-attach the site (HUMAN-AND-HANDOVER-STEPS B3).
- **Left-overs of the retired web editor** in the personal `gsotiro` account: gone since 2026-11-19 (its API tokens,
  Workers KV, the Zero Trust app and the old `ymittos` Worker were deleted). The personal logins `s070s` and `gsotiro`
  hold nothing of the business.
- **Backup of the Owner's PC.** The backup command (a terminal step: [the command](../../developer/OWNER-COMMANDS/20-owner-accounts--what-is-private-to-the-owner.md); encrypted, to the USB stick; the password lives in the password
  manager only and is typed at each run). It holds the editor's database, the client files, the prospect samples and the
  sites folder. Restore steps: `RUNBOOK.md` §2f. After adding a site, run it once more (ACCESS-MODEL §0b item 12).
- **Prospect data.** A prospect's personal data is kept 12 months after his last activity, then Clients («Πελάτες») →
  Clean up… («Εκκαθάριση…») lists and deletes it. `restoria-ingest` keeps its own copy (prospects 12 months after their last scrape,
  raw page extras 90 days), removed by the purge command there ([the command](../../developer/OWNER-COMMANDS/20-owner-accounts--what-is-private-to-the-owner.md)). Neither is in the site repositories.
- **The accounts inventory** is `plans\ACCOUNTS-AND-SITES.md` in the workspace folder.
