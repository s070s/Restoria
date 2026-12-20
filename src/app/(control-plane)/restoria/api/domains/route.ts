import { listDomainRows } from "../../lib/domain-rows";
import { guard, handle, json } from "../../lib/route-guards";

/**
 * The rows of «Τομείς» (plan 66, D66-5): each connected domain with what the editor remembers about its expiry.
 * Reads the disk only; nothing is asked of the internet (`check/route.ts` does that).
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handle(() => json({ ok: true, domains: listDomainRows(Date.now()) }));
}
