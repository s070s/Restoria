# The license and the colleague role

What the license says and what a colleague may do (his copy of the editor, his GitHub role, his Cloudflare key, his place in each Doctor's
account, what only an owner may do) is in [`ACCESS-MODEL.md`](../../developer/ACCESS-MODEL/12-11-ownership-license-and-colleagues.md) §11.

## Add a colleague

In the editor: «Λογαριασμοί και κλειδιά…» → «Συνεργάτης: ένταξη»; the GitHub invitation alone is «Πρόσθεση συνεργάτη»
([2.18](../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

**Quick checklist**
- [ ] Both sides agree in writing; he gets the license
- [ ] Add him to the GitHub organization
- [ ] Make his copy of the editor (the zip) and send it
- [ ] He makes his own Cloudflare key and saves it in his editor
- [ ] Add him to Colleagues («Συνεργάτες») on your PC and on his
- [ ] Invite him into each Doctor's account
- [ ] He accepts each invitation once

1. **GitHub.** The organization `Restoria-Sites` → **People** → **Invite member** → his GitHub login → role Member.
   You should now see: him as *pending* until he accepts; afterwards in the People list.
2. **His copy.** A developer makes the zip (a terminal step) and you send it to him
   ([`DEVELOPER-GUIDE.md`](../../developer/DEVELOPER-GUIDE/12-9-deploying/04-packaging-a-copy-for-a-colleague-plan-39-task-7.md)); his upgrades bring the engine of the newest zip he received.
   You should now see: a zip file; he follows the editor quickstart with it.
3. **His key.** He makes his own `restoria-control-plane` key with the 12 permissions of
   [`HUMAN-AND-HANDOVER-STEPS.md`](../HUMAN-AND-HANDOVER-STEPS/README.md) A5 (Account Resources «All accounts») and saves it in his
   Publish settings… («Ρυθμίσεις δημοσίευσης…»).
   You should now see: Key permissions («Άδειες κλειδιού») with a ✓ on every line in his dialog.
4. **The list.** More («Περισσότερα») → Publish settings… («Ρυθμίσεις δημοσίευσης…») → Colleagues («Συνεργάτες») → his name and email →
   Save («Αποθήκευση»). The list is stored in the editor's database, never in a repository.
   You should now see: him in the list.
5. **Invitations.** On each existing site: the site row «⋯» → Invite colleagues… («Πρόσκληση συνεργατών…») → Send invitations («Αποστολή προσκλήσεων»). New sites invite
   every listed colleague during First publish… («Πρώτη δημοσίευση…») (the step Invite colleagues («Πρόσκληση συνεργατών»)). The editor invites each listed
   address that is not yet a member with the role Administrator and never invites a member twice. The key needs
   *Account Settings: Edit*.
   You should now see: him as *pending* in the Doctor's Cloudflare Members list; he accepts each invitation once, by
   email.

> **If it goes wrong:** a refusal that names «Account Settings: Edit» means the key lacks it (§10 of ACCESS-MODEL gives
> the repair; the value stays). A refusal that says there is no «Administrator» role means: do it by hand in the
> Doctor's account → **Account settings** → **Members** → **Invite members** → role
> Administrator → scope **Entire account** → **Invite members** (older screens: **Add permission policies** → **Create policy**) (the role wording is unverified: confirm on the first real
> setup). Not yet confirmed:
> because Cloudflare documents Administrator as full access except membership management and billing, the invitation
> may fail when sent from a colleague's own computer. Confirm it once on the test account; until then the Owner (Super
> Administrator) sends the invitations.

## End a collaboration

In the editor: «Λογαριασμοί και κλειδιά…» → «Συνεργάτης: αποχώρηση»; the GitHub removal alone is «Αφαίρεση συνεργάτη»
([2.18](../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

**Quick checklist**
- [ ] Remove him from the GitHub organization
- [ ] Remove him from each Doctor's Cloudflare account
- [ ] Delete him from Colleagues («Συνεργάτες»)
- [ ] Tell him in writing that the license ended
- [ ] Re-issue the build key of any older site he set up

1. GitHub: the organization → **People** → his row → **Remove from organization**.
   You should now see: him gone from the list.
2. In each Doctor's Cloudflare account (private window): **Account settings** → **Members** → his row → **⋯** → **Remove member**.
   You should now see: the Members list without him.
3. Publish settings… («Ρυθμίσεις δημοσίευσης…») → Colleagues («Συνεργάτες») → delete his row → Save («Αποθήκευση»).
4. Tell him in writing that the license ended (§1 of `LICENSE` asks him to delete his copies).
5. An older site's build key `restoria-deploy-<slug>` is a token of the person whose computer made it, so a site he set
   up builds with *his* token, which stops working once he is out of the Doctors' accounts. On each such site: the
   Doctor logs in on your screen, you make a key as in ACCESS-MODEL §4, then the site row «⋯» → Repair publishing… («Επισκευή
   δημοσίευσης…») → paste it into The Doctor's build key («Κλειδί κατασκευής του ιατρού») → Check key («Έλεγχος κλειδιού») → Repair («Επισκευή»). Then ask him to
   delete his own `restoria-deploy-*` tokens (My Profile → API Tokens); left there they are powerless. A site made with
   the Doctor's own key needs nothing. His own key `restoria-control-plane` is his; it loses every Doctor's account
   with step 2.
   You should now see: the next Publish («Δημοσίευση») of such a site builds.
