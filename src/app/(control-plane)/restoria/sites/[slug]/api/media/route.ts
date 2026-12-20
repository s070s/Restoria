import { MAX_PUBLISH_BYTES } from "@/worker/request-guards";
import { assertPhotosDecode } from "../../../../lib/media-decode";
import { withMediaSizes } from "../../../../lib/media-sizes";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { parseMediaDeleteRequest, parseMediaRenameRequest, parseMediaRequest } from "../../../../lib/site-requests";
import { assertWritableSite, deleteSiteMedia, listSiteMedia, renameSiteMedia, writeSiteMedia } from "../../../../lib/sites";
import { scheduleBackup } from "../../../../publish/backup-queue";

/**
 * Upload images straight into a local site's `content/media/` (plan 34, DESIGN §3.3) under the Worker's
 * staged-media rules; answers the fresh media list. A linked site is refused (403 `read_only`) before the body
 * is read.
 *
 * `PATCH {path, newPath}` renames a photo and `DELETE {path}` deletes one (UXF-05); both answer the fresh media list.
 * A photo the document still uses is not deleted (409 naming where it is used, `guardMediaDelete`).
 *
 * `GET` answers the same list: a tab that comes back asks for it (AUD-17-b-005).
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/media">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => json({ ok: true, media: await withMediaSizes(slug, listSiteMedia(slug)) }));
}

export async function POST(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/media">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    assertWritableSite(slug);
    const read = await readJson(request, MAX_PUBLISH_BYTES);
    if (!read.ok) return read.response;
    const { files } = parseMediaRequest(read.body);
    // A photo the build cannot read is refused here, not kept to fail the next publish (AUD-03-d-001).
    await assertPhotosDecode(files);
    const media = await withMediaSizes(slug, writeSiteMedia(slug, files));
    // The GitHub backup follows within a few minutes (plan 35 WP9).
    scheduleBackup(slug);
    return json({ ok: true, media });
  });
}

export async function PATCH(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/media">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    assertWritableSite(slug);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const { path, newPath } = parseMediaRenameRequest(read.body);
    const media = await withMediaSizes(slug, renameSiteMedia(slug, path, newPath));
    scheduleBackup(slug);
    return json({ ok: true, media });
  });
}

export async function DELETE(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/media">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    assertWritableSite(slug);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const { path } = parseMediaDeleteRequest(read.body);
    const media = await withMediaSizes(slug, deleteSiteMedia(slug, path));
    scheduleBackup(slug);
    return json({ ok: true, media });
  });
}
