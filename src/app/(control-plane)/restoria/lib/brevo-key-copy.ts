/**
 * «Κλειδί Brevo…» (plan 39 task 3): the texts and the one key check, shared by the dialog (browser) and the route
 * (`publish/brevo-key.ts`). Nothing here touches the disk or the network, so a client component may import it.
 *
 * The key is written as the Worker secret `BREVO_API_KEY` of the site's own Cloudflare account. It is never stored
 * on this computer, never sent back to the browser, and hidden from every log (`registerSecret`). The same save sets
 * up the newsletter's Turnstile check first (plan 45, B-09; `publish/turnstile-widget.ts`).
 */

/** The Worker secret the newsletter route reads (`src/worker/newsletter.ts`, `env.BREVO_API_KEY`). */
export const BREVO_KEY_SECRET_NAME = "BREVO_API_KEY";

/** A Brevo v3 API key (Brevo → SMTP & API → API Keys): `xkeysib-`, then letters, digits and dashes (64 hex characters, a dash, 16 more today). */
export const BREVO_KEY_PATTERN = /^xkeysib-[A-Za-z0-9-]{20,200}$/;

export const BREVO_KEY_LABEL = "Κλειδί Brevo";
const BREVO_KEY_SAVE_LABEL = "Αποθήκευση";
const BREVO_KEY_SAVING_LABEL = "Αποθηκεύεται…";
/** The dialog's status line while the key is checked at Brevo and then saved (UXF-25). */
export const BREVO_KEY_CHECKING_LINE = "Γίνεται έλεγχος του κλειδιού στο Brevo και μετά αποθήκευση…";

export const BREVO_KEY_DESCRIPTION =
  "Το κλειδί με το οποίο ο ιστότοπος προσθέτει τους νέους συνδρομητές του newsletter στον λογαριασμό Brevo του πελάτη. Αποθηκεύεται μόνο στον Worker του ιστότοπου στο Cloudflare, όχι σε αυτόν τον υπολογιστή, και δεν εμφανίζεται ποτέ ξανά. Μαζί προστίθεται ο έλεγχος Turnstile, που κρατά τα bots έξω από τη φόρμα. Για φόρμα επικοινωνίας χωρίς newsletter: «Μόνο έλεγχος Turnstile», χωρίς κλειδί.";

export const BREVO_KEY_HINT =
  "Στο Brevo: όνομα λογαριασμού (πάνω δεξιά) → SMTP & API → API Keys → Generate a new API key. Αρχίζει με xkeysib-. Επικολλήστε το ολόκληρο.";

export const BREVO_KEY_SET_LINE = "Ο ιστότοπος έχει ήδη κλειδί Brevo. Επικολλήστε νέο μόνο για να το αντικαταστήσετε.";
const BREVO_KEY_MISSING_NO_TURNSTILE_LINE =
  "Ο ιστότοπος δεν έχει ακόμη κλειδί Brevo, οπότε η εγγραφή στο newsletter δεν λειτουργεί. Δεν έχει ούτε έλεγχο Turnstile.";
const BREVO_KEY_NO_TURNSTILE_LINE =
  "Ο ιστότοπος έχει κλειδί Brevo αλλά όχι έλεγχο Turnstile κατά των bots. Επικολλήστε ξανά το κλειδί για να προστεθεί.";
export const BREVO_KEY_SAVED_LINE =
  "Το κλειδί και ο έλεγχος Turnstile αποθηκεύτηκαν στον ιστότοπο. Ισχύουν αμέσως, χωρίς νέα δημοσίευση· κάντε μία δοκιμαστική εγγραφή με δικό σας email.";
export const BREVO_KEY_SAVED_PUBLISH_LINE =
  "Το κλειδί και ο έλεγχος Turnstile αποθηκεύτηκαν. Πατήστε «Δημοσίευση» για να εμφανιστεί ο έλεγχος στη φόρμα· μετά κάντε μία δοκιμαστική εγγραφή με δικό σας email.";

/** Why a key cannot be saved yet: the Turnstile check is bound to the site's domain. */
export const BREVO_KEY_NO_DOMAIN =
  "Πρώτα συνδέστε έναν τομέα: «Σύνδεση τομέα…». Ο έλεγχος Turnstile κατά των bots δένεται με αυτόν. Το κλειδί Brevo δεν αποθηκεύτηκε.";

/** UXF-25 (A5-16): Brevo answered 401 to the key: it is wrong or cut short, or the account blocks this computer's IP address. Nothing was saved. */
export const BREVO_KEY_REJECTED =
  "Το Brevo δεν δέχτηκε το κλειδί (λάθος κλειδί ή μπλοκαρισμένη διεύθυνση IP στο Brevo). Ελέγξτε ότι το αντιγράψατε ολόκληρο. Το κλειδί δεν αποθηκεύτηκε.";
