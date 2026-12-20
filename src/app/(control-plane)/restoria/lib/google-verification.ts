/**
 * The optional «Κωδικός Google» of «Σύνδεση τομέα…» (plan 62, item 17): Google Search Console's «Domain» property
 * asks for one TXT record at the domain, `google-site-verification=<code>`. Pure, so the dialog checks it as the
 * route does.
 */

/** What Google's TXT record starts with. */
const GOOGLE_PREFIX = "google-site-verification=";
/** The code after the prefix: Google's are 43 characters of base64url; a little room either way. */
const GOOGLE_CODE = /^[A-Za-z0-9_-]{10,100}$/;

export const GOOGLE_CODE_INVALID =
  "Επικολλήστε τον κωδικό επαλήθευσης όπως τον δίνει το Google Search Console (google-site-verification=…), ή αφήστε το πεδίο κενό.";

/** The record as typed (`google-site-verification=…`, quoted or not, or the code alone), or `null` when it is not one. */
export function normalizeGoogleVerification(typed: string): string | null {
  const bare = typed.trim().replace(/^"|"$/g, "").trim();
  const code = bare.startsWith(GOOGLE_PREFIX) ? bare.slice(GOOGLE_PREFIX.length) : bare;
  return GOOGLE_CODE.test(code) ? `${GOOGLE_PREFIX}${code}` : null;
}
