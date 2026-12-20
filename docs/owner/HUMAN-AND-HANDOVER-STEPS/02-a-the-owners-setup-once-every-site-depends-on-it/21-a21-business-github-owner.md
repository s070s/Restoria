# A21. Business GitHub owner

In the editor: «Λογαριασμοί και κλειδιά…» → «Πρώτη ρύθμιση της επιχείρησης» and «Ανανέωση σύνδεσης GitHub»
([2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md)).

**Done 2026-11-19** except 2FA in step 1 (postponed by the Owner; the GitHub user `restoria95` is the sole owner of `Restoria-Sites`; 2FA on it is
still open, see A8). Time: 30 minutes. Do this **before** part B, right after A4 to A6 (decision D1).

1. Make a GitHub user on the business Gmail (2FA on).
2. Org → **People** → **Invite member** → role **Owner** → accept. Make the colleague's account an organization owner
   the same way if you later want a second owner (decision D2), so a Doctor can always get his repository. Until
   then the business user's recovery codes (in the password manager; GitHub makes them when 2FA is turned on, so there are none until then) are the fallback.
3. Move the engine repository `Restoria` and `restoria-ingest` from the personal account to the business user: each
   repository → **Settings** → **Danger Zone** → **Transfer ownership** → the business username; accept the emails.
4. On the PC: log in to GitHub as the business user (a terminal step: [the commands](../../../developer/OWNER-COMMANDS/11-human-and-handover-steps--a21-business-github.md)). `gh`'s default account does not matter to the editor (it always
   uses the key of the account Publish settings… names), so switching the default account to the personal login may keep the
   personal one as the default for other projects. The two moved checkouts push as the business user through Git
   Credential Manager (their remote URL starts `https://<business user>@github.com/`, local
   `credential.https://github.com.helper` = `manager`; the first push opens its sign-in window). Then Publish
   settings… («Ρυθμίσεις δημοσίευσης…») → GitHub account («Λογαριασμός GitHub») → Save («Αποθήκευση»).
5. After a test publish works: uninstall the «Cloudflare Workers and Pages» app from the personal account (keep the one
   on the organization), remove the personal account from the two moved repositories' collaborators and from the
   organization (decision D2, 2026-11-19: the personal account keeps nothing of the business).
   You should now see: the check (a terminal step: [the command](../../../developer/OWNER-COMMANDS/11-human-and-handover-steps--a21-business-github.md)) lists the business user (and the colleague).

Done 2026-11-19: business user `restoria95`; the repositories are `restoria95/Restoria` and `restoria95/restoria-ingest`.
