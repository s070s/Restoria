# 9. Extra office people in the Doctor's Cloudflare account

The Doctor owns the account (§0a): he signed up himself and is a member already. When he asks that other people of his
office see the account, invite each by hand. The editor does not invite them; it invites only the Owner's colleagues
(§11).

1. In the Doctor's Cloudflare account → **Account settings** → **Members** → **Invite members** (the page's columns are
   Super admin, Groups, API access, 2FA and Status). The person needs a verified Cloudflare email.
2. Type the email → **Add permission policies** → scope: **Entire account**, role **Administrator Read Only** (unverified:
   the exact role wording; confirm on the first real setup) → **Create policy** → **Invite members**.
   You should now see: the person listed as *pending* until he accepts the email invitation.

That person sees the whole account (Workers, DNS, analytics, billing pages) and changes nothing, so he cannot deploy
code or read a Worker secret (§3). Creating the account is the Doctor's own signup; there is no API we use for it.
(Checked against Cloudflare's help pages 2026-10-30, not clicked; the role name "Administrator Read Only" is not on
those pages, so look for it by name in the role list.)
