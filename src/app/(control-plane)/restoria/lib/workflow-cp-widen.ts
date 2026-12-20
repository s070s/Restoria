/**
 * «Κλειδί για όλους τους πελάτες» (RS-AUTO-03-d): the control-plane key edits its own record so it covers every
 * account and every zone of the login and has every permission the editor needs; then it is proven as after a save.
 * The key's value does not change. Texts are plain Greek; the views say them with `ui()`.
 * Pure: the work is `publish/workflow-cp-widen-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const CP_KEY_WIDEN_ID = "cp-key-widen";

export const CP_KEY_WIDEN: WorkflowDefinition = {
  id: CP_KEY_WIDEN_ID,
  title: "Κλειδί για όλους τους πελάτες",
  description: "Το κλειδί των «Ρυθμίσεων δημοσίευσης…» φτάνει σε όλους τους λογαριασμούς και όλες τις διευθύνσεις, με όλα τα δικαιώματα που χρειάζεται ο επεξεργαστής· η τιμή του δεν αλλάζει.",
  scope: "business",
  steps: [
    { id: "widen", title: "Διεύρυνση του κλειδιού", kind: "api" },
    { id: "proof", title: "Απόδειξη ότι το κλειδί λειτουργεί", kind: "check" },
  ],
};
