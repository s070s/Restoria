# 5. The local editor (control plane)

It lives in `src/app/(control-plane)/restoria/`, with its components in `src/app/admin/`. It listens on `127.0.0.1`
only, is never deployed and is stripped from every client build. Its live-preview frame, `/admin/preview`, exists only
inside it.

To set it up on a new PC: clone the repository (or unpack the editor zip), run `npm ci`, then `npm run editor` and open
http://127.0.0.1:3200/restoria. On Windows, `Restoria.cmd` or the Desktop icon does the same. No `.env` file is needed;
the optional `RESTORIA_*` variables are in the README's «Environment variables». The Cloudflare key and the GitHub
organization are typed into «Ρυθμίσεις δημοσίευσης…», never put in a file.

Code map: `DEVELOPER-GUIDE.md` §7 and §8. Who may reach the editor: `ACCESS-MODEL.md` §3 and §8. Using it: the Owner's
editor guide.
