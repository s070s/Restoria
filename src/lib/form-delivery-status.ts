import { isPlainFormAddress } from "@/lib/form-recipient";
import { deliveryLacksTurnstile } from "@/lib/forms-turnstile";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";

/**
 * Whether the contact form sends, as one line next to «Παραλήπτης φόρμας» (UXF-34): the form needs delivery switched on,
 * an address to send to (the recipient, else «Email επικοινωνίας», either one a plain address the publish can write,
 * `isPlainFormAddress`) and the site's spam check (the Turnstile key, `deliveryLacksTurnstile`). When more than one is
 * missing, the first to fix is told, in that order. A destination set by hand in the site's `wrangler.jsonc` is not
 * known here: with no recipient the line names «Email επικοινωνίας» as the source, and the recipient's hint tells the rest.
 * Pure and React-free, so `npm test` pins it.
 */
type FormDeliveryStatus =
  | { sends: true; email: string; source: FormAddressSource }
  | { sends: false; reason: FormDeliveryReason };

type FormDeliveryReason = "off" | "address" | "spam-check";

/** Where the address comes from: the typed recipient, or «Email επικοινωνίας» while the recipient is empty. */
type FormAddressSource = "recipient" | "contact";

/** Each reason in plain words, completing «Η φόρμα δεν στέλνει ακόμη: …». */
const REASON_TEXTS: Readonly<Record<FormDeliveryReason, string>> = {
  off: "η αποστολή φορμών είναι απενεργοποιημένη",
  address: "δεν έχει οριστεί έγκυρο email παραλαβής",
  "spam-check": "ο ιστότοπος δεν έχει ακόμη έλεγχο κατά των spam",
};

/** The address the messages go to and where it comes from, or `null` when there is none the publish could write. */
function receivingAddress(content: Content): { email: string; source: FormAddressSource } | null {
  const recipient = content.integrations.formDelivery.recipient?.trim() ?? "";
  if (recipient !== "") return isPlainFormAddress(recipient) ? { email: recipient, source: "recipient" } : null;
  const contactEmail = content.contact.email?.trim() ?? "";
  return isPlainFormAddress(contactEmail) && contactEmail !== "" ? { email: contactEmail, source: "contact" } : null;
}

export function formDeliveryStatus(content: Content): FormDeliveryStatus {
  if (!content.integrations.formDelivery.enabled) return { sends: false, reason: "off" };
  const address = receivingAddress(content);
  if (address === null) return { sends: false, reason: "address" };
  if (deliveryLacksTurnstile(content)) return { sends: false, reason: "spam-check" };
  return { sends: true, ...address };
}

/**
 * What the editor cannot know (UXF2-B4-C): whether the address is confirmed in the domain's email forwarding. A form that
 * is set up to send is therefore said to be "set to send", never that it sends, and the Owner is asked to try it.
 */
const FORWARDING_UNKNOWN_SENTENCE =
  "Ο επεξεργαστής δεν μπορεί να ελέγξει αν η διεύθυνση έχει επιβεβαιωθεί στην προώθηση email του τομέα· μετά τη δημοσίευση στείλτε ένα δοκιμαστικό μήνυμα από τη φόρμα.";

/** The status as the editor's sentence. */
export function formDeliveryStatusSentence(status: FormDeliveryStatus): string {
  if (!status.sends) return ui("Η φόρμα δεν στέλνει ακόμη: {reason}.", { reason: ui(REASON_TEXTS[status.reason]) });
  const forwardingSentence = ui(FORWARDING_UNKNOWN_SENTENCE);
  if (status.source === "contact") {
    return `${ui("Η φόρμα είναι ρυθμισμένη να στέλνει στο «Email επικοινωνίας» ({email}).", { email: status.email })} ${forwardingSentence}`;
  }
  return `${ui("Η φόρμα είναι ρυθμισμένη να στέλνει στο {email}.", { email: status.email })} ${forwardingSentence}`;
}
