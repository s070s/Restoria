/**
 * «Διευθύνσεις του Turnstile» (RS-AUTO-11-a): the site's Turnstile widget must list every address the site answers on
 * (its workers.dev address and its own domain), and the site's Worker must hold the widget's secret. The editor adds
 * the missing addresses to the widget (never removing one) and checks that the Worker has the secret; it cannot read
 * the secret, only whether it is there.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-turnstile-hosts-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const TURNSTILE_HOSTS_ID = "turnstile-hosts";

export const TURNSTILE_HOSTS: WorkflowDefinition = {
  id: TURNSTILE_HOSTS_ID,
  title: "Διευθύνσεις του Turnstile",
  description: "Προσθέτει στον έλεγχο Turnstile του ιστότοπου τις διευθύνσεις του (workers.dev και τομέας) και ελέγχει ότι το Worker έχει το μυστικό κλειδί του.",
  scope: "site",
  steps: [
    { id: "widget-hosts", title: "Διευθύνσεις στον έλεγχο Turnstile", kind: "api" },
    { id: "worker-secret", title: "Μυστικό κλειδί του Turnstile στο Worker", kind: "check" },
  ],
};
