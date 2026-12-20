/**
 * English for the quick-start file's server side (RS-QUICKSTART-FILE, stream C): the places listed in «Θα προστεθούν» /
 * «Θα αφαιρεθούν», the import and update refusals, and the request checks of its routes.
 */
export const EN = {
  // R/lib/quickstart-smart.ts — the sections the smart rules add or remove
  // (labels the editor already has in English — FAQ, CV, expertise, reviews, map, videos, audiobook — are not repeated)
  "Διαπιστεύσεις": "Credentials",
  "Ασφάλιση": "Insurance",
  "Ημερολόγιο ραντεβού": "Booking calendar",
  // R/lib/quickstart-bind.ts — design choices
  "Η επιλογή «{value}» δεν υπάρχει· θα επιλεγεί τυχαία.": "The choice “{value}” does not exist; one will be picked at random.",
  "Η διάταξη «{home}» δείχνει πορτρέτο, αλλά το αρχείο δεν έχει πορτρέτο.": "The layout “{home}” shows a portrait, but the file has no portrait.",
  "Η παραλλαγή εμφάνισης πρέπει να είναι από {min} έως {max}· θα επιλεγεί τυχαία.": "The look variant must be from {min} to {max}; a random one will be used.",
  // R/lib/quickstart-update.ts — what the update lists as ignored
  "Ισχύει μόνο για νέο ιστότοπο.": "Applies to a new site only.",
  "Το στοιχείο χρειάζεται αυτό το πεδίο· για να φύγει όλο, επιλέξτε «Διαγραφή» σε όλα τα πεδία του.": "The item needs this field; to remove the whole item, tick “Delete” on all its fields.",
  "Η εμφάνιση δεν αλλάζει από το αρχείο.": "The look is not changed by the file.",
  "Ο λογαριασμός ορίζεται στη δημοσίευση.": "The account is set in publishing.",
  "Δεν υπάρχει θέση για αυτό το στοιχείο στον ιστότοπο.": "The site has no place for this item.",
  // R/lib/quickstart-server.ts — import and update refusals
  "Λείπουν το όνομα φακέλου και το όνομα στη λίστα.": "The folder name and the name in the list are missing.",
  "Το αρχείο έχει περισσότερες από {max} φωτογραφίες.": "The file has more than {max} photos.",
  "Υπάρχει ήδη ιστότοπος με το όνομα φακέλου «{folder}».": "A site with the folder name “{folder}” already exists.",
  "Ο ιστότοπος αυτός είναι μόνο για ανάγνωση: ανοίγει από συνδεδεμένο φάκελο.": "This site is read-only: it opens from a linked folder.",
  "Στο αρχείο δεν βρέθηκε κανένα στοιχείο του προτύπου γρήγορης έναρξης. Κατεβάστε το πρότυπο και συμπληρώστε το.":
    "No item of the quickstart template was found in the file. Download the template and fill it in.",
  "Λείπει η βάση του ελέγχου· κάντε ξανά τον έλεγχο.": "The check's base is missing; run the check again.",
  "Ο ιστότοπος άλλαξε στο μεταξύ. Κάντε ξανά τον έλεγχο.": "The site changed in the meantime. Run the check again.",
  // R/lib/quickstart-server.ts — the routes' request checks
  "Το αρχείο δεν διαβάστηκε σωστά· διαλέξτε το ξανά.": "The file was not read correctly; pick it again.",
  "Το όνομα του αρχείου δεν είναι έγκυρο.": "The file name is not valid.",
  "Το αρχείο «{name}» είναι πολύ μεγάλο.": "The file “{name}” is too large.",
  "Λείπει το αρχείο.": "The file is missing.",
  "Οι φωτογραφίες είναι πάρα πολλές ή δεν διαβάστηκαν σωστά.": "There are too many photos, or they were not read correctly.",
  "Η γλώσσα των ετικετών πρέπει να είναι «el» ή «en».": "The labels language must be “el” or “en”.",
  "Η επιλογή εμφάνισης πρέπει να είναι «0» ή «1».": "The look option must be “0” or “1”.",
  "Άγνωστη μορφή αρχείου.": "Unknown file format.",
  "Το αίτημα δεν είναι έγκυρο.": "The request is not valid.",
  "Η ενέργεια πρέπει να είναι «preview» ή «apply».": "The action must be “preview” or “apply”.",
  "Η βάση του ελέγχου δεν είναι έγκυρη.": "The check's base is not valid.",
  "Η λίστα των πεδίων προς διαγραφή δεν είναι έγκυρη.": "The list of fields to clear is not valid.",
  // R/lib/client-preset.ts — the `quickstart` block of a client file
  "πρέπει να είναι ακέραιος από {min} έως {max}.": "must be a whole number from {min} to {max}.",
  "δεν είναι έγκυρη επιλογή.": "is not a valid choice.",
} satisfies Record<string, string>;
