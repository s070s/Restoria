import { isRecord } from "../../../../../lib/is-record";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../../lib/route-guards";
import { applyGoPublic, planGoPublic, undoGoPublic } from "../../../../../lib/go-public-site";

/**
 * «Δημοσίευση στο Google…» of one site (RS-ONBOARD-05): `GET` answers what the action would do now, written nowhere.
 * `POST` checks the same preconditions again and, when they are met, unticks «Εκτός μηχανών αναζήτησης» in the site's
 * document (a normal save); a missing precondition is a 409 with its one Greek sentence and changes nothing. Neither
 * publishes (the dialog opens the normal «Δημοσίευση» next) and neither calls Google or any provider.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover/go-public">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(() => json({ ok: true, answer: planGoPublic(slug) }));
}

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover/go-public">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(() => json({ ok: true, answer: applyGoPublic(slug) }));
}

/**
 * The undo of the `POST`, sent when the «Δημοσίευση» it led to was closed, refused or failed: `{revision}` is the one the
 * `POST` answered. «Εκτός μηχανών αναζήτησης» goes back on only while the document is still at that revision (see
 * `undoGoPublic`); otherwise nothing changes. Answers `{ok: true}` either way.
 */
export async function DELETE(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover/go-public">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  const read = await readJson(request, MAX_SMALL_BODY_BYTES);
  if (!read.ok) return read.response;
  const revision = isRecord(read.body) ? read.body.revision : undefined;
  if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 0) {
    return json({ error: "invalid_request", field: "revision" }, 400);
  }
  return handle(() => {
    undoGoPublic(slug, revision);
    return json({ ok: true });
  });
}
