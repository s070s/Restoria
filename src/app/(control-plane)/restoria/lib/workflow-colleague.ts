/**
 * «Συνεργάτης: ένταξη» and «Συνεργάτης: αποχώρηση» (RS-AUTO-18-a): everything a colleague of the Owner needs, as one
 * run each, composed (`lib/workflow-compose.ts`) from the GitHub invitation and removal of RS-AUTO-14-d and the steps
 * only a person does. Joining: the GitHub invitation, his copy of the editor, his email, and his place in each Doctor's
 * Cloudflare account. Leaving: the reverse of every one of those.
 *
 * Every joining step has its leaving counterpart (`COLLEAGUE_REMOVAL_COUNTERPARTS`). The steps that only collect a name
 * (his GitHub user name, the typed-again name, his email) must come before the step that uses it, so they are asked
 * first; the steps that do something come in exactly the reverse order of joining.
 * Colleagues are the Owner's, never the Doctor's staff. Texts are plain Greek; the views say them with `ui()`.
 * Pure: the work is `publish/workflow-colleague-impl.ts`.
 */
import { composeDefinition } from "./workflow-compose";
import { COLLEAGUE_GITHUB_ADD, COLLEAGUE_GITHUB_REMOVE } from "./workflow-github-members";
import type { WorkflowDefinition, WorkflowStepDefinition } from "./workflow-model";

export const COLLEAGUE_ADD_ID = "colleague-add";
export const COLLEAGUE_REMOVE_ID = "colleague-remove";

/** The prefix of the GitHub part's steps in both composed workflows (`gh-username`, `gh-invite`, `gh-remove`). */
export const GITHUB_PART_PREFIX = "gh";

const EMAIL_PATTERN = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$";
/** The role the colleague gets in each Doctor's account (the Owner manual «The license and the colleague role»). */
const DOCTOR_ACCOUNT_ROLE = "Administrator";

const COLLEAGUE_EMAIL_PASTE = { label: "Email του συνεργάτη", secret: false, pattern: EMAIL_PATTERN } as const;

const EDITOR_COPY_STEP: WorkflowStepDefinition = {
  id: "editor-copy",
  title: "Αντίγραφο του επεξεργαστή",
  kind: "human",
  human: {
    instructions:
      "Ο συνεργάτης χρειάζεται δικό του αντίγραφο του επεξεργαστή. Ο τεχνικός σας το ετοιμάζει ως αρχείο και εσείς του το στέλνετε· τα βήματα είναι στον οδηγό «The license and the colleague role» (OWNER-ACCOUNTS), στο σημείο «His copy». Δεν στέλνετε κλειδιά ή κωδικούς με το αντίγραφο. Όταν το στείλετε, πατήστε «Έλεγχος».",
    copyValues: [],
  },
};

function emailStep(instructions: string): WorkflowStepDefinition {
  return { id: "cf-email", title: "Email του συνεργάτη", kind: "human", human: { instructions, copyValues: [], paste: COLLEAGUE_EMAIL_PASTE } };
}

const EMAIL_STEP_JOINING = emailStep("Γράψτε το email που θα χρησιμοποιεί ο συνεργάτης στο Cloudflare. Στο επόμενο βήμα θα το αντιγράψετε στη φόρμα πρόσκλησης.");
const EMAIL_STEP_LEAVING = emailStep("Γράψτε το email που είχε ο συνεργάτης στο Cloudflare. Στο επόμενο βήμα θα το αντιγράψετε για να βρείτε τη γραμμή του.");

const DOCTOR_INVITE_STEP: WorkflowStepDefinition = {
  id: "cf-invite",
  title: "Πρόσκληση στον λογαριασμό Cloudflare του γιατρού",
  kind: "human",
  human: {
    instructions:
      "Ο γιατρός είναι μπροστά στην οθόνη. Πατήστε «Άνοιγμα σελίδας», διαλέξτε τον λογαριασμό του γιατρού, πατήστε «Invite» και δώστε το email και τον ρόλο που αντιγράφετε. Αν ο συνεργάτης δουλεύει σε περισσότερους γιατρούς, επαναλάβετε για τον λογαριασμό του καθενός. Μετά πατήστε «Έλεγχος».",
    linkId: "cf-members-pick",
    copyValues: [
      { label: "Email του συνεργάτη", value: "{cf-email}" },
      { label: "Ρόλος", value: DOCTOR_ACCOUNT_ROLE },
    ],
    needsDoctor: true,
  },
};

