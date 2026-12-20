# B3. Move his repository into the organization

In the editor: «Λογαριασμοί και κλειδιά…» → «Παράδοση ιστότοπου», step «Ιστότοπος από αλλού: μεταφορά στον λογαριασμό του γιατρού» ([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

**Done 2026-11-16:** the repository is already in `Restoria-Sites`, so nothing is moved at the real handover; the steps stay
as a record (written from the test run, when the personal `s070s` was an owner of `Restoria-Sites`; since 2026-11-19
`restoria95` is the sole owner and `s070s` has left). Time: 10 minutes. (Checked against GitHub's help pages
2026-10-30, not clicked.)

1. Open https://github.com/s070s/dr-deigmatias → **Settings** → **General** → scroll to **Danger Zone** → **Transfer**.
2. Choose «Select one of my organizations» → `Restoria-Sites`. Type the name GitHub asks for to confirm (the repository
   name; if the box shows `s070s/dr-deigmatias`, type that) → **I understand, transfer this repository**.
3. In Git Bash in the folder `C:\Users\GS\Desktop\Dev\Doc Sites\Restoria CMS and Businesses\dr-deigmatias`: point the folder at the organization's repository and pull
   (a terminal step: [the commands](../../../developer/OWNER-COMMANDS/13-human-and-handover-steps--b3-move-his-repository.md)).
   You should now see: the repository check says PRIVATE and the remote check names the
   org. The old `gsotiro` Worker keeps serving its last build.

> **If it goes wrong:** a same-name repository or fork in the target blocks the transfer. A private repository moved to a
> Free organization loses features such as protected branches. GitHub forwards the old address, but use the new one.
> **If the site was already attached in your editor**, its row keeps the old address, and the editor refuses GitHub's
> forward on purpose: the row then shows No backup («Χωρίς αντίγραφο ασφαλείας») and its backups fail while GitHub works. Fix: the row's
> «⋯» → Move to trash… («Μεταφορά στον κάδο…») (only this computer's copy; check first that nothing is unpublished), then attach again as in B5.
