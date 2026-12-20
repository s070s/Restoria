import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../../lib/route-guards";
import { withMediaSizes } from "../../../../../lib/media-sizes";
import { parseMediaRestoreRequest } from "../../../../../lib/site-requests";
import { assertWritableSite, restoreSiteMedia } from "../../../../../lib/sites";
import { scheduleBackup } from "../../../../../publish/backup-queue";

/**
 * Brings a photo of a local site back right after its delete (UXF3-E, C2-09): `{path: "content/media/…"}` moves the
 * newest copy the delete kept in `.history/media/<stamp>/` back to its path and answers the fresh media list. A path a
 * file has now is refused (409), as is a photo nothing kept (404). A linked site is refused (403 `read_only`) before
 * the body is read.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/media/restore">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    assertWritableSite(slug);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const { path } = parseMediaRestoreRequest(read.body);
    const media = await withMediaSizes(slug, restoreSiteMedia(slug, path));
    scheduleBackup(slug);
    return json({ ok: true, media });
  });
}
