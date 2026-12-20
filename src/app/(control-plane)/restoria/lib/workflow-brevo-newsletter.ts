/**
 * «Newsletter με Brevo» (RS-AUTO-10): the Doctor's Brevo account set up by hand on Brevo's own pages (the Owner's
 * choice: no Brevo account work by API), with the editor opening each page, offering the values to copy and checking
 * what it can: the domain's Brevo code in public DNS, the key (saved to the site's Worker and kept encrypted, which
 * starts the four-month sign-in reminder), the account's state, and, after a test sign-up, that the contact arrived.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-brevo-newsletter-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

/** A Brevo list or template number. */
export const BREVO_NUMBER_PATTERN = "^[0-9]{1,9}$";
/** A Brevo v3 API key (`lib/brevo-key-copy.ts` holds the same shape). */
const BREVO_KEY_PATTERN = "^xkeysib-[A-Za-z0-9-]{20,200}$";
const EMAIL_PATTERN = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$";

export const BREVO_NEWSLETTER_ID = "brevo-newsletter";

export const BREVO_NEWSLETTER: WorkflowDefinition = {
  id: BREVO_NEWSLETTER_ID,
  title: "Newsletter με Brevo",
  description: "Ο λογαριασμός Brevo του γιατρού, ο τομέας, ο αποστολέας, η λίστα, το πρότυπο επιβεβαίωσης και το κλειδί, βήμα βήμα· ο επεξεργαστής ελέγχει ό,τι μπορεί.",
  scope: "site",
  steps: [
    { id: "site-details", title: "Τομέας και όνομα του ιστότοπου", kind: "api" },
    {
      id: "brevo-account",
      title: "Λογαριασμός Brevo του γιατρού",
      kind: "human",
      human: {
        instructions:
          "Ο γιατρός πατά «Άνοιγμα σελίδας», γράφεται με το δικό του email, επιβεβαιώνει το email και συμπληρώνει τα στοιχεία του ιατρείου (δωρεάν πλάνο). Μετά πατήστε «Έλεγχος».",
        linkId: "brevo-signup",
        copyValues: [],
        needsDoctor: true,
      },
    },
    {
      id: "domain-auth",
      title: "Επαλήθευση του τομέα στο Brevo",
      kind: "human",
      human: {
        instructions:
          "Πατήστε «Άνοιγμα σελίδας», προσθέστε τον τομέα και πατήστε «Authenticate». Αν το Brevo προσφέρει αυτόματη σύνδεση με το Cloudflare, συνδεθείτε και εγκρίνετε· αλλιώς προσθέστε στο Cloudflare (DNS → Records) τις εγγραφές που δείχνει. Μετά πατήστε «Έλεγχος».",
        linkId: "brevo-domains",
        copyValues: [{ label: "Τομέας", value: "{domain}" }],
      },
    },
    {
      id: "sender",
      title: "Αποστολέας",
      kind: "human",
      human: {
        instructions: "Πατήστε «Άνοιγμα σελίδας», προσθέστε αποστολέα με τη διεύθυνση και το όνομα που αντιγράφετε εδώ, και πατήστε «Έλεγχος».",
        linkId: "brevo-senders",
        copyValues: [
          { label: "Διεύθυνση αποστολέα", value: "info@{domain}" },
          { label: "Όνομα αποστολέα", value: "{siteName}" },
        ],
      },
    },
    {
      id: "list",
      title: "Λίστα επαφών",
      kind: "human",
      human: {
        instructions: "Πατήστε «Άνοιγμα σελίδας», φτιάξτε μια λίστα με το όνομα που αντιγράφετε και επικολλήστε εδώ τον αριθμό της (ID).",
        linkId: "brevo-lists",
        copyValues: [{ label: "Όνομα λίστας", value: "Newsletter {siteName}" }],
        paste: { label: "Αριθμός λίστας", secret: false, pattern: BREVO_NUMBER_PATTERN },
      },
    },
    {
      id: "template",
      title: "Πρότυπο επιβεβαίωσης",
      kind: "human",
      human: {
        instructions:
          "Πατήστε «Άνοιγμα σελίδας», φτιάξτε νέο πρότυπο τύπου «Double opt-in» με το θέμα και το κείμενο που αντιγράφετε· το κουμπί επιβεβαίωσης έχει ως σύνδεσμο το {{ doubleoptin }}. Ενεργοποιήστε το και επικολλήστε εδώ τον αριθμό του (ID).",
        linkId: "brevo-templates",
        copyValues: [
          { label: "Θέμα", value: "Επιβεβαιώστε την εγγραφή σας στο newsletter: {siteName}" },
          { label: "Κείμενο", value: "Ευχαριστούμε για την εγγραφή σας στο newsletter. Πατήστε το κουμπί για να την επιβεβαιώσετε." },
          { label: "Σύνδεσμος κουμπιού", value: "{{ doubleoptin }}" },
        ],
        paste: { label: "Αριθμός προτύπου", secret: false, pattern: BREVO_NUMBER_PATTERN },
      },
    },
    {
      id: "api-key",
      title: "Κλειδί API του Brevo",
      kind: "human",
      human: {
        instructions:
          "Πατήστε «Άνοιγμα σελίδας», πατήστε «Generate a new API key», δώστε το όνομα που αντιγράφετε και επικολλήστε εδώ το κλειδί, που φαίνεται μία φορά. Ο επεξεργαστής το ελέγχει, το βάζει στον ιστότοπο και το κρατά κρυπτογραφημένο.",
        linkId: "brevo-api-keys",
        copyValues: [{ label: "Όνομα κλειδιού", value: "Restoria {domain}" }],
        paste: { label: "Κλειδί Brevo", secret: true, pattern: BREVO_KEY_PATTERN },
      },
    },
    { id: "account-state", title: "Κατάσταση του λογαριασμού Brevo", kind: "check" },
    { id: "site-settings", title: "Λίστα και πρότυπο στον ιστότοπο", kind: "api" },
    {
      id: "test-signup",
      title: "Δοκιμαστική εγγραφή",
      kind: "human",
      human: {
        instructions:
          "Δημοσιεύστε τον ιστότοπο, γραφτείτε στο newsletter του με ένα δικό σας email και πατήστε τον σύνδεσμο του μηνύματος επιβεβαίωσης. Μετά γράψτε εδώ αυτό το email και πατήστε «Έλεγχος».",
        copyValues: [],
        paste: { label: "Email της δοκιμής", secret: false, pattern: EMAIL_PATTERN },
      },
    },
  ],
};
