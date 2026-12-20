# 3.13 The trash and the live site

Deleting a site from the editor deletes only the copy on this computer. The live site stays online on Cloudflare (or
stays offline, if it was). To close the live site too, choose Hide from the public… («Απόκρυψη από το κοινό…») from the row «⋯» **before** you delete
it. The same holds for Delete forever («Οριστική διαγραφή») and Empty trash («Άδειασμα κάδου») in the trash: they never touch the live site, its
Cloudflare Worker or its GitHub copy. To remove a test or abandoned site completely (Worker, domain, build key,
repository), follow `RUNBOOK.md` §2m, "Remove a test or abandoned site completely".
