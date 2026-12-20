# 4b. Access and sessions

A client site has no login. Its pages, `/api/forms/*` and `/api/newsletter` are public, also before launch, and it
has no editor, no Cloudflare Access application and no session to expire (`ACCESS-MODEL.md` §0). What is guarded:

- **The local editor and control plane** (`/restoria`, `/admin/preview`) answer loopback requests only: every page,
  Server Action and Route Handler refuses a non-loopback `Host`, and every write also needs `Origin` =
  `http://<Host>` (`requireControlPlane()`, `guard()`; §4c). They are never in a client build.
- **The Doctor's Cloudflare account** is his: the Owner is a member (Super Administrator), the colleagues are
  Administrators, extra office people at most *Administrator Read Only* (`ACCESS-MODEL.md` §0b item 5).
- **The site repository** is private, in the Owner's organization (`ACCESS-MODEL.md` §4).
- **Publishing credentials** are on the Owner's PC only (§4a): the control-plane key and the `gh` login.

A site made before client sites lost their editor may still have the old Access application and its Worker secrets; they are retired in
§2i.
