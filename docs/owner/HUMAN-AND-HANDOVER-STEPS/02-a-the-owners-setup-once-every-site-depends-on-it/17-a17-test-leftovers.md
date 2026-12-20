# A17. Test leftovers

In the editor: «Λογαριασμοί και κλειδιά…» → «Υπολείμματα δοκιμαστικού λογαριασμού» (a client's Cloudflare account) and
«Αφαίρεση δοκιμαστικού ιστότοπου» (a test site); [2.18](../../EDITOR-GUIDE/04-2-everyday-work/20-account-workflows.md).

Time: 20 minutes.

1. In the test Doctor's Cloudflare: «Υπολείμματα δοκιμαστικού λογαριασμού» deletes the old test site's Worker, build
   keys and API keys; delete any KV namespace yourself, which the editor does not read.
2. After A5: delete the old test key `restoria-control-plane` under the test Doctor's login.
3. **Done 2026-11-19:** the GitHub Apps `restoria-publisher-s070s` (on the personal account) and `restoria-publisher`
   (the organization's) are deleted. The recipe: GitHub → the account → Settings → Developer settings → GitHub Apps →
   the App → Advanced → **Delete GitHub App**. Delete any `%USERPROFILE%\Downloads\restoria-publisher-*.pem`. Also the
   Worker `restoria-token-broker`, if it exists.
   You should now see: `github.com/apps/restoria-publisher-s070s` answers 404.
