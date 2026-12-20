import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../../lib/route-guards";
import { withMediaSizes } from "../../../../../lib/media-sizes";
import { parseYoutubeThumbRequest } from "../../../../../lib/site-requests";
import { assertWritableSite } from "../../../../../lib/sites";
import { saveYoutubeThumb } from "../../../../../lib/youtube-thumb";
import { scheduleBackup } from "../../../../../publish/backup-queue";

/**
 * Keeps the still of a YouTube video in a local site's media (RS-VIDEO-THUMB): `{url}` is the video's address; the editor's
 * server fetches the image from `i.ytimg.com` and writes `content/media/youtube-<id>.jpg` as an upload would (the same file
 * again is reused). Answers `{ok, path, reused, media}`. The site's own pages still load nothing from YouTube before a click.
 * A linked site is refused (403 `read_only`) before the body is read.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/media/youtube-thumb">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    assertWritableSite(slug);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const thumb = await saveYoutubeThumb(slug, parseYoutubeThumbRequest(read.body).url);
    // The GitHub backup follows within a few minutes (plan 35 WP9).
    if (!thumb.reused) scheduleBackup(slug);
    return json({ ok: true, path: thumb.path, reused: thumb.reused, media: await withMediaSizes(slug, thumb.media) });
  });
}
