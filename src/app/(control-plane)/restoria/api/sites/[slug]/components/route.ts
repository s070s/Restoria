import { applySiteComponentUpdate, insertFromLibrary, siteComponentUpdates } from "../../../../lib/component-library";
import { badRequest, bodyRecord, ifMatchField, optionalVersion, textField } from "../../../../lib/library-requests";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { withMediaSizes } from "../../../../lib/media-sizes";
import { listSiteMedia } from "../../../../lib/sites";
import { scheduleBackup } from "../../../../publish/backup-queue";

/**
 * One site's library components (plan 42 phase 4):
 * - `GET` answers `{updates}`: «Ενημέρωση», each component whose library copy is newer, with the parts it adds,
 *   removes and changes, the version notes, and the instance changes it would drop;
 * - `POST {action: "insert", id, version?, ifMatch?}` copies a library version into the site's `blocks` →
 *   `{blockId, revision}`;
 * - `POST {action: "update", blockId, confirmDrop?, ifMatch?}` applies the newest version → `{revision, version,
 *   dropped}`; 409 `confirm_drop` lists the instance changes that would go, until `confirmDrop: true`.
 * Both answers carry the site's fresh `media` list: a component copied in brings its pictures, which the editor's
 * media list must then show (sale audit D10).
 * The editor sends `ifMatch` (the document it holds), so a change made meanwhile is `stale` 409, never overwritten.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/components">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(() => json({ ok: true, updates: siteComponentUpdates(slug) }));
}

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/components">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const body = bodyRecord(read.body);
    const ifMatch = ifMatchField(body, false);
    let answer: Record<string, unknown>;
    if (body.action === "insert") {
      answer = insertFromLibrary({ slug, id: textField(body, "id"), version: optionalVersion(body.version), ifMatch });
    } else if (body.action === "update") {
      answer = { ...applySiteComponentUpdate({ slug, blockId: textField(body, "blockId"), confirmDrop: body.confirmDrop === true, ifMatch }) };
    } else {
      throw badRequest();
    }
    scheduleBackup(slug);
    return json({ ok: true, ...answer, media: await withMediaSizes(slug, listSiteMedia(slug)) });
  });
}
