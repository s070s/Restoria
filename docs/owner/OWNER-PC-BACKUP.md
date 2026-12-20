# The Owner's PC backup — encrypted copy, monthly task and restore

Last checked: 2026-12-05

For the Owner (and a colleague who keeps their own copy). Most of what the editor knows lives on this PC only: the
client list, the component library, the client files and the working copy of every site. This page makes an
**encrypted copy** of all of it on a USB stick, once a month, and shows how to put it back on a new PC. A second, daily
encrypted copy of the client list and the client files goes to a private repository of the `Restoria-Sites` organization
(the command: [the commands](../developer/OWNER-COMMANDS/12-human-and-handover-steps--a22-daily-encrypted.md); set-up [HHS A22](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/22-a22-daily-encrypted-client-backup.md), restore
[`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) §2o). The daily copy loses **one day at most** but holds only the client list and the client
files; the monthly USB copy holds everything else and stays. Keep both. A colleague who stands in for the Owner reads
[`WARM-STANDBY.md`](WARM-STANDBY.md).

**The USB drive letter.** The commands below use `<USB>:` for the stick's drive letter. The backup script does not detect it,
so you type it yourself. Never assume `E:`: on this PC `E:` is the internal hard disk, and a
backup there would sit next to the data it protects. Check in File Explorer that the letter you type is the removable stick.

This page is Restoria-only. A client's site repository never gets it, because it names the Owner's folders and
repositories. The shorter story for a lost or changed PC (new keys, GitHub login, site copies) is
[`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) §2f; this page holds the backup part of it.

## What the backup holds

- **In it:** everything in the editor's data folder (the client database `control-plane.db`, the component library
  `library\`, the client files `clients\`, the prospect samples `client-samples\`, the action logs `audit\`), the sites
  (`sites\`, with the trash) and the workspace folders `plans\` and `todos\`.
- **The database** goes in as one consistent copy (`scripts/snapshot-database.mjs`), so a backup made while the editor
  is open still restores.
- **Not in it:** `repos\`, `engine.git\` and `e2e\` (made again when needed), the keys folder `%USERPROFILE%\.restoria\`
  (it is encrypted for this Windows user and does not open on another PC; on a new PC the keys are typed again), and
  the data of the scraping tool restoria-ingest (it can be scraped again).
- **Encrypted:** 7-Zip, AES-256, with the file names hidden too. Without the password no archive opens, so keep the
  password in the password manager.

## Set up once

**Quick checklist**
- [ ] 7-Zip is installed
- [ ] A USB stick is plugged in and you know its drive letter
- [ ] First backup run, with a password typed twice
- [ ] The monthly task is created
- [ ] The task is tested once (the password window opens)
- [ ] A restore test is done once

1. **Install 7-Zip.** Open PowerShell and install it (a terminal step: [the commands](../developer/OWNER-COMMANDS/21-owner-pc-backup--set-up-once.md)).
   You should now see: winget ends without an error. (If it says the package is already installed, that is fine.)
2. **Plug in the USB stick** and note its drive letter in File Explorer (below it is `<USB>:`; use yours, and check it is the removable stick, not an internal disk). Keep the stick
   away from the PC when it is not in use, so one accident cannot take both.
3. **Run the first backup.** In PowerShell, from the `Restoria` folder, with your own stick letter in place of `<USB>` ([the commands](../developer/OWNER-COMMANDS/21-owner-pc-backup--set-up-once.md)).
   Type the password when it asks, and again to confirm. Latin letters, digits and symbols only; it is never shown or
   stored.
   You should now see: the run ends with a line like `integrity ok; clients: N, client_tasks: N, client_emails: N,
   colleagues: N` (the numbers are yours), and the file `restoria-owner-backup-<date>-<time>.7z` is in
   `<USB>:\Restoria-backup`. Opened with 7-Zip and the password, the archive holds `control-plane.db`, `library\`,
   `clients\` and `sites\`. Keep the password in the password manager.
4. **Create the monthly task.** Open Command Prompt (Start, type `cmd`, Enter; not PowerShell, which changes the inner
   quotes). Paste the task line from [the commands](../developer/OWNER-COMMANDS/21-owner-pc-backup--set-up-once.md) as one line, with your own stick letter in place of `<USB>`.
   You should now see: `SUCCESS: The scheduled task "Restoria backup" has successfully been created.`
5. **Test the task once.** Start, type `Task Scheduler`, Enter. Open Task Scheduler Library, right-click «Restoria
   backup» and choose **Run**.
   You should now see: a PowerShell window opens and asks for the password. Type it twice and let it finish.
6. **Test a restore** (see "Test a restore" below).

> **If it goes wrong:**
> - The window says «cannot be created. Plug in the USB stick…»: the stick is not plugged in or has another letter.
>   Plug it in, then run the task again by hand (step 5) or edit the letter in the task.
> - The task ran with «The given path's format is not supported»: the inner quotes were typed as `'` instead of `\"`.
>   Delete the task (the delete command is in [the commands](../developer/OWNER-COMMANDS/22-owner-pc-backup--every-month-the-task-does-it.md)) and paste the line again in Command Prompt.
> - It says 7-Zip is missing: do step 1 again, then open a new PowerShell window.
> - You forgot the password: that archive cannot be opened. Make a new backup with a password you save.

## Every month (the task does it)

The task opens a window on the 1st of each month at 19:00 and asks for the password. The PC must be on, you must be
signed in and the stick plugged in. If any of those was missing, plug the stick in and run the task by hand
(Task Scheduler Library, «Restoria backup», right-click, **Run**). The editor may stay open.

You should now see: the window ends with `integrity ok; clients: N`, and a new `.7z` file is on the stick. The newest
12 archives stay (fewer: [the command](../developer/OWNER-COMMANDS/22-owner-pc-backup--every-month-the-task-does-it.md)); older ones are removed only after a good backup.

The mirror option also keeps a plain git copy (a mirror clone) of every site repository, the
`Restoria-Sites` organization (`dr-deigmatias` included since 2026-11-16) plus the two `restoria95` repositories
(`restoria95/Restoria` and `restoria95/restoria-ingest`), under `<USB>:\Restoria-backup\site-mirrors\`,
as the GitHub account `restoria95` (another GitHub account is possible: [the command](../developer/OWNER-COMMANDS/22-owner-pc-backup--every-month-the-task-does-it.md)): the script asks `gh` for that account's key, so it
works whichever account is `gh`'s default on this PC, and it stops with a clear message when this PC is not signed in as
that account (log in to GitHub once as `restoria95`: [the command](../developer/OWNER-COMMANDS/22-owner-pc-backup--every-month-the-task-does-it.md)). These copies are **not encrypted**: whoever holds the stick can read every
site's source. Keep the stick in a safe place, and do not put it on OneDrive. (A OneDrive folder works for the
encrypted archives alone, without the mirror option: [the command](../developer/OWNER-COMMANDS/21-owner-pc-backup--set-up-once.md).)

To remove the task: use the delete command in Command Prompt ([the command](../developer/OWNER-COMMANDS/22-owner-pc-backup--every-month-the-task-does-it.md)).

## Test a restore

Do this once after setting up, and then every few months. The run already opens the database copy of each new archive;
this is the same check done by hand.

1. Open the newest `.7z` file on the stick with 7-Zip (right-click, 7-Zip, Open archive) and type the password.
   You should now see: `control-plane.db`, `library\`, `clients\` and `sites\` at the top of the archive.
2. Extract `control-plane.db` to a temporary folder, for example `C:\Users\GS\restoria-work\restore-test`.
3. In PowerShell, run the check on the extracted file (a terminal step: [the command](../developer/OWNER-COMMANDS/23-owner-pc-backup--test-a-restore.md)).
   You should now see: `integrity ok` and the number of clients you expect.

> **If it goes wrong:** a different client count than you expect means the backup is older than your latest changes, or
> the wrong archive was opened. Open the next newest one. If `integrity` is not ok, do not rely on that archive; make
> a new backup now.

## Put it back on a new or repaired PC

1. Install and start the editor once (a terminal step: [the commands](../developer/OWNER-COMMANDS/24-owner-pc-backup--put-it-back-on-a-new-or-repaired.md)), then close it.
2. Create the new Cloudflare key, sign in to GitHub again and type the keys into Publish settings… («Ρυθμίσεις
   δημοσίευσης…»): [`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) §2f points 1 and 2.
