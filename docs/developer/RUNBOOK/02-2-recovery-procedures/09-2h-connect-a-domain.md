# 2h. Connect a domain

**Symptom:** a new site needs its own address, or a domain did not attach.

**Normally, from the editor**
1. The site row «⋯» → Connect domain… («Σύνδεση τομέα…»). Fill in Google code («Κωδικός Google») (under Another domain or Google code… («Άλλος τομέας ή κωδικός Google…»)) if you have the Search
   Console TXT code.
2. Press Connect («Σύνδεση»).
   You should now see: a list of steps. If it says «DNS σε αναμονή», it lists the nameservers to set at the registrar:
   set them there, wait, and run it again.
3. When it finishes, open the card's View published site («Προβολή δημοσιευμένου ιστότοπου»).
   You should now see: the site on the domain.

What it does, in order: adds the zone to the site's account and waits for it to become active; attaches the domain to
the Worker; attaches `www.<domain>` too (W1) with a permanent redirect to the bare domain (W2: a free Single Redirect
rule `restoria_www_to_domain`, added next to any rules already there); points the build's `RESTORIA_PUBLIC_ORIGIN` at
the domain; records `deploy.domain`; turns on Always Use HTTPS (D6, *Zone Settings: Edit*); turns off the Worker's
`workers.dev` and preview addresses (D7); and commits `"workers_dev": false, "preview_urls": false` to the site's
`wrangler.jsonc` (D8; that push builds, otherwise D5 starts a build). With Google code («Κωδικός Google») filled in it also adds the
Search Console TXT record (G1). The old `www` CNAME is never copied (it points at the old web host). A sub-domain
(`site.dr-onoma.gr`) gets no `www` steps. It is safe to run again: every step lists first, then creates. An attached
site (Edit here… («Επεξεργασία εδώ…»)) has the same item once the settings' Cloudflare key reaches its account (its card says so
otherwise).

> **If it goes wrong:**
> - W1 stops with needs you («χρειάζεται εσάς»): the zone already has an A, AAAA or CNAME record named `www`. Delete it (DNS →
>   Records) and run again.
> - «Το Cloudflare δεν δέχεται αυτόν τον τομέα…»: the zone belongs to another Cloudflare account, or the name is not
>   bought yet. Remove it there or buy it, then run again.
> - A 403 names the key permission that is missing (`ACCESS-MODEL.md` §10: the Zone permissions; W2 needs *Single
>   Redirect: Edit*). Fix it as in §2g, `provider_auth`.

**By hand (the fallback)**
1. The domain is bought in the Doctor's name (registrant = the Doctor). Add it as a zone in **the site's own**
   Cloudflare account and set the nameservers Cloudflare shows at the registrar.
2. In that account: Workers & Pages → the Worker `<slug>` → Settings → Domains & Routes → Add → Custom domain → the
   domain; again for `www.<domain>`.
3. The zone → Rules → Redirect Rules → Create rule → the template «Redirect from WWW to root» (or: hostname equals
   `www.<domain>` → dynamic `concat("https://<domain>", http.request.uri.path)`, 301, preserve query string) → Deploy.
4. Set `identity.domain` in the site's content, publish, and follow §1 before switching indexing on. A site taken
   offline later detaches and re-attaches these domains by itself (§2e).
