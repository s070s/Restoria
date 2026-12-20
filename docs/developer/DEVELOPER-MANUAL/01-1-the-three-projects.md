# 1. The three projects

| Project | What it is | Where it runs |
|---|---|---|
| **Restoria** (this repository) | The local editor plus the doctor site engine every client site is built on | The editor on the Owner's PC (and a colleague's), at `127.0.0.1` only; the engine as a static site on Cloudflare |
| **A client site** | One repository per client: the engine plus that client's `content/content.json` | Cloudflare Workers, in the Doctor's own Cloudflare account |
| **restoria-ingest** | A separate local tool that finds doctors who have no website | The Owner's PC only, never deployed |

A client site ships **no editor**: no `/admin` page, no web login, no draft store. The Doctor asks the Owner for a
change; the Owner makes it in the local editor and publishes.
