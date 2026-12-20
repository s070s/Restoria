# B. dr-deigmatias handover, end to end

Where the site stands (test run 2026-11-16; **the real handover to the Doctor is not done**, B1 to B14 are all still to
do for him): part B was tried end to end with a **mock Doctor**: the Cloudflare and Brevo
accounts of `tester95` play his, `geofferson` plays a patient who signs up. The test run's Owner side was the personal
`gsotiro` login; since 2026-11-19 the Owner's side is the business Cloudflare login (Super Administrator in `tester95`)
and `restoria95`. B3, B4, B5, B6, B8 and the gsotiro part of
B14 are done that way: the site is live at https://dr-deigmatias.tester95.workers.dev (hidden from Google, noindex),
its code in `Restoria-Sites/dr-deigmatias`, attached in the editor, the newsletter working (list 3, template 1 in
tester95's Brevo), form emails to the verified test inbox; the old `gsotiro` Worker is deleted. For the real handover
the same steps run again in **his** accounts (his Cloudflare, his Brevo, his inbox), from B1. Privacy texts are still
placeholders. Rules: no content change without his field-by-field OK; never change his colors; never contact him from
a test. The short tick list is `plans\dr-deigmatias-HANDOVER.md` in `C:\Users\GS\Desktop\handoffs\Restoria\`; the stage list for any client, with the box «dr-deigmatias differs
here», is [`CLIENT-START-TO-END.md`](../../CLIENT-START-TO-END/README.md). He has no contact form and needs none (decision D6); his
newsletter is on and his own Brevo account is still to be set up, after his domain is live.

Two things to know about an attached site (Edit here… («Επεξεργασία εδώ…»)):
- Connect domain… («Σύνδεση τομέα…») and Handover guide… («Οδηγός παράδοσης…») (with Print the handover pack… («Εκτύπωση πακέτου παράδοσης…»)) work only when your editor key reaches the Cloudflare
  account that serves the site's address. Since 2026-11-19 your business login is Super Administrator in `tester95`,
  where the test site runs; at the real handover attach **after** the site runs in his account (B4, B5).
- The Worker must be named like the repository (`dr-deigmatias`): otherwise Upgrade engine… («Αναβάθμιση μηχανής…») stays off.
  Repair publishing… («Επισκευή δημοσίευσης…») and Invite colleagues… («Πρόσκληση συνεργατών…») are never offered for an attached site; invite colleagues by hand (B9).

**The newsletter does not block a publish.** While the column shows and Newsletter list («Λίστα παραληπτών ενημερωτικού») or Email template («Πρότυπο email») is empty,
the editor shows a yellow warning (`newsletter_unconfigured`) and Publish («Δημοσίευση») goes ahead; the sign-up form just
does not work until they exist. His Brevo account is signed up at the meeting (B2 step 3); the list, template and key (B6, B8)
come after the domain (B7).

Before part B: A4, A5, A6, A8 and A21 done (A4, A5, A6 and A21 are done; A8's 2FA is open (step 3 is done)); A19 at least started.

**Before the real handover, in this order** (the test run used the personal `gsotiro` login as the Owner and
`tester95` as the Doctor; the real one uses neither):
1. **The Owner's business Gmail** (a new Google account, not `gsotiro`, not a Hotmail address): **done 2026-11-19.** A4
   made the business Cloudflare login with it, A5 a new `restoria-control-plane` under that login (11 rows, All accounts,
   All zones), A6 saved it in the editor, A21 made the business GitHub user `restoria95`. The old `gsotiro` key and
   everything else of the business in `gsotiro` are gone. **Still open:** 2FA on the business Gmail and on `restoria95` (Cloudflare and GitHub).
2. **His email addresses** (B1): the one he signs in to Cloudflare and Brevo with (a mainstream mailbox he reads), and
   the one that receives his form messages (may be the same).
3. Then B2 to B14 with **his** accounts: Cloudflare (he invites the business login), the Worker moved from `tester95`
   into his account (B4; the test run's tester95 Worker is deleted afterwards like the gsotiro one in B14 step 6), his
   Brevo (the recipe), and the editor attached again to his account (B5).

**Quick checklist for part B**
- [ ] B1 His answers collected
- [ ] B2 Meeting: his accounts and build key
- [x] B3 Repository moved into the organization (done 2026-11-16)
- [ ] B4 Site moved into his account
- [ ] B5 Site attached in your editor
- [ ] B6 Brevo list and template
- [ ] B7 Domain
- [ ] B8 Brevo key and a test sign-up
- [ ] B9 Colleagues in his account
- [ ] B10 His details, texts and form email
- [ ] B11 Lawyer's texts
- [ ] B12 Go public
- [ ] B13 Listings and the failed-build check
- [ ] B14 Close

## In this folder

<!-- docs-index:start -->
- [B1. Collect his answers](01-b1-collect-his-answers.md)
- [B2. Meeting: his accounts and build key](02-b2-meeting-his-accounts-and-build-key.md)
- [B3. Move his repository into the organization](03-b3-move-his-repository-into-the-organization.md)
- [B4. Move the site into his account](04-b4-move-the-site-into-his-account.md)
- [B5. Attach his site in your editor](05-b5-attach-his-site-in-your-editor.md)
- [B6. Brevo list and template](06-b6-brevo-list-and-template.md)
- [B7. Domain](07-b7-domain.md)
- [B8. Brevo key and a test sign-up](08-b8-brevo-key-and-a-test-sign-up.md)
- [B9. Colleagues in his account](09-b9-colleagues-in-his-account.md)
- [B10. His details, texts and form email](10-b10-his-details-texts-and-form-email.md)
- [B11. Lawyer's texts](11-b11-lawyers-texts.md)
- [B12. Go public](12-b12-go-public.md)
- [B13. Listings and the failed-build check](13-b13-listings-and-the-failed-build-check.md)
- [B14. Close](14-b14-close.md)
<!-- docs-index:end -->
