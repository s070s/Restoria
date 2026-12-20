/**
 * «Καθαρισμός παλιών κλειδιών Cloudflare» (RS-AUTO-03-e): the login's other API keys are listed by number (never the
 * editor's own key, never one Cloudflare's Workers Builds made), the Owner writes the numbers to delete, confirms with
 * the typed word, and they are deleted by API; a last read proves they are gone.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-cp-cleanup-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const CP_KEY_CLEANUP_ID = "cp-key-cleanup";

/** «1» or «1, 3, 4». */
export const KEY_NUMBERS_PATTERN = "^\\s*\\d{1,3}(\\s*,\\s*\\d{1,3})*\\s*$";

export const CP_KEY_CLEANUP: WorkflowDefinition = {
  id: CP_KEY_CLEANUP_ID,
  title: "Καθαρισμός παλιών κλειδιών Cloudflare",
  description: "Τα άλλα κλειδιά API του λογαριασμού Cloudflare της επιχείρησης, με αριθμό· όσα διαλέξετε διαγράφονται. Το κλειδί του επεξεργαστή δεν εμφανίζεται ποτέ.",
  scope: "business",
  steps: [
    { id: "list", title: "Λίστα των άλλων κλειδιών", kind: "api" },
    {
      id: "choose",
      title: "Ποια κλειδιά θα διαγραφούν",
      kind: "human",
      human: {
        instructions: "Διαβάστε τη λίστα στη γραμμή του προηγούμενου βήματος και γράψτε τους αριθμούς των κλειδιών που δεν χρειάζεστε, χωρισμένους με κόμμα (π.χ. 1, 3). Γράψτε 0 αν δεν θέλετε να διαγραφεί τίποτα.",
        copyValues: [],
        paste: { label: "Αριθμοί κλειδιών", secret: false, pattern: KEY_NUMBERS_PATTERN },
      },
    },
    { id: "delete", title: "Διαγραφή των κλειδιών που διαλέξατε", kind: "api", destructive: true },
    { id: "verify", title: "Έλεγχος ότι διαγράφηκαν", kind: "check" },
  ],
};
