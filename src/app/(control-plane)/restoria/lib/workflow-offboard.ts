/**
 * «Αποχώρηση πελάτη» (RS-AUTO-16-a): a client leaves and takes his site with him. The editor never transfers anything:
 * the repository's transfer is the Owner's and the Doctor's own clicks on GitHub's page (irreversible, API-FACTS GH-O5).
 * The editor notes when the run started, finds the site's repository for the link, and then checks that the site has a new
 * build key made in the Doctor's own account after that moment (the workflow «Κλειδί build του γιατρού»). The last steps
 * are the Owner's seats to give up: his place in the Doctor's Cloudflare account and in the repository.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-offboard-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const CLIENT_OFFBOARD_ID = "client-offboard";

/** A site's slug: lower-case words joined by dashes. */
export const SITE_SLUG_PATTERN = "^[a-z0-9]+(?:-[a-z0-9]+)*$";

export const CLIENT_OFFBOARD: WorkflowDefinition = {
  id: CLIENT_OFFBOARD_ID,
  title: "Αποχώρηση πελάτη",
  description: "Ο πελάτης παίρνει τον ιστότοπό του: μεταφορά του αποθετηρίου με τα χέρια σας, νέο κλειδί build στον λογαριασμό του και αφαίρεση των δικών σας δικαιωμάτων.",
  scope: "client",
  steps: [
    { id: "started", title: "Σημείωση της ώρας έναρξης", kind: "api" },
    {
      id: "site",
      title: "Ο ιστότοπος του πελάτη",
      kind: "human",
      human: {
        instructions: "Γράψτε το όνομα του ιστότοπου του πελάτη που φεύγει (το σύντομο όνομα που φαίνεται στη λίστα των ιστότοπων). Ο επεξεργαστής ελέγχει ότι υπάρχει και βρίσκει το αποθετήριό του.",
        copyValues: [],
        paste: { label: "Σύντομο όνομα ιστότοπου", secret: false, pattern: SITE_SLUG_PATTERN },
      },
    },
    { id: "repo", title: "Το αποθετήριο του ιστότοπου", kind: "api" },
    {
      id: "transfer",
      title: "Μεταφορά του αποθετηρίου στον γιατρό",
      kind: "human",
      human: {
        instructions:
          "Η μεταφορά δεν γίνεται από τον επεξεργαστή και δεν αναιρείται. Πατήστε «Άνοιγμα σελίδας», στο τέλος της σελίδας, στο «Danger Zone», πατήστε «Transfer ownership» και γράψτε το όνομα του λογαριασμού GitHub του γιατρού· ο γιατρός πρέπει μετά να δεχτεί τη μεταφορά από το email του. Μετά πατήστε «Έλεγχος».",
        linkId: "gh-repo-settings",
        copyValues: [],
        needsDoctor: true,
      },
    },
    {
      id: "new-key",
      title: "Νέο κλειδί build στον λογαριασμό του γιατρού",
      kind: "human",
      human: {
        instructions:
          "Ανοίξτε τον ιστότοπο στον επεξεργαστή και τρέξτε τη ροή «Κλειδί build του γιατρού», με τον γιατρό μπροστά στην οθόνη. Όταν τελειώσει, πατήστε «Έλεγχος»: ο επεξεργαστής ελέγχει ότι το αποθηκευμένο κλειδί του ιστότοπου είναι νεότερο από την έναρξη αυτής της ροής.",
        copyValues: [],
        needsDoctor: true,
      },
    },
    {
      id: "cf-seat",
      title: "Αφαίρεσή σας από τον λογαριασμό Cloudflare του γιατρού",
      kind: "human",
      human: {
        instructions:
          "Με τον γιατρό μπροστά στην οθόνη, πατήστε «Άνοιγμα σελίδας», διαλέξτε τον λογαριασμό του γιατρού, βρείτε τη δική σας γραμμή στα μέλη, πατήστε «⋯» και «Remove member». Μετά πατήστε «Έλεγχος».",
        linkId: "cf-members-pick",
        copyValues: [],
        needsDoctor: true,
      },
    },
    {
      id: "gh-seat",
      title: "Αφαίρεσή σας από τους συνεργάτες του αποθετηρίου",
      kind: "human",
      human: {
        instructions:
          "Στη σελίδα του αποθετηρίου (το «Άνοιγμα σελίδας» του βήματος της μεταφοράς), στις ρυθμίσεις, ανοίξτε «Collaborators», βρείτε τον λογαριασμό της επιχείρησης και τους συνεργάτες σας και αφαιρέστε τους. Ο γιατρός, ως νέος ιδιοκτήτης, μπορεί να το κάνει και ο ίδιος. Μετά πατήστε «Έλεγχος».",
        linkId: "gh-repo-settings",
        copyValues: [],
        needsDoctor: true,
      },
    },
  ],
};
