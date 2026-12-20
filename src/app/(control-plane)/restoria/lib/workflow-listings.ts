/**
 * «Καταχωρίσεις του ιατρείου» (RS-AUTO-12-c): the office listed on Google Business Profile, Bing Places and Apple
 * Business Connect. The editor reads the office's name, address, phone and hours from the site's content into the run's
 * values, so each card offers them to copy; the person signs in and fills in the service's own page. A ticked step is a
 * confirmed listing, saved in the run (SQLite), so the ticks survive a restart. No Greek directory is listed: the API
 * facts name none.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-listings-impl.ts`.
 */
import type { CopyValue, WorkflowDefinition, WorkflowStepDefinition } from "./workflow-model";

export const CLINIC_LISTINGS_ID = "clinic-listings";

/** The office details every listing card offers to copy: the names of the run's values the first step writes. */
const OFFICE_COPY_VALUES: readonly CopyValue[] = [
  { label: "Όνομα ιατρείου", value: "{officeName}" },
  { label: "Διεύθυνση ιατρείου", value: "{officeAddress}" },
  { label: "Τηλέφωνο", value: "{officePhone}" },
  { label: "Ωράριο", value: "{officeHours}" },
];

function listingStep(id: string, title: string, linkId: string, instructions: string): WorkflowStepDefinition {
  return { id, title, kind: "human", human: { instructions, linkId, copyValues: OFFICE_COPY_VALUES, needsDoctor: true } };
}

export const CLINIC_LISTINGS: WorkflowDefinition = {
  id: CLINIC_LISTINGS_ID,
  title: "Καταχωρίσεις του ιατρείου",
  description: "Το ιατρείο στο Google, στο Bing και στο Apple, με το όνομα, τη διεύθυνση, το τηλέφωνο και το ωράριο από τον ιστότοπο έτοιμα για αντιγραφή· κάθε καταχώριση που ολοκληρώνετε μένει τσεκαρισμένη.",
  scope: "site",
  steps: [
    { id: "details", title: "Στοιχεία του ιατρείου από τον ιστότοπο", kind: "api" },
    listingStep(
      "google-business",
      "Google Business Profile",
      "listing-google",
      "Πατήστε «Άνοιγμα σελίδας», συνδεθείτε στο Google με τον λογαριασμό του γιατρού και προσθέστε το ιατρείο με τα στοιχεία που αντιγράφετε εδώ. Το Google ζητά επαλήθευση (καρτ-ποστάλ, τηλέφωνο ή βίντεο)· την κάνει ο γιατρός. Όταν ολοκληρωθεί, πατήστε «Έλεγχος».",
    ),
    listingStep(
      "bing-places",
      "Bing Places",
      "listing-bing",
      "Πατήστε «Άνοιγμα σελίδας», συνδεθείτε και προσθέστε το ιατρείο με τα στοιχεία που αντιγράφετε εδώ· αν ήδη υπάρχει στο Google, το Bing προσφέρει εισαγωγή από εκεί. Μετά πατήστε «Έλεγχος».",
    ),
    listingStep(
      "apple-business",
      "Apple Business Connect",
      "listing-apple",
      "Πατήστε «Άνοιγμα σελίδας», συνδεθείτε με Apple ID και προσθέστε το ιατρείο με τα στοιχεία που αντιγράφετε εδώ. Μετά πατήστε «Έλεγχος».",
    ),
  ],
};
