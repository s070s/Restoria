/**
 * «Ανανέωση όλων των κλειδιών» (RS-AUTO-04-d): one run over the four renewals, in the order the six-month routine does
 * them: the editor's Cloudflare key, the GitHub sign-in, the build keys of every site, then each site's Brevo key (a
 * site workflow, so the run points at it and checks that every site with a Brevo key has a newer one). The run resumes at
 * the step it stopped on. Pure: the work is `publish/workflow-roll-all-impl.ts`.
 */
import { BUILD_KEYS_ROLL } from "./workflow-build-keys-roll";
import { composeDefinition } from "./workflow-compose";
import { CP_KEY_ROLL } from "./workflow-cp-roll";
import { GITHUB_ROLL } from "./workflow-github-roll";

export const ROLL_ALL_ID = "roll-all";
export const ROLL_ALL_START_STEP = "start";
export const ROLL_ALL_BREVO_STEP = "brevo-sites";
/** The run input holding when the run started: a Brevo key dated after it counts as renewed. */
export const ROLL_ALL_STARTED_INPUT = "startedAt";

export const ROLL_ALL = composeDefinition(
  {
    id: ROLL_ALL_ID,
    title: "Ανανέωση όλων των κλειδιών",
    description: "Το κλειδί Cloudflare του επεξεργαστή, η σύνδεση GitHub, τα κλειδιά build και τα κλειδιά Brevo, με τη σειρά, σε μία ροή που συνεχίζει από εκεί που σταμάτησε.",
    scope: "business",
  },
  [
    { step: { id: ROLL_ALL_START_STEP, title: "Ώρα έναρξης της ανανέωσης", kind: "api" } },
    { prefix: "cp", definition: CP_KEY_ROLL },
    { prefix: "github", definition: GITHUB_ROLL },
    { prefix: "build", definition: BUILD_KEYS_ROLL },
    {
      step: {
        id: ROLL_ALL_BREVO_STEP,
        title: "Κλειδιά Brevo των ιστότοπων",
        kind: "human",
        human: {
          instructions:
            "Ανοίξτε κάθε ιστότοπο που αναφέρει η γραμμή του βήματος και ολοκληρώστε εκεί την «Ανανέωση κλειδιού Brevo». Μετά πατήστε «Έλεγχος»: ο επεξεργαστής ελέγχει ότι κάθε ιστότοπος με κλειδί Brevo έχει κλειδί νεότερο από την αρχή αυτής της ανανέωσης.",
          copyValues: [],
        },
      },
    },
  ],
);
