/**
 * «Google και έλεγχοι» (RS-AUTO-12-b): after the site is public, the pages of Google and Facebook where it is added and
 * checked. The editor reads the site's public address first (the attached domain, else the workers.dev address) and
 * every page then opens with it or offers it to copy; the person signs in and clicks on the service's own page (the
 * editor holds no Google account and stores no email). Search Console's pages take no address in the link, so the
 * address is a copy value there.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-google-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const GOOGLE_CHECKS_ID = "google-checks";

export const GOOGLE_CHECKS: WorkflowDefinition = {
  id: GOOGLE_CHECKS_ID,
  title: "Google και έλεγχοι",
  description: "Ο ιστότοπος στο Google Search Console, ένας χρήστης με περιορισμένα δικαιώματα και οι έλεγχοι του Google και του Facebook, με τη διεύθυνση του ιστότοπου έτοιμη.",
  scope: "site",
  steps: [
    { id: "address", title: "Διεύθυνση του ιστότοπου", kind: "api" },
    {
      id: "search-console",
      title: "Προσθήκη στο Google Search Console",
      kind: "human",
      human: {
        instructions:
          "Πατήστε «Άνοιγμα σελίδας», συνδεθείτε στο Google με τον λογαριασμό του γιατρού ή του ιατρείου και πατήστε «Προσθήκη ιδιότητας». Διαλέξτε «Πρόθεμα διεύθυνσης URL», επικολλήστε τη διεύθυνση που αντιγράφετε εδώ και ολοκληρώστε την επαλήθευση. Μετά πατήστε «Έλεγχος».",
        linkId: "gsc-welcome",
        copyValues: [{ label: "Διεύθυνση του ιστότοπου", value: "{url}" }],
        needsDoctor: true,
      },
    },
    {
      id: "restricted-user",
      title: "Χρήστης με περιορισμένα δικαιώματα",
      kind: "human",
      human: {
        instructions:
          "Πατήστε «Άνοιγμα σελίδας», διαλέξτε την ιδιότητα με τη διεύθυνση που αντιγράφετε εδώ, πατήστε «Προσθήκη χρήστη», γράψτε μόνοι σας το email του χρήστη και διαλέξτε το δικαίωμα «Περιορισμένος». Ο επεξεργαστής δεν αποθηκεύει κανένα email. Μετά πατήστε «Έλεγχος».",
        linkId: "gsc-users",
        copyValues: [{ label: "Διεύθυνση του ιστότοπου", value: "{url}" }],
      },
    },
    {
      id: "rich-results",
      title: "Δοκιμή εμπλουτισμένων αποτελεσμάτων",
      kind: "human",
      human: {
        instructions: "Πατήστε «Άνοιγμα σελίδας», δοκιμάστε τη διεύθυνση του ιστότοπου και δείτε ότι δεν εμφανίζονται σφάλματα. Αν η σελίδα δεν έχει τη διεύθυνση ήδη μέσα, επικολλήστε αυτή που αντιγράφετε εδώ. Μετά πατήστε «Έλεγχος».",
        linkId: "rich-results",
        copyValues: [{ label: "Διεύθυνση του ιστότοπου", value: "{url}" }],
      },
    },
    {
      id: "facebook",
      title: "Έλεγχος κοινοποίησης στο Facebook",
      kind: "human",
      human: {
        instructions: "Πατήστε «Άνοιγμα σελίδας», ελέγξτε τη διεύθυνση του ιστότοπου και δείτε ότι η εικόνα και ο τίτλος της κοινοποίησης είναι σωστά. Αν η σελίδα δεν έχει τη διεύθυνση ήδη μέσα, επικολλήστε αυτή που αντιγράφετε εδώ. Μετά πατήστε «Έλεγχος».",
        linkId: "fb-debugger",
        copyValues: [{ label: "Διεύθυνση του ιστότοπου", value: "{url}" }],
      },
    },
  ],
};
