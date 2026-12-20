# OWNER-PC-BACKUP — Every month (the task does it)

The `-MirrorSites` option also keeps a plain git copy (`git clone --mirror`) of every site repository. The script asks `gh` for the key of the GitHub account `restoria95`, so it works whichever account is `gh`'s default on this PC, but it stops when this PC is not signed in as `restoria95`. Sign in once:

`gh auth login`

To remove the task, in Command Prompt: `schtasks /Delete /TN "Restoria backup"`.

To keep fewer than the newest 12 archives, add the option below to the backup command (here it keeps 6). Older archives are removed only after a good backup.

`-Keep 6`

To mirror the site repositories as another GitHub account than `restoria95`, add the option below to the backup command, with that account's name in place of `<account>`. The script then asks `gh` for that account's key, so this PC must be signed in as it.

`-GitHubUser <account>`
