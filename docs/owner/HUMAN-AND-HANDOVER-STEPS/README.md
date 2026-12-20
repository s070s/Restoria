# Human and handover steps — every step on an outside website

Last checked: 2026-12-05

This file is the one home of every step that happens **outside** the editor: Cloudflare, GitHub, a registrar, Google,
Brevo. It holds the clicks, what you should see after each, and what to do when it goes wrong. Agents never do these
steps: they need your keys, accounts, card, signature or judgment. Agents never contact the Doctor.

Clicked through on 2026-11-16 with a mock Doctor (test accounts): Get into the Doctor's
Cloudflare account, A5, A6, B3 to B6, B8, B10's destination address, the gsotiro part of B14, and the Brevo recipe
(the Owner's side was then the personal `gsotiro` login; since 2026-11-19 it is the business Cloudflare login).
The Owner's decisions of 2026-11-17 are applied (business Gmail, one organization, optional contact form and newsletter,
mail on the domain). Since 2026-11-19 the business accounts exist (A4, A5, A6, A9 and A21 done; the GitHub Apps part of A17 done). Still open for the Owner (postponed):
2FA on the business Gmail and on `restoria95` (Cloudflare and GitHub), then the organization setting «Require two-factor authentication» (A8). The Cloudflare app on «Only select repositories» (A8 step 3) is done (2026-11-19). The single start-to-end list is [`CLIENT-START-TO-END.md`](../CLIENT-START-TO-END/README.md); this file holds
the long recipes it links to.

Who is who: **Owner** = us (today George Sotiropoulos). **Colleague** = someone who builds sites for the Owner with his
own copy of the editor. **Doctor** = the client.

**A, B and C here are this file's parts, not the editor's run steps.** Part A is the Owner's one-time setup (A1 to A22),
part B is the handover of dr-deigmatias (B1 to B14), part C is every new client (C1 to C16). The editor's
Handover guide… («Οδηγός παράδοσης…») has its own step names; this file never means those by "A", "B" or "C".

Where to start: do part A first (every site depends on it), then part B (dr-deigmatias), then part C for every new
client. The one checklist from setup to handover, with who does what, is [`CLIENT-START-TO-END.md`](../CLIENT-START-TO-END/README.md).
The order of the whole process is [`CLIENT-DELIVERY-PLAYBOOK.md`](../CLIENT-DELIVERY-PLAYBOOK/README.md). To try any
of this first, read [Try it](06-try-it.md) at the end.

**Minimum before the first client:** A4 to A6, A8 and A21 (the business Gmail first, see A4). A4 to A6 and A21 are done
(2026-11-19); of A8, 2FA on the accounts and the organization's «Require two-factor authentication» are open (the
Owner postponed them); the Cloudflare app on «Only select repositories» (step 3) is done (2026-11-19). The rest of part A can follow.

**Owner decisions used here:** free plans only (no paid GitHub Actions); Dependabot on site repositories gives alerts
only; backups: a monthly encrypted copy to a USB stick, and a daily encrypted copy of the client list in a private repository of the
organization (built, RS-SCALE-05; your steps are A22); prospects are kept 12 months and raw scraped extras 90 days; Windows device encryption
counts; dr-deigmatias keeps the newsletter column showing until his Brevo exists, and his repository is in
`Restoria-Sites` since 2026-11-16.

**Where the editor's menus are:** on My sites («Οι ιστότοποί μου») the site's own commands are in the «⋯» menu of its row and the
workspace's commands (Publish settings… («Ρυθμίσεις δημοσίευσης…»), Trash («Κάδος»)) are in More («Περισσότερα»); Clients («Πελάτες») is the button beside More. Inside a site, Site settings («Ρυθμίσεις
ιστότοπου») is one sheet of cards, one open at a time, closed with Close («Κλείσιμο»).

---

## In this folder

<!-- docs-index:start -->
- [Shared recipes](01-shared-recipes/README.md)
- [A. The Owner's setup (once; every site depends on it)](02-a-the-owners-setup-once-every-site-depends-on-it/README.md)
- [B. dr-deigmatias handover, end to end](03-b-dr-deigmatias-handover-end-to-end/README.md)
- [C. Any new client, first contact to handover](04-c-any-new-client-first-contact-to-handover/README.md)
- [Timings](05-timings.md)
- [Try it](06-try-it.md)
<!-- docs-index:end -->
