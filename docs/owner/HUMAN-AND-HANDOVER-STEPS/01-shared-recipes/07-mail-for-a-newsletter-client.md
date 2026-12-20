# Mail for a newsletter client

In the editor: «Λογαριασμοί και κλειδιά…» → «Email του τομέα» (forwarding of `info@` and sending from the domain) and
«Εγγραφές DKIM» (the provider's DKIM records; [2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Only when the newsletter is on (decisions D8 and D9). Done the day the domain goes live. Click paths marked
**unverified** have not been clicked on a live domain: confirm them on the first real setup.

Why: Gmail, Yahoo and Outlook apply bulk-sender rules, and Brevo shows «Freemail domain is not recommended» for a Gmail or
Outlook sender. So the sender is `info@<domain>`, the domain is authenticated in Brevo, and there is no mailbox to run: the
address forwards to the Doctor's own inbox.

**Stop first:** Email Routing replaces the domain's MX records. Only do it when the domain has no mailbox of its own (a new
client gets none). If he has one, stop and ask.

**Quick checklist**
- [ ] Email Routing forwards `info@<domain>` to his inbox
- [ ] Email Sending is onboarded for the domain
- [ ] The domain is authenticated in Brevo
- [ ] The sender `info@<domain>` is added and verified

1. **Email Routing** (his Cloudflare, domain «Active»): **Compute** → **Email Service** → **Email Routing** → onboard the
   domain (its own button) → create the custom address `info` → destination = his Gmail or Outlook address, already
   verified under **Destination Addresses** (unverified).
   You should now see: a test mail to `info@<domain>` reaches his inbox.
2. **Email Sending:** **Compute** → **Email Service** → **Email Sending** → **Onboard Domain** → the domain → review the MX,
   SPF, DKIM and DMARC records → **Done** (5 to 15 minutes, up to 24 hours). The page appears only after the domain is in the
   account. Email Routing has its own, separate onboarding button; sending needs this one. It lets the site send the
   «newsletter stopped» warning (and the contact form, if he has one).
   You should now see: the domain listed as onboarded.
3. **Brevo domain:** Brevo → **Senders, Domains & Dedicated IPs** → tab **Domains** → **Add a domain** → type the domain →
   Brevo lists DNS records → add each in Cloudflare (the domain → **DNS** → **Records**; CNAME records DNS only) → back in
   Brevo press **Authenticate** (unverified).
   You should now see: the domain shown as authenticated.
4. **Sender:** tab **Senders** → **Add sender** → name = the office, email = `info@<domain>` → Brevo mails a code to that
   address, which arrives in his inbox through step 1 → type it.
   You should now see: the sender verified.
