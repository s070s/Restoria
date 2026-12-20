# Make the Doctor's build key (the editor's side)

Every new site builds with a key made under the **Doctor's own** Cloudflare login, so the Doctor controls it. The
clicks on Cloudflare (his login on your screen, the key's name `restoria-build` and its four permissions) are in
[`owner/HUMAN-AND-HANDOVER-STEPS.md`](../../../HUMAN-AND-HANDOVER-STEPS/README.md), the section about the Doctor's build key
(Create Token → Create Custom Token / Start from scratch; the permissions are added as policies; the token value shows
only once, so copy it then).
When the key is missing, the first publish window says so in two short sentences and has Print the build-key guide… («Εκτύπωση οδηγίας κλειδιού κατασκευής…»)
beside the key field: it prints the same clicks on one sheet (Greek, then English) for the Doctor to follow. In the editor:

1. In the first publish window, paste the key into The Doctor's build key («Κλειδί κατασκευής του ιατρού»). The field is open only when the step
   «Κλειδί κατασκευής του ιστότοπου» needs you (or a key was refused); otherwise it is inside the closed line «Έχω νέο κλειδί από τον ιατρό»
   (I have a new key from the doctor): open that line to replace a key.
2. Press Check key («Έλεγχος κλειδιού») (Enter in the key field does the same; it never starts the publish).
   You should now see: the editor checked the key (active, reaches the account and its Workers) and says so. It
   registers the key as `restoria-build-<folder>` and keeps its value in the editor's encrypted key file (Windows encryption, this user only), so a later key roll or repair needs no new paste.

> **If it goes wrong:** with no pasted key, the step The site's build key («Κλειδί κατασκευής του ιστότοπου») says needs you («χρειάζεται εσάς») with the
> instructions and a link to the API Tokens page: make the key, paste it and run again. A refused key says what to
> fix (it is not accepted, it does not reach the account or lacks «Account Settings: Read», it lacks «Workers Scripts:
> Edit»); see 3.5.