const EDITOR_COPY_BACK_STEP: WorkflowStepDefinition = {
  id: "editor-copy-back",
  title: "Το αντίγραφο του επεξεργαστή επιστρέφει",
  kind: "human",
  human: {
    instructions:
      "Γράψτε στον συνεργάτη ότι η άδεια έληξε και ζητήστε του να σβήσει κάθε αντίγραφο του επεξεργαστή που έχει (το ζητά και η άδεια). Αν είχε φτιάξει ο ίδιος το κλειδί build ενός παλιού ιστότοπου, ακολουθήστε τον οδηγό «The license and the colleague role», «End a collaboration». Όταν το κάνετε, πατήστε «Έλεγχος».",
    copyValues: [],
  },
};

const DOCTOR_REMOVE_STEP: WorkflowStepDefinition = {
  id: "cf-remove",
  title: "Αφαίρεση από τον λογαριασμό Cloudflare του γιατρού",
  kind: "human",
  human: {
    instructions:
      "Ο γιατρός είναι μπροστά στην οθόνη. Πατήστε «Άνοιγμα σελίδας», διαλέξτε τον λογαριασμό του γιατρού, βρείτε τη γραμμή του συνεργάτη (με το email που αντιγράφετε), πατήστε «⋯» και «Remove member». Αν ο συνεργάτης ήταν σε περισσότερους γιατρούς, επαναλάβετε για τον καθένα. Μετά πατήστε «Έλεγχος».",
    linkId: "cf-members-pick",
    copyValues: [{ label: "Email του συνεργάτη", value: "{cf-email}" }],
    needsDoctor: true,
  },
};

const HEAD = {
  [COLLEAGUE_ADD_ID]: {
    id: COLLEAGUE_ADD_ID,
    title: "Συνεργάτης: ένταξη",
    description: "Όλα όσα χρειάζεται ένας νέος συνεργάτης σας: πρόσκληση στο GitHub, αντίγραφο του επεξεργαστή και πρόσκληση στον λογαριασμό Cloudflare του γιατρού.",
    scope: "business",
  },
  [COLLEAGUE_REMOVE_ID]: {
    id: COLLEAGUE_REMOVE_ID,
    title: "Συνεργάτης: αποχώρηση",
    description: "Όλα όσα κλείνουν όταν ένας συνεργάτης σας φεύγει: τα βήματα της ένταξης αντίστροφα, με την αφαίρεση από το GitHub στο τέλος.",
    scope: "business",
  },
} as const satisfies Record<string, Omit<WorkflowDefinition, "steps">>;

export const COLLEAGUE_ADD: WorkflowDefinition = composeDefinition(HEAD[COLLEAGUE_ADD_ID], [
  { prefix: GITHUB_PART_PREFIX, definition: COLLEAGUE_GITHUB_ADD },
  { step: EDITOR_COPY_STEP },
  { step: EMAIL_STEP_JOINING },
  { step: DOCTOR_INVITE_STEP },
]);

export const COLLEAGUE_REMOVE: WorkflowDefinition = composeDefinition(HEAD[COLLEAGUE_REMOVE_ID], [
  { step: EMAIL_STEP_LEAVING },
  { step: DOCTOR_REMOVE_STEP },
  { step: EDITOR_COPY_BACK_STEP },
  { prefix: GITHUB_PART_PREFIX, definition: COLLEAGUE_GITHUB_REMOVE },
]);

/**
 * Each joining step and the leaving step(s) that undo it. A step that only collects a value maps to the step that
 * collects it again; the others map to the step that undoes their work.
 */
export const COLLEAGUE_REMOVAL_COUNTERPARTS: Readonly<Record<string, readonly string[]>> = {
  "gh-username": ["gh-username", "gh-confirm-name"],
  "gh-invite": ["gh-remove"],
  "editor-copy": ["editor-copy-back"],
  "cf-email": ["cf-email"],
  "cf-invite": ["cf-remove"],
};
