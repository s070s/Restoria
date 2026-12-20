import { parseClientId } from "../../../../lib/clients";
import { findBrowser, launchBrowser } from "../../../../lib/headless-browser";
import { makeProspectSample, parseSampleSeed, sampleBrowserProfileDir, sampleFetcher } from "../../../../lib/prospect-sample";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";

/**
 * «Δείγμα ιστότοπου» of one client (plan 39 task 6): `POST {}` makes (or makes again) his draft site and its
 * screenshots and offline file with a new random look; `POST {seed}` («Ίδια παραλλαγή εμφάνισης») with that look number.
 * The headless browser reads this same editor, at the address the request came to (`Host`, which `guard` has just
 * found to be this computer's loopback address).
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/clients/[id]/sample">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handle(async () => {
    const clientId = parseClientId(id);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const seed = parseSampleSeed(read.body);
    const origin = `http://${request.headers.get("host")}`;
    const executable = findBrowser();
    const browser = executable ? { executable, profileDir: sampleBrowserProfileDir(), launch: launchBrowser } : null;
    const result = await makeProspectSample(clientId, origin, { browser, fetchResource: sampleFetcher(origin), seed });
    return json({ ok: true, ...result });
  });
}
