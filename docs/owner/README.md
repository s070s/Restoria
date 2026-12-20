# Owner manuals — start here

Last checked: 2026-11-12

For the Owner and a colleague. This page is the one place to start: it says which manual to open, in which order, and
what to try. The tables at the end list every manual of every project.

Names: **Owner** = us (the Owner and a colleague). **Doctor** = the client.

Languages: the Owner manuals and the editor guide are English. `ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ.md` (everyday editing) is Greek and
Restoria-only. `ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md` is the Doctor's own short Greek page.

Upgrading a site's engine (one site, all sites, a stop on page differences, going back): the numbered steps are in
[Upgrade engine… (one site)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/10-upgrade-engine-αναβάθμιση-μηχανής-one-site.md#upgrade-one-site).

## Start here — one reading path per reader

### The Owner or a colleague

| Step | Open | Why |
|---|---|---|
| 1. First day (about 1 hour) | [`EDITOR-QUICKSTART.md`](EDITOR-QUICKSTART/README.md), "First day, step by step" | Start the editor, make a test site from the example, change it, delete it. Needs no account. |
| 2. Your own set-up (once) | [`HUMAN-AND-HANDOVER-STEPS.md`](HUMAN-AND-HANDOVER-STEPS/README.md), part A (A4 to A6, A8, A15) | Your Cloudflare login and key, the GitHub organization, the monthly backup. Nothing is published before this. In the editor, «Λογαριασμοί και κλειδιά…» → «Πρώτη ρύθμιση της επιχείρησης» (or «Νέος υπολογιστής») does these account steps as one run: [2.18 Accounts and keys](EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md). |
| 3. Everyday | [`EDITOR-GUIDE.md`](EDITOR-GUIDE/README.md) sections 2.2 to 2.10; in Greek [`ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ.md`](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/README.md) "3 συχνές αλλαγές" and ["Δημοσίευση"](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/01-δημοσίευση.md) | Edit, preview, save, publish. Read the part you need; it is a look-up guide. |
| 4. A new client | [`CLIENT-START-TO-END.md`](CLIENT-START-TO-END/README.md) (the one checklist, stages 0 to 9), then [`CLIENT-DELIVERY-PLAYBOOK.md`](CLIENT-DELIVERY-PLAYBOOK/README.md) (stages 1–11, from the [quick checklist of all stages](CLIENT-DELIVERY-PLAYBOOK/01-quick-checklist-of-all-stages.md)), then [`EDITOR-GUIDE.md`](EDITOR-GUIDE/README.md) 2.17 (the quickstart file: the Doctor fills one file, you import it), 2.1 and 2.10, then [`HUMAN-AND-HANDOVER-STEPS.md`](HUMAN-AND-HANDOVER-STEPS/README.md) part C | Who brings what, the order of the process, the editor clicks, the clicks on outside websites. |
| 5. Handover | [`EDITOR-GUIDE.md`](EDITOR-GUIDE/README.md) 2.13, then [`../developer/ACCESS-MODEL.md`](../developer/ACCESS-MODEL/README.md) §0b, then [`HUMAN-AND-HANDOVER-STEPS.md`](HUMAN-AND-HANDOVER-STEPS/README.md) part B (dr-deigmatias only) | The guide and the pack, the yes/no check, the one site that is handed over by hand. The editor runs the whole handover as «Λογαριασμοί και κλειδιά…» → «Παράδοση ιστότοπου» ([2.18](EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)). |
| 6. When something breaks | [`EDITOR-GUIDE.md`](EDITOR-GUIDE/README.md) section 3 (message, then fix), then [`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) section 2 (2a rollback, 2g refused command, 2l slow publish, 2f lost PC, 2k a client leaves) | Section 3 covers what the editor shows; the runbook covers emergencies. |
| 7. Who owns what | [`../developer/ACCESS-MODEL.md`](../developer/ACCESS-MODEL/README.md) §0, and your own accounts in [`OWNER-ACCOUNTS.md`](OWNER-ACCOUNTS/README.md) | Which account belongs to whom, and why. Keys, colleagues and the organization settings are done in the editor under «Λογαριασμοί και κλειδιά…» ([2.18](EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)). |

### The Doctor

Only [`../doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md`](../doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md): "Πώς ζητάτε μια αλλαγή", then "Οι λογαριασμοί σας και η ανάκτησή τους",
then "Το ενημερωτικό δελτίο", then "Υποστήριξη". The Doctor never reads the Owner manuals.

### A developer

[`../developer/DEVELOPER-GUIDE.md`](../developer/DEVELOPER-GUIDE/README.md), then [`../developer/DEVELOPER-MANUAL.md`](../developer/DEVELOPER-MANUAL/README.md), then
[`../developer/TAKEOVER.md`](../developer/TAKEOVER/README.md) (taking over a site), then [`../developer/CONTENT-SCHEMA.md`](../developer/CONTENT-SCHEMA/README.md), then
[`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) section 4 (security) and [`../developer/ACCESS-MODEL.md`](../developer/ACCESS-MODEL/README.md) §4 and §10.
Other projects: `restoria-ingest\MANUAL.md`, `intake-form\README.md`.

## In this folder

<!-- docs-index:start -->
- [Client delivery playbook — from first contact to a handed-over site](CLIENT-DELIVERY-PLAYBOOK/README.md)
  - [Quick checklist of all stages](CLIENT-DELIVERY-PLAYBOOK/01-quick-checklist-of-all-stages.md)
  - [Before the first client — once per computer](CLIENT-DELIVERY-PLAYBOOK/02-before-the-first-client--once-per-computer.md)
  - [1. First contact and qualification](CLIENT-DELIVERY-PLAYBOOK/03-1-first-contact-and-qualification.md)
  - [2. Gather the facts](CLIENT-DELIVERY-PLAYBOOK/04-2-gather-the-facts.md)
  - [3. Quote](CLIENT-DELIVERY-PLAYBOOK/05-3-quote.md)
  - [4. The sign-up visit: the Doctor's Cloudflare account and build key](CLIENT-DELIVERY-PLAYBOOK/06-4-the-sign-up-visit-the-doctors-cloudflare-account.md)
  - [5. Create the site from the client's details](CLIENT-DELIVERY-PLAYBOOK/07-5-create-the-site-from-the-clients-details.md)
  - [6. First publish](CLIENT-DELIVERY-PLAYBOOK/08-6-first-publish.md)
  - [7. Show the prospect (unlisted)](CLIENT-DELIVERY-PLAYBOOK/09-7-show-the-prospect-unlisted.md)
  - [8. Sale: the Doctor's own accounts and services](CLIENT-DELIVERY-PLAYBOOK/10-8-sale-the-doctors-own-accounts-and-services.md)
  - [9. Attach the domain, flip indexing on](CLIENT-DELIVERY-PLAYBOOK/11-9-attach-the-domain-flip-indexing-on.md)
  - [10. Handover and credential sheet](CLIENT-DELIVERY-PLAYBOOK/12-10-handover-and-credential-sheet.md)
  - [11. After the handover: changes, publishing, support](CLIENT-DELIVERY-PLAYBOOK/13-11-after-the-handover-changes-publishing-support.md)
  - [Try it](CLIENT-DELIVERY-PLAYBOOK/14-try-it.md)
- [Client start to end — the one checklist](CLIENT-START-TO-END/README.md)
  - [Stage 0. Owner setup (once, before the first client)](CLIENT-START-TO-END/01-stage-0-owner-setup-once-before-the-first-client.md)
  - [Stage 1. Sale and intake](CLIENT-START-TO-END/02-stage-1-sale-and-intake.md)
  - [Stage 2. The sign-up visit (about 45 minutes, the Doctor types every password)](CLIENT-START-TO-END/03-stage-2-the-sign-up-visit-about-45-minutes-the.md)
  - [Stage 3. Build in the editor](CLIENT-START-TO-END/04-stage-3-build-in-the-editor.md)
  - [Stage 4. The domain](CLIENT-START-TO-END/05-stage-4-the-domain.md)
  - [Stage 5. Mail, newsletter and (optional) contact form](CLIENT-START-TO-END/06-stage-5-mail-newsletter-and-optional-contact-form.md)
  - [Stage 6. Go public](CLIENT-START-TO-END/07-stage-6-go-public.md)
  - [Stage 7. Listings](CLIENT-START-TO-END/08-stage-7-listings.md)
  - [Stage 8. Handover](CLIENT-START-TO-END/09-stage-8-handover.md)
  - [Stage 9. After the handover](CLIENT-START-TO-END/10-stage-9-after-the-handover.md)
  - [Box: dr-deigmatias (an attached site) differs here](CLIENT-START-TO-END/11-box-dr-deigmatias-an-attached-site-differs-here.md)
- [Editor guide — using Restoria every day](EDITOR-GUIDE/README.md)
  - [How to read it](EDITOR-GUIDE/01-how-to-read-it.md)
  - [Contents](EDITOR-GUIDE/02-contents.md)
  - [1. Starting and stopping](EDITOR-GUIDE/03-1-starting-and-stopping.md)
  - [2. Everyday work](EDITOR-GUIDE/04-2-everyday-work/README.md)
    - [2.1 Make a new site](EDITOR-GUIDE/04-2-everyday-work/01-21-make-a-new-site.md)
    - [2.2 Open and edit a site](EDITOR-GUIDE/04-2-everyday-work/02-22-open-and-edit-a-site/README.md)
      - [Open a site](EDITOR-GUIDE/04-2-everyday-work/02-22-open-and-edit-a-site/01-open-a-site.md)
      - [A tour in six clicks](EDITOR-GUIDE/04-2-everyday-work/02-22-open-and-edit-a-site/02-a-tour-in-six-clicks.md)
      - [Make a box and reuse it (try it)](EDITOR-GUIDE/04-2-everyday-work/02-22-open-and-edit-a-site/03-make-a-box-and-reuse-it-try-it.md)
      - [First use (try it)](EDITOR-GUIDE/04-2-everyday-work/02-22-open-and-edit-a-site/04-first-use-try-it.md)
      - [Change a font](EDITOR-GUIDE/04-2-everyday-work/02-22-open-and-edit-a-site/05-change-a-font.md)
    - [2.3 Photos](EDITOR-GUIDE/04-2-everyday-work/03-23-photos.md)
    - [2.4 Pages and their SEO](EDITOR-GUIDE/04-2-everyday-work/04-24-pages-and-their-seo.md)
    - [2.5 Legal details (footer)](EDITOR-GUIDE/04-2-everyday-work/05-25-legal-details-footer.md)
    - [2.6 Hide the site from search engines (or show it)](EDITOR-GUIDE/04-2-everyday-work/06-26-hide-the-site-from-search-engines-or-show-it.md)
    - [2.6a Greek only: turn off the English version](EDITOR-GUIDE/04-2-everyday-work/07-26a-greek-only-turn-off-the-english-version.md)
    - [2.7 Update the review counts](EDITOR-GUIDE/04-2-everyday-work/08-27-update-the-review-counts.md)
    - [2.7a Translate the empty English texts](EDITOR-GUIDE/04-2-everyday-work/09-27a-translate-the-empty-english-texts.md)
    - [2.8 History of versions](EDITOR-GUIDE/04-2-everyday-work/10-28-history-of-versions.md)
    - [2.9 Rename, copy, delete, restore](EDITOR-GUIDE/04-2-everyday-work/11-29-rename-copy-delete-restore.md)
    - [2.10 Publishing](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/README.md)
      - [How every publishing command works](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/01-how-every-publishing-command-works.md)
      - [The progress box](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/02-the-progress-box.md)
      - [Make the Doctor's build key (the editor's side)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/03-make-the-doctors-build-key-the-editors-side.md)
      - [First publish (once per site)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/04-first-publish-once-per-site.md)
      - [Test publish](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/05-test-publish.md)
      - [Normal publish](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/06-normal-publish.md)
      - [Publish status… («Κατάσταση δημοσίευσης…»)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/07-publish-status-κατάσταση-δημοσίευσης.md)
      - [Restore version… («Επαναφορά έκδοσης…») (rollback)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/08-restore-version-επαναφορά-έκδοσης-rollback.md)
      - [Hide from the public… («Απόκρυψη από το κοινό…») and Show to the public again… («Επανεμφάνιση στο κοινό…»)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/09-hide-from-the-public-απόκρυψη-από-το-κοινό-and.md)
      - [Upgrade engine… («Αναβάθμιση μηχανής…») (one site)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/10-upgrade-engine-αναβάθμιση-μηχανής-one-site.md)
      - [Upgrade all… («Αναβάθμιση όλων…») (every site)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/11-upgrade-all-αναβάθμιση-όλων-every-site.md)
      - [Invite colleagues… («Πρόσκληση συνεργατών…»)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/12-invite-colleagues-πρόσκληση-συνεργατών.md)
      - [Repair publishing… («Επισκευή δημοσίευσης…»)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/13-repair-publishing-επισκευή-δημοσίευσης.md)
      - [Changes someone else published (Get changes («Λήψη αλλαγών»))](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/14-changes-someone-else-published-get-changes-λήψη.md)
      - [Backups to GitHub](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/15-backups-to-github.md)
      - [On a new computer (Restore from GitHub… («Επαναφορά από GitHub…»))](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/16-on-a-new-computer-restore-from-github-επαναφορά.md)
      - [Activity log… («Αρχείο ενεργειών…»)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/17-activity-log-αρχείο-ενεργειών.md)
      - [Connect domain… («Σύνδεση τομέα…») (connect the Doctor's domain)](EDITOR-GUIDE/04-2-everyday-work/12-210-publishing/18-connect-domain-σύνδεση-τομέα-connect-the-doctors.md)
    - [2.11 When the Doctor wants a change](EDITOR-GUIDE/04-2-everyday-work/13-211-when-the-doctor-wants-a-change.md)
    - [2.12 Sites that live in another folder (dr-deigmatias)](EDITOR-GUIDE/04-2-everyday-work/14-212-sites-that-live-in-another-folder-dr.md)
    - [2.13 Handover guide… («Οδηγός παράδοσης…»)](EDITOR-GUIDE/04-2-everyday-work/15-213-handover-guide-οδηγός-παράδοσης.md)
    - [2.14 Publish settings… («Ρυθμίσεις δημοσίευσης…»)](EDITOR-GUIDE/04-2-everyday-work/16-214-publish-settings-ρυθμίσεις-δημοσίευσης.md)
    - [2.15 Newsletter](EDITOR-GUIDE/04-2-everyday-work/17-215-newsletter.md)
    - [2.16 Clients («Πελάτες»): prospects, samples and emails](EDITOR-GUIDE/04-2-everyday-work/18-216-clients-πελάτες-prospects-samples-and-emails.md)
    - [2.17 Quickstart file («Αρχείο γρήγορης έναρξης»)](EDITOR-GUIDE/04-2-everyday-work/19-217-quickstart-file-αρχείο-γρήγορης-έναρξης.md)
    - [2.18 Accounts and keys… («Λογαριασμοί και κλειδιά…»)](EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)
  - [3. When something goes wrong](EDITOR-GUIDE/05-3-when-something-goes-wrong/README.md)
    - [3.1 A save is refused because of one field](EDITOR-GUIDE/05-3-when-something-goes-wrong/01-31-a-save-is-refused-because-of-one-field.md)
    - [3.2 Another tab saved first](EDITOR-GUIDE/05-3-when-something-goes-wrong/02-32-another-tab-saved-first.md)
    - [3.3 The editor server stopped, or the computer is offline](EDITOR-GUIDE/05-3-when-something-goes-wrong/03-33-the-editor-server-stopped-or-the-computer-is.md)
    - [3.4 «Εκτελείται ήδη άλλη ενέργεια δημοσίευσης…»](EDITOR-GUIDE/05-3-when-something-goes-wrong/04-34-εκτελείται-ήδη-άλλη-ενέργεια-δημοσίευσης.md)
    - [3.5 The build failed](EDITOR-GUIDE/05-3-when-something-goes-wrong/05-35-the-build-failed.md)
    - [3.6 The live site still shows the old text](EDITOR-GUIDE/05-3-when-something-goes-wrong/06-36-the-live-site-still-shows-the-old-text.md)
    - [3.7 «παλαιότερη μηχανή»](EDITOR-GUIDE/05-3-when-something-goes-wrong/07-37-παλαιότερη-μηχανή.md)
    - [3.8 Publish («Δημοσίευση») refuses with a red list](EDITOR-GUIDE/05-3-when-something-goes-wrong/08-38-publish-δημοσίευση-refuses-with-a-red-list.md)
    - [3.9 Example details left behind](EDITOR-GUIDE/05-3-when-something-goes-wrong/09-39-example-details-left-behind.md)
    - [3.10 The test-publish tick](EDITOR-GUIDE/05-3-when-something-goes-wrong/10-310-the-test-publish-tick.md)
    - [3.11 Accounts and keys](EDITOR-GUIDE/05-3-when-something-goes-wrong/11-311-accounts-and-keys.md)
    - [3.12 Backups from another computer; restoring under another folder name](EDITOR-GUIDE/05-3-when-something-goes-wrong/12-312-backups-from-another-computer-restoring-under.md)
    - [3.13 The trash and the live site](EDITOR-GUIDE/05-3-when-something-goes-wrong/13-313-the-trash-and-the-live-site.md)
    - [3.14 Attached sites: Hide from the public… («Απόκρυψη από το κοινό…») refused](EDITOR-GUIDE/05-3-when-something-goes-wrong/14-314-attached-sites-hide-from-the-public-απόκρυψη.md)
    - [3.15 Photos: too big or the wrong type](EDITOR-GUIDE/05-3-when-something-goes-wrong/15-315-photos-too-big-or-the-wrong-type.md)
    - [3.16 A slow laptop](EDITOR-GUIDE/05-3-when-something-goes-wrong/16-316-a-slow-laptop.md)
    - [3.17 The newsletter form says «Η εγγραφή δεν είναι διαθέσιμη αυτή τη στιγμή»](EDITOR-GUIDE/05-3-when-something-goes-wrong/17-317-the-newsletter-form-says-η-εγγραφή-δεν-είναι.md)
    - [3.18 A kind of site the editor does not support](EDITOR-GUIDE/05-3-when-something-goes-wrong/18-318-a-kind-of-site-the-editor-does-not-support.md)
  - [4. Where to look next](EDITOR-GUIDE/06-4-where-to-look-next.md)
  - [Try it](EDITOR-GUIDE/07-try-it.md)
- [Restoria editor — quickstart](EDITOR-QUICKSTART/README.md)
  - [First day, step by step](EDITOR-QUICKSTART/01-first-day-step-by-step.md)
  - [Where is what](EDITOR-QUICKSTART/02-where-is-what.md)
  - [When the Doctor wants a change](EDITOR-QUICKSTART/03-when-the-doctor-wants-a-change.md)
  - [Try it](EDITOR-QUICKSTART/04-try-it.md)
- [Human and handover steps — every step on an outside website](HUMAN-AND-HANDOVER-STEPS/README.md)
  - [Shared recipes](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/README.md)
    - [Make the Doctor's build key](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/01-make-the-doctors-build-key.md)
    - [Get into the Doctor's Cloudflare account](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/02-get-into-the-doctors-cloudflare-account.md)
    - [Domain, HTTPS and the workers.dev address by hand](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/03-domain-https-and-the-workersdev-address-by-hand.md)
    - [Nameservers at Papaki](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/04-nameservers-at-papaki.md)
    - [Search Console by hand](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/05-search-console-by-hand.md)
    - [Set up the Doctor's newsletter (Brevo)](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/06-set-up-the-doctors-newsletter-brevo.md)
    - [Mail for a newsletter client](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/07-mail-for-a-newsletter-client.md)
    - [If the client wants a contact form (optional)](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/08-if-the-client-wants-a-contact-form-optional.md)
    - [The Cloudflare GitHub app: only selected repositories](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/09-the-cloudflare-github-app-only-selected.md)
    - [Send a newsletter (the Doctor, in his Brevo)](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/10-send-a-newsletter-the-doctor-in-his-brevo.md)
    - [Roll every key](HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/11-roll-every-key.md)
  - [A. The Owner's setup (once; every site depends on it)](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/README.md)
    - [A1. Restart the PC](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/01-a1-restart-the-pc.md)
    - [A2. Device encryption](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/02-a2-device-encryption.md)
    - [A3. ESET exclusions](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/03-a3-eset-exclusions.md)
    - [A4. Business Cloudflare login](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/04-a4-business-cloudflare-login.md)
    - [A5. The editor's Cloudflare key](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/05-a5-the-editors-cloudflare-key.md)
    - [A6. Save the key in the editor](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/06-a6-save-the-key-in-the-editor.md)
    - [A7. Token broker (not needed any more)](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/07-a7-token-broker-not-needed-any-more.md)
    - [A8. GitHub organization Restoria-Sites](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/08-a8-github-organization-restoria-sites.md)
    - [A9. Dependabot on the code repositories](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/09-a9-dependabot-on-the-code-repositories.md)
    - [A10. One scale check before many sales](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/10-a10-one-scale-check-before-many-sales.md)
    - [A11. Owner editing on the test Doctor (not needed any more)](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/11-a11-owner-editing-on-the-test-doctor-not-needed.md)
    - [A12. Colleague invitation check](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/12-a12-colleague-invitation-check.md)
    - [A13. Email from the editor](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/13-a13-email-from-the-editor.md)
    - [A14. Brevo test](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/14-a14-brevo-test.md)
    - [A15. Backup and monthly clean-up](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/15-a15-backup-and-monthly-clean-up.md)
    - [A16. Colleagues (each one)](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/16-a16-colleagues-each-one.md)
    - [A17. Test leftovers](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/17-a17-test-leftovers.md)
    - [A18. Old loose ends](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/18-a18-old-loose-ends.md)
    - [A19. Lawyer](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/19-a19-lawyer.md)
    - [A20. Accountant](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/20-a20-accountant.md)
    - [A21. Business GitHub owner](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/21-a21-business-github-owner.md)
    - [A22. Daily encrypted client backup](HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/22-a22-daily-encrypted-client-backup.md)
  - [B. dr-deigmatias handover, end to end](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/README.md)
    - [B1. Collect his answers](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/01-b1-collect-his-answers.md)
    - [B2. Meeting: his accounts and build key](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/02-b2-meeting-his-accounts-and-build-key.md)
    - [B3. Move his repository into the organization](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/03-b3-move-his-repository-into-the-organization.md)
    - [B4. Move the site into his account](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/04-b4-move-the-site-into-his-account.md)
    - [B5. Attach his site in your editor](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/05-b5-attach-his-site-in-your-editor.md)
    - [B6. Brevo list and template](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/06-b6-brevo-list-and-template.md)
    - [B7. Domain](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/07-b7-domain.md)
    - [B8. Brevo key and a test sign-up](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/08-b8-brevo-key-and-a-test-sign-up.md)
    - [B9. Colleagues in his account](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/09-b9-colleagues-in-his-account.md)
    - [B10. His details, texts and form email](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/10-b10-his-details-texts-and-form-email.md)
    - [B11. Lawyer's texts](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/11-b11-lawyers-texts.md)
    - [B12. Go public](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/12-b12-go-public.md)
    - [B13. Listings and the failed-build check](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/13-b13-listings-and-the-failed-build-check.md)
    - [B14. Close](HUMAN-AND-HANDOVER-STEPS/03-b-dr-deigmatias-handover-end-to-end/14-b14-close.md)
  - [C. Any new client, first contact to handover](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/README.md)
    - [C1. First contact](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/01-c1-first-contact.md)
    - [C2. Offer and agreement](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/02-c2-offer-and-agreement.md)
    - [C3. His Cloudflare account and build key](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/03-c3-his-cloudflare-account-and-build-key.md)
    - [C4. Client details become the site](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/04-c4-client-details-become-the-site.md)
    - [C5. Fix what is left](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/05-c5-fix-what-is-left.md)
    - [C6. First publish](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/06-c6-first-publish.md)
    - [C7. Domain](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/07-c7-domain.md)
    - [C8. Domain safety](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/08-c8-domain-safety.md)
    - [C9. Contact form (optional)](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/09-c9-contact-form-optional.md)
    - [C10. Legal details](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/10-c10-legal-details.md)
    - [C11. Legal pages](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/11-c11-legal-pages.md)
    - [C12. Newsletter](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/12-c12-newsletter.md)
    - [C13. Failed-build check](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/13-c13-failed-build-check.md)
    - [C14. Go public](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/14-c14-go-public.md)
    - [C15. Listings and link preview](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/15-c15-listings-and-link-preview.md)
    - [C16. Handover](HUMAN-AND-HANDOVER-STEPS/04-c-any-new-client-first-contact-to-handover/16-c16-handover.md)
  - [Timings](HUMAN-AND-HANDOVER-STEPS/05-timings.md)
  - [Try it](HUMAN-AND-HANDOVER-STEPS/06-try-it.md)
- [Motion audit: calm movement for doctor sites](MOTION-AUDIT/README.md)
  - [1. What the site did before](MOTION-AUDIT/01-1-what-the-site-did-before.md)
  - [2. The ten suggestions, best first](MOTION-AUDIT/02-2-the-ten-suggestions-best-first.md)
  - [3. What is built](MOTION-AUDIT/03-3-what-is-built.md)
  - [4. What is never built, and why](MOTION-AUDIT/04-4-what-is-never-built-and-why.md)
  - [5. Where things are](MOTION-AUDIT/05-5-where-things-are.md)
  - [6. Κίνηση ανά στοιχείο: entrances and scroll effects (RS-ANIM-03)](MOTION-AUDIT/06-6-κίνηση-ανά-στοιχείο-entrances-and-scroll-effects.md)
- [New client site — moved](NEW-CLIENT-CHECKLIST.md)
- [Owner accounts, colleagues and organization settings](OWNER-ACCOUNTS/README.md)
  - [Who is who in the business](OWNER-ACCOUNTS/01-who-is-who-in-the-business.md)
  - [The license and the colleague role](OWNER-ACCOUNTS/02-the-license-and-the-colleague-role.md)
  - [The GitHub organization `Restoria-Sites`](OWNER-ACCOUNTS/03-the-github-organization-restoria-sites.md)
  - [A test Cloudflare account](OWNER-ACCOUNTS/04-a-test-cloudflare-account.md)
  - [What is private to the Owner](OWNER-ACCOUNTS/05-what-is-private-to-the-owner.md)
  - [Try it](OWNER-ACCOUNTS/06-try-it.md)
- [The Owner's PC backup — encrypted copy, monthly task and restore](OWNER-PC-BACKUP.md)
- [Warm standby — a colleague's copy of the editor that can take over](WARM-STANDBY.md)
- [Οδηγός διαχείρισης](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/README.md)
  - [Πριν ξεκινήσετε](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/01-πριν-ξεκινήσετε.md)
  - [3 συχνές αλλαγές](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/02-3-συχνές-αλλαγές.md)
  - [Καθημερινές εργασίες](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/README.md)
    - [Δημοσίευση](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/01-δημοσίευση.md)
    - [Αναίρεση και ιστορικό](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/02-αναίρεση-και-ιστορικό.md)
    - [Κείμενα και γλώσσες](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/03-κείμενα-και-γλώσσες.md)
    - [Φωτογραφίες](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/04-φωτογραφίες.md)
    - [Σελίδες](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/05-σελίδες.md)
    - [Ενότητες: προσθήκη, σειρά, απόκρυψη](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/06-ενότητες-προσθήκη-σειρά-απόκρυψη.md)
    - [Εμφάνιση: χρώματα, γραμματοσειρές, παραλλαγές](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/07-εμφάνιση-χρώματα-γραμματοσειρές-παραλλαγές.md)
    - [Επαναχρησιμοποιήσιμη ενότητα («Κοινές ενότητες» (Shared sections))](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/08-επαναχρησιμοποιήσιμη-ενότητα-κοινές-ενότητες.md)
    - [Ενημέρωση αριθμών κριτικών](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/09-ενημέρωση-αριθμών-κριτικών.md)
    - [Δύο καρτέλες ή δύο άνθρωποι](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/10-δύο-καρτέλες-ή-δύο-άνθρωποι.md)
    - [Αρχείο γρήγορης έναρξης](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/03-καθημερινές-εργασίες/11-αρχείο-γρήγορης-έναρξης.md)
  - [Αναφορά](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/04-αναφορά.md)
  - [Για τον Owner: πελάτες, παράδοση, τομέας, αντίγραφα](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/05-για-τον-owner-πελάτες-παράδοση-τομέας-αντίγραφα.md)
  - [Δοκιμή](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/06-δοκιμή.md)
<!-- docs-index:end -->

## Elsewhere in Restoria

Files outside this folder. The folder `docs/developer` has its own index, [`../developer/README.md`](../developer/README.md).

| Manual | Reader and use |
|---|---|
| [`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) | Owner, developer: launch checklist and recovery of a site |
| [`../developer/ACCESS-MODEL.md`](../developer/ACCESS-MODEL/README.md) | Owner, developer: who owns which account; the handover check (§0b) |
| [`../developer/TAKEOVER.md`](../developer/TAKEOVER/README.md) | A developer taking over a site |
| [`../developer/DEVELOPER-GUIDE.md`](../developer/DEVELOPER-GUIDE/README.md), [`../developer/DEVELOPER-MANUAL.md`](../developer/DEVELOPER-MANUAL/README.md) | Developers |
| [`../developer/CONTENT-SCHEMA.md`](../developer/CONTENT-SCHEMA/README.md), [`../developer/SECTION-PROPS.md`](../developer/SECTION-PROPS.md), [`../developer/audit-exceptions.md`](../developer/audit-exceptions.md) | Developers only (site data shape, section fields, accepted audit findings) |
| [`../developer/OWNER-COMMANDS.md`](../developer/OWNER-COMMANDS/README.md) | Developer, or the Owner at a terminal: the commands behind the steps of the manuals in this folder |
| [`../doctor/README.md`](../doctor/README.md), [`../doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md`](../doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md) | The Doctor: how to ask for changes |

## Other projects (workspace folder)

The workspace folder is `C:\Users\GS\Desktop\Dev\Doc Sites\Restoria CMS and Businesses\`. It is only on this PC; the
monthly backup copies it.

| Project | Manual | Reader |
|---|---|---|
| restoria-ingest | `restoria-ingest\MANUAL.md` | Owner: doctors with no website, demo files, monthly clean-up |
| dr-deigmatias | `dr-deigmatias\README.md` and `dr-deigmatias\docs\` | the developer of that site |
| intake-form | `intake-form\README.md` | the client intake form |
| Workspace notes | `plans\ACCOUNTS-AND-SITES.md` in the workspace (accounts and sites; local only), and in `C:\Users\GS\Desktop\handoffs\Restoria\` `plans\dr-deigmatias-HANDOVER.md` (tick list), `plans\PROJECT-CONTEXT.md` and `HANDOFF.md` (developer notes) | Owner, developer |

Screenshots of every editor screen, «Restoria σε εικόνες»: https://claude.ai/artifact/9FY1b6KTnDdHFvhi8wusj3 (some
pictures may show older screens).

## Which files reach a client's site

The three sets reach a client's site differently. `docs/owner` (this folder) and `docs/developer/OWNER-COMMANDS/` never reach it.
`docs/developer` (the other files) and `docs/doctor` do. So a file of `docs/developer` or `docs/doctor` never links into
`docs/owner` or to `OWNER-COMMANDS.md`: it names them in words instead. The rule lives in `RESTORIA_ONLY_PATHS` in
`src/lib/site-repo-paths.ts`.

Since the lean-files change, the editor's own screens (`src/app/admin`), their tests and every other file that only the editor uses no longer reach a client's site either: the site repository carries what the site's own pages, Worker and checks use. Nothing changes in the editor or on the site's pages, because the editor runs from Restoria. The list for one site is in `SITE-FILES-AUDIT.md` (in the handoffs folder, `Restoria/docs/`); a script prints it again ([the command](../developer/OWNER-COMMANDS/30-readme--which-files-reach-a-clients-site.md)).

## Try it, in this order

Most manuals end with a "Try it" section (Greek: «Δοκιμή»). Do them in this order, which is also the order of the
timed test run. Steps 1 and 2 need no account; from step 3 on use the **test Doctor's** accounts and a free test
domain, never a real Doctor's.

1. [`EDITOR-QUICKSTART.md`](EDITOR-QUICKSTART/README.md) "Try it": start, look around, make and change a local test site made from the example.
2. [`EDITOR-GUIDE.md`](EDITOR-GUIDE/README.md) "Try it", and in Greek [`ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ.md`](ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/README.md)
   «Δοκιμή»: the everyday edits (hours, announcement, text, photos, history) on that local site.
3. [`HUMAN-AND-HANDOVER-STEPS.md`](HUMAN-AND-HANDOVER-STEPS/README.md) "Try it": the test Doctor's accounts and the free test
   domain.
4. [`CLIENT-START-TO-END.md`](CLIENT-START-TO-END/README.md): tick the rows of stages 1 to 3 for the made-up client.
5. [`CLIENT-DELIVERY-PLAYBOOK.md`](CLIENT-DELIVERY-PLAYBOOK/README.md) "Try it": a made-up client from the sheet to the
   first publish, the domain steps, and the handover pack.
6. [`../developer/RUNBOOK.md`](../developer/RUNBOOK/README.md) "Try it": roll back content with no terminal, run the smoke checks on a local
   build, and find a section from a symptom. (Removing a test site completely is in the "Try it" of
   [`HUMAN-AND-HANDOVER-STEPS.md`](HUMAN-AND-HANDOVER-STEPS/06-try-it.md#remove-a-test-site-completely).)
7. [`OWNER-ACCOUNTS.md`](OWNER-ACCOUNTS/README.md) "Try it": the paper test of who holds ten things (the access model §0a), the
   GitHub organization's member privileges and inviting a test email to the test Cloudflare account.
8. [`OWNER-PC-BACKUP.md`](OWNER-PC-BACKUP.md) "Try it": a backup to a throwaway folder and its check.

[`../doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md`](../doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md) and [`../developer/ACCESS-MODEL.md`](../developer/ACCESS-MODEL/README.md) have no exercise: read the Doctor's
page once as the Doctor would.

A developer tries it with [`../developer/DEVELOPER-GUIDE.md`](../developer/DEVELOPER-GUIDE/README.md) "Try it" (fresh PC to passing checks).
