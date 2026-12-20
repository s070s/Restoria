import { getFromAddress, sendToInbox, type FormMailEnv } from "./email";
import { content } from "./forms";

/**
 * The weekly Brevo key keep-alive (the Worker's `scheduled` handler, `wrangler.jsonc`'s `triggers.crons`).
 *
 * Brevo deletes an API key that has not been used for 90 days. A practice with no newsletter sign-up for three months
 * would silently lose its newsletter, so once a week the Worker makes ONE read-only call with the key (the signed-up
 * list's own details, `GET /v3/contacts/lists/{listId}`: Contacts → Read is enough) and looks at the answer:
 * - 2xx: the key lives; one log line;
 * - 401 or 403: Brevo refuses the key (deleted, or switched off), so sign-ups fail: ONE plain-text Greek e-mail goes to
 *   the Doctor through the `FORM_EMAIL` binding, exactly as the contact form sends (`to` is `FORM_EMAIL_TO`, the same
 *   address as the binding's verified `destination_address`);
 * - any other answer, a network error or the timeout: logged only. A Brevo outage must not mail the Doctor.
 *
 * Nothing set up (no list in the document, or no `BREVO_API_KEY` secret) = nothing to keep alive: no call at all.
 * The key is never logged or e-mailed, not even when an error message happens to quote it.
 */

const BREVO_LISTS_URL = "https://api.brevo.com/v3/contacts/lists/";
const DEFAULT_TIMEOUT_MS = 10_000;

/** The e-mail's own wording: Greek, like the contact form's notification (the Doctor reads it in `el`). */
export const KEEPALIVE_EMAIL_SUBJECT = "Το ενημερωτικό δελτίο του ιστότοπου σταμάτησε";
const KEEPALIVE_EMAIL_BODY = [
  "Το κλειδί Brevo του ιστότοπού σας δεν λειτουργεί πια (το Brevo το αρνείται ή το έχει διαγράψει).",
  "Οι εγγραφές στο ενημερωτικό δελτίο από τον ιστότοπο δεν γίνονται δεκτές προς το παρόν, και οι επισκέπτες βλέπουν ότι η εγγραφή δεν ολοκληρώθηκε.",
  "Επικοινωνήστε με το άτομο που φροντίζει τον ιστότοπό σας, για να δημιουργηθεί νέο κλειδί.",
].join("\n\n");

type KeepAliveOutcome = "not_configured" | "alive" | "refused" | "unexpected" | "unreachable";

export interface KeepAliveEnv extends FormMailEnv {
  BREVO_API_KEY?: string;
}

/** Replaceable in tests: the network call, the document's list, the timeout. */
export interface KeepAliveDeps {
  fetch?: typeof fetch;
  listId?: string | number | null;
  timeoutMs?: number;
}

/** An error's text with the key cut out, so a log line can never carry it. */
function describeWithoutKey(error: unknown, key: string): string {
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return text.split(key).join("[key]");
}

async function notifyKeyRefused(env: FormMailEnv, key: string): Promise<void> {
  try {
    await sendToInbox(env,{ from: getFromAddress(), subject: KEEPALIVE_EMAIL_SUBJECT, text: KEEPALIVE_EMAIL_BODY });
  } catch (error) {
    console.error(`brevo keep-alive: the warning e-mail could not be sent: ${describeWithoutKey(error, key)}`);
  }
}

/** Runs the keep-alive once and says what it found; never throws. */
export async function keepBrevoKeyAlive(env: KeepAliveEnv, deps: KeepAliveDeps = {}): Promise<KeepAliveOutcome> {
  const key = env.BREVO_API_KEY;
  const listId = deps.listId === undefined ? content.integrations.brevo.listId : deps.listId;
  if (!key || listId === null || listId === "") return "not_configured";

  const send = deps.fetch ?? fetch;
  let status: number;
  try {
    const response = await send(`${BREVO_LISTS_URL}${encodeURIComponent(String(listId))}`, {
      method: "GET",
      headers: { "api-key": key, accept: "application/json" },
      // Not "error": workerd rejects it ("use manual and check the response status code"); a 3xx falls through to
      // "unexpected" below and is only logged.
      redirect: "manual",
      signal: AbortSignal.timeout(deps.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    status = response.status;
  } catch (error) {
    console.warn(`brevo keep-alive: no answer from Brevo (${describeWithoutKey(error, key)}); no e-mail sent`);
    return "unreachable";
  }

  if (status >= 200 && status < 300) {
    console.info(`brevo keep-alive: the key works (HTTP ${status})`);
    return "alive";
  }
  if (status === 401 || status === 403) {
    console.error(`brevo keep-alive: Brevo refuses the key (HTTP ${status}); e-mailing the site's owner`);
    await notifyKeyRefused(env, key);
    return "refused";
  }
  console.warn(`brevo keep-alive: unexpected answer from Brevo (HTTP ${status}); no e-mail sent`);
  return "unexpected";
}
