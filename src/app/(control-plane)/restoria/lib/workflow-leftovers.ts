/**
 * «Υπολείμματα δοκιμαστικού λογαριασμού» (RS-AUTO-13-b): what an old test left in a client's Cloudflare account and no
 * site of the editor uses: the editor's own `restoria-deploy-…` and `restoria-build-…` keys, Workers and Workers Builds
 * tokens. The Owner writes the account's id, reads the numbered list, writes the numbers to remove and types ΔΙΑΓΡΑΦΗ; the
 * editor deletes everything chosen (live run 2026-12-10: the Worker and Builds token calls work) and a last read proves it
 * is gone. KV namespaces and Zero Trust applications are not listed by the editor (no documented call): the last step's
 * line reminds to look at them.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-leftovers-impl.ts`.
 */
import { DESTRUCTIVE_CONFIRM_WORD, type WorkflowDefinition } from "./workflow-model";

export const ACCOUNT_LEFTOVERS_ID = "account-leftovers";

/** A Cloudflare account id: 32 hex characters. */
export const LEFTOVER_ACCOUNT_PATTERN = "^[0-9a-f]{32}$";
/** «1» or «1, 3, 4». */
export const LEFTOVER_NUMBERS_PATTERN = "^\\s*\\d{1,3}(\\s*,\\s*\\d{1,3})*\\s*$";

export const ACCOUNT_LEFTOVERS: WorkflowDefinition = {
  id: ACCOUNT_LEFTOVERS_ID,
  title: "Υπολείμματα δοκιμαστικού λογαριασμού",
  description: "Παλιά κλειδιά deploy, Workers και κλειδιά build ενός λογαριασμού Cloudflare που κανένας ιστότοπος του επεξεργαστή δεν χρησιμοποιεί· όσα διαλέξετε αφαιρούνται, όσα χρησιμοποιεί ιστότοπος δεν εμφανίζονται ποτέ.",
  scope: "client",
  steps: [
    {
      id: "account",
      title: "Ο λογαριασμός Cloudflare",
      kind: "human",
      human: {
        instructions: "Πατήστε «Άνοιγμα σελίδας», ανοίξτε τον λογαριασμό και αντιγράψτε από τη διεύθυνση της σελίδας το αναγνωριστικό του (32 ψηφία και γράμματα a-f). Επικολλήστε το εδώ.",
        linkId: "cf-workers-list",
        copyValues: [],
        paste: { label: "Αναγνωριστικό λογαριασμού", secret: false, pattern: LEFTOVER_ACCOUNT_PATTERN },
      },
    },
    { id: "list", title: "Λίστα των υπολειμμάτων", kind: "api" },
    {
      id: "choose",
      title: "Ποια υπολείμματα θα αφαιρεθούν",
      kind: "human",
      human: {
        instructions: "Διαβάστε τη λίστα στη γραμμή του προηγούμενου βήματος και γράψτε τους αριθμούς όσων δεν χρειάζεστε, χωρισμένους με κόμμα (π.χ. 1, 3). Γράψτε 0 αν δεν θέλετε να αφαιρεθεί τίποτα.",
        copyValues: [],
        paste: { label: "Αριθμοί υπολειμμάτων", secret: false, pattern: LEFTOVER_NUMBERS_PATTERN },
      },
    },
    {
      id: "confirm",
      title: "Επιβεβαίωση διαγραφής",
      kind: "human",
      human: {
        // The word is written out (not interpolated) so the Greek-text scan and the English key see the same sentence.
        instructions:
          "Η γραμμή αυτού του βήματος δείχνει όσα διαλέξατε· ο επεξεργαστής τα διαγράφει μόλις επιβεβαιώσετε. Για να προχωρήσει, πληκτρολογήστε τη λέξη ΔΙΑΓΡΑΦΗ.",
        copyValues: [],
        paste: { label: "Λέξη επιβεβαίωσης", secret: false, pattern: `^\\s*${DESTRUCTIVE_CONFIRM_WORD}\\s*$` },
      },
    },
    { id: "delete", title: "Διαγραφή όσων διαλέξατε", kind: "api", destructive: true },
    { id: "verify", title: "Έλεγχος ότι αφαιρέθηκαν", kind: "check" },
  ],
};
