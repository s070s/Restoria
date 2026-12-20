import { EDITOR_GLOSSARY, type GlossaryEntry } from "@/lib/editor-glossary";

/**
 * «Γλωσσάρι» (UXF-41, R-098): the vendor and technical words the publish dialogs use as if known, one plain
 * line each. The names come from the editor glossary (`EDITOR_GLOSSARY`: one name per thing); only the lines are here.
 * Pure: `words-dialog.tsx` draws them.
 */

export const WORDS_DIALOG_TITLE = "Γλωσσάρι";
/** The dashboard ⋯ menu's item that opens the same dialog (a command that opens a dialog ends with «…»). */
export const WORDS_MENU_LABEL = "Γλωσσάρι…";
/** Ctrl K still finds the command by its former name, which no label shows any more (Greek and English: the search translates labels only). */
export const WORDS_COMMAND_KEYWORDS: readonly string[] = ["Λέξεις που θα δείτε", "Words you will see"];
export const WORDS_DIALOG_DESCRIPTION = "Οι λέξεις που εμφανίζονται στα παράθυρα δημοσίευσης, με μία γραμμή η καθεμία.";

/** The words, in the order the dialog shows them; each `name` is a glossary name. */
export const WORD_LINES: readonly { readonly name: string; readonly line: string }[] = [
  { name: "Cloudflare", line: "Η υπηρεσία που φιλοξενεί τον ιστότοπο και τον κάνει ορατό στο διαδίκτυο." },
  // UXF3-C14-P (C1-16): the header and the «Χρειάζονται προσοχή» card say «Κλειδί Cloudflare».
  { name: "Κλειδί Cloudflare", line: "Ο κωδικός του δικού σας λογαριασμού Cloudflare που επιτρέπει στη Restoria να δημοσιεύει· τον αποθηκεύετε μία φορά στις «Ρυθμίσεις δημοσίευσης…»." },
  { name: "GitHub", line: "Η υπηρεσία όπου φυλάσσεται το αντίγραφο ασφαλείας του ιστότοπου και του περιεχομένου του." },
  // B5-08: the form's emails are not Brevo's job (they go through Cloudflare); Brevo is the newsletter.
  { name: "Brevo", line: "Η υπηρεσία του newsletter: κρατά τους συνδρομητές και στέλνει τα μηνύματά του. Τα email της φόρμας επικοινωνίας τα στέλνει το Cloudflare." },
  { name: "Turnstile", line: "Ο έλεγχος του Cloudflare που κρατά τα προγράμματα spam έξω από τις φόρμες· δεν χρειάζεται κλειδί." },
  { name: "Τομέας", line: "Η διεύθυνση του ιστότοπου, π.χ. iatreio-papadopoulou.gr." },
  { name: "DNS", line: "Οι εγγραφές που λένε στο διαδίκτυο πού βρίσκεται ο τομέας· τις γράφει ο επεξεργαστής." },
  { name: "Κατασκευή", line: "Το στάδιο όπου το Cloudflare φτιάχνει τον ιστότοπο από τις τελευταίες αλλαγές· κρατά την πρώτη φορά συνήθως 4–5 λεπτά και μετά συνήθως 2–3 λεπτά." },
  { name: "Worker", line: "Ο ιστότοπος όπως τρέχει στο Cloudflare· με αυτό το όνομα φαίνεται στη σελίδα Workers του λογαριασμού." },
  { name: "workers.dev", line: "Η προσωρινή διεύθυνση του Cloudflare, που δουλεύει μέχρι να συνδεθεί ο τομέας." },
  { name: "Account ID", line: "Ο κωδικός 32 χαρακτήρων του λογαριασμού Cloudflare· φαίνεται στη διεύθυνση μετά το dash.cloudflare.com/." },
  { name: "Super Administrator", line: "Ο ρόλος στο Cloudflare με πλήρη πρόσβαση σε έναν λογαριασμό." },
  // UXF2-B8-E (B8-05): the words of the plans and of the handover guide that the Owner has to act on.
  { name: "Αποθετήριο", line: "Ο φάκελος του ιστότοπου στο GitHub, όπου φυλάσσεται κάθε έκδοσή του." },
  { name: "Μηχανή", line: "Το πρόγραμμα της Restoria που φτιάχνει τις σελίδες από το περιεχόμενο· η «Αναβάθμιση μηχανής…» φέρνει τη νεότερη έκδοσή του." },
  { name: "Κλειδί κατασκευής", line: "Ο κωδικός στον λογαριασμό Cloudflare του ιατρού που επιτρέπει να κατασκευάζονται οι αλλαγές· τον φτιάχνει ο ιατρός με την «Εκτύπωση οδηγίας κλειδιού κατασκευής…»." },
  { name: "Nameservers", line: "Οι δύο διευθύνσεις που ορίζονται στον καταχωρητή του τομέα και τον στέλνουν στο Cloudflare." },
  { name: "Sitemap", line: "Η λίστα των σελίδων του ιστότοπου που διαβάζει το Google." },
  { name: "Canonical", line: "Η κύρια διεύθυνση που δηλώνει κάθε σελίδα στο Google." },
  { name: "Search Console", line: "Η σελίδα του Google που δείχνει πώς βρίσκουν τον ιστότοπο στην αναζήτηση." },
];

/** A word of the dialog: its glossary entry (the name and its English) and its line. */
interface WordToExplain {
  readonly entry: GlossaryEntry;
  readonly line: string;
}

/** The words with their glossary entries; a word the glossary does not name is left out, never shown unnamed. */
export function wordsYouWillSee(glossary: readonly GlossaryEntry[] = EDITOR_GLOSSARY): WordToExplain[] {
  const words: WordToExplain[] = [];
  for (const { name, line } of WORD_LINES) {
    const entry = glossary.find((candidate) => candidate.name === name);
    if (entry) words.push({ entry, line });
  }
  return words;
}
