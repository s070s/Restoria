import { parseMailRequest, runMailAction } from "../../../../lib/client-mail";
import { parseClientId, readClientDetail } from "../../../../lib/clients";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";

/**
 * A client's email (plan 39 task 6): `POST {action, template}` — `preview` answers the subject and text (for
 * «Αντιγραφή κειμένου» and the `mailto:` link), `draft` opens the `.eml` in the Owner's mail program, `send` sends it
 * through his mailbox. One recipient, the client himself. Each answer carries the client's email log.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/clients/[id]/email">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handle(async () => {
    const clientId = parseClientId(id);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const result = await runMailAction(clientId, parseMailRequest(read.body));
    return json({ ok: true, ...result, emails: readClientDetail(clientId).emails });
  });
}
