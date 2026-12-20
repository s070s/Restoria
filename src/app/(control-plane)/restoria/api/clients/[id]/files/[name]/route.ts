import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseClientId } from "../../../../../lib/clients";
import { clientSampleDir, SAMPLE_FILES } from "../../../../../lib/prospect-sample";
import { guard, handle, json } from "../../../../../lib/route-guards";
import { ui } from "@/lib/ui-text";

/**
 * «Άνοιγμα» of a client's sample file: `GET` one of `SAMPLE_FILES` by name (nothing else of the folder). The
 * offline HTML runs nothing even here: it has no scripts, and this answer forbids them and any network address.
 */
export const dynamic = "force-dynamic";

/** The offline file needs its own inline styles and `data:` pictures and fonts, and nothing else. */
const OFFLINE_POLICY = "default-src 'none'; img-src data:; media-src data:; font-src data:; style-src 'unsafe-inline'; sandbox allow-popups";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/clients/[id]/files/[name]">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { id, name } = await ctx.params;
  return handle(() => {
    const file = SAMPLE_FILES.find((entry) => entry.name === name);
    if (!file) return json({ error: "not_found" }, 404);
    const path = join(clientSampleDir(parseClientId(id)), file.name);
    let bytes: Buffer;
    try {
      bytes = readFileSync(path);
    } catch {
      return json({ error: "not_found", message: ui("Το αρχείο δεν υπάρχει ακόμη· πατήστε «Δείγμα ιστότοπου».") }, 404);
    }
    const headers: Record<string, string> = { "Content-Type": file.type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
    if (file.name.endsWith(".html")) headers["Content-Security-Policy"] = OFFLINE_POLICY;
    return new Response(new Uint8Array(bytes), { status: 200, headers });
  });
}
