import { guard, handlePublishing, json } from "../../../lib/route-guards";
import { listCloudflareAccounts } from "../../../publish/settings-check";

/** «Λογαριασμός Cloudflare» of «Πρώτη δημοσίευση…» (plan 35, DESIGN §2 P0/H, WP7): the accounts the stored key
 *  reaches, by name — read-only calls to Cloudflare. */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handlePublishing(async () => json({ ok: true, accounts: await listCloudflareAccounts({ fetch }) }));
}
