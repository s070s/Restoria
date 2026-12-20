import type { BuilderRefusal } from "@/lib/parts/builder-edits";

/*
 * The words of a refused change of a «Σύνθεση» tree (plan 42 phases 2 and 4): one source for the side panel's
 * editor, the editor's notice and the preview's drop line. Greek, shown through `ui()` (English in
 * `src/lib/ui-text/en/admin.ts`). The sentence is said and shown in the panel; the short name sits on the drop line
 * of a box that refuses while a drag is held.
 */

/** The plain sentence of a refused change (`tree-edit.ts`, the limits of `limits.ts`). */
export const REFUSAL_SENTENCES: Readonly<Record<BuilderRefusal, string>> = {
  "invalid-value": "Η τιμή δεν είναι σωστή: ελέγξτε τη διεύθυνση και δοκιμάστε ξανά.",
  "too-many-parts": "Η σύνθεση έχει ήδη τα περισσότερα στοιχεία που επιτρέπονται.",
  "too-deep": "Δεν χωρά άλλο επίπεδο: τα κουτιά μέσα σε κουτιά φτάνουν το όριο.",
  "too-many-lists": "Η σύνθεση έχει ήδη τις περισσότερες λίστες που επιτρέπονται.",
  "list-full": "Μια λίστα έχει ένα μόνο στοιχείο, που εμφανίζεται για κάθε εγγραφή της.",
  "not-a-container": "Εδώ δεν μπαίνει στοιχείο: διαλέξτε ένα κουτί.",
  "into-itself": "Ένα κουτί δεν μπαίνει μέσα στον εαυτό του.",
  "nothing-copied": "Δεν έχει αντιγραφεί ακόμη στοιχείο: επιλέξτε ένα και πατήστε Ctrl+C.",
  "needs-choice": "Αυτό το στοιχείο θέλει πρώτα μια επιλογή: προσθέστε το από τα «Δομικά στοιχεία» της πλαϊνής στήλης.",
};

/** The short reason on the drop line of a box that refuses (at most two words). */
export const REFUSAL_NAMES: Readonly<Record<BuilderRefusal, string>> = {
  "invalid-value": "Λάθος τιμή",
  "too-many-parts": "Όριο στοιχείων",
  "too-deep": "Όριο επιπέδων",
  "too-many-lists": "Όριο λιστών",
  "list-full": "Λίστα γεμάτη",
  "not-a-container": "Όχι κουτί",
  "into-itself": "Μέσα του",
  "nothing-copied": "Κενό πρόχειρο",
  "needs-choice": "Θέλει επιλογή",
};
