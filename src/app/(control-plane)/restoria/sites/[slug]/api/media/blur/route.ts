import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../../lib/route-guards";
import { blurSitePhoto } from "../../../../../lib/hero-blur-site";
import { withMediaSizes } from "../../../../../lib/media-sizes";
import { parseBlurRequest } from "../../../../../lib/site-requests";
import { assertWritableSite } from "../../../../../lib/sites";
import { scheduleBackup } from "../../../../../publish/backup-queue";

/**
 * Makes the blurred copy of a photo of a local site for the top section's background (DRK1112, RS-HERO-BLUR-BG):
 * `{source: "content/media/…", level: "soft" | "strong"}` writes `content/media/hero/<name>-<hash>-blur-<level>.jpg`, 1920 px
 * wide, and answers its path and the fresh media list. The same photo and strength give the same file, so asking
 * again changes nothing. A linked site is refused (403 `read_only`) before the body is read.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/media/blur">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    assertWritableSite(slug);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const { source, level } = parseBlurRequest(read.body);
    const copy = await blurSitePhoto(slug, source, level);
    // The GitHub backup follows within a few minutes (plan 35 WP9).
    scheduleBackup(slug);
    return json({ ok: true, path: copy.path, media: await withMediaSizes(slug, copy.media) });
  });
}
