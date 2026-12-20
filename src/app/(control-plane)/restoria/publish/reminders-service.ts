/**
 * The reminders of the dashboard card (RS-AUTO-01-i), from the real facts: when the control-plane key was last saved
 * (`secretsStatus().checkedAt`), which sites keep a Brevo key (`site-keys.ts`, dates only) and the days the Owner
 * confirmed a task or dismissed a reminder (`lib/reminder-store.ts`). `lib/reminders.ts` decides what is due.
 * A confirm («Το έκανα») moves the start of the period to now; a dismissal hides until the next period.
 */
import type { DatabaseSync } from "node:sqlite";
import { isRecord } from "../lib/is-record";
import { readConfirmations, readDismissals, saveConfirmation, saveDismissal } from "../lib/reminder-store";
import { brevoReminderId, CP_KEY_ROLL_ID, dismissalUntil, dueReminders, type Reminder, type ReminderFacts } from "../lib/reminders";
import { SiteError } from "../lib/site-error";
import { slugFormatProblem } from "@/lib/slug";
import { ui } from "@/lib/ui-text";
import { secretsStatus } from "./secrets";
import { allSiteKeyDates } from "./site-keys";

const BREVO_ID_PREFIX = "brevoSignIn:";

/** The later of two ISO dates (either may be missing). */
function latest(first: string | null | undefined, second: string | null | undefined): string | null {
  const dates = [first, second].filter((date): date is string => typeof date === "string" && !Number.isNaN(Date.parse(date)));
  return dates.reduce<string | null>((best, date) => (best === null || Date.parse(date) > Date.parse(best) ? date : best), null);
}

/** The reminder facts; a key file that cannot be read just now counts as "nothing known" (no reminder rather than a wrong one). */
async function collectFacts(confirmations: ReadonlyMap<string, string>): Promise<ReminderFacts> {
  const [status, siteKeys] = await Promise.all([secretsStatus(), allSiteKeyDates().catch(() => new Map<string, { brevo: string | null }>())]);
  const brevoSlugs = new Set<string>([...siteKeys.keys()].filter((slug) => siteKeys.get(slug)?.brevo));
  for (const id of confirmations.keys()) {
    if (id.startsWith(BREVO_ID_PREFIX)) brevoSlugs.add(id.slice(BREVO_ID_PREFIX.length));
  }
  const brevoSites = [...brevoSlugs]
    .sort()
    .flatMap((slug) => {
      const lastConfirmedAt = latest(siteKeys.get(slug)?.brevo, confirmations.get(brevoReminderId(slug)));
      return lastConfirmedAt === null ? [] : [{ slug, lastConfirmedAt }];
    });
  return { controlPlaneKeyDate: latest(status.checkedAt, confirmations.get(CP_KEY_ROLL_ID)), brevoSites };
}

/** The reminders due at `now`. */
export async function readDueReminders(now: Date, given?: DatabaseSync): Promise<Reminder[]> {
  const facts = await collectFacts(readConfirmations(given));
  return dueReminders(facts, readDismissals(given), now);
}

export interface ReminderAnswer {
  readonly action: "dismiss" | "confirm";
  readonly id: string;
}

function invalid(): SiteError {
  return new SiteError("invalid_request", 400, ui("Η υπενθύμιση δεν στάλθηκε σωστά."));
}

/** The request body as an answer; `invalid_request` for anything but a known action on a known kind of id. */
export function parseReminderAnswer(body: unknown): ReminderAnswer {
  if (!isRecord(body) || (body.action !== "dismiss" && body.action !== "confirm") || typeof body.id !== "string") throw invalid();
  const knownId = body.id === CP_KEY_ROLL_ID || (body.id.startsWith(BREVO_ID_PREFIX) && slugFormatProblem(body.id.slice(BREVO_ID_PREFIX.length)) === null);
  if (!knownId) throw invalid();
  return { action: body.action, id: body.id };
}

/** Applies the answer and returns the reminders still due. A dismissal of a reminder that is not due is refused. */
export async function answerReminder(answer: ReminderAnswer, now: Date, given?: DatabaseSync): Promise<Reminder[]> {
  if (answer.action === "confirm") {
    saveConfirmation(answer.id, now, given);
    return readDueReminders(now, given);
  }
  const due = await readDueReminders(now, given);
  const reminder = due.find((item) => item.id === answer.id);
  if (!reminder) throw new SiteError("not_found", 404, ui("Αυτή η υπενθύμιση δεν είναι σε ισχύ."));
  saveDismissal(answer.id, dismissalUntil(reminder), now, given);
  return due.filter((item) => item.id !== answer.id);
}
