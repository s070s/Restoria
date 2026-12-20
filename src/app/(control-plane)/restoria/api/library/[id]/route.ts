import { readLibraryComponent, readLibraryVersion } from "../../../lib/component-library";
import { optionalVersion } from "../../../lib/library-requests";
import { guard, handle, json } from "../../../lib/route-guards";

/**
 * One library component: `GET` answers `{component}` (its versions and notes); `GET ?version=n` (or `?version=latest`)
 * answers `{entry}`, that version's tree, details and pictures, for the editor's side-by-side preview.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/library/[id]">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handle(() => {
    const asked = new URL(request.url).searchParams.get("version");
    if (asked !== null) {
      const version = asked === "latest" ? undefined : optionalVersion(asked);
      return json({ ok: true, entry: readLibraryVersion(id, version) });
    }
    return json({ ok: true, component: readLibraryComponent(id) });
  });
}
