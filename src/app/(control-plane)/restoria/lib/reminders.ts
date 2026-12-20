/**
 * The dashboard's reminders (RS-AUTO-01-i): two things the Owner must do again and again, so the editor says when.
 * - `cpKeyRoll`: the control-plane Cloudflare key is made new every 180 days, counted from the day it was last saved;
 * - `brevoSignIn`: per site with a Brevo account, one sign-in every 4 months (an idle free account may be closed),
 *   counted from the last day the Owner confirmed it.
 *
 * `dueReminders` is pure: the facts, the dismissals and `now` come in, the reminders due at `now` go out. A dismissal
 * `{id, until}` hides its reminder until the next period starts (`dismissalUntil`: one period after the due date).
 * Days are UTC days; months are calendar months in UTC (a day that does not exist in the later month moves to its last
 * day), so the result never depends on the time zone of the PC. Client components may import it.
 */
import { ui } from "@/lib/ui-text";

export const REMINDER_KINDS = ["cpKeyRoll", "brevoSignIn"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** The control-plane key is rolled every this many days. */
export const CP_KEY_ROLL_DAYS = 180;
/** A Brevo account is signed in to every this many months. */
export const BREVO_SIGN_IN_MONTHS = 4;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ReminderFacts {
  /** When the control-plane key was last saved or rolled (ISO), or `null` when none is saved. */
  readonly controlPlaneKeyDate: string | null;
  /** The sites with a Brevo account and the last day each sign-in was confirmed (ISO). */
  readonly brevoSites: readonly { readonly slug: string; readonly lastConfirmedAt: string }[];
}

export interface ReminderDismissal {
  readonly id: string;
  /** ISO: the reminder stays hidden until this moment. */
  readonly until: string;
}

export interface Reminder {
  /** `cpKeyRoll`, or `brevoSignIn:<slug>`. */
  readonly id: string;
  readonly kind: ReminderKind;
  readonly siteSlug?: string;
  /** ISO: when it became due. */
  readonly dueAt: string;
  readonly title: string;
  readonly body: string;
}

export const CP_KEY_ROLL_ID = "cpKeyRoll";

export function brevoReminderId(slug: string): string {
  return `brevoSignIn:${slug}`;
}

/** `date` plus `months` calendar months in UTC; a day the later month lacks becomes that month's last day. */
export function addUtcMonths(date: Date, months: number): Date {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1, date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return target;
}

export function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function parseDate(iso: string | null): Date | null {
  if (iso === null) return null;
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : new Date(time);
}

/** When the period that starts at `start` ends, which is when the reminder of `kind` is due. */
function periodEnd(kind: ReminderKind, start: Date): Date {
  return kind === "cpKeyRoll" ? addUtcDays(start, CP_KEY_ROLL_DAYS) : addUtcMonths(start, BREVO_SIGN_IN_MONTHS);
}

/** Until when a dismissed reminder stays hidden: the next period after its due date. */
export function dismissalUntil(reminder: Pick<Reminder, "kind" | "dueAt">): string {
  return periodEnd(reminder.kind, new Date(reminder.dueAt)).toISOString();
}

function cpKeyReminder(facts: ReminderFacts, now: Date): Reminder | null {
  const saved = parseDate(facts.controlPlaneKeyDate);
  if (!saved) return null;
  const dueAt = periodEnd("cpKeyRoll", saved);
  if (dueAt.getTime() > now.getTime()) return null;
  return {
    id: CP_KEY_ROLL_ID,
    kind: "cpKeyRoll",
    dueAt: dueAt.toISOString(),
    title: ui("Ανανέωση του κλειδιού Cloudflare"),
    body: ui("Έχουν περάσει {days} ημέρες από την τελευταία αποθήκευση του κλειδιού Cloudflare. Φτιάξτε νέο κλειδί και αποθηκεύστε το στις «Ρυθμίσεις δημοσίευσης…».", { days: CP_KEY_ROLL_DAYS }),
  };
}

function brevoReminders(facts: ReminderFacts, now: Date): Reminder[] {
  const due: Reminder[] = [];
  for (const site of facts.brevoSites) {
    const confirmed = parseDate(site.lastConfirmedAt);
    if (!confirmed) continue;
    const dueAt = periodEnd("brevoSignIn", confirmed);
    if (dueAt.getTime() > now.getTime()) continue;
    due.push({
      id: brevoReminderId(site.slug),
      kind: "brevoSignIn",
      siteSlug: site.slug,
      dueAt: dueAt.toISOString(),
      title: ui("Είσοδος στο Brevo για τον ιστότοπο «{slug}»", { slug: site.slug }),
      body: ui("Έχουν περάσει {months} μήνες από την τελευταία φορά που μπήκατε στο λογαριασμό Brevo του ιστότοπου «{slug}». Μπείτε μία φορά και πατήστε «Το έκανα», ώστε ο λογαριασμός να μη κλείσει λόγω αδράνειας.", {
        months: BREVO_SIGN_IN_MONTHS,
        slug: site.slug,
      }),
    });
  }
  return due;
}

/** The reminders due at `now` and not hidden by a dismissal, the oldest due date first. */
export function dueReminders(facts: ReminderFacts, dismissals: readonly ReminderDismissal[], now: Date): Reminder[] {
  const candidates = [cpKeyReminder(facts, now), ...brevoReminders(facts, now)].filter((reminder): reminder is Reminder => reminder !== null);
  const hidden = (reminder: Reminder): boolean =>
    dismissals.some((dismissal) => dismissal.id === reminder.id && (parseDate(dismissal.until)?.getTime() ?? 0) > now.getTime());
  return candidates.filter((reminder) => !hidden(reminder)).sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.id.localeCompare(b.id));
}
