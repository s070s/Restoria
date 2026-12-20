/**
 * «Παράδοση ιστότοπου» (RS-AUTO-13-a): a site's handover as one run, in the order of the handover sequence (HHS B): the
 * Doctor's Cloudflare account, the site moved from elsewhere when it is an attached one, his build key, the domain (its
 * DKIM records before the nameservers change), the newsletter and the form check, the domain's email, the domain's
 * public settings, Google, the office listings, and the failed-build alert. Each part runs as it does alone; a part that needs what an
 * earlier one makes is checked when its turn comes. The old www record is not part of it: «Σύνδεση τομέα…» says when
 * «Παλιά εγγραφή www» is needed. Pure: the work is `publish/workflow-handover-impl.ts`.
 */
import { BREVO_NEWSLETTER } from "./workflow-brevo-newsletter";
import { BUILD_ALERT } from "./workflow-build-alert";
import { composeDefinition } from "./workflow-compose";
import { DOMAIN_DKIM } from "./workflow-domain-dkim";
import { DOMAIN_EMAIL } from "./workflow-domain-email";
import { DOMAIN_NAMESERVERS } from "./workflow-domain-nameservers";
import { GOOGLE_CHECKS } from "./workflow-google";
import { CLINIC_LISTINGS } from "./workflow-listings";
import type { WorkflowStepDefinition } from "./workflow-model";
import { SITE_BUILD_KEY } from "./workflow-site-build-key";
import { TURNSTILE_HOSTS } from "./workflow-turnstile-hosts";
import { ZONE_PUBLIC } from "./workflow-zone-public";

export const SITE_HANDOVER_ID = "site-handover";
export const HANDOVER_DOCTOR_ACCOUNT_STEP = "doctor-account";
export const HANDOVER_ATTACHED_STEP = "attached-site";
export const HANDOVER_CONNECT_DOMAIN_STEP = "connect-domain";

const DOCTOR_ACCOUNT: WorkflowStepDefinition = {
  id: HANDOVER_DOCTOR_ACCOUNT_STEP,
  title: "Ο λογαριασμός Cloudflare του γιατρού",
  kind: "human",
  human: {
    instructions:
      "Αν δεν έγινε ήδη, τρέξτε πρώτα τη ροή «Λογαριασμός Cloudflare του γιατρού» για τον πελάτη αυτού του ιστότοπου (ομάδα «Πελάτης»): ο γιατρός κάνει εγγραφή και σας προσκαλεί. Μετά πατήστε «Έλεγχος».",
    copyValues: [],
    needsDoctor: true,
  },
};

const ATTACHED_SITE: WorkflowStepDefinition = {
  id: HANDOVER_ATTACHED_STEP,
  title: "Ιστότοπος από αλλού: μεταφορά στον λογαριασμό του γιατρού",
  kind: "human",
  human: {
    instructions:
      "Μόνο για ιστότοπο που συνδέθηκε από φάκελο. 1) Στο GitHub, στο αποθετήριο: «Settings» → «General» → «Danger Zone» → «Transfer ownership», προς τον οργανισμό της επιχείρησης. 2) Στον λογαριασμό Cloudflare του γιατρού: «Compute (Workers & Pages)» → «Create» → «Import a repository», με το ίδιο όνομα. 3) Στο GitHub, στον οργανισμό: «Settings» → «GitHub Apps» → «Cloudflare Workers and Pages» → «Configure», προσθέστε το αποθετήριο και πατήστε «Save». Μετά πατήστε «Έλεγχος».",
    copyValues: [],
  },
};

const CONNECT_DOMAIN: WorkflowStepDefinition = {
  id: HANDOVER_CONNECT_DOMAIN_STEP,
  title: "Σύνδεση τομέα",
  kind: "human",
  human: {
    instructions:
      "Στην κάρτα του ιστότοπου πατήστε ⋯ → «Σύνδεση τομέα…» και ολοκληρώστε τη. Αν λέει ότι υπάρχει email στον τομέα, αφήστε την να αντιγράψει τις εγγραφές του. Μετά πατήστε «Έλεγχος»: ο επεξεργαστής ελέγχει ότι ο τομέας είναι στο Cloudflare.",
    copyValues: [],
  },
};

export const SITE_HANDOVER = composeDefinition(
  {
    id: SITE_HANDOVER_ID,
    title: "Παράδοση ιστότοπου",
    description: "Η παράδοση ενός ιστότοπου με τη σειρά της: λογαριασμός του γιατρού, κλειδί build, τομέας, newsletter, email, ρυθμίσεις για το κοινό, Google, καταχωρίσεις και ειδοποίηση, σε μία ροή που συνεχίζει από εκεί που σταμάτησε.",
    scope: "site",
  },
  [
    { step: DOCTOR_ACCOUNT },
    { step: ATTACHED_SITE },
    { prefix: "build", definition: SITE_BUILD_KEY },
    { step: CONNECT_DOMAIN },
    { prefix: "dkim", definition: DOMAIN_DKIM },
    { prefix: "ns", definition: DOMAIN_NAMESERVERS },
    { prefix: "brevo", definition: BREVO_NEWSLETTER },
    { prefix: "turnstile", definition: TURNSTILE_HOSTS },
    { prefix: "email", definition: DOMAIN_EMAIL },
    { prefix: "public", definition: ZONE_PUBLIC },
    { prefix: "google", definition: GOOGLE_CHECKS },
    { prefix: "listings", definition: CLINIC_LISTINGS },
    { prefix: "alert", definition: BUILD_ALERT },
  ],
);
