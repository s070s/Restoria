# B14. Close

Time: 60 minutes.

**Quick checklist**
- [ ] Accounts («Λογαριασμοί») written into his Clients («Πελάτες») record
- [ ] [`../developer/ACCESS-MODEL.md`](../../../developer/ACCESS-MODEL/README.md) §0b: all 12 checks «yes»
- [ ] Handover guide… («Οδηγός παράδοσης…»): every step done («έγινε»)
- [ ] Handover pack («Πακέτο παράδοσης») given to him
- [ ] Old test-run leftovers retired (`gsotiro` holds nothing of the business since 2026-11-19; at the real handover `tester95`'s)
- [ ] Workspace notes updated
- [ ] Agreement signed, invoice sent

1. The dashboard header's Clients («Πελάτες») button → his record → Accounts («Λογαριασμοί»): write what you noted in B2 (the editor cannot know it).
2. Run the 12 checks of ACCESS-MODEL §0b (check 6 has the attached-site variant for dr-deigmatias).
3. The site row's «⋯» → Handover guide… («Οδηγός παράδοσης…»): every step the editor checks shows done («έγινε»).
4. Press Print the handover pack… («Εκτύπωση πακέτου παράδοσης…»).
   You should now see: the print preview of the pack (his login and recovery place per account, never a password, then
   the guide `ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md`, each part on its own page); «Λήψη ως αρχείο κειμένου (.txt)» saves `dr-deigmatias-paradosi.txt` instead. His Clients («Πελάτες») record is not changed yet: after step 5, press Mark as handed over
   («Σήμανση ως παραδομένο») in the guide (grayed out until every step is done, it names the open ones); his record then shows Handed over («Παραδόθηκε»), with Undo («Αναίρεση»).
5. Give him the printed pages. Tell him to keep his own passwords (none is written in the pack) and his own recovery codes.
6. The old account's leftovers (`gsotiro`, done 2026-11-16 in the test run; at the real handover the same clicks in
   `tester95`, **as soon as the first live publish in his account has passed**: until then a push builds in two accounts),
   signed in to that account itself:
   - Workers & Pages → the old `dr-deigmatias` → Settings → **Delete** (bottom) → type the name → Delete; also any old
     `template-doctor` Worker. Check: `https://dr-deigmatias.gsotiro.workers.dev/el` shows «There is nothing here yet» (404).
   - Storage & databases → **Workers KV**: an empty `dr-deigmatias` or `dr-deigmatias-draft` namespace → ⋯ → Delete.
   - My Profile → **API Tokens**: delete every «dr-deigmatias build token» row (the old Worker's and the one made in B4
     step 4). The old `restoria-control-plane` of that login is deleted too, once the business key (A5) shows checked in Publish
     settings…: the business key replaces it.
   - Zero Trust → Access controls → **Applications** and **Policies**: delete only rows named after this site. Keep the
     Zero Trust team itself and anything of other sites (the old `gsotiro` Zero Trust app and the `ymittos` Worker of the
     old restaurant site were deleted on 2026-11-19).
7. Update `plans\ACCOUNTS-AND-SITES.md` and the site's own `docs/developer/RUNBOOK/` («Where dr-deigmatias stands»).
8. The agreement was signed before work started (C2); send the invoice. A21 was done before part B (2026-11-19). Check nothing of his is left on `gsotiro` or `s070s`
   (no Worker, KV, Access app, Zero Trust app, repository).

| He receives (his own) | Stays with the Owner |
|---|---|
| His Cloudflare account (owner), with the Worker and the domain | The repository `Restoria-Sites/dr-deigmatias` (Read access if he asks) |
| His domain, paid with his card | The editor and its keys (`restoria-control-plane`, the GitHub login) |
| Changes: he asks you, «όπως έχουμε συμφωνήσει» (no `/admin` login) | Nothing of his in the Owner's Cloudflare profile after B14 step 6 |
| His Brevo account, list, template and API key | The engine and editor code (`LICENSE`: he may use his site; the code stays the Owner's) |
| His build token (made under his login, B4 step 5) | |
| The handover pack `dr-deigmatias-paradosi.txt` | The local copy, its history and the Clients («Πελάτες») record |
| His Google Business Profile and Search Console | The Owner's Super Administrator seat (and colleagues' Administrator seats) |

---
