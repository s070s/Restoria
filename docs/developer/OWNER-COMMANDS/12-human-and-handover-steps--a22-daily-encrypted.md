# HUMAN-AND-HANDOVER-STEPS — A22. Daily encrypted client backup

> `npm run client-backup` encrypts it and pushes it every day

> 2. Then in PowerShell:
>
> ```powershell
> cd "C:\Users\GS\Desktop\Dev\Doc Sites\Restoria CMS and Businesses\Restoria"
> npm run client-backup:passphrase
> ```

> 3. **Run the first backup by hand:** `npm run client-backup`.
>    You should now see: `client-backup: restoria-clients-<date>.rcb pushed (…)`; on GitHub the repository shows that one file.
>    If it says the repository was not found or is not private, go back to step 1; if it says the PC is not signed in, run
>    `gh auth login` as `restoria95` (A21 step 4).

> 5. **Try a restore** into a new folder (§2o, «Restore»):
>    `npm run client-restore -- --remote --into "C:\Users\GS\restoria-work\restore-test-daily"`.
>    You should now see: `control-plane.db` and `clients` in that folder; check the clients count with
>    `node scripts/snapshot-database.mjs --check "C:\Users\GS\restoria-work\restore-test-daily\control-plane.db"`. Then delete the folder.