/** UXF-25 review: Brevo's 401 says the key is fine but its «Authorised IPs» list blocks this computer. The key may be right. */
export const BREVO_KEY_IP_BLOCKED =
  "Το Brevo μπλόκαρε αυτόν τον υπολογιστή: η ρύθμιση «Authorised IPs» του λογαριασμού δεν τον επιτρέπει. Προσθέστε τη διεύθυνση IP του ή απενεργοποιήστε τον περιορισμό στο Brevo και πατήστε ξανά «Αποθήκευση». Το κλειδί δεν αποθηκεύτηκε.";
/** UXF-25: no answer at all (no connection, timeout): the key may be right; it was not saved. */
export const BREVO_KEY_UNREACHABLE =
  "Δεν ήταν δυνατός ο έλεγχος του κλειδιού: το Brevo δεν απάντησε. Ελέγξτε την πρόσβαση στο internet και πατήστε ξανά «Αποθήκευση». Το κλειδί δεν αποθηκεύτηκε.";
/** UXF-25 review: Brevo answered, but with an error (5xx, 429): the connection is fine, the key may be right; it was not saved. */
export const BREVO_KEY_PROVIDER_ERROR =
  "Το Brevo απάντησε με σφάλμα και δεν έλεγξε το κλειδί. Δοκιμάστε ξανά σε λίγο. Το κλειδί δεν αποθηκεύτηκε.";
/** «Μόνο έλεγχος Turnstile» (RS-TURNSTILE-NO-BREVO): the contact form's check for a site with no newsletter and no Brevo key. */
const TURNSTILE_ONLY_LABEL = "Μόνο έλεγχος Turnstile";
const TURNSTILE_ONLY_BUSY_LABEL = "Δημιουργείται…";
export const TURNSTILE_ONLY_HINT =
  "Για ιστότοπο με φόρμα επικοινωνίας και χωρίς newsletter: δημιουργεί τον έλεγχο Turnstile κατά των bots στο Cloudflare του πελάτη (ή βρίσκει τον υπάρχοντα) χωρίς κλειδί Brevo.";
const TURNSTILE_ONLY_HAVE_LINE =
  "Ο ιστότοπος έχει έλεγχο Turnstile κατά των bots, αλλά όχι κλειδί Brevo, οπότε η εγγραφή στο newsletter δεν λειτουργεί.";
export const TURNSTILE_ONLY_SAVED_LINE =
  "Ο έλεγχος Turnstile ήταν ήδη αποθηκευμένος στον ιστότοπο. Αν δεν έχετε δημοσιεύσει από τότε, πατήστε «Δημοσίευση».";
export const TURNSTILE_ONLY_SAVED_PUBLISH_LINE =
  "Ο έλεγχος Turnstile αποθηκεύτηκε. Πατήστε «Δημοσίευση» για να εμφανιστεί στη φόρμα επικοινωνίας· μετά κάντε μία δοκιμαστική αποστολή με δικό σας email.";
/** Why a request with both a key and «Μόνο έλεγχος Turnstile» is refused: they are two separate actions. */
export const TURNSTILE_ONLY_WITH_KEY =
  "Το κλειδί Brevo και το «Μόνο έλεγχος Turnstile» είναι δύο ξεχωριστές ενέργειες· στείλτε μόνο το ένα. Δεν έγινε καμία αλλαγή.";
export const TURNSTILE_ONLY_NO_DOMAIN =
  "Πρώτα συνδέστε έναν τομέα: «Σύνδεση τομέα…». Ο έλεγχος Turnstile κατά των bots δένεται με αυτόν. Ο έλεγχος δεν δημιουργήθηκε.";

export const BREVO_KEY_EMPTY = "Επικολλήστε πρώτα το κλειδί Brevo.";
export const BREVO_KEY_WRONG_SHAPE =
  "Αυτό δεν μοιάζει με κλειδί Brevo: ένα κλειδί αρχίζει με xkeysib- και δεν έχει κενά. Αντιγράψτε το ξανά από το Brevo (SMTP & API → API Keys).";

/**
 * The spam check's own dialog (UXF2-B5-C, B5-05): the «Ρύθμιση ελέγχου κατά των spam…» button of the Φόρμες tab opens the
 * same dialog as «Κλειδί Brevo…», but for a contact form the Owner wants the check, not a newsletter key, so the dialog
 * is named and worded for the check and keeps the Brevo key in a closed fold.
 */
export const SPAM_CHECK_TITLE = "Έλεγχος κατά των spam";
export const SPAM_CHECK_DESCRIPTION =
  "Η φόρμα επικοινωνίας στέλνει μόνο όταν ο ιστότοπος έχει έλεγχο κατά των spam (Turnstile του Cloudflare). Δεν χρειάζεται κλειδί.";
