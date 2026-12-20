import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../../lib/route-guards";
import { handOverSite, parseHandoverUndo, undoHandOver } from "../../../../../lib/clients";
import { readLiveOnline } from "../../../../../lib/handover-online";
import { validateSiteSlug } from "../../../../../lib/sites";

/**
 * «Σήμανση ως παραδομένο» of one site (UXF-20): `POST` marks every client of «Πελάτες» linked to the site «Παραδόθηκε» and ticks
 * his «Παράδοση οδηγού» task, but only while every other handover step is done (a 409 with the open steps otherwise,
 * nothing written). «Έλεγχος online» is judged by the server's own live read (`readLiveOnline`), not by the record alone. It answers `{changed, undo}`; `DELETE` with `{undo}` is «Αναίρεση»: it puts the statuses and the task back.
 * «Πακέτο παράδοσης» never comes here: building the pack changes no client.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover/handed-over">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    validateSiteSlug(slug);
    // The server's own live answer for «Έλεγχος online»: a record of «έγινε» never beats a site that is offline now.
    const { changed, undo } = handOverSite(slug, undefined, await readLiveOnline(slug));
    return json({ ok: true, changed, undo });
  });
}

export async function DELETE(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover/handed-over">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    validateSiteSlug(slug);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    return json({ ok: true, restored: undoHandOver(slug, parseHandoverUndo(read.body)) });
  });
}
