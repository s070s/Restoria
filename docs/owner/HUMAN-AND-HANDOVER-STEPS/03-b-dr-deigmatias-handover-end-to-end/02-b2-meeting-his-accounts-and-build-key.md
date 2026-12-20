# B2. Meeting: his accounts and build key

In the editor: «Λογαριασμοί και κλειδιά…» → «Λογαριασμός Cloudflare του γιατρού», then «Κλειδί build του γιατρού»
([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)). The hand steps below are the fallback.

Time: 45 minutes, Owner and Doctor together.

1. He signs up and invites you: [Get into the Doctor's Cloudflare account](../01-shared-recipes/02-get-into-the-doctors-cloudflare-account.md).
2. He buys the domain in his name, **with his own card** (decision D5): a `.gr` at a Greek registrar such as Papaki; others in
   Cloudflare **Domains** → **Register domains**. **Auto-renew ON.** A domain is required in every offer. Cloudflare Registrar
   has auto-renew on by default and the purchase form shows a **Renew On** date. The registrar's own emails go to him.
3. He signs up at Brevo with a mainstream mailbox and verifies his mobile: [Set up the Doctor's newsletter (Brevo)](../01-shared-recipes/06-set-up-the-doctors-newsletter-brevo.md)
   step 1 (needed: the column stays; the list, template and key come after the domain, B6 and B8).
4. Send him the ready messages from Handover guide… («Οδηγός παράδοσης…») (account, domain) with Copy («Αντιγραφή»).
5. For a normal client: make his build key on your screen ([Make the Doctor's build key](../01-shared-recipes/01-make-the-doctors-build-key.md)).
   **For dr-deigmatias skip this:** his build token is made in B4 step 5, signed in as him, and he has no
   `restoria-build-<slug>` key.
6. Write down for Accounts («Λογαριασμοί») (see B14): the login (email or username) he uses for Cloudflare, Google, Brevo and the
   registrar, and where he keeps his 2FA and recovery codes. Never a password.
   You should now see: his account lists you as Super Administrator; you hold his Account ID.

The dashboard card Domains («Τομείς») then warns you before the domain expires: at 60, 30 and 7 days and when expired. It reads the
expiry date by itself for `.com` and similar; for a `.gr` you type it. Details: [`EDITOR-GUIDE.md`](../../EDITOR-GUIDE/README.md).
