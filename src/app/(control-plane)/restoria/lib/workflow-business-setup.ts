/**
 * «Πρώτη ρύθμιση της επιχείρησης» and «Νέος υπολογιστής» (RS-AUTO-15-a): the Owner's once-only setup and the move to a new
 * PC, each one run made of the workflows that already exist plus the pages only a person can use (sign-ups, two-step
 * sign-in, the mailbox's app password). No password or code is typed into these steps: the person does it on the
 * service's page. Pure: the work is `publish/workflow-business-setup-impl.ts`.
 */
import { composeDefinition } from "./workflow-compose";
import { CP_KEY_CLEANUP } from "./workflow-cp-cleanup";
import { CP_KEY_NEW } from "./workflow-cp-new";
import { GITHUB_ORG } from "./workflow-github-org";
import { GITHUB_ROLL } from "./workflow-github-roll";
import type { WorkflowStepDefinition } from "./workflow-model";

export const BUSINESS_SETUP_ID = "business-setup";
export const NEW_PC_ID = "new-pc";

const CLOUDFLARE_ACCOUNT_STEP: WorkflowStepDefinition = {
  id: "cloudflare-account",
  title: "Λογαριασμός Cloudflare της επιχείρησης",
  kind: "human",
  human: {
    instructions:
      "Πατήστε «Άνοιγμα σελίδας» και κάντε εγγραφή με το email της επιχείρησης (όχι το προσωπικό σας, όχι του γιατρού). Μετά ενεργοποιήστε τη σύνδεση σε δύο βήματα: «My Profile» → «Authentication». Κρατήστε τους κωδικούς ανάκτησης στον διαχειριστή κωδικών σας και πατήστε «Έλεγχος».",
    linkId: "cf-signup",
    copyValues: [],
  },
};

const GITHUB_ACCOUNT_STEP: WorkflowStepDefinition = {
  id: "github-account",
  title: "Λογαριασμός GitHub της επιχείρησης",
  kind: "human",
  human: {
    instructions:
      "Πατήστε «Άνοιγμα σελίδας» και κάντε εγγραφή με το email της επιχείρησης. Μετά ενεργοποιήστε τη σύνδεση σε δύο βήματα: εικόνα προφίλ → «Settings» → «Password and authentication» → «Enable two-factor authentication». Κρατήστε τους κωδικούς ανάκτησης στον διαχειριστή κωδικών σας και πατήστε «Έλεγχος».",
    linkId: "gh-signup",
    copyValues: [],
  },
};

const MAIL_PASSWORD_STEP: WorkflowStepDefinition = {
  id: "mail-password",
  title: "Κωδικός εφαρμογής για το email",
  kind: "human",
  human: {
    instructions:
      "Για να στέλνει ο επεξεργαστής email στους πελάτες, το γραμματοκιβώτιό σας θέλει κωδικό εφαρμογής. Ανοίξτε τη σελίδα του παρόχου σας (Google ή Microsoft), φτιάξτε κωδικό εφαρμογής και γράψτε τον στο «Πελάτες» → «Ρυθμίσεις email» → «Κωδικός», όχι εδώ. Μετά στείλτε ένα δοκιμαστικό email στον εαυτό σας και πατήστε «Έλεγχος».",
    choiceLinkIds: ["google-app-passwords", "ms-app-passwords"],
    copyValues: [],
  },
};

export const BUSINESS_SETUP = composeDefinition(
  {
    id: BUSINESS_SETUP_ID,
    title: "Πρώτη ρύθμιση της επιχείρησης",
    description: "Οι λογαριασμοί της επιχείρησης με σύνδεση σε δύο βήματα, η σύνδεση του gh, το κλειδί Cloudflare του επεξεργαστή, ο οργανισμός GitHub και το email, μία φορά.",
    scope: "business",
  },
  [
    { step: CLOUDFLARE_ACCOUNT_STEP },
    { step: GITHUB_ACCOUNT_STEP },
    { prefix: "key", definition: CP_KEY_NEW },
    { prefix: "github", definition: GITHUB_ROLL },
    { prefix: "org", definition: GITHUB_ORG },
    { step: MAIL_PASSWORD_STEP },
  ],
);

export const NEW_PC = composeDefinition(
  {
    id: NEW_PC_ID,
    title: "Νέος υπολογιστής",
    description: "Σε νέο υπολογιστή: νέα σύνδεση του gh, νέο κλειδί Cloudflare του επεξεργαστή, διαγραφή των κλειδιών του παλιού και το email.",
    scope: "business",
  },
  [
    { prefix: "key", definition: CP_KEY_NEW },
    { prefix: "github", definition: GITHUB_ROLL },
    { prefix: "cleanup", definition: CP_KEY_CLEANUP },
    { step: MAIL_PASSWORD_STEP },
  ],
);
