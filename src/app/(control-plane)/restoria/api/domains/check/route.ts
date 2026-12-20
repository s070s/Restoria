import type { FetchLike } from "../../../lib/domain-expiry";
import { isRecord } from "../../../lib/is-record";
import { checkDomainRows } from "../../../lib/domain-rows";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";

/**
 * `POST {onlyStale: boolean}` asks the public RDAP service for the domains' expiry dates (plan 66, D66-5): the
 * dashboard's automatic run sends `onlyStale: true`, «Έλεγχος τώρα» `false`. Only the domain name leaves this computer.
 */
export const dynamic = "force-dynamic";

const realFetch: FetchLike = (url, init) => fetch(url, init);

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const onlyStale = isRecord(read.body) && read.body.onlyStale === true;
    return json({ ok: true, domains: await checkDomainRows(onlyStale, realFetch, Date.now()) });
  });
}
