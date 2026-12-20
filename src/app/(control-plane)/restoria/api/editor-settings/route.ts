import { applyStoredUiLanguage, parseUiLanguageSetting, saveUiLanguageSetting } from "../../lib/editor-settings";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../lib/route-guards";

/**
 * «Ρυθμίσεις επεξεργαστή…» (RS-EDITOR-EN): `GET` the editor's settings (`{uiLanguage, stored}`); `POST {uiLanguage}`
 * stores the interface language, then the server's own texts follow it at once.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handle(async () => json({ ok: true, ...(await applyStoredUiLanguage()) }));
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const settings = saveUiLanguageSetting(parseUiLanguageSetting(read.body));
    await applyStoredUiLanguage();
    return json({ ok: true, ...settings });
  });
}
