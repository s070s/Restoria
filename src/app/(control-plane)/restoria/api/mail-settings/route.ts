import { loadNodemailer } from "../../lib/mail-send";
import { isRecord } from "../../lib/is-record";
import { mailSettingsStatus, parseMailSettings, saveMailSettings, testMailConnection } from "../../lib/mail-settings";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../lib/route-guards";

/**
 * «Ρυθμίσεις email» (plan 39 task 6): `GET` the mailbox settings, whether a password is stored (never the password)
 * and whether the optional email package is installed; `POST {host, port, user, login?, senderName, password?}` saves them
 * (the password into the secrets file only). `POST {action: "test", …the same fields}` is «Δοκιμή σύνδεσης»: it logs in
 * with the typed password (or the stored one) and answers `{ok: true, works, message}`; nothing is saved or sent.
 */
export const dynamic = "force-dynamic";

async function answer(status: Awaited<ReturnType<typeof mailSettingsStatus>>): Promise<Response> {
  return json({ ok: true, ...status, mailerInstalled: (await loadNodemailer()) !== null });
}

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handle(async () => answer(await mailSettingsStatus()));
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    if (isRecord(read.body) && read.body.action === "test") {
      const result = await testMailConnection(read.body);
      return json({ ok: true, works: result.ok, message: result.message });
    }
    return answer(await saveMailSettings(parseMailSettings(read.body)));
  });
}
