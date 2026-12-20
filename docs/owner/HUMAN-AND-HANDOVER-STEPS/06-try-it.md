# Try it

Use the **test Doctor's** accounts and a free test domain. Never a real Doctor's domain or accounts.

**A free test domain.** DigitalPlat FreeDomain (https://dash.domain.digitalplat.org): it asks you to star its GitHub
repository first; then register for example `<name>.dpdns.org`, enter the two Cloudflare nameservers, and wait for «Active».
Cloudflare's list may keep saying «Invalid nameservers» for a while; that is stale, ignore it.

## Remove a test site completely

The editor's Move to trash… («Μεταφορά στον κάδο…») removes only this computer's copy (it goes to Trash («Κάδος»)); the live site stays online. Full removal:

**Quick checklist**
- [ ] Worker and domain removed in the test Doctor's Cloudflare
- [ ] The build key deleted
- [ ] The GitHub repository deleted
- [ ] The test domain released
- [ ] The site removed in the editor

1. Cloudflare, the **test Doctor's** account: Workers & Pages → the Worker → Settings → **Delete**; Domains → the domain →
   «Remove site from Cloudflare».
2. Cloudflare, the **test Doctor's** profile: My Profile → API Tokens → `restoria-build` → **Delete** (the editor registered it in the Worker's Builds settings as
   `restoria-build-<folder>`). (On a site made
   before the Doctor's own keys, the key `restoria-deploy-<folder>` is in the **Owner's** profile.)
3. GitHub: `Restoria-Sites/<folder>` → Settings → Danger Zone → **Delete this repository** (or from a terminal: [the command](../../developer/OWNER-COMMANDS/18-human-and-handover-steps--remove-a-test-site.md)).
4. The registrar: release the test domain.
5. The editor: the site row's «⋯» → Move to trash… («Μεταφορά στον κάδο…»), then More («Περισσότερα») → Trash («Κάδος») → Delete forever («Οριστική διαγραφή»).
   You should now see: nothing of the test site left in Cloudflare, GitHub or the editor's Trash («Κάδος»). Short version for
   emergencies: [`../developer/RUNBOOK.md`](../../developer/RUNBOOK/README.md) §2m.

## Exercises

The two test sites T1 and T2 ([`CLIENT-START-TO-END.md`](../CLIENT-START-TO-END/README.md) row 0.10) are made from the Restoria quickstart
templates and run through exercises 1 and 2, each with its own test Doctor accounts.

1. **The Doctor's build key on a test account.** Log in as the test Doctor in a private window, make the key as in
   [Make the Doctor's build key](01-shared-recipes/01-make-the-doctors-build-key.md), paste it into First publish… («Πρώτη δημοσίευση…») of a test site and press
   Check key («Έλεγχος κλειδιού»), then Publish («Δημοσίευση»). Note whether the build log asks for more permissions. — *Correct looks like:* the
   editor accepts the key, the build passes and the card says «Δημοσιευμένος» (with its tick); the answer to the permission question is
   written down in "Make the Doctor's build key".
2. **A free test domain end to end.** Register a DigitalPlat domain, onboard it in the test Doctor's Cloudflare, enter the
   nameservers, run Connect domain… («Σύνδεση τομέα…»), then check HTTPS and workers.dev. Then add a destination email under Email Routing and
   a Turnstile widget. — *Correct looks like:* `http://` lands on `https://`, the workers.dev address answers 404, the
   destination shows "Verified" and the widget shows a sitekey.
3. **Remove it all.** Follow "Remove a test site completely" above. — *Correct looks like:* the Worker, key, repository and
   domain are gone and the site is no longer in Trash («Κάδος»).
