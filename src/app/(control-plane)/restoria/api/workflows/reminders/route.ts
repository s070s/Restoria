import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";
import { answerReminder, parseReminderAnswer, readDueReminders } from "../../../publish/reminders-service";

/**
 * The dashboard's reminders (RS-AUTO-01-i): `GET` answers `{ok, reminders}` (what is due now); `POST {action, id}`
 * with `action` `dismiss` (hide until the next period) or `confirm` («Το έκανα»: the period starts again today) answers
 * the reminders still due. No secret is read out: only dates (`publish/reminders-service.ts`).
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handle(async () => json({ ok: true, reminders: await readDueReminders(new Date()) }));
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const answer = parseReminderAnswer(read.body);
    return json({ ok: true, reminders: await answerReminder(answer, new Date()) });
  });
}
