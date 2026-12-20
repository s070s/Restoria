/**
 * «Εγγραφές DKIM» (RS-AUTO-08-a): the DKIM records an email provider (Brevo, Google, the host's mail) asks for are pasted
 * once, shown for a last look and added to the domain's zone in Cloudflare. A record that is already there is left alone;
 * a CNAME on a name that holds another record stops the step.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-domain-dkim-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const DOMAIN_DKIM_ID = "domain-dkim";

export const DOMAIN_DKIM: WorkflowDefinition = {
  id: DOMAIN_DKIM_ID,
  title: "Εγγραφές DKIM",
  description: "Προσθέτει στο Cloudflare τις εγγραφές DKIM που ζητά ο πάροχος email του τομέα.",
  scope: "site",
  steps: [
    { id: "zone", title: "Ο τομέας στο Cloudflare", kind: "check" },
    {
      id: "paste",
      title: "Επικόλληση των εγγραφών",
      kind: "human",
      human: {
        instructions:
          "Αντιγράψτε από τη σελίδα του παρόχου email τις εγγραφές DKIM και επικολλήστε τες εδώ, μία σε κάθε γραμμή, ως «όνομα τύπος τιμή» (ο τύπος είναι TXT ή CNAME).",
        copyValues: [],
        paste: { label: "Εγγραφές DKIM", secret: false, pattern: "[\\s\\S]+", multiline: true },
      },
    },
    {
      id: "confirm",
      title: "Επιβεβαίωση",
      kind: "human",
      human: {
        instructions: "Ελέγξτε τις εγγραφές που γράφει η γραμμή του βήματος. Αν είναι σωστές, πατήστε «Έλεγχος» και θα προστεθούν στο Cloudflare· αλλιώς πατήστε «Για αργότερα».",
        copyValues: [],
      },
    },
    { id: "add", title: "Προσθήκη στο Cloudflare", kind: "api" },
  ],
};
