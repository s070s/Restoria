import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../../lib/route-guards";
import { readSiteRecordedSteps, setSiteStepDone } from "../../../../../lib/clients";
import { MANUAL_RECORDED_STEPS } from "../../../../../lib/client-rules";
import { ONLINE_STEP_ID } from "../../../../../lib/handover";
import { recordLiveOnlineStep } from "../../../../../lib/handover-online";
import { isRecord } from "../../../../../lib/is-record";
import { validateSiteSlug } from "../../../../../lib/sites";

/**
 * The guide's tick of one step that is written on the site's client record (UXF-20): `POST {step, done}` for `lawyer` and `mail`
 * (ticked by hand). `POST {step: "online"}` is no tick: the editor makes its own live status read (GET only, with a time limit)
 * and records only a clear answer; a `done` in that body is ignored, so no caller can write «Έλεγχος online» by saying so. It writes
 * the same task the client's checklist shows, so the panel and the guide agree after reopening. Answers `{ok, recorded}`, every
 * recorded step now ticked.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover/steps">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    validateSiteSlug(slug);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    if (!isRecord(read.body) || typeof read.body.step !== "string") return json({ error: "invalid_request" }, 400);
    const { step } = read.body;
    if (step === ONLINE_STEP_ID) return json({ ok: true, recorded: await recordLiveOnlineStep(slug) });
    if (!MANUAL_RECORDED_STEPS.includes(step) || typeof read.body.done !== "boolean") return json({ error: "invalid_request" }, 400);
    return json({ ok: true, recorded: setSiteStepDone(slug, step, read.body.done) });
  });
}
