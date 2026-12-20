/**
 * «Οργανισμός GitHub» (RS-AUTO-14-a/b/c): the business GitHub organisation's member settings as the Owner manual wants
 * them, and its private repository for the client-list backup. The editor changes what GitHub's API lets it change and
 * writes nothing when it is already right; the settings only a click can change are listed in a last step the Owner does
 * on GitHub's page. Dependabot and code security are not set from the editor yet: that step says so and is skipped.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-github-org-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const GITHUB_ORG_ID = "github-org";

/** The private repository of the daily client-list backup (`scripts/client-backup.mjs`, `BACKUP_REPO_NAME`). */
export const BACKUP_REPO_NAME = "restoria-client-backup";

export const GITHUB_ORG: WorkflowDefinition = {
  id: GITHUB_ORG_ID,
  title: "Οργανισμός GitHub",
  description: "Φέρνει τις ρυθμίσεις μελών του οργανισμού GitHub στις σωστές, φτιάχνει το ιδιωτικό αποθετήριο για τα αντίγραφα και δείχνει όσα αλλάζουν μόνο με κλικ.",
  scope: "business",
  steps: [
    { id: "read", title: "Οι ρυθμίσεις του οργανισμού τώρα", kind: "check" },
    { id: "apply", title: "Αλλαγή των ρυθμίσεων που διαφέρουν", kind: "api" },
    { id: "security", title: "Dependabot και ασφάλεια κώδικα", kind: "api" },
    { id: "backup-repo", title: "Ιδιωτικό αποθετήριο για τα αντίγραφα", kind: "api" },
    {
      id: "click-only",
      title: "Ρυθμίσεις που αλλάζουν μόνο με κλικ",
      kind: "human",
      human: {
        instructions: "Πατήστε «Άνοιγμα σελίδας» και στα «Member privileges» του οργανισμού αλλάξτε όσες ρυθμίσεις γράφει η γραμμή του βήματος. Μετά επιβεβαιώστε το βήμα εδώ· το GitHub ξαναδιαβάζεται και, αν κάτι διαφέρει ακόμη, το βήμα μένει ανοιχτό.",
        linkId: "gh-org-member-privileges",
        copyValues: [],
      },
    },
  ],
};
