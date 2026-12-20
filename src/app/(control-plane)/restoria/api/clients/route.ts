import { createClient, listClients, parseClientBody } from "../../lib/clients";
import { moveAllHandoffAccountsToRecords } from "../../lib/handoff-accounts";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../lib/route-guards";

/**
 * «Πελάτες» (plan 39 task 6): `GET` lists the prospects and clients, `POST {client: {...}}` adds one (with the
 * handover steps as his first tasks). Stored in the control-plane database. Loopback only, and a write needs this
 * editor's own `Origin`, like every route here.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handle(() => {
    // Older sites keep their «Λογαριασμοί» in site.json: they move into the records before the list is read.
    moveAllHandoffAccountsToRecords();
    return json({ ok: true, clients: listClients() });
  });
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    return json({ ok: true, ...createClient(parseClientBody(read.body)) }, 201);
  });
}
