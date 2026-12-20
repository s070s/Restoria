import { cleanUpProspects, listCleanupCandidates, parseCleanupBody } from "../../../lib/prospect-cleanup";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";

/**
 * «Εκκαθάριση…» of «Πελάτες» (plan 56): `GET` lists the prospects whose last activity is older than the retention
 * period; `POST {ids}` deletes those of them that are still candidates (rows, files, sample sites) and answers what
 * was deleted and what was left. Loopback only, and a write needs this editor's own `Origin`, like every route here.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handle(() => json({ ok: true, candidates: listCleanupCandidates(new Date()) }));
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const ids = parseCleanupBody(read.body);
    return json({ ok: true, ...(await cleanUpProspects(ids, new Date())) });
  });
}
