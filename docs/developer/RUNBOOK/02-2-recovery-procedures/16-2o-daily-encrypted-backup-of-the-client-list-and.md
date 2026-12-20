# 2o. Daily encrypted backup of the client list, and its restore

The client list (`control-plane.db`: clients, tasks, email log, colleagues) and the client files (`clients/`) are in no site
repository and live on the Owner's PC only. `npm run client-backup` makes one encrypted archive of exactly those two things
every day and pushes it to the private repository `restoria-client-backup` of the business GitHub organization (the Owner's own
`gh` login, as every other GitHub write of the editor). **Maximum data loss: one day** — a change made since the last
successful nightly run (at most 24 hours when the PC was on at the scheduled time). A PC that was off at that time runs the
task after the next start (step 5 below), so the loss only grows by the days the PC stayed off. The monthly USB copy (the
Owner's PC-backup manual, Restoria repository only) stays: it holds more (library, sites, audit logs) and is a second place
that no GitHub account can reach.

- **What is in the archive:** a consistent copy of the database (SQLite's own `VACUUM INTO`, so a run while the editor is open is
  safe) and the files of `clients/`. A file named like a key or a secrets file is never packed, and the Cloudflare keys file
  `secrets.json` is not in it either. Only files are packed: an empty folder inside `clients\` is not kept.
- **How it is locked:** one file `restoria-clients-<date>.rcb`, AES-256-GCM (Node's `crypto`), key from the backup passphrase with
  scrypt and a random salt, random IV, authenticated: a wrong passphrase or a changed byte is refused before anything is read.
  The passphrase is saved once with `npm run client-backup:passphrase` (in the same encrypted-for-this-Windows-user secrets file as
  the Cloudflare key) or set as `RESTORIA_BACKUP_PASSPHRASE` only for one PowerShell window (`$env:…`), never with `setx` or as a
  Windows user variable; it is never written into an archive, the repository, a log or a doc (and the program does not pass it on
  to `git` or `gh`).
  **Keep a copy in the password manager: without it no archive opens, and a lost PC takes the saved copy with it.**
  Anyone who is a member of the organization can read the private repository, so the passphrase, not the repository, is what
  protects the archives: give it only to the person who stands in (the Owner's warm-standby page, Restoria repository only).
  Any member with the base Write role can also overwrite or empty this repository; the monthly USB copy is the protection against that.
- **How many:** the newest 30 daily archives (a month, so damage noticed late can still be undone). Each run writes them as one
  new root commit and pushes it with `--force-with-lease`: old archives leave the repository history too, so it stays about 30
  archives big instead of growing for ever, and a run that has not seen another PC's push is refused instead of overwriting it.
  A second run on the same day replaces that day's archive, but only when this PC made it: the archive records the name of the PC,
  and a run on another PC refuses to replace it (`--force` overrides, for the PC that is the editor now). A run also refuses, and
  pushes nothing, when the PC clock is behind the newest archive, or when the client list is empty while the newest archive held
  clients (`--allow-empty` if the list really is empty). `--keep <n>` changes the 30.
- **The log:** every run adds one line (no secret) to `data/client-backup/runs.jsonl`; the schedule below also keeps the last
  run's text in `data\client-backup\last-run.txt`.

**Schedule it with Windows Task Scheduler** (the same mechanism as §2n; the editor does not need to be open; the PC must be on):

1. Once by hand, in the Restoria folder: `npm run client-backup:passphrase` (type the passphrase twice; never shown), then
   `npm run client-backup`. You should now see: `client-backup: restoria-clients-<date>.rcb pushed (…)`. (Run it by hand first so
   the `data\client-backup` folder exists.)
2. Start menu → Task Scheduler → Create Task…; General: name `Restoria client backup`; «Run only when user is logged on».
3. Triggers → New… → Daily, at a time the PC is on (for example 09:10).
4. Actions → New… → Start a program. Program: `cmd.exe`. Arguments:
   `/c cd /d "<full path of the Restoria folder>" && npm run client-backup >> data\client-backup\last-run.txt 2>&1`
   On a packaged copy the command finds its folders by itself (`%USERPROFILE%\Restoria-data\data`, `\sites`, `\clients`), but the
   redirect must point there too: `/c cd /d "<full path of the program folder>" && npm run client-backup >> "%USERPROFILE%\Restoria-data\data\client-backup\last-run.txt" 2>&1`.
5. Settings: tick «Run task as soon as possible after a scheduled start is missed».

You should now see: after «Run» on the task, `data\client-backup\last-run.txt` ends with the «pushed» line and Task Scheduler's
«Last Run Result» is `0x0` (`0x1` = a failure, with one sentence in `last-run.txt`).

**Restore** (a new PC, a damaged database, a colleague taking over): one command, into a **new or empty** folder (it refuses a
folder that holds anything, and writes nothing when the passphrase is wrong):

```
npm run client-restore -- --remote --into "<new empty folder>"
npm run client-restore -- --archive "<restoria-clients-date.rcb>" --into "<new empty folder>"
```

`--remote` fetches the newest archive from the backup repository (the `gh` login must be that of the publishing settings); `--archive`
opens a `.rcb` file you already have. The passphrase is asked (typed, not shown) unless it is saved on this PC or in
`RESTORIA_BACKUP_PASSPHRASE`. You should now see: `control-plane.db` and a `clients` folder in the new folder. Close the editor,
then copy `control-plane.db` into the editor's data folder (`data\`, packaged: `%USERPROFILE%\Restoria-data\data\`) and the
`clients` folder next to the `sites` folder (`data\clients\`, packaged: `%USERPROFILE%\Restoria-data\clients\`). If a
`control-plane.db` is there already, rename it first, together with `control-plane.db-wal` and `control-plane.db-shm` when they
exist (a leftover `-wal` would be applied to the restored file); never overwrite it. Start the editor: Clients («Πελάτες») lists the clients.
Check a copy without the editor: `node scripts/snapshot-database.mjs --check <folder>\control-plane.db`.

> **If it goes wrong:** a restore that was stopped (power cut, closed window) leaves no half folder under the name you gave: the
> files are written into a hidden `.<name>.restoring-…` folder beside it, which gets the name only when complete. Delete that
> leftover folder and run the restore again; the command also names a leftover when it finishes. «the passphrase is wrong or the file is damaged» — the passphrase differs from the one the archive was
> made with (the password manager has the right one), or the file changed: try the next older archive (`--archive`, after cloning the
> repository). «is not private» or «was not found» — the repository is not set up as the Owner's step A22 says. «No backup
> passphrase» — run `npm run client-backup:passphrase`. A refused push («stale info») means another PC pushed since this one
> last ran: run again, the new run starts from what it finds there. «made by another PC»: another PC backed up today; if this PC is
> the editor now, run `npm run client-backup -- --force` (and disable the task on the other PC, as the warm-standby page says).
> «clock is behind»: set the PC's date and time right. «holds no clients»: the database is empty or the wrong one; check before
> using `--allow-empty`. «secrets file could not be read just now»: run it again in a minute.
