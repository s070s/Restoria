# 11. Ownership, license and colleagues

Restoria (the editor and the engine) is a proprietary, commercial product of the Owner: all rights reserved, terms in
the repository's `LICENSE` (English binding text, Greek summary). The `LICENSE` file reaches every client site
repository with the first publish and with every engine upgrade. A Doctor may use his site and keeps his own content;
the code stays the Owner's. A site repository never carries the Owner's control plane (the client list, provisioning
and publishing) nor the editor's own scripts: a handover or a leak gives away the site, not the product.

A **colleague** works for the Owner's business with his own copy of the editor, his own `gh` login (a member of the
business GitHub organization) and his own Cloudflare key (same permissions as §10, Account Resources «All accounts»).
He is invited as **Administrator** into each Doctor's Cloudflare account by the editor («Συνεργάτες» list, step
«Πρόσκληση συνεργατών»). Why Administrator is acceptable: a colleague already has Write on every site repository, and a
push to `main` is a deploy, so the role adds nothing on top. He never gets the engine repository (only a zip of the editor), and his GitHub
base permission is Write, set once for the organization. The license (`package.json` says `"license": "UNLICENSED"`) gives him a revocable
permission to use the editor only to make, edit, update, publish and remove client sites for the business, while the collaboration lasts.
He can do everything the Owner does with a site (first publish, publish, rollback, offline, upgrade, backup) except delete or transfer a
repository, which the organization setting reserves to its owners. Each computer keeps its own «Πελάτες» list, with Delete («Διαγραφή») and Clean up…
(«Εκκαθάριση…») of old prospects, so the handover pack of a colleague's site reads his list.

**Two people on one site.** «Δημοσίευση» compares the site repository's `main` with what this computer last published
or pulled: when someone else published since (a colleague, or a developer who pushed to `main`), it refuses
(`remote_changed`) and offers «Λήψη αλλαγών», which brings their version here (the local one stays in the history).
Nothing is ever pushed over their work.

How the Owner adds, manages and removes colleagues, the organization's member settings and the Owner's own accounts are
in the owner documents of the Restoria repository (not part of a site repository).
