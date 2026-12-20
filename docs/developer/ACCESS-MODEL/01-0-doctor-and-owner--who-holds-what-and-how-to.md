# 0. Doctor and Owner — who holds what, and how to check a handover

Two names are used everywhere:

- **Doctor** — the client. The site, its domain and its Cloudflare account are his.
- **Owner** — the business that builds and runs the sites. The Owner never owns a Doctor's account: he is a member of
  it.

## 0a. Per site: what exists and who holds it

| Thing | Lives in | Belongs to | Owner's access | Doctor's access |
|---|---|---|---|---|
| Cloudflare account (Worker, build settings, domain) | Cloudflare | Doctor (signed up with the office's mailbox) | Super Administrator member | owner of the account; read-only role for extra office people (invited by hand, §9) |
| Site repository `<org>/<slug>` (`main` = online, `restoria-draft` = backup) | GitHub, the Owner's organization | Owner | full | none; Read collaborator only if he asks (§5) |
| Site build key `restoria-build-<slug>` (an older site: `restoria-deploy-<slug>`, see §4) | a token of the **Doctor's own** Cloudflare login, made at the signup visit while he is logged in on the Owner's screen (§4) | Doctor | pastes it into the first publish; the editor keeps it in its encrypted publishing-keys file (Windows encryption, this user only), so later rolls and repairs need no new paste | his own login; he may delete it (My Profile → API Tokens) |
| Control-plane key `restoria-control-plane` | the Owner's Cloudflare login, saved only in the editor's settings file on the Owner's PC | Owner | §10 | none |
| Cloudflare ↔ GitHub connection («Cloudflare Workers and Pages» app) | installed on the Owner's organization, authorized once per Doctor account | Owner | once per account | none |
| Domain | the Doctor's account (Domain Registration), or his registrar | Doctor, paid with his card | connects it | owns it |
| The site's local copy and history | the Owner's PC, `Restoria\data\sites\<slug>` | Owner | the editor | none |
| The Doctor's logins and where he keeps his 2FA and recovery codes («Λογαριασμοί»: Cloudflare, Google, Brevo, registrar) | the Owner's editor: the client's «Πελάτες» record and the client file `data/clients/<slug>.json` — never a password | Owner records them, Doctor holds the accounts | writes them down | gets them printed in «Πακέτο παράδοσης» (the handover file), with no password line |

## 0b. Check a handover

Run through this after the first publish and again at the handover. Every line is a yes/no check; tick it.

**One click for most of it: «Οδηγός παράδοσης…» → group «Μετά τον τομέα» → «Έλεγχος παράδοσης».** It makes every check
of lines 2 to 10 that a machine can make, with GET calls only (it writes nothing to Cloudflare, GitHub or the site), and
shows each as «πέρασε», «απέτυχε» or «δεν διαβάστηκε», with what to do. A line it cannot read (no key, `gh` not signed
in, a site not published yet, a provider that did not answer) is never shown as passed, and the guide step ticks only
when every line passes. What stays by hand: line 1 (the guide itself), lines 11 and 12, and the parts a machine cannot
see: in line 5, which member the Doctor is (the check compares the Doctor's Cloudflare email from «Λογαριασμοί» and
the roles, and flags every member nobody listed who is not Administrator Read Only); in line 6, the repository's name and the build key's name (it checks
the `main` trigger, its repository connection, its build key and the two variables); in line 10, the footer's legal
details and Google's Rich Results Test. Line 5 needs the control-plane key's «Account Settings» permission and the
Cloudflare half of line 6 its «Workers Builds Configuration» permission (§10); a key without them says «δεν διαβάστηκε».

**In the Owner's editor**
- [ ] 1. Site row «⋯» → «Οδηγός παράδοσης…»: every step the editor checks itself shows «έγινε» («Λογαριασμός Cloudflare»,
  «Λογαριασμοί», «Στοιχεία ιστότοπου», «Νομικά στοιχεία», «Πρώτη δημοσίευση», «Έλεγχος δημοσιευμένου ιστότοπου», «Τομέας», «Πάντα
  HTTPS», «Κλείσιμο της προσωρινής διεύθυνσης (workers.dev)», «Search Console», «Εμφάνιση Google», «Έλεγχος κατά των spam (Turnstile)» only on a site with a form or newsletter: it stays «χρειάζεται εσάς» until you have checked the Turnstile hostnames and secret in the Doctor's Cloudflare account and pressed «Επιβεβαίωση Turnstile»; and «Έλεγχος παράδοσης», in the group «Μετά τον τομέα», see above). A check it cannot read now waits instead of
  passing. The steps a person does stay open until you have checked them by hand: «Νομικές σελίδες» and «Email τομέα»
  say «Δεν έγινε ακόμη» and have a tick box «Έγινε» in the guide (the same task as on the client's record);
  «Newsletter», «Κατάλογοι», «Προεπισκόπηση συνδέσμου», «Παράδοση οδηγού», «Συμφωνητικό» stay «χρειάζεται εσάς». When all the
  checked steps and the two tick boxes are «έγινε», the guide offers «Εκτύπωση πακέτου παράδοσης…» (the printed pages for the Doctor: his site, each account's
  login and where its 2FA and recovery codes are kept, with the values filled in and never a password; «Λήψη ως αρχείο κειμένου (.txt)» saves the same content as a plain text file; both are built from one source and keep one ruled line for the support email or phone, to write by hand), which changes
  nothing in «Πελάτες». Marking the client «Παραδόθηκε» is the separate «Σήμανση ως παραδομένο», enabled only then, with an «Αναίρεση»; press it only at the real
  handover. Passwords never go into the pack.
- [ ] 2. Card → «Κατάσταση δημοσίευσης…»: «Δημοσιευμένος» (with its tick), «Οι επισκέπτες βλέπουν ό,τι έχετε αποθηκεύσει.» (in
  «Τεχνικά στοιχεία» the version online = «Τελευταία δημοσίευση από εδώ»), the SEO
  check of the last publish passed, no «Δοκιμαστική» badge.
- [ ] 3. Card → «Δημοσίευση» (not a test publish): no red list — no example doctor, phone, email, address, example
  link, sample rating, sample featured review or sample service left, and «Αρχική» has a visible section. Yellow
  warnings do not stop a publish.
- [ ] 4. The card's account is the Doctor's (the Account ID in the client file and in «Πρώτη δημοσίευση…» match his
  Cloudflare account).

**In the Doctor's Cloudflare account (private window; the account name top left is his)**
- [ ] 5. **Members**: the Doctor is the owner; the Owner's login is Super Administrator; the Owner's colleagues (§11)
  are Administrator; extra office people are Administrator Read Only; nobody else.
- [ ] 6. Workers & Pages → the site's Worker → Settings → Builds: repository `<org>/<slug>`, branch `main`, API token
  `restoria-build-<slug>` (an older site: `restoria-deploy-<slug>`), variables `RESTORIA_FALLBACK_SERVER_URL` and
  `RESTORIA_PUBLIC_ORIGIN` (the workers.dev address until his domain is connected, then his domain). **A site attached by
  hand (dr-deigmatias)** was not made by the editor and has neither the `restoria-build-<slug>` key nor those two
  variables: check instead that Builds shows the repository `<org>/<slug>` and branch `main`, and that the build token is
  the Doctor's own (a token named `<slug> build token (<his name>)` made signed in as him, not one of the Owner's).
- [ ] 7. Deployments: the latest build succeeded and names the commit «Κατάσταση δημοσίευσης…» shows.
- [ ] 8. Domain (when connected): Settings → Domains & Routes lists it. The workers.dev address and the Version URLs
  (formerly Preview URLs) are disabled, and Always Use HTTPS is on for the domain (SSL/TLS → Edge Certificates).

**On GitHub (the Owner's organization)**
- [ ] 9. The repository is **private**; `main` holds the published site, `restoria-draft` the backup; no collaborator
  except, on request, the Doctor with Read.

**On the live site**
- [ ] 10. Pages answer; the footer shows the legal details (once given); `noindex` only while hidden on purpose;
  canonical address and sitemap use the workers.dev address until the domain is connected, then the domain; Google's
  Rich Results Test shows «Local businesses» and «Organization» valid. `https://<site>/admin` answers 404: the site
  ships no editor.

**After the handover**
- [ ] 11. The Doctor can log in to his Cloudflare account; the Owner's seats remain (§2, rule 3); the credential sheet
  lists his seats and ours.
- [ ] 12. On the Owner's side: their own backup ran after this site was added, so it holds this site's local copy (their
  procedure is in the Restoria repository's owner documents).
