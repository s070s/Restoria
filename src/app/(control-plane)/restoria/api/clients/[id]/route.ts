import { removeClient } from "../../../lib/client-removal";
import { assignKeptClientFile } from "../../../lib/client-files";
import { parseClientBody, parseClientId, readClientDetail, updateClient } from "../../../lib/clients";
import { getControlPlaneDb } from "../../../lib/db";
import { isRecord } from "../../../lib/is-record";
import { isSampleRunning, listSampleFiles } from "../../../lib/prospect-sample";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";
import { SiteError } from "../../../lib/site-error";

/**
 * One client of «Πελάτες»: `GET` his fields, tasks, email log and sample files; `PATCH {client: {...}}` replaces his
 * fields and answers the same; `DELETE` removes him with his tasks, email log, sample files and the client file of his site (never a site).
 */
export const dynamic = "force-dynamic";

const SAMPLE_RUNNING = "Το δείγμα αυτού του πελάτη φτιάχνεται τώρα· διαγράψτε τον όταν τελειώσει.";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/clients/[id]">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handle(() => {
    const clientId = parseClientId(id);
    return json({ ok: true, ...readClientDetail(clientId), files: listSampleFiles(clientId) });
  });
}

export async function PATCH(request: Request, ctx: RouteContext<"/restoria/api/clients/[id]">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handle(async () => {
    const clientId = parseClientId(id);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const detail = updateClient(clientId, parseClientBody(read.body));
    // «Νέος πελάτης…» links the site it just made and names the client file it kept: that file is his (CP-SITES-03).
    if (isRecord(read.body)) assignKeptClientFile(getControlPlaneDb(), clientId, detail.client.siteSlug, read.body.clientFile);
    return json({ ok: true, ...detail, files: listSampleFiles(clientId) });
  });
}

export async function DELETE(request: Request, ctx: RouteContext<"/restoria/api/clients/[id]">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handle(() => {
    const clientId = parseClientId(id);
    // A sample being made would write its files again into the folder removed here.
    if (isSampleRunning(clientId)) throw new SiteError("invalid_request", 409, SAMPLE_RUNNING);
    removeClient(clientId);
    return json({ ok: true });
  });
}
