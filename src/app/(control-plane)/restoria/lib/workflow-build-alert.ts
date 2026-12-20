/**
 * «Ειδοποίηση για αποτυχημένη δημοσίευση» (RS-AUTO-07-b): the Owner's email is told when a site's build fails in
 * Cloudflare. Cloudflare may not offer such an alert to an account, or refuse the editor's request; that is never a
 * failure of the run: the step's line then says which Cloudflare page to open and set it up by hand.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-build-alert-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const BUILD_ALERT_ID = "build-alert";

export const BUILD_ALERT: WorkflowDefinition = {
  id: BUILD_ALERT_ID,
  title: "Ειδοποίηση για αποτυχημένη δημοσίευση",
  description: "Ρυθμίζει το Cloudflare να στέλνει email στην επιχείρηση όταν αποτύχει η κατασκευή του ιστότοπου· αν δεν γίνεται αυτόματα, λέει ποια σελίδα να ανοίξετε.",
  scope: "site",
  steps: [
    { id: "alert", title: "Ειδοποίηση στο Cloudflare", kind: "api" },
    { id: "alert-state", title: "Έλεγχος της ειδοποίησης", kind: "check" },
  ],
};
