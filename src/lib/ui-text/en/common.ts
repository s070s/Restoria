/**
 * English for the words every part of the interface shares (buttons, language names). Greek text → English text;
 * see `ui-text/index.ts`. Kept by the lead: a sweep helper writes its texts into its own area's file, even one
 * that is already here (the same English twice is allowed; a different English fails `ui-text.test.ts`).
 */
export const EN: Record<string, string> = {
  "Άκυρο": "Cancel",
  "Ρύθμιση": "Setting",
  "Επιλογή": "Choose",
  "Εκτέλεση": "Run",
  "Καμία εντολή για «{query}».": "No command for “{query}”.",
  "Δοκιμάστε μια άλλη λέξη ή το όνομα μιας σελίδας.": "Try another word or a page name.",
  "Αποθήκευση": "Save",
  "Επιβεβαίωση": "Confirm",
  "Κλείσιμο": "Close",
  "Διαγραφή": "Delete",
  "Αναίρεση": "Undo",
  "Επανάληψη": "Redo",
  "Δημοσίευση": "Publish",
  "Αναζήτηση…": "Search…",
  // Language names, as a field's language tail («Τίτλος (Ελληνικά)») and the phone's site-text menu say them.
  "Ελληνικά": "Greek",
  "Αγγλικά": "English",
  "κενό": "empty",

  // plan 62 Phase 5 — kit
  "Αναζήτηση εντολών": "Command search",
  "Περισσότερα": "More",
  "Ρυθμίσεις επιλογής": "Selection settings",
  "Δραστηριότητα": "Activity",
  "μόνο {device}": "{device} only",
  "Σκούρο θέμα": "Dark theme",
  "Φωτεινό θέμα": "Light theme",
  "προαιρετικό": "optional",
  "Δεν έγινε": "Not done",
  "Σε εξέλιξη": "In progress",
};
