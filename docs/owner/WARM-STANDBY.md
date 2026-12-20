# Warm standby — a colleague's copy of the editor that can take over

Last checked: 2026-11-19

For the Owner and the colleague who stands in. If the Owner's PC is lost, broken or the Owner cannot work for a while, the
colleague's copy of the editor takes over: it gets the client list back from the daily encrypted backup and goes on
publishing for every site. This page says what the colleague keeps ready, what the Owner hands over at takeover, and what
the colleague never gets.

This page is Restoria-only (`docs/owner` is in `RESTORIA_ONLY_PATHS`): a client's repository never carries it.

**What "warm" means.** The colleague's editor is installed and works, with the colleague's own keys, but it holds **no client
list** until a takeover. Nothing runs by itself on the colleague's PC. A takeover is a manual job of about an hour.

**How much is lost.** The daily backup runs once a day, so the client list the colleague gets is **at most one day old**
([`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) §2o). The sites themselves lose nothing: they live in Cloudflare and in their own GitHub
repositories, and the editor pushes each site's draft branch to GitHub a few minutes after a save. A site changed on the Owner's PC
after that last push, and the last day of changes to the client list, are the only things that can be missing.

## Keep ready (colleague, once, then every few months)

**Quick checklist**
- [ ] The colleague's editor starts and lists «λογαριασμοί: N» (A16 of [`HUMAN-AND-HANDOVER-STEPS.md`](HUMAN-AND-HANDOVER-STEPS/README.md))
- [ ] The colleague is a member of the GitHub organization `Restoria-Sites` and the GitHub login works on the colleague's PC
- [ ] The colleague can open the private repository `restoria-client-backup` on GitHub
- [ ] The Owner has told the colleague **where** the backup passphrase is (not the passphrase itself, see below)
- [ ] A takeover was tried once into an empty folder, with the Owner present, who types the passphrase (the "Try it" section)

## What the colleague copies

Nothing from the Owner's PC, because it may be gone. Everything comes from places the colleague can reach:

| What | Where it comes from |
|---|---|
| The editor program | The colleague's own copy (the editor zip, A16 step 2 and 4) |
| The client list `control-plane.db` and the client files `clients\` | The daily encrypted backup, restored into a new empty folder (a terminal step: [the command](../developer/OWNER-COMMANDS/26-warm-standby--what-the-colleague-copies.md)) ([`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) §2o) |
| The sites | The dashboard's Restore from GitHub… («Επαναφορά από GitHub…»): every site from its private repository's `restoria-draft` branch ([`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) §2f step 3) |
| The component library, prospect samples, plans, agreements | Only in the Owner's monthly USB copy ([`OWNER-PC-BACKUP.md`](OWNER-PC-BACKUP.md)): ask the Owner for the stick, or do without until the Owner is back |

## Takeover, step by step (colleague, with the Owner's help)

1. **Get the passphrase.** The Owner (or the person the Owner named) gives the colleague the entry «Restoria client backup
   passphrase» through the password manager's sharing, never by email or chat. If the Owner cannot be reached, the sealed
   copy the Owner prepared is used (the Owner's own arrangement; this page does not hold it).
2. **Restore the client list into an empty folder.** In PowerShell, in the colleague's `Restoria` folder, restore into `C:\Users\<you>\restoria-work\takeover` (a terminal step: [the command](../developer/OWNER-COMMANDS/27-warm-standby--takeover-step-by-step-colleague-with.md)). Type the passphrase when asked (nothing is shown).
   You should now see: `client-restore: N files restored into …`. A folder that is not empty is refused, a wrong passphrase writes nothing, and a stopped restore leaves only a hidden `.…restoring-…` folder to delete.
3. **Check it** with the check command of the same step.
   You should now see: `integrity ok` and the number of clients you expect.
4. **Close the editor, then put the two items in place** (`control-plane.db` and the `clients` folder, renaming a `control-plane.db` that is there
   already together with its `-wal` and `-shm` files first, never overwriting it): where each goes, also on a packaged copy, is in
   [`../developer/RUNBOOK.md`](../developer/RUNBOOK/02-2-recovery-procedures/16-2o-daily-encrypted-backup-of-the-client-list-and.md) §2o, «Restore».
5. **Bring the sites back:** start the editor, dashboard → Restore from GitHub… («Επαναφορά από GitHub…»).
   You should now see: Clients («Πελάτες») lists the clients and the dashboard lists the sites.
6. **Publishing works with the colleague's own key.** The colleague's own `restoria-control-plane` key (A16 step 5) already covers every
   Doctor account the colleague was invited to. A client the Owner added after the colleague was invited needs the invitation accepted
   first: the site row's «⋯» → Invite colleagues… («Πρόσκληση συνεργατών…») is the Owner's, so ask the Owner, or the Doctor, if the Owner is gone.
7. **Tell the Owner and keep going.** From now on this PC makes the daily backup: set the daily task and the passphrase here
   ([`HUMAN-AND-HANDOVER-STEPS.md`](HUMAN-AND-HANDOVER-STEPS/README.md) A22 steps 2 to 4, but in step 2 use the existing «Restoria client
   backup passphrase» entry; never make a new one; the repository exists already). A packaged copy keeps its folders under
   `%USERPROFILE%\Restoria-data\` and the task's redirect must point there ([`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) §2o, step 4).
   Two PCs must not both be «the editor»: when the Owner is back, move the sites to the Trash («Κάδος») on the PC that stops and
   restore from GitHub on the other ([`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) §2f, the note after the steps). On the PC that stops being the
   editor: Task Scheduler → `Restoria client backup` → right-click → Disable, before or right after it is started again. The PC that
   resumes restores the newest archive (§2o) instead of keeping its old `control-plane.db`. (Two PCs that both keep backing up on the
   same day: the second one is refused, because the archive names the PC that made it.)

## Which secrets the colleague needs from the Owner, and which never

| Secret | Colleague gets it? | Why |
|---|---|---|
| The backup passphrase («Restoria client backup passphrase») | **Yes, at takeover, or when the colleague is named as the stand-in** | Without it the backup does not open. Every member of the organization can read the encrypted repository, so only the passphrase keeps the client list private: give it to the one person who stands in. |
| Membership of the GitHub organization `Restoria-Sites` | **Yes** (role Member) | To read the backup repository and the sites' repositories. |
| The colleague's **own** Cloudflare key `restoria-control-plane` | **Yes, made by the colleague** | Each person makes their own key (A5, A16 step 5); it is saved in the colleague's editor only. |
| The Owner's mailbox app password | **Only at takeover, and only if the editor must send email**; the Owner makes a new one for it and revokes it afterwards | It is the Owner's mailbox. It is typed into the colleague's «Ρυθμίσεις email» and stays on that PC. |
| The monthly USB backup's password and the stick | Only when the Owner decides so | It holds more than the client list (the library, the plans, the agreements). |
| The Owner's Cloudflare key, the Owner's `secrets.json` file | **Never** | The key file is encrypted for the Owner's Windows user and is useless elsewhere; the key itself stays in the Owner's own account, and a lost PC's key is deleted in Cloudflare ([`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) §2c). |
| The business GitHub user `restoria95` (password, recovery codes) and the business Gmail / Cloudflare logins | **Never** | They own the organization and the accounts. A colleague works under their own login; a second organization owner is a separate decision (D2), made by the Owner. |
| A Doctor's own accounts (Cloudflare, Brevo, Search Console) | **Never** | The Doctor invites the colleague into his Cloudflare account himself; nothing about it is copied. |

Nothing in this table is ever written into this repository, an archive, an email or a chat.

## Try it (once, with a throwaway folder; no real takeover needed)

Do it with the Owner present, who types the passphrase: the colleague does not get it just for a test.

1. On the colleague's PC, follow takeover steps 2 and 3 into `C:\Users\<you>\restoria-work\takeover-test`.
   You should now see: `integrity ok` and the clients count of the Owner's list (ask the Owner for the number).
2. Delete the folder. Do **not** do step 4 of the takeover: that is the real takeover.

> **If it goes wrong:** «the passphrase is wrong or the file is damaged»: the colleague has the wrong passphrase, or the newest archive
> is damaged; the runbook (§2o) says how to try an older one. «not signed in»: log in to GitHub on the colleague's PC with the colleague's
> own account. «was not found»: the colleague is not yet a member of the organization.