/** Shown on «Πρώτη δημοσίευση…» of the «not ready» message while the publish opens. */
export const SPAM_CHECK_FIRST_PUBLISH_BUSY = "Γίνεται…";
export const SPAM_CHECK_BUTTON_LABEL = "Ρύθμιση ελέγχου";
export const SPAM_CHECK_HINT = "Δημιουργεί τον έλεγχο στο Cloudflare του πελάτη (ή βρίσκει τον υπάρχοντα). Δεν χρειάζεται κλειδί.";
export const SPAM_CHECK_NEWSLETTER_FOLD = "Έχω και newsletter (κλειδί Brevo)";
const SPAM_CHECK_MISSING_LINE = "Ο ιστότοπος δεν έχει ακόμη έλεγχο κατά των spam.";
const SPAM_CHECK_HAVE_LINE = "Ο ιστότοπος έχει έλεγχο κατά των spam.";
/** The first line when no domain is connected yet: the check is tied to the domain (the refusal then offers «Σύνδεση τομέα…»). */
export const SPAM_CHECK_DOMAIN_FIRST_LINE = "Πρώτα: «Σύνδεση τομέα…».";

/** What is wrong with a pasted key, in Greek, or `null` when it may be sent. The text is trimmed first. */
export function brevoKeyProblem(text: string): string | null {
  const key = text.trim();
  if (key === "") return BREVO_KEY_EMPTY;
  return BREVO_KEY_PATTERN.test(key) ? null : BREVO_KEY_WRONG_SHAPE;
}

/** The dialog's status line for what the route answered: is a key set on the site's Worker, and its Turnstile check? */
export function brevoKeyStatusLine(set: boolean, turnstile: boolean, spamCheck = false): string {
  if (spamCheck) return turnstile ? SPAM_CHECK_HAVE_LINE : SPAM_CHECK_MISSING_LINE;
  if (!set) return turnstile ? TURNSTILE_ONLY_HAVE_LINE : BREVO_KEY_MISSING_NO_TURNSTILE_LINE;
  return turnstile ? BREVO_KEY_SET_LINE : BREVO_KEY_NO_TURNSTILE_LINE;
}

/** The request the dialog has in flight: each of its two buttons shows its busy label only for its own. */
export type BrevoKeyPending = "key" | "turnstile" | null;

/** The labels of the dialog's two action buttons: the busy one says so, the other keeps its name (both are disabled meanwhile). */
export function brevoKeyButtonLabels(pending: BrevoKeyPending, spamCheck = false): { save: string; turnstile: string } {
  return {
    save: pending === "key" ? BREVO_KEY_SAVING_LABEL : BREVO_KEY_SAVE_LABEL,
    turnstile: pending === "turnstile" ? TURNSTILE_ONLY_BUSY_LABEL : spamCheck ? SPAM_CHECK_BUTTON_LABEL : TURNSTILE_ONLY_LABEL,
  };
}

/** The dialog's line after «Μόνο έλεγχος Turnstile»: a site key new to the document reaches the form with the next publish. */
export function turnstileOnlySavedLine(publishNeeded: boolean): string {
  return publishNeeded ? TURNSTILE_ONLY_SAVED_PUBLISH_LINE : TURNSTILE_ONLY_SAVED_LINE;
}

/** The dialog's line after a save: a site key new to the document reaches the form with the next publish. */
export function brevoKeySavedLine(publishNeeded: boolean): string {
  return publishNeeded ? BREVO_KEY_SAVED_PUBLISH_LINE : BREVO_KEY_SAVED_LINE;
}

/**
 * Where the dialog shows a refusal and what takes the focus (UXF-25 review): `key` (the key box, marked invalid: only a
 * key that is wrong), `domain` (beside «Σύνδεση τομέα…», which takes the focus), `save` (a line at the bottom, focus on
 * «Αποθήκευση» for a retry: the key itself was not refused), `bottom` (a line at the bottom, focus stays: «Μόνο έλεγχος Turnstile»).
 */
export type BrevoErrorPlace = "key" | "domain" | "save" | "bottom";

/** The place of a refusal of «Αποθήκευση», from the `field` the route named (`null` when it named none). */
export function brevoSaveErrorPlace(field: string | null): BrevoErrorPlace {
  if (field === "key") return "key";
  return field === "domain" ? "domain" : "save";
}

/** The place of a refusal of «Μόνο έλεγχος Turnstile»: no key is sent, so none is ever marked invalid. */
export function turnstileOnlyErrorPlace(field: string | null): BrevoErrorPlace {
  return field === "domain" ? "domain" : "bottom";
}
