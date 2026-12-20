# Search Console by hand

In the editor: «Λογαριασμοί και κλειδιά…» → «Google και έλεγχοι» ([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

Only once the real domain is connected (decision D16): a workers.dev address or a test domain is not worth
verifying. Normally the editor does this: the site row's «⋯» → Connect domain… («Σύνδεση τομέα…») → Another domain or Google code… («Άλλος τομέας ή κωδικός Google…») → paste the whole
`google-site-verification=…` value into Google code («Κωδικός Google») → Connect («Σύνδεση»). The text below is Google's side.
**Unverified: confirm with screenshots on the first real setup** (written from Google's current flow; there is no live
site yet).

1. Open https://search.google.com/search-console with **his** Google account → add a property of type **Domain**.
2. Choose **TXT** as the record type. Copy the value. Leave the host field empty or `@`.
3. Put the value into Google code («Κωδικός Google») in the editor (above), or add it as a TXT record in the domain's DNS in Cloudflare. The editor's step Google verification («Επαλήθευση Google») adds the TXT record at the domain and says whether public DNS shows it yet.
4. Back in Google press **Verify**.
   You should now see: «Ownership verified» (usually minutes, up to 2 to 3 days). Keep the TXT record **forever**.
5. **Sitemaps** → **Add a new sitemap** → type `sitemap.xml` → **Submit**. You need owner permission.
   You should now see: the status «Success».
6. He adds the Owner's business Gmail as a restricted user: **Settings** → **Users and permissions** → **Add user** →
   the email → permission **Restricted**. Search Console and Google Business Profile stay in **his** Google account;
   the Owner has no monitoring duty.

> **If it goes wrong:** not verified yet? Wait and press **Verify** again; check that the TXT value is complete. The
> editor's guide step «Search Console» ticks itself once the code answers in public DNS.
