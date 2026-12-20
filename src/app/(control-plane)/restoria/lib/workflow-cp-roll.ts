/**
 * «Ανανέωση κλειδιού Cloudflare» (RS-AUTO-03-c): the control-plane key gets a new value from Cloudflare's API, the
 * editor saves it at once and proves it works (verified, its permissions listed, one read). The old value stops
 * working the moment Cloudflare answers, so the roll is a step the Owner confirms by typing the word.
 * When Cloudflare refuses a key rolling itself, the Owner makes a new key by hand with «Νέο κλειδί Cloudflare».
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-cp-roll-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const CP_KEY_ROLL_ID = "cp-key-roll";

export const CP_KEY_ROLL: WorkflowDefinition = {
  id: CP_KEY_ROLL_ID,
  title: "Ανανέωση κλειδιού Cloudflare",
  description: "Νέα τιμή για το κλειδί των «Ρυθμίσεων δημοσίευσης…», αποθηκευμένη και ελεγμένη αμέσως· η παλιά σταματά να λειτουργεί.",
  scope: "business",
  steps: [
    { id: "check-key", title: "Έλεγχος του αποθηκευμένου κλειδιού", kind: "check" },
    { id: "roll", title: "Νέα τιμή του κλειδιού και αποθήκευση", kind: "api", destructive: true },
    { id: "proof", title: "Απόδειξη ότι το νέο κλειδί λειτουργεί", kind: "check" },
  ],
};
