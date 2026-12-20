/**
 * «Κλειδί build του γιατρού» (RS-AUTO-06-b): a site's build key, made in the Doctor's own Cloudflare account, kept in the
 * editor's keys file and registered as the site's Workers Builds key, so a repair later needs no new paste. The editor
 * first asks whether a stored key still works (then nothing else runs); otherwise the Doctor opens Cloudflare's form
 * already filled in (five permissions, all accounts, all zones, the name), ticks the last two by hand, presses
 * «Create Token» and the key is pasted here, checked, stored and connected to the build.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-site-build-key-impl.ts`.
 */
import { BUILD_KEY_NAME, buildTemplateKeys } from "./build-key-template";
import type { WorkflowDefinition } from "./workflow-model";

export const SITE_BUILD_KEY_ID = "site-build-key";

/** A Cloudflare key as the form shows it once (letters, digits, `_` and `-`). */
export const BUILD_KEY_PATTERN = "^[A-Za-z0-9_-]{30,200}$";

export const SITE_BUILD_KEY: WorkflowDefinition = {
  id: SITE_BUILD_KEY_ID,
  title: "Κλειδί build του γιατρού",
  description: "Το κλειδί με το οποίο κατασκευάζεται ο ιστότοπος, από τον λογαριασμό Cloudflare του γιατρού· αποθηκεύεται στον επεξεργαστή και συνδέεται με το build.",
  scope: "site",
  steps: [
    { id: "stored", title: "Υπάρχει αποθηκευμένο κλειδί;", kind: "check" },
    {
      id: "make-key",
      title: "Δημιουργία του κλειδιού στον λογαριασμό του γιατρού",
      kind: "human",
      human: {
        instructions:
          "Ο γιατρός συνδέεται στο Cloudflare με τον δικό του λογαριασμό (τον κωδικό και τον κωδικό δύο βημάτων τους πληκτρολογεί ο ίδιος). Πατήστε «Άνοιγμα σελίδας»: η φόρμα ανοίγει με το όνομα και όλα τα δικαιώματα επιλεγμένα· πατήστε «Continue to summary» και «Create Token», και επικολλήστε εδώ το κλειδί που εμφανίζεται μία φορά.",
        linkId: "cf-token-template",
        linkParams: { keys: buildTemplateKeys(), name: BUILD_KEY_NAME },
        copyValues: [{ label: "Όνομα κλειδιού", value: BUILD_KEY_NAME }],
        paste: { label: "Κλειδί build", secret: true, pattern: BUILD_KEY_PATTERN },
        needsDoctor: true,
      },
    },
    { id: "connect", title: "Αποθήκευση και σύνδεση με το build", kind: "api" },
  ],
};
