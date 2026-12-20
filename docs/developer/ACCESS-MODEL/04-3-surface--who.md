# 3. Surface × who

| Surface | Who |
|---|---|
| The editor's control plane — the dashboard `/restoria`, the local editor `/restoria/sites/<slug>` and every route under `/restoria` | Local today, on the Owner's PC and on each colleague's own copy (`npm run editor`, `http://127.0.0.1:3200/restoria`; loopback only, see below) |
| Engine repository `Restoria` | The Owner; colleagues never get it (§11) |
| Each site repository | The Owner's organization owns it; the Doctor none by default, or collaborator role Read only if he asks; salesmen none |
| Each site's Cloudflare account | The Doctor owns it (§0a); the Owner a Super Administrator member; extra office people a role that **cannot deploy code** (*Administrator Read Only*, plus *Billing* if one pays for something there) — never Administrator, never a Workers or "Super" role; salesmen none |
| Editing a site's content | Only the Owner (and a colleague on his own copy), in the local editor. The Doctor has no editor: he asks for changes. The site serves no `/admin` and answers no editor API (any other `/api/*` path is a JSON 404). Not even the editor's preview frame is on the site: `/admin/preview` exists only inside the local editor, loopback only |
| Public pages | Anyone, also before launch (an unlisted site is noindex, not gated) |

**No secret reaches beyond a Doctor's own site.** The Doctor owns his Cloudflare account (§0a), so he — or whoever takes
over his mailbox — can always deploy code there and so read any Worker secret. Therefore no credential of the Owner
lives there: a site Worker holds only what the site itself needs (the Brevo key and the Turnstile secret, for the
newsletter and the forms). The Owner's publishing credentials stay on their PC (§10); the site's build key
`restoria-build-<slug>` (made under the Doctor's own login, §4) can build that one site and nothing else. The extra
office people get a role that cannot deploy (least privilege, §5), and the Doctor at most Read on the repository.

**The control plane is loopback-only.** The dev server binds `127.0.0.1` (`npm run dev`, `npm run editor`), every
control-plane page, Server Action and Route Handler refuses a non-loopback `Host`, and every write also needs `Origin`
= `http://<Host>`. It must never be served on `0.0.0.0` or reached from another device: no `-H 0.0.0.0`, no LAN or
phone testing against a dev server. The local sites workspace (`data/sites/`, gitignored) holds working copies on the
developer's machine; a linked client repository is opened read-only and never written. «Επεξεργασία εδώ…» copies such
a site into the workspace; from then on «Δημοσίευση» pushes to *its* repository's `main` with the developer's `gh`
login (the push is the site's production deploy through its own Workers Builds), but only to a repository owned by the
settings' organization or by the settings' own GitHub login (§7).
