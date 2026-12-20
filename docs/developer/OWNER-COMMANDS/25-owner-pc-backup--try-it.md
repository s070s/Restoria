# OWNER-PC-BACKUP — Try it

1. Back up into a test folder, keeping 2 archives. In PowerShell, from the `Restoria` folder, run the command below and type a test password twice (do not use your real one). It should end with `integrity ok; clients: N`.

   `npm run backup -- -Destination "C:\Users\GS\restoria-work\backup-test" -Keep 2`

2. Run the same command twice more. The folder should never hold more than 2 archives.

3. Check the database by hand. Extract `control-plane.db` from the newest archive, then run the command below on that file. It should print the same `integrity ok` line and the same number of clients as in step 1.

   `node scripts/snapshot-database.mjs --check <that file>`

4. Delete the test folder.