3. Plug in the stick and open the newest archive with 7-Zip and its password.
4. Copy everything at the top of the archive into the editor's data folder, `Restoria\data\`. Copy `plans\` and
   `todos\` into the workspace folder next to `Restoria\` instead. On a packaged copy the data folder is
   `%USERPROFILE%\Restoria-data\data\`, and `sites\`, `clients\` and `audit\` go one level up, into
   `%USERPROFILE%\Restoria-data\`.
   You should now see: the folders are in place and `control-plane.db` is back in `data\`.
5. Start the editor. You should now see: Clients («Πελάτες») lists your clients and the dashboard lists your sites.
   The folder `data\repos\` can stay empty: the editor clones the repositories again when it needs them. An alternative
   for the sites alone is the dashboard's Restore from GitHub… («Επαναφορά από GitHub…»), which restores every site from its private
   repository's `restoria-draft` branch; the archive may hold newer changes, so prefer the archive.

> **If it goes wrong:** if the editor does not list a site, check that its folder is directly inside `sites\` and not
> one level deeper. If the keys are asked for again, that is expected: type them into Publish settings… («Ρυθμίσεις δημοσίευσης…»).

## Try it

No real client data and no real stick needed: use a throwaway folder.

1. **Backup to a test folder.** In PowerShell, from the `Restoria` folder, run the backup into the test folder, keeping 2 ([the command](../developer/OWNER-COMMANDS/25-owner-pc-backup--try-it.md)), and type a test password twice
   (do not use your real one). — *Correct looks like:* the run ends with `integrity ok; clients: N`, and the folder
   holds one `restoria-owner-backup-<date>-<time>.7z` file.
2. **Run it again, twice more.** — *Correct looks like:* the folder never holds more than 2 archives, because keeping only 2
   removes the oldest only after a good backup.
3. **Check by hand.** Open the newest archive with 7-Zip and the test password, extract `control-plane.db` to a temp
   folder and run the check on that file ([the command](../developer/OWNER-COMMANDS/25-owner-pc-backup--try-it.md)). — *Correct looks like:* the same
   `integrity ok` line and the same number of clients as in exercise 1. Then delete the test folder.
