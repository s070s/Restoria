/**
 * «Πρόσθεση συνεργάτη» and «Αφαίρεση συνεργάτη» (RS-AUTO-14-d): a colleague of the Owner joins or leaves the business
 * GitHub organization. The Owner pastes the colleague's GitHub user name (not a secret); the editor checks that the user
 * exists and invites him as a member, or removes him. The organization's owner (the editor's own account) is never
 * removed. The runner's typed word is fixed («ΔΙΑΓΡΑΦΗ»), so the removal asks for the user name again in a step of its
 * own, and a different name stops it. Colleagues are the Owner's, never the Doctor's staff.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-github-members-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const COLLEAGUE_GITHUB_ADD_ID = "colleague-github-add";
export const COLLEAGUE_GITHUB_REMOVE_ID = "colleague-github-remove";

/** A GitHub user name: 1 to 39 letters, digits and single dashes, none at either end. */
export const GITHUB_LOGIN_PATTERN = "^(?!.*--)[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$";

export const COLLEAGUE_GITHUB_ADD: WorkflowDefinition = {
  id: COLLEAGUE_GITHUB_ADD_ID,
  title: "Πρόσθεση συνεργάτη",
  description: "Προσκαλεί έναν συνεργάτη σας στον οργανισμό GitHub της επιχείρησης ως μέλος, με το όνομα χρήστη του στο GitHub.",
  scope: "business",
  steps: [
    {
      id: "username",
      title: "Όνομα χρήστη του συνεργάτη στο GitHub",
      kind: "human",
      human: {
        instructions: "Γράψτε το όνομα χρήστη του συνεργάτη στο GitHub (το βλέπει στη διεύθυνση του προφίλ του, github.com/όνομα· όχι το email του). Ο επεξεργαστής ελέγχει ότι υπάρχει τέτοιος χρήστης.",
        copyValues: [],
        paste: { label: "Όνομα χρήστη στο GitHub", secret: false, pattern: GITHUB_LOGIN_PATTERN },
      },
    },
    { id: "invite", title: "Πρόσκληση στον οργανισμό GitHub", kind: "api" },
  ],
};

export const COLLEAGUE_GITHUB_REMOVE: WorkflowDefinition = {
  id: COLLEAGUE_GITHUB_REMOVE_ID,
  title: "Αφαίρεση συνεργάτη",
  description: "Βγάζει έναν συνεργάτη σας από τον οργανισμό GitHub της επιχείρησης (ή ακυρώνει την πρόσκλησή του). Ο ιδιοκτήτης του οργανισμού δεν αφαιρείται ποτέ.",
  scope: "business",
  steps: [
    {
      id: "username",
      title: "Όνομα χρήστη του συνεργάτη στο GitHub",
      kind: "human",
      human: {
        instructions: "Γράψτε το όνομα χρήστη του συνεργάτη που φεύγει. Ο επεξεργαστής ελέγχει ότι είναι μέλος ή έχει πρόσκληση που περιμένει, και ότι δεν είναι ο ιδιοκτήτης του οργανισμού.",
        copyValues: [],
        paste: { label: "Όνομα χρήστη στο GitHub", secret: false, pattern: GITHUB_LOGIN_PATTERN },
      },
    },
    {
      id: "confirm-name",
      title: "Γράψτε ξανά το όνομα για επιβεβαίωση",
      kind: "human",
      human: {
        instructions: "Γράψτε ξανά το ίδιο όνομα χρήστη. Αν διαφέρει από το προηγούμενο, η αφαίρεση δεν γίνεται.",
        copyValues: [],
        paste: { label: "Το όνομα χρήστη ξανά", secret: false, pattern: GITHUB_LOGIN_PATTERN },
      },
    },
    { id: "remove", title: "Αφαίρεση από τον οργανισμό GitHub", kind: "api", destructive: true },
  ],
};
