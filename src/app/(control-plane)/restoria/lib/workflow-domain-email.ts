/**
 * «Email του τομέα» (RS-AUTO-09-c): Cloudflare forwards the mail of `info@<domain>` to the Doctor's own address and the
 * domain may send mail. It stops at once when the domain already has a mailbox elsewhere (MX records), because switching
 * routing on would stop that mail. The Doctor's address is confirmed by a link Cloudflare e-mails to him.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-domain-email-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const DOMAIN_EMAIL_ID = "domain-email";

/** What goes before the `@` of the forwarding address. */
export const FORWARD_LOCAL_PART = "info";
/** A plain e-mail address: no spaces, one `@`, a dot in the domain. */
const EMAIL_PATTERN = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$";

export const DOMAIN_EMAIL: WorkflowDefinition = {
  id: DOMAIN_EMAIL_ID,
  title: "Email του τομέα",
  description: "Προώθηση των μηνυμάτων του info@ του τομέα στο email του γιατρού μέσω Cloudflare, και ενεργοποίηση της αποστολής email από τον τομέα.",
  scope: "site",
  steps: [
    { id: "no-mailbox", title: "Υπάρχει ήδη γραμματοκιβώτιο;", kind: "check" },
    { id: "enable-routing", title: "Ενεργοποίηση της προώθησης email", kind: "api" },
    {
      id: "doctor-email",
      title: "Email του γιατρού",
      kind: "human",
      human: {
        instructions: "Γράψτε το email του γιατρού, όπου θα φτάνουν τα μηνύματα που στέλνονται στο info@ του τομέα.",
        copyValues: [],
        paste: { label: "Email του γιατρού", secret: false, pattern: EMAIL_PATTERN },
      },
    },
    { id: "destination", title: "Προσθήκη της διεύθυνσης προορισμού", kind: "api" },
    {
      id: "verify",
      title: "Επιβεβαίωση της διεύθυνσης",
      kind: "human",
      human: {
        instructions: "Ο γιατρός ανοίγει το μήνυμα που του έστειλε το Cloudflare και πατά τον σύνδεσμο επιβεβαίωσης. Μετά επιβεβαιώστε το βήμα εδώ· αν δεν έχει φτάσει ακόμη, μένει ανοιχτό.",
        linkId: "cf-email-routing",
        copyValues: [],
        needsDoctor: true,
      },
    },
    { id: "rule", title: "Κανόνας προώθησης του info@", kind: "api" },
    { id: "sending", title: "Αποστολή email από τον τομέα", kind: "api" },
  ],
};
