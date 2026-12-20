/**
 * «Νέο κλειδί Cloudflare» (RS-AUTO-03-a): the first control-plane key, or a new one when a roll is refused. The Owner
 * opens Cloudflare's form already filled in (every permission, all accounts, all zones, the name), presses «Create
 * Token» and pastes the key; the editor checks and saves it exactly as «Ρυθμίσεις δημοσίευσης…»
 * does. Without saved settings the GitHub organisation and login are asked first. A login without two-step sign-in
 * is a warning, never a stop.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-cp-new-impl.ts`.
 */
import { CP_KEY_NAME, templateKeys } from "./cp-key-template";
import type { WorkflowDefinition } from "./workflow-model";

export const CP_KEY_NEW_ID = "cp-key-new";

/** A Cloudflare key as the form shows it once (letters, digits, `_` and `-`). */
const KEY_PATTERN = "^[A-Za-z0-9_-]{30,200}$";
/** A GitHub organisation or login. */
const GITHUB_NAME_PATTERN = "^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$";

export const CP_KEY_NEW: WorkflowDefinition = {
  id: CP_KEY_NEW_ID,
  title: "Νέο κλειδί Cloudflare",
  description: "Το κλειδί των «Ρυθμίσεων δημοσίευσης…» από τη φόρμα του Cloudflare, συμπληρωμένη ήδη· ελέγχεται και αποθηκεύεται αμέσως.",
  scope: "business",
  steps: [
    {
      id: "github-org",
      title: "Οργανισμός GitHub",
      kind: "human",
      human: {
        instructions: "Γράψτε τον οργανισμό GitHub όπου ζουν τα αποθετήρια των ιστότοπων.",
        copyValues: [],
        paste: { label: "Οργανισμός GitHub", secret: false, pattern: GITHUB_NAME_PATTERN },
      },
    },
    {
      id: "github-login",
      title: "Λογαριασμός GitHub",
      kind: "human",
      human: {
        instructions: "Γράψτε τον λογαριασμό GitHub με τον οποίο είναι συνδεδεμένο το gh σε αυτόν τον υπολογιστή.",
        copyValues: [],
        paste: { label: "Λογαριασμός GitHub", secret: false, pattern: GITHUB_NAME_PATTERN },
      },
    },
    {
      id: "make-key",
      title: "Δημιουργία του κλειδιού στο Cloudflare",
      kind: "human",
      human: {
        instructions:
          "Μπείτε στο Cloudflare με τον λογαριασμό της επιχείρησης και πατήστε «Άνοιγμα σελίδας». Η φόρμα ανοίγει με το όνομα και όλα τα δικαιώματα επιλεγμένα· πατήστε «Continue to summary» και «Create Token», και επικολλήστε εδώ το κλειδί που εμφανίζεται μία φορά.",
        linkId: "cf-token-template",
        linkParams: { keys: templateKeys(), name: CP_KEY_NAME },
        copyValues: [{ label: "Όνομα κλειδιού", value: CP_KEY_NAME }],
        paste: { label: "Κλειδί Cloudflare", secret: true, pattern: KEY_PATTERN },
      },
    },
    { id: "two-step", title: "Έλεγχος σύνδεσης δύο βημάτων", kind: "check" },
    { id: "proof", title: "Απόδειξη ότι το κλειδί λειτουργεί", kind: "check" },
  ],
};
