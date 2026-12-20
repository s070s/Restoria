# 8. Sale: the Doctor's own accounts and services

In the editor: «Λογαριασμοί και κλειδιά…» → «Αγορά τομέα» (the domain), «Email του τομέα» (the forwarding) and
«Newsletter με Brevo» ([2.18](../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Who: the Owner. The Doctor is **invited, never handed a transfer** ([`ACCESS-MODEL.md` §2](../../developer/ACCESS-MODEL/03-2-rules.md)):

- **GitHub:** the site's repository stays in the business organization. The Doctor needs no GitHub account; if he asks
  for the source, add him as a collaborator with role **Read**. Never transfer the repository while we serve the site: it
  would take it out of the organization and break the Workers Builds connection. At an exit it is moved on purpose
  ([`TAKEOVER.md`](../../developer/TAKEOVER/README.md)).
- **Cloudflare:** the site already has its own account (stage 4). Extra office people get
  a role that **cannot deploy code**, never Administrator, invited by hand ([`ACCESS-MODEL.md` §9](../../developer/ACCESS-MODEL/10-9-extra-office-people-in-the-doctors-cloudflare.md)).
  No key of ours lives there.
- **Domain registrar:** Cloudflare Registrar for non-`.gr`; a Greek registrar for `.gr` (2-year blocks: buy enough to
  cover the prepaid term). Registrant = the Doctor.
- **Email:** no hosted mailbox: he keeps his existing one, and Cloudflare Email Routing forwards `info@domain` to it (for a
  newsletter client this is the standard, set up the day the domain goes live). The contact form is **optional and off by
  default**; when it is on it is sent by Cloudflare Email Service (the Worker's `send_email` binding). Brevo serves the
  newsletter only, which is also optional: off means no Brevo account, key or step. Existing sites keep the mailbox they
  have; new clients get none.
- **Cal.com** is an optional extra, set up only when the Doctor says yes.

## Contact form (optional)

Off by default: a client gets a contact form only when he asks for one (dr-deigmatias has none and needs none). While it is
off the form answers `503 delivery_disabled`, which is the normal state of a site without one. The order matters, because
each step needs the one before; the clicks are in
[`owner/HUMAN-AND-HANDOVER-STEPS.md`](../HUMAN-AND-HANDOVER-STEPS/README.md) «If the client wants a contact form (optional)».

**Quick checklist**
- [ ] The Doctor's destination address is verified (at the sign-up visit)
- [ ] The domain is connected (stage 9) and the sending domain is onboarded (Email Sending)
- [ ] «Παραλήπτης φόρμας» holds the verified address (or it came from the import) and the site is published
- [ ] «Τομέας» is the domain and the Turnstile widget for that hostname exists
- [ ] Delivery switched on, published, then a real test with **your** address

The form posts to the site's own Worker, which checks Turnstile and sends one notification email through Cloudflare Email
Service to one verified address. Nothing is stored. (Checked against Cloudflare's help pages 2026-10-30, not clicked.) On the
free plan the form can only send to a verified destination address (the Doctor's own inbox), which is exactly what we need;
never put a visitor's address as a recipient.

The steps, in order, with their clicks on Cloudflare's pages and in the editor, are in
[`HUMAN-AND-HANDOVER-STEPS.md`](../HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/08-if-the-client-wants-a-contact-form-optional.md).

## Newsletter (Brevo)

**Quick checklist**
- [ ] A Brevo account in the Doctor's name
- [ ] A contact list (note its number)
- [ ] A Double Opt-In template (note its number)
- [ ] Newsletter list («Λίστα παραληπτών ενημερωτικού») and Email template («Πρότυπο email») filled in the editor
- [ ] An API key pasted into Brevo key… («Κλειδί Brevo…»)
- [ ] A test sign-up with your own address

The newsletter is optional (off means no Brevo account, key or step). Do it after the domain is live, with the mail set up
the same day (Email Routing, Email Sending, the domain authenticated in Brevo, sender `info@<domain>`: decisions D8 and D9). A
new Brevo account must be approved before it can send, so sign up at the sign-up visit. Brevo serves the newsletter signup
only; the contact form does not use it. The clicks, the settings for real clients
(API key Restricted with Contacts → All only, no expiration, IP blocking off) and the ready template are in
[`owner/HUMAN-AND-HANDOVER-STEPS.md`](../HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/06-set-up-the-doctors-newsletter-brevo.md) «Set up the Doctor's newsletter (Brevo)»
(clicked through end to end on 2026-11-16). Until the list, the template and the key are set the form tells visitors «Η εγγραφή δεν είναι διαθέσιμη αυτή τη στιγμή».

**The key is kept alive by itself** (Brevo deletes a key unused for 90 days): the site's Worker uses it once a week and
emails the Doctor when Brevo refuses it. The details, and what to do then, are in the same section.

Brevo's free plan sends about 300 emails a day; check its pricing page before promising more.

## Booking (Cal.com), only on a yes

1. Create a Cal.com account for the Doctor (his email), with one "Appointment" event type per service or duration, and
   connect his calendar.
2. In the editor: the site row «⋯» → Export quickstart file… («Εξαγωγή αρχείου γρήγορης έναρξης…»); in the file fill Cal.com username («Όνομα χρήστη Cal.com») and Cal.com event type («Τύπος ραντεβού Cal.com»); then row «⋯» → Update from quickstart file… («Ενημέρωση από αρχείο γρήγορης έναρξης…») → choose it → Apply («Εφαρμογή») ([`EDITOR-GUIDE.md` §2.17](../EDITOR-GUIDE/04-2-everyday-work/19-217-quickstart-file-αρχείο-γρήγορης-έναρξης.md)). At intake the Doctor can fill the same two lines in his quickstart file.
3. On a no, set nothing: no booking widget shows. A doctor with a DoctorAnytime profile uses that link instead.

The free plan has one user and unlimited event types; Cal.com branding shows on the public booking page.
