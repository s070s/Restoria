import { parseThumbWidth } from "@/lib/media-thumb";
import { mediaFileResponse } from "../../../../lib/media-thumbs";
import { guard, handle, json } from "../../../../lib/route-guards";
import { resolveSiteFile } from "../../../../lib/sites";

/**
 * A local site's media file (`content/media/…`, or the linked repository's), read-only, for the editor's media
 * library and the preview (`hostUrls(host).mediaBase`). Anything `resolveSiteFile` does not contain is a 404.
 * `?w=` asks for a photo scaled down to one of the few widths of `parseThumbWidth` (any other is a 400); the
 * answer may be kept briefly by the browser and is revalidated with its ETag (`mediaFileResponse`).
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/media/[...path]">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug, path } = await ctx.params;
  const width = parseThumbWidth(new URL(request.url).searchParams.get("w"));
  if (width === "invalid") return json({ error: "invalid_request" }, 400);
  return handle(() => {
    const file = resolveSiteFile(slug, "media", path);
    return file ? mediaFileResponse(request, file, width) : json({ error: "not_found" }, 404);
  });
}
