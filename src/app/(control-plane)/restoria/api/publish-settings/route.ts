import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../lib/route-guards";
import { secretsStatus } from "../../publish/secrets";
import { parseSettingsInput, saveAndCheckSettings } from "../../publish/settings-check";

/**
 * «Ρυθμίσεις δημοσίευσης…» (plan 35, DESIGN §2, WP7): `GET` says what is stored (never the key); `POST` checks the
 * typed key with Cloudflare and stores the settings («Αποθήκευση»). Loopback only, like every route here.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handlePublishing(async () => json({ ok: true, settings: await secretsStatus() }));
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    return json({ ok: true, settings: await saveAndCheckSettings(parseSettingsInput(read.body), { fetch }) });
  });
}
