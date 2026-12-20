/**
 * «Εργασίες εκτός υπολογιστή» (RS-AUTO-15-c): the Owner's tasks that happen away from the editor — the PC's disk
 * encryption, the monthly USB backup, the lawyer's and the accountant's answers. The editor cannot do or see them, so each
 * one is a step the Owner ticks (the step's «Έλεγχος»); the ticks are the steps the run stores in the control-plane
 * database. One read-only step tells what Windows says about device encryption, when it can say it without administrator
 * rights; otherwise it says «άγνωστη». No page is opened for the encryption (Windows' own settings page is no web address)
 * and none for the backup (a local manual): the card names the page.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-offline-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const OFFLINE_WORK_ID = "offline-work";

export const OFFLINE_WORK: WorkflowDefinition = {
  id: OFFLINE_WORK_ID,
  title: "Εργασίες εκτός υπολογιστή",
  description: "Όσα γίνονται έξω από τον επεξεργαστή και τα σημειώνετε εδώ όταν γίνουν: κρυπτογράφηση του υπολογιστή, αντίγραφο στο USB, ο δικηγόρος και ο λογιστής.",
  scope: "business",
  steps: [
    { id: "encryption-state", title: "Τι λένε τα Windows για την κρυπτογράφηση", kind: "check" },
    {
      id: "device-encryption",
      title: "Κρυπτογράφηση της συσκευής",
      kind: "human",
      human: {
        instructions:
          "Ανοίξτε τις «Ρυθμίσεις» των Windows → «Απόρρητο και ασφάλεια» → «Κρυπτογράφηση συσκευής» (ή «Device encryption») και βεβαιωθείτε ότι είναι ενεργή για τον δίσκο των Windows. Η ανάκτηση του κλειδιού της φυλάσσεται στον κωδικό διαχειριστή, όχι σε αυτόν τον υπολογιστή. Μετά πατήστε «Έλεγχος».",
        copyValues: [],
      },
    },
    {
      id: "usb-backup",
      title: "Μηνιαίο αντίγραφο στο USB",
      kind: "human",
      human: {
        instructions:
          "Ακολουθήστε τον οδηγό «The Owner's PC backup» (το αρχείο OWNER-PC-BACKUP στον φάκελο docs/owner), ενότητα «Every month»: το USB είναι μέσα, τρέχει η εργασία και φαίνεται νέο αρχείο .7z στο USB. Όταν γίνει αυτόν τον μήνα, πατήστε «Έλεγχος».",
        copyValues: [],
      },
    },
    {
      id: "lawyer",
      title: "Ο δικηγόρος",
      kind: "human",
      human: {
        instructions:
          "Έχουν σταλεί στον δικηγόρο τα κείμενα και οι ερωτήσεις του οδηγού «A19. Lawyer» (HUMAN-AND-HANDOVER-STEPS) και οι διορθώσεις του έχουν περάσει από τον επεξεργαστή; Όταν ναι, πατήστε «Έλεγχος».",
        copyValues: [],
      },
    },
    {
      id: "accountant",
      title: "Ο λογιστής",
      kind: "human",
      human: {
        instructions:
          "Έχει απαντήσει ο λογιστής στις ερωτήσεις του οδηγού «A20. Accountant» (HUMAN-AND-HANDOVER-STEPS) για το ΦΠΑ και την τιμολόγηση; Όταν ναι, πατήστε «Έλεγχος».",
        copyValues: [],
      },
    },
  ],
};
