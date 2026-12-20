import { assignKeptClientFile } from "../../../lib/client-files";
import { linkOrCreateClient, parseClientBody } from "../../../lib/clients";
import { getControlPlaneDb } from "../../../lib/db";
import { isRecord } from "../../../lib/is-record";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";

/**
 * «Νέος πελάτης…» made a site (RS-UX-FIX-01): `POST {client: {..., siteSlug}}` makes the «Πελάτες» record of that
 * client, or links the one that already is him (the same site, else his e-mail or name while it has no site) and
 * fills its empty fields, so the Owner never types him twice. Answers the record with its tasks and emails; `201`
 * when a record was made, `200` when an existing one was linked. Loopback only, a write needs this editor's own `Origin`.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const { detail, created } = linkOrCreateClient(parseClientBody(read.body));
    // The client file the site's creation kept (`clientFile`) is this client's, as many as he has (CP-SITES-03).
    if (isRecord(read.body)) assignKeptClientFile(getControlPlaneDb(), detail.client.id, detail.client.siteSlug, read.body.clientFile);
    return json({ ok: true, ...detail }, created ? 201 : 200);
  });
}
