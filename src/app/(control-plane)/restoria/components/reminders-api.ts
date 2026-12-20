/**
 * The browser side of `/restoria/api/workflows/reminders` (RS-AUTO-01-i): the reminders due now, and the Owner's answer
 * to one («Απόκρυψη μέχρι την επόμενη φορά» or «Το έκανα»). Same rules as `domain-api.ts`: JSON bodies, the route's own
 * Greek sentence on a refusal, types only from the server modules.
 */
import type { Reminder } from "../lib/reminders";
import { requestJson, type ApiResult } from "./site-api";

export type { Reminder } from "../lib/reminders";

const REMINDERS_PATH = "/restoria/api/workflows/reminders";

const remindersOf = (body: Record<string, unknown>): Reminder[] => (Array.isArray(body.reminders) ? (body.reminders as Reminder[]) : []);

async function call(method: string, body?: unknown): Promise<ApiResult<Reminder[]>> {
  const result = await requestJson(REMINDERS_PATH, { method, body }, remindersOf);
  if (result.ok) return result;
  const { body: _body, ...failure } = result;
  return failure;
}

export const fetchReminders = () => call("GET");

export const answerReminderRequest = (action: "dismiss" | "confirm", id: string) => call("POST", { action, id });
