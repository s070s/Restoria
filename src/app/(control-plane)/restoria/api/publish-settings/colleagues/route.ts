import { listColleagues, parseColleagues, saveColleagues } from "../../../lib/colleagues";
import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";

/**
 * «Συνεργάτες» of «Ρυθμίσεις δημοσίευσης…» (plan 39 task 1): `GET` lists them, `POST {colleagues: [...]}` replaces
 * the whole list (each row checked: name, e-mail, GitHub login). Stored in the control-plane database, never in
 * the secrets file. Loopback only, and a write needs this editor's own `Origin`, like every route here.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handlePublishing(() => json({ ok: true, colleagues: listColleagues() }));
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    return json({ ok: true, colleagues: saveColleagues(parseColleagues(read.body)) });
  });
}
