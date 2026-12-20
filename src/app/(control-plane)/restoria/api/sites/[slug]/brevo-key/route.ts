import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { isTurnstileOnlyRequest, parseBrevoKeyRequest, readBrevoKeyStatus, saveBrevoKey, saveTurnstileOnly } from "../../../../publish/brevo-key";
import { operationDeps } from "../../../../publish/operation-deps";

/**
 * «Κλειδί Brevo…» of one site (plan 39 task 3): `GET` says whether the site's Worker already has its
 * `BREVO_API_KEY` secret (`{ok, set}`), `POST {key}` writes it into the site's own Cloudflare account. The key is
 * never stored here and never answered back (`publish/brevo-key.ts`). `POST {turnstileOnly: true}` sets up only the
 * Turnstile check (a contact form without the newsletter) and answers `{ok, turnstile, publishNeeded}`.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/brevo-key">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => json({ ok: true, ...(await readBrevoKeyStatus(slug, operationDeps())) }));
}

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/brevo-key">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    // «Μόνο έλεγχος Turnstile» (RS-TURNSTILE-NO-BREVO): `{turnstileOnly: true}` sets up the check without a Brevo key.
    if (isTurnstileOnlyRequest(read.body)) return json({ ok: true, ...(await saveTurnstileOnly(slug, operationDeps())) });
    const key = parseBrevoKeyRequest(read.body);
    return json({ ok: true, ...(await saveBrevoKey(slug, key, operationDeps())) });
  });
}
