/**
 * «Προγραμματισμένες εργασίες» and «Κατάργηση προγραμματισμένων εργασιών» (RS-AUTO-15-b): the Windows tasks that run the
 * fleet check, its weekly digest, the daily client-list backup and the weekly renewals list on this PC. The first workflow
 * reads each task's state, creates the missing ones, repairs the changed or disabled ones and reads again; the second
 * switches them off and removes them. Every command is from a fixed list (`publish/scheduled-tasks.ts`); nothing the Owner
 * types reaches one. Texts are plain Greek; the views say them with `ui()`.
 * Pure: the work is `publish/workflow-scheduled-tasks-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const SCHEDULED_TASKS_ID = "scheduled-tasks";
export const SCHEDULED_TASKS_REMOVE_ID = "scheduled-tasks-remove";

export const SCHEDULED_TASKS_WORKFLOW: WorkflowDefinition = {
  id: SCHEDULED_TASKS_ID,
  title: "Προγραμματισμένες εργασίες",
  description: "Οι εργασίες των Windows που τρέχουν μόνες τους τον έλεγχο των ιστότοπων, το αντίγραφο της λίστας πελατών και τη λίστα ανανεώσεων: δημιουργούνται ή επισκευάζονται όπου χρειάζεται.",
  scope: "business",
  steps: [
    { id: "check", title: "Κατάσταση των εργασιών τώρα", kind: "check" },
    { id: "setup", title: "Δημιουργία ή επισκευή των εργασιών", kind: "api" },
    { id: "verify", title: "Έλεγχος ότι όλες είναι έτοιμες", kind: "check" },
  ],
};

export const SCHEDULED_TASKS_REMOVE_WORKFLOW: WorkflowDefinition = {
  id: SCHEDULED_TASKS_REMOVE_ID,
  title: "Κατάργηση προγραμματισμένων εργασιών",
  description: "Σταματά και σβήνει τις προγραμματισμένες εργασίες των Windows του επεξεργαστή. Τα αρχεία και τα δεδομένα τους δεν σβήνονται.",
  scope: "business",
  steps: [
    { id: "check", title: "Κατάσταση των εργασιών τώρα", kind: "check" },
    { id: "disable", title: "Απενεργοποίηση των εργασιών", kind: "api" },
    { id: "remove", title: "Αφαίρεση των εργασιών", kind: "api", destructive: true },
  ],
};
