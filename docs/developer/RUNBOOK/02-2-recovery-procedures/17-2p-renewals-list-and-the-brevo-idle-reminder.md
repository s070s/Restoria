# 2p. Renewals list and the Brevo idle reminder

`npm run renewals` lists every date that can stop a site, without the editor open: the **domain's expiry
date** of every site with a connected domain, with or without a client record (the one «Τομείς» on the dashboard remembers, from the public lookup or typed by you; `.gr` is always typed; a site with no client shows «no client linked») and the
**Brevo key's expiry date** (written on the client's «Πελάτες» record). It reads the editor's data folder (`RESTORIA_DATA_DIR`,
`RESTORIA_SITES_DIR`; `--data`, `--sites`), opens the client list read-only, sends nothing and reads no key file. Exit code 2 when
the data folder, the client list or the sites folder cannot be read, or the sites folder holds no site, or `--data` or `--sites` has no folder after it: check the path in the scheduled task. It prints
the dates already past and those in the next 90 days, and writes all of them, sorted by date, to `data/renewals/renewals.csv`
(opens in Excel). A test with 2,000 clients finishes in about a second.

The Brevo key's date is read from the client's notes: write one line there, for example `Brevo key expires: 2027-03-15`
(the line has «Brevo», the word «λήξη», «expires» or «expiry», and the date as YYYY-MM-DD). A domain with no date
is named, with a hint to open «Τομείς»; a client whose Brevo line has no readable date is named too.
The date's three parts are separated by hyphens and no other digit touches it (`2027-03-15`).

| The list says | Meaning | What to do |
|---|---|---|
| domain, expired or in under 60 days | The domain stops resolving on that date unless renewed | Ask the Doctor to renew (he pays); check that auto-renew is on at his registrar. After he renews, the new date must reach «Τομείς»: for most domains press «Έλεγχος τώρα» (or wait for the weekly check); a `.gr` is never checked by itself, so type the new date with «Αλλαγή…». Until then the list keeps showing the old date as expired |
| Brevo key, expired or soon | The newsletter stops that day until a new key is pasted | Make a new key with the Doctor (newsletter recipe, steps 5 and 6), paste it in «Κλειδί Brevo…», write the new date in his notes |

The report puts what is past or within 60 days under «Act now», and the rest up to 90 days under «Coming». It names every domain and every client whose date is missing.

**Schedule it** like §2n (Task Scheduler, Weekly, Monday 09:10, action
`/c cd /d "<full path of the Restoria folder>" && npm run renewals >> data\renewals\last-run.txt 2>&1`; run it once by hand first). On a packaged copy the redirect points at
`%USERPROFILE%\Restoria-data\data\renewals\last-run.txt`, like §2n.

**The Brevo idle reminder** needs no list and no date. Brevo may close an account after 6 months without a login, and it is not
known whether the Worker's weekly read counts as one. So the site's own weekly cron (`wrangler.jsonc`, Mondays 05:23 UTC) also
sends the Doctor ONE plain Greek email, «Συνδεθείτε μία φορά στο Brevo», on the first Monday of January, May and September
(three a year), decided by the calendar date alone: nothing is stored (no KV, no database, no new binding). It goes through the
`FORM_EMAIL` binding to `FORM_EMAIL_TO` (the same address as the binding's verified destination), like the contact form and the key warning, so it needs the same Email
Service set-up. A site with no Brevo list or key sends nothing, and a refused key sends only its own warning. A site gets it with
its next engine upgrade (the cron line is already there). Code: `src/worker/brevo-idle-reminder.ts`.
