import { localDateString } from "@/lib/editor-values";
import { guard, handle, json } from "../../../../lib/route-guards";
import { readDoctorGuide, readHandoverFacts, readHandoverPackFacts } from "../../../../lib/handover-facts";
import { handoverPack, handoverPackFileName, handoverPackHtml } from "../../../../lib/handover-pack";

/**
 * «Οδηγός παράδοσης…» of one site (plan 36 task 6): `GET` the facts its steps are built from, read from disk only.
 * `POST` is «Εκτύπωση πακέτου παράδοσης…» (todo p06-11): it answers the pack (the account sheet and the Doctor's guide) as a
 * printable page (`html`) and as a plain text file (`text`, saved by «Λήψη ως αρχείο κειμένου (.txt)»). It changes no client: marking «Παραδόθηκε» is `handed-over/route.ts` (UXF-20).
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => json({ ok: true, facts: await readHandoverFacts(slug) }));
}

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(() => {
    // The Owner's day on this PC's clock (the editor runs there), not the UTC day.
    const today = localDateString(new Date());
    const facts = readHandoverPackFacts(slug, today);
    const guide = readDoctorGuide();
    return json({ ok: true, fileName: handoverPackFileName(slug), text: handoverPack(facts, guide), html: handoverPackHtml(facts, guide) });
  });
}
