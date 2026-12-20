/**
 * «Ρυθμίσεις του τομέα για το κοινό» (RS-AUTO-12-a): the public-facing settings of the site's Cloudflare zone: Always Use
 * HTTPS on, Bot Fight Mode off, Cloudflare's managed robots.txt off. The editor writes only what differs. AI-bots
 * protection is the Owner's decision and Crawler Hints has no API, so those are only reported.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-zone-public-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const ZONE_PUBLIC_ID = "zone-public";

export const ZONE_PUBLIC: WorkflowDefinition = {
  id: ZONE_PUBLIC_ID,
  title: "Ρυθμίσεις του τομέα για το κοινό",
  description: "Φέρνει τον τομέα του ιστότοπου στο Cloudflare στις σωστές ρυθμίσεις για το κοινό (πάντα HTTPS, χωρίς πρόσθετο έλεγχο bot) και αλλάζει μόνο ό,τι διαφέρει.",
  scope: "site",
  steps: [
    { id: "read", title: "Οι ρυθμίσεις του τομέα τώρα", kind: "check" },
    { id: "apply", title: "Αλλαγή των ρυθμίσεων που διαφέρουν", kind: "api" },
    { id: "crawler-hints", title: "Crawler Hints", kind: "check" },
  ],
};
