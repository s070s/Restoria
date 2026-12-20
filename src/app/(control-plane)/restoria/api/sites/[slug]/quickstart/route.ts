import { downloadResponse } from "../../../../lib/quickstart-download";
import { applyUpdate, exportSite, parseExportQuery, parseUpdateRequest, previewUpdate, quickstartHandle, readQuickstartBody } from "../../../../lib/quickstart-server";
import { guard, json } from "../../../../lib/route-guards";

/**
 * A site's quick-start file. GET exports its facts (`?format=&labels=`; a read-only linked site may export); POST `{upload,
 * mode: "preview"}` lists what a file would change, `mode: "apply"` saves it as one revision (409 `stale` when the site was saved
 * in between, 403 `read_only` for a linked site).
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/quickstart">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return quickstartHandle(async () => downloadResponse(await exportSite(slug, parseExportQuery(request.url))));
}

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/quickstart">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return quickstartHandle(async () => {
    const read = await readQuickstartBody(request);
    if (!read.ok) return read.response;
    const body = parseUpdateRequest(read.body);
    if (body.mode === "preview") return json(await previewUpdate(slug, body));
    return json(await applyUpdate(slug, body));
  });
}
