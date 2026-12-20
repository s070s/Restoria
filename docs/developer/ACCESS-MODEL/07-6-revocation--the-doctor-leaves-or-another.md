# 6. Revocation — the Doctor leaves, or another developer takes over

Reverse of §5, in a fixed order, because each step needs what the next one removes. The Doctor keeps his Cloudflare
account, his domain and his content throughout; the site keeps serving all the time. Only publishing is touched. The
developer who takes over reads [`TAKEOVER.md`](../TAKEOVER/README.md). The client agreement (term 7) covers the transfer of the repository. The site has no editor of its own, so what
changes hands is the repository and the build, not a login system.

**The steps** (freeze, move the repository, new build key, reconnect the build, prove it, remove the Owner's old key, remove the seats, close on the Owner's side, check) are on one page, [`TAKEOVER.md`](../TAKEOVER/README.md) «Take over the site»: it also lists what does not move. The final check is §0b, items 5–8.
