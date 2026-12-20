import { readPublishOverview, readSiteOverview } from "../../lib/publish-overview";
import { sweepWhenDiskLow } from "../../publish/disk-budget";
import { reportInterruptedLiveCompares } from "../../publish/live-compare";
import { guard, handlePublishing, json } from "../../lib/route-guards";

/** What the dashboard shows about publishing, read from disk only (plan 35, WP7): each site's `deploy` block cut to
 *  `SitePublishInfo`, and the settings' status without the key. `?slug=<folder>` reads that one site only (the
 *  editor, after an operation). */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const slug = new URL(request.url).searchParams.get("slug");
  return handlePublishing(async () => {
    // A live compare an earlier editor never ended (it was closed) gets its line in the site's log (RS-UPG-SAFE).
    reportInterruptedLiveCompares();
    const overview = slug === null ? await readPublishOverview() : await readSiteOverview(slug);
    // A nearly full disk is the cost of many sites: the idle working copies go now, in the background (RS-SCALE-06).
    void sweepWhenDiskLow(overview.disk ?? null);
    return json({ ok: true, ...overview });
  });
}
