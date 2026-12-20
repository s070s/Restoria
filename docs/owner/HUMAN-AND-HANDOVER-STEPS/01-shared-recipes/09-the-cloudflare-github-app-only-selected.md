# The Cloudflare GitHub app: only selected repositories

In the editor: «Λογαριασμοί και κλειδιά…» → «Παράδοση ιστότοπου», step «Ιστότοπος από αλλού: μεταφορά στον λογαριασμό του γιατρού» names these clicks for a site joined from a folder ([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

The GitHub App «Cloudflare Workers and Pages» on the organization (permissions seen on 2026-11-17: read metadata; read and
write administration, checks, code, deployments and pull requests) connects each Doctor's Cloudflare account to the
repositories. Decision D3: it gets **Only select repositories**, never All.

1. GitHub → the organization `Restoria-Sites` → **Settings** → **GitHub Apps** → **Cloudflare Workers and Pages** →
   **Configure** → **Repository access** → **Only select repositories** → tick the repositories of the sites that exist →
   **Save**. (Done by the Owner on 2026-11-19.)
2. For **every new site**: add its repository to the list the same way, before its first publish needs it. If the first
   publish stops at Automatic build in Cloudflare («Αυτόματη κατασκευή στο Cloudflare»), add the repository now and press First publish… («Πρώτη δημοσίευση…»)
   again: it continues where it stopped. Nothing needs importing in Cloudflare; the editor creates the Worker itself
   (observed 2026-12-01).

Why: today the organization holds one repository (`dr-deigmatias`, private), so «All» and «Only select» give the same access
now. The difference is every future repository (backup repositories, test sites, anything else created in the organization):
«All» would hand each one automatically, with read and write to code and administration, to every Doctor's Cloudflare
account linked to the app.

**Limitation, plainly:** the app has **one installation per organization**, so every Cloudflare account linked to it can see
every repository the installation includes. «Only select» keeps the editor and backup repositories out; it does **not**
separate one Doctor from another. The probe in A10 shows whether that matters; it has not been run yet.
