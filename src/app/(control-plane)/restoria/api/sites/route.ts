import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../lib/route-guards";
import { createSiteFromBody } from "../../lib/site-create";
import { listSites } from "../../lib/sites";
import { scheduleBackup } from "../../publish/backup-queue";

/** The workspace's sites (plan 34, DESIGN §3.3): list them, or create one from any of the six sources. */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handle(() => json({ ok: true, sites: listSites() }));
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    // Check, make, queue the backup, keep the client file (the one creation path of «Νέος πελάτης…» and the quick-start import).
    return json({ ok: true, ...createSiteFromBody(read.body, { scheduleBackup }) }, 201);
  });
}
