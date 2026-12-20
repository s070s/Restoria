/**
 * «Ανανέωση κλειδιού Brevo» (RS-AUTO-04-c): a site's Brevo key is replaced in the order new → install → delete old. The
 * Owner makes the new key on Brevo's own page and pastes it (checked with Brevo, not saved yet); the editor installs it
 * as the site Worker's `BREVO_API_KEY` secret and keeps its copy; then the old key is deleted on the same Brevo page
 * (Brevo has no call for that) and the editor proves it by asking Brevo whether the old key still answers.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-brevo-key-roll-impl.ts`.
 */
import { BREVO_KEY_PATTERN } from "./brevo-key-copy";
import type { WorkflowDefinition } from "./workflow-model";

export const BREVO_KEY_ROLL_ID = "brevo-key-roll";

export const BREVO_KEY_ROLL: WorkflowDefinition = {
  id: BREVO_KEY_ROLL_ID,
  title: "Ανανέωση κλειδιού Brevo",
  description: "Νέο κλειδί Brevo για το newsletter του ιστότοπου: ελέγχεται, εγκαθίσταται στον ιστότοπο και μετά διαγράφεται το παλιό.",
  scope: "site",
  steps: [
    {
      id: "new-key",
      title: "Νέο κλειδί στο Brevo",
      kind: "human",
      human: {
        instructions:
          "Μπείτε στο Brevo με τον λογαριασμό του γιατρού και πατήστε «Άνοιγμα σελίδας». Φτιάξτε νέο κλειδί API («Generate a new API key») και επικολλήστε εδώ το κλειδί που εμφανίζεται μία φορά. Μην διαγράψετε ακόμη το παλιό.",
        linkId: "brevo-api-keys",
        copyValues: [],
        paste: { label: "Κλειδί Brevo", secret: true, pattern: BREVO_KEY_PATTERN.source },
      },
    },
    { id: "install", title: "Αποθήκευση και εγκατάσταση", kind: "api" },
    {
      id: "delete-old",
      title: "Διαγραφή του παλιού κλειδιού στο Brevo",
      kind: "human",
      human: {
        instructions:
          "Στην ίδια σελίδα του Brevo («Άνοιγμα σελίδας») διαγράψτε το παλιό κλειδί, όχι το νέο. Μετά πατήστε «Έλεγχος»: ο επεξεργαστής ρωτά το Brevo αν το παλιό κλειδί απαντά ακόμη.",
        linkId: "brevo-api-keys",
        copyValues: [],
      },
    },
  ],
};
