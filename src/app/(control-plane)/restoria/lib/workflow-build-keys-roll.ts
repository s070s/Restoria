/**
 * «Ανανέωση κλειδιών build» (RS-AUTO-04-b): every site that builds on Workers Builds gets a NEW build key, then each site is
 * switched to it, then the old keys are deleted — the Owner's order (new, switch, delete old); Cloudflare's own «Roll»
 * is not used. The new keys are made one by one in each Doctor's own account and pasted in the list's order; a site is
 * switched only with its own new key, and the first failure stops the step naming the site. The old key lives in the
 * Doctor's own account, which the editor cannot reach, so deleting it is the Doctor's click (API-FACTS has no delete
 * call for a Workers Builds key either).
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-build-keys-roll-impl.ts`.
 */
import { BUILD_KEY_NAME, buildTemplateKeys } from "./build-key-template";
import { BUILD_KEY_PATTERN } from "./workflow-site-build-key";
import type { WorkflowDefinition } from "./workflow-model";

export const BUILD_KEYS_ROLL_ID = "build-keys-roll";

export const BUILD_KEYS_ROLL: WorkflowDefinition = {
  id: BUILD_KEYS_ROLL_ID,
  title: "Ανανέωση κλειδιών build",
  description: "Νέο κλειδί build για κάθε ιστότοπο, από τον λογαριασμό Cloudflare του γιατρού του· οι ιστότοποι αλλάζουν κλειδί έναν έναν και μετά διαγράφονται τα παλιά.",
  scope: "business",
  steps: [
    { id: "list", title: "Λίστα ιστότοπων", kind: "api" },
    {
      id: "new-keys",
      title: "Νέο κλειδί για τον επόμενο ιστότοπο",
      kind: "human",
      human: {
        instructions:
          "Η γραμμή του βήματος λέει για ποιον ιστότοπο είναι το επόμενο κλειδί. Ο γιατρός αυτού του ιστότοπου συνδέεται στο Cloudflare με τον δικό του λογαριασμό (τον κωδικό και τον κωδικό δύο βημάτων τους πληκτρολογεί ο ίδιος). Πατήστε «Άνοιγμα σελίδας» (η φόρμα ανοίγει με όλα τα δικαιώματα επιλεγμένα), πατήστε «Continue to summary» και «Create Token», και επικολλήστε εδώ το κλειδί που εμφανίζεται μία φορά. Το βήμα μένει ανοιχτό μέχρι να έχουν όλοι οι ιστότοποι νέο κλειδί.",
        linkId: "cf-token-template",
        linkParams: { keys: buildTemplateKeys(), name: BUILD_KEY_NAME },
        copyValues: [{ label: "Όνομα κλειδιού", value: BUILD_KEY_NAME }],
        paste: { label: "Κλειδί build", secret: true, pattern: BUILD_KEY_PATTERN },
        needsDoctor: true,
      },
    },
    { id: "switch", title: "Αλλαγή του κλειδιού build ανά ιστότοπο", kind: "api" },
    {
      id: "delete-old",
      title: "Διαγραφή των παλιών κλειδιών build",
      kind: "human",
      human: {
        instructions:
          "Οι ιστότοποι κατασκευάζονται πια με τα νέα κλειδιά. Για κάθε ιστότοπο της λίστας ο γιατρός συνδέεται στο Cloudflare με τον δικό του λογαριασμό, ανοίγει τη σελίδα «Κλειδιά API του Cloudflare» (πατήστε «Άνοιγμα σελίδας») και διαγράφει το παλιό κλειδί build, αυτό που δεν είναι το νέο. Το κλειδί του επεξεργαστή δεν διαγράφεται ποτέ. Πατήστε «Έλεγχος» όταν τελειώσετε.",
        linkId: "cf-tokens",
        copyValues: [],
        needsDoctor: true,
      },
    },
  ],
};
