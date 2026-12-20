import { typeDomainExpiry } from "../../../lib/domain-rows";
import { parseManualRequest } from "../../../lib/domain-store";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";

/** `POST {domain, expires, autoRenew}`: the expiry date and auto-renew choice the Owner typed («Αλλαγή…», plan 66). */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const { domain, expires, autoRenew } = parseManualRequest(read.body);
    return json({ ok: true, domains: typeDomainExpiry(domain, expires, autoRenew, Date.now()) });
  });
}
