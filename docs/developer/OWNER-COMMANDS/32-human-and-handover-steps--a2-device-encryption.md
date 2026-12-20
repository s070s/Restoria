# HUMAN-AND-HANDOVER-STEPS — A2. Device encryption

Optional: make the scraping worker refuse to run on an unencrypted drive. Do this when you want the worker to stop instead of scraping on a drive that is not encrypted. In PowerShell, set the variable below before you start the worker in that window (it applies to that window only):

`$env:RESTORIA_INGEST_REQUIRE_ENCRYPTED_PROFILE = '1'`
