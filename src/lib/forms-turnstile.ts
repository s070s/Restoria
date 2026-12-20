import type { Content } from "@/lib/schema";

/**
 * Form delivery switched on with no Turnstile site key (RS-AUDIT-COMPONENTS ENGINE-05): the form has no widget to get
 * a token from and the Worker refuses every submission without one (403), so the form draws itself inert
 * (`DefinitionForm`). One sentence for both places that say so: the Φόρμες tab, under the delivery switch, and the
 * pre-publish check `forms_without_turnstile`. Pure, so the editor can import it without any control-plane code.
 */
export const FORMS_NO_TURNSTILE_SENTENCE =
  "Η «Αποστολή φορμών» είναι ενεργή, αλλά ο ιστότοπος δεν έχει ακόμη έλεγχο κατά των spam· η φόρμα επικοινωνίας εμφανίζεται ανενεργή και δεν στέλνει μηνύματα. Στην αρχική σελίδα της Restoria ανοίξτε το μενού ⋯ του ιστότοπου → «Κλειδί Brevo…» → «Μόνο έλεγχος Turnstile» (δεν χρειάζεται κλειδί Brevo) και δημοσιεύστε ξανά.";

/**
 * The same warning in the editor when the host can open the spam-check set-up itself (`SiteCommands.spamCheck`, UXF2-B4-D):
 * no menu path to walk, the button beside it does it. The publish check keeps `FORMS_NO_TURNSTILE_SENTENCE`.
 */
export const FORMS_NO_TURNSTILE_EDITOR_SENTENCE = "Η φόρμα δεν στέλνει: λείπει ο έλεγχος κατά των spam. Ρυθμίστε τον και δημοσιεύστε ξανά.";

/** The button that opens the spam-check set-up from the Φόρμες tab. */
export const SPAM_CHECK_BUTTON_LABEL = "Ρύθμιση ελέγχου κατά των spam…";

/** Whether delivery is on while the site has no Turnstile site key (an empty text counts as none). */
export function deliveryLacksTurnstile(content: Content): boolean {
  return content.integrations.formDelivery.enabled && !content.integrations.turnstile.siteKey;
}
