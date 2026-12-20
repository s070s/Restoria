# OWNER-ACCOUNTS — What is private to the Owner

The Owner's PC backup is encrypted and goes to the USB stick. The password lives in the password manager only and is typed at each run. Run it from the `Restoria` folder:

`npm run backup`

For the restore steps see `RUNBOOK` §2f. After adding a site, run the backup once more (ACCESS-MODEL §0b item 12).

In `restoria-ingest`, a prospect's data older than its keep time (prospects 12 months after their last scrape, raw page extras 90 days) is removed by this command, run in the `restoria-ingest` folder:

`npm run purge`
