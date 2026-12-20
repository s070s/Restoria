import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../../lib/route-guards";
import { setTurnstileConfirmed } from "../../../../../lib/handover-facts";
import { isRecord } from "../../../../../lib/is-record";

/**
 * The Owner's tick of the handover guide's Turnstile step (RS-TURNSTILE-HANDOVER): `POST {confirmed}` records, in the
 * site's `deploy` block, that the widget lists the site's addresses and its Worker holds `TURNSTILE_SECRET_KEY`
 * (`confirmed: false` clears it). No secret is read and Cloudflare is not asked; the answer is `{ok, hosts}`.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover/turnstile">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    if (!isRecord(read.body) || typeof read.body.confirmed !== "boolean") return json({ error: "invalid_request" }, 400);
    return json({ ok: true, hosts: setTurnstileConfirmed(slug, read.body.confirmed) });
  });
}
