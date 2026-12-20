# If the client wants a contact form (optional)

In the editor: «Λογαριασμοί και κλειδιά…» → «Email του τομέα» (steps 1 and 2 below) and «Διευθύνσεις του Turnstile»
([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Off by default (decision D6): dr-deigmatias has none and needs none. While «Αποστολή φορμών» is off every submission gets
`503 delivery_disabled`: that is the normal state of a site without a form. The order matters, because each step needs the
one before (the older advice "test first, then switch on" cannot work). (Checked against Cloudflare's help pages 2026-10-30, not clicked.)

1. **Destination address verified, at the sign-up visit:** **Compute** → **Email Service** → **Email Routing** →
   **Destination Addresses** → his address → he clicks **Verify email address**. Destination addresses belong to the
   account, not to a domain, so this works before the domain exists.
2. **After the domain is connected:** **Email Service** → **Email Sending** → **Onboard Domain** (step 2 of
   [Mail for a newsletter client](07-mail-for-a-newsletter-client.md)).
3. **The recipient:** type the verified address in Site settings («Ρυθμίσεις ιστότοπου») → Forms
   («Φόρμες») → «Φόρμα επικοινωνίας» → «Παραλήπτης φόρμας» (or it comes from the Word import's «Email παραλαβής μηνυμάτων»); empty
   means «Email επικοινωνίας» is used. Publish («Δημοσίευση») writes it into `wrangler.jsonc`
   `send_email[0].destination_address` (singular: the plural form loses the 25 MiB attachment limit) and `vars.FORM_EMAIL_TO`: no commit by the agent. A destination already set by hand in `wrangler.jsonc` stays
   unless «Παραλήπτης φόρμας» is filled, and the next publish copies it into `FORM_EMAIL_TO`.
4. Site settings («Ρυθμίσεις ιστότοπου») → Identity («Ταυτότητα») → Domain («Τομέας») = the domain.
5. **The Turnstile widget exists** for that hostname (Cloudflare dashboard → Application security → Turnstile). The editor makes
   it in Brevo key… («Κλειδί Brevo…»): with the Brevo key for a newsletter, or alone with **«Μόνο έλεγχος Turnstile»**
   (Turnstile check only) for a contact form without a newsletter (needs Domain («Τομέας») and your key's Turnstile · Edit).
   The free plan allows 20 widgets per account and 10 hostnames per widget.
6. Switch «Αποστολή φορμών» on (Site settings → Forms («Φόρμες»)) and Publish («Δημοσίευση»).
7. Test with **your own** address. You should now see: your mail in the Doctor's inbox; a submission without Turnstile is
   refused (`403`). If the test fails, switch it off again and publish.

On the free plan the form can send only to a verified destination (his own inbox): never put a visitor's address as a
recipient. Brevo is for the newsletter only.
