# Set up the Doctor's newsletter (Brevo)

In the editor: «Λογαριασμοί και κλειδιά…» → «Newsletter με Brevo» (and «Ανανέωση κλειδιού Brevo» for a new key later;
[2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)). The hand steps below are the fallback.

Optional, off by default (decision D7). Off means the newsletter section is hidden and there is **no** Brevo account, key
or step. When he wants it: step 1 at the sign-up visit, the rest **after the domain is live**, with the mail set up as in
[Mail for a newsletter client](07-mail-for-a-newsletter-client.md). Time: 30 minutes, about 10 of them his (sign-up and phone check). Clicked
through end to end on 2026-11-16 with the test Doctor (sign-up to a confirmed contact in his list).

**Quick checklist**
- [ ] His Brevo account (Free plan), email and mobile verified
- [ ] A contact list (note its number)
- [ ] The confirmation template, active, tag `optin` (note its number)
- [ ] Both numbers in the editor
- [ ] His API key pasted into Brevo key… («Κλειδί Brevo…»), then one Publish («Δημοσίευση»)
- [ ] A test sign-up confirmed, the address in his list

**Settings for every real client**

| Setting | Value | Why |
|---|---|---|
| Brevo login | the Doctor's own **mainstream** mailbox (Gmail, Outlook or his office address) | Brevo refused the small provider `atomicmail.io` at sign-up |
| Plan | **Free** | about 300 emails a day; check Brevo's pricing page before promising more |
| Phone check | **his** mobile (+30), SMS code typed by him | Brevo allows no API key and no sending before it |
| Approval | wait until Brevo has approved the new account | Brevo checks a new account before it can send: hours to days (unverified: how long) |
| List name | `<site> newsletter`, e.g. `dr-deigmatias newsletter` | one list per site |
| Template | [`brevo-doi-template.html`](../../brevo-doi-template.html) with his details; tag `optin`; status Active | the site sends Brevo the template number; the button must link to `{{ params.DOIurl }}` |
| Sender | name = the office («Ιατρείο …»), email = `info@<domain>`, with the domain authenticated in Brevo | Gmail, Yahoo and Outlook bulk-sender rules: Brevo shows «Freemail domain is not recommended» for a Gmail or Outlook sender. Before the domain is authenticated Brevo sends as `…@brevosend.com` (the test run's test mail still reached the inbox) |
| API key name | `<site> site`, e.g. `dr-deigmatias site` | tells the keys apart |
| API key access | **Restricted**, **Contacts → All** only (the Contacts row offers only None, Read and All since 2026-12; Read cannot add a contact), everything else **None** | the site only adds a contact by double opt-in; proven enough by the test |
| API key expiry | the **longest** offered (or none, if offered); write the date into his Clients («Πελάτες») notes as one line, e.g. `Brevo key expires: 2027-03-15` (a terminal command lists it: [the command](../../../developer/OWNER-COMMANDS/07-human-and-handover-steps--set-up-the-doctors.md)) | the newsletter stops on that date until a new key is pasted; the site warns him by email |
| IP blocking («Activate for API keys») | **Off** | Cloudflare's addresses change; blocking would refuse every sign-up |

**Brevo deletes a key that has not been used for 90 days**, whatever its expiry date. Nobody checks keys by hand: the
site's Worker uses the key every Monday by itself (a read of its list), so it never sits idle, and if Brevo ever refuses
the key (deleted, expired) the site emails the Doctor's form inbox «Το ενημερωτικό δελτίο του ιστότοπου σταμάτησε»,
weekly until fixed, asking him to contact you. That mail is sent from `no-reply@<Τομέας>` and works only once
**Email Service → Email Sending** is onboarded for the domain (decisions D8 and D9): do that the day the domain goes live,
see [Mail for a newsletter client](07-mail-for-a-newsletter-client.md). Then make a new key with him (steps 5 and 6). Tell him this at the
handover. Three times a year (first Monday of January, May, September) the same Monday run also emails him
«Συνδεθείτε μία φορά στο Brevo», asking him to log in to Brevo once so the account is not closed for being idle
(runbook §2p). The Monday run is `triggers.crons` in the site's `wrangler.jsonc` (about 05:23 UTC), applied by every deploy;
Brevo being down or slow only writes a log line. A site made before this gets the trigger with its next engine upgrade (the
plan lists `wrangler.jsonc triggers.crons[0]: προστίθεται`); dr-deigmatias, whose `wrangler.jsonc` the upgrade script keeps,
gets the line by hand. Cloudflare's free plan allows 5 cron triggers per account: one per site Worker, so at most 5 sites in
one account (a Doctor's account holds one).

1. **He does:** https://www.brevo.com → **Sign up free** → his email and a password → the code Brevo emails him. Profile
   form: Website = the site's address (the workers.dev one until the domain), Organization name = the office name,
   the marketing box as he likes → **Continue** → **Free** plan. Phone: his mobile after **+30** → **Send code by text
   message** → the code.
   You should now see: the Brevo dashboard. Write his Brevo login into Accounts («Λογαριασμοί») (never the password).
2. **List:** left menu **CRM** → **Contacts** → **Lists** (`app.brevo.com/contact/list-listing`) → **Create a list** →
   name it → **Create**.
   You should now see: the list with its number (`#3` in the test; also after `/lists/` in the address bar).
3. **Template:** **Templates** (`app.brevo.com/templates/listing`) → **Create template** → **Email**. Sender name: the
   office; Sender email: `info@<domain>` (set up as in [Mail for a newsletter client](07-mail-for-a-newsletter-client.md); before that the
   warning «Your domain is not authenticated… [@brevosend.com]» is expected);
   Subject «Επιβεβαιώστε την εγγραφή σας στο ενημερωτικό δελτίο»; Preview text «Ένα κλικ και είστε μέσα. / One click
   to confirm.»; tag `optin`. Content: the HTML code editor → paste `brevo-doi-template.html` with his name, specialty,
   address and phone in place of the «…» marks → save → **activate** it.
   You should now see: the template listed as Active with its number (`#1` in the test).
4. **Editor:** Site settings («Ρυθμίσεις ιστότοπου») → card Forms («Φόρμες») → «Newsletter» (shown only while the site shows a newsletter form) → Newsletter list («Λίστα παραληπτών ενημερωτικού») and Email template («Πρότυπο email») → Close («Κλείσιμο»).
   Show the form with a «Newsletter» section on a page, or the footer column (Site settings («Ρυθμίσεις ιστότοπου») → Header & footer («Κεφαλίδα & υποσέλιδο»)). Until the list and the template are set, Publish («Δημοσίευση») only warns (`newsletter_unconfigured`) and goes ahead; the form does not work.
   You should now see: the amber newsletter line gone.
5. **API key, he or you on his account:** his name (top right) → **SMTP & API** → **API keys & MCP**
   (`app.brevo.com/settings/keys/api`) → **Generate API key** → the settings in the table → copy it (shown once). Never
   paste it into a chat, a file or an email.
6. **Editor:** the site row's «⋯» → Brevo key… («Κλειδί Brevo…») (needs Domain («Τομέας») and your key's Turnstile · Edit; do it
   **after** «Τομέας» holds the domain, because the Turnstile widget's hostname is whatever «Τομέας» held when the key was
   saved; if it was saved earlier, add the hostname in Cloudflare dashboard → Application security → Turnstile → the widget →
   Hostname management) → paste → Save («Αποθήκευση»). The editor first checks the key with Brevo itself: a key Brevo does not
   accept («Το Brevo δεν δέχτηκε το κλειδί…») is not saved, and the box says what to check (all of the key copied, or an address blocked in Brevo).
   You should now see: the field empties and a short line **inside the dialog** confirms the save (easy to miss); the
   editor also made the Turnstile check. Close the dialog. Then Publish («Δημοσίευση»): the plan lists only the
   Brevo/Turnstile settings (and, on a first editor publish, `content/page-dates.json`).
   **Check the secrets:** in his Cloudflare, Workers & Pages → the Worker → Settings → **Variables and Secrets** must list
   `TURNSTILE_SECRET_KEY` and `BREVO_API_KEY` (names only; the values stay hidden). Without `TURNSTILE_SECRET_KEY` the
   contact form takes no message (its page says the form will be enabled soon) and the newsletter shows «unavailable»; secrets do not move when a site moves to another Cloudflare account.
7. **Test, after the build is live:** on the live site's footer sign up with **your own** or a test patient's address
   (never his or a real patient's) → the site says «Σας στείλαμε ένα email…» → open that inbox → **Επιβεβαίωση
   εγγραφής**.
   You should now see: the link opens the site; Brevo → Contacts shows the address in the list. Then open Cloudflare
   dashboard → Application security → Turnstile («Turnstile widgets» list): the widget must not show «Siteverify isn't being
   called for <host> forms».

> **If it goes wrong:** the Turnstile box under the email field says «Unable to connect to website» on a local copy
> (`localhost`): normal, the check works only on the site's own address. «Η εγγραφή δεν είναι διαθέσιμη αυτή τη στιγμή»
> on the live site: the list, template or key is missing, or the key expired or was deleted: make a
> new key (step 5) and paste it again (step 6). No email: check spam, and that the template is Active.

**Sign-up asks for the email only** (Owner decision 2026-11-16): the confirmation needs nothing else, his privacy text
says only the email is kept, and fewer fields mean more sign-ups. A name field would only allow greetings by name.
