import { keepBrevoKeyAlive, type KeepAliveDeps, type KeepAliveEnv } from "./brevo-keepalive";
import { getFromAddress, sendToInbox, type FormMailEnv } from "./email";

/**
 * The Brevo idle reminder (RS-SCALE-07), part of the Worker's weekly cron (`wrangler.jsonc`'s `triggers.crons`, Mondays).
 *
 * Brevo may close an account after 6 months without a login (its terms, 3.4), and the Worker's weekly API read may not
 * count as one. So three times a year the Doctor gets ONE plain-text Greek e-mail asking him to log in to Brevo once.
 * It is stateless: nothing is stored, no KV and no database. The Monday run whose UTC date is in the first seven days
 * of January, May or September sends it, and exactly one Monday of any year falls in such a window, so a year has three
 * reminders four months apart, and a missed run is simply not made up.
 *
 * It goes through the `FORM_EMAIL` binding to `FORM_EMAIL_TO`, like the contact form and the keep-alive's warning: that is
 * the same address as the binding's verified `destination_address` (Cloudflare's send to a verified destination is free).
 * A site with no Brevo list or no key does not use Brevo, so it gets no reminder; a refused key already has its own
 * warning e-mail, so no reminder is added to it.
 */

/** January, May and September (0-based months), four months apart so no gap nears Brevo's 6 months. */
const REMINDER_MONTHS = [0, 4, 8];
const LAST_DAY_OF_FIRST_WEEK = 7;
const MONDAY = 1;

export const IDLE_REMINDER_SUBJECT = "Συνδεθείτε μία φορά στο Brevo";
const IDLE_REMINDER_BODY = [
  "Ο ιστότοπός σας στέλνει το ενημερωτικό δελτίο μέσω του λογαριασμού σας στο Brevo.",
  "Το Brevo μπορεί να κλείσει έναν λογαριασμό στον οποίο δεν έχει συνδεθεί κανείς για 6 μήνες, και τότε διαγράφεται και δεν ανακτάται.",
  "Παρακαλούμε συνδεθείτε μία φορά στο https://app.brevo.com με τα στοιχεία σας, και αυτό είναι όλο. Δεν χρειάζεται να αλλάξετε τίποτα.",
  "Αυτό το μήνυμα το στέλνει ο ιστότοπος τρεις φορές τον χρόνο. Αν χρειάζεστε βοήθεια, επικοινωνήστε με το άτομο που φροντίζει τον ιστότοπό σας.",
].join("\n\n");

/**
 * Whether the cron run at `scheduledTime` (ms since 1970) is one of the year's three reminder runs; UTC, like the cron.
 * Monday is checked too, so a cron changed to run daily would still send three reminders a year, not twenty-one.
 */
export function isIdleReminderDay(scheduledTime: number): boolean {
  const date = new Date(scheduledTime);
  const isFirstMondayOfMonth = date.getUTCDay() === MONDAY && date.getUTCDate() <= LAST_DAY_OF_FIRST_WEEK;
  return isFirstMondayOfMonth && REMINDER_MONTHS.includes(date.getUTCMonth());
}

async function sendIdleReminder(env: FormMailEnv): Promise<void> {
  try {
    await sendToInbox(env,{ from: getFromAddress(), subject: IDLE_REMINDER_SUBJECT, text: IDLE_REMINDER_BODY });
  } catch (error) {
    const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.error(`brevo idle reminder: the e-mail could not be sent: ${reason}`);
  }
}

/** The whole weekly run: the keep-alive, then the idle reminder when it is due and the site uses Brevo. Never throws. */
export async function runWeeklyCron(env: KeepAliveEnv, scheduledTime: number, deps: KeepAliveDeps = {}): Promise<void> {
  const outcome = await keepBrevoKeyAlive(env, deps);
  if (outcome === "not_configured" || outcome === "refused") return;
  if (!isIdleReminderDay(scheduledTime)) return;
  await sendIdleReminder(env);
}
