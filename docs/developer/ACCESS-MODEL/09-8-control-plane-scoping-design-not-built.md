# 8. Control-plane scoping (design, not built)

The editor stays local. A hosted version for non-developer staff is only a design: a Cloudflare Tunnel fronting the
local control plane, an Access application with a staff policy, a never-committed role map (one role per vertical), and
a check of the Access token on every route, with the local no-auth mode only for requests from localhost with no role
map present. Nothing of it is built; until it is, the control plane is loopback-only (§3).
