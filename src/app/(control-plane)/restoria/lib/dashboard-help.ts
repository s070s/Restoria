/**
 * The dashboard's «Βοήθεια» (UXF-26): the route from a new client to the handover, and the keys that save clicks.
 * Plain constants, so a node test pins the words and the client component only draws them.
 */
/** The help dialog's title. */
export const HELP_LABEL = "Βοήθεια";
/** «Περισσότερα» → «Βοήθεια…» (also in the command search and the empty dashboard's box): «…», it opens the dialog (R-182, UXF2-B8-B B8-26). */
export const HELP_MENU_LABEL = "Βοήθεια…";
export const HELP_DESCRIPTION = "Από έναν νέο πελάτη μέχρι την παράδοση του ιστότοπου.";

/** The four stops of the route, in the words of the buttons and menus the Owner meets. */
export const HELP_ROUTE = "Πελάτης → Ιστότοπος → Δημοσίευση → Παράδοση";

interface HelpStep {
  readonly name: string;
  readonly text: string;
}

export const HELP_STEPS: readonly HelpStep[] = [
  {
    name: "Πελάτης",
    text: "Πατήστε «Νέος πελάτης…»: γράφετε τα στοιχεία του ιατρού και φτιάχνεται ο ιστότοπός του. Πριν από τον ιστότοπο: «Κενό αρχείο γρήγορης έναρξης…» κατεβάζει το αρχείο που συμπληρώνει ο ιατρός. Οι επαφές και οι εργασίες κάθε πελάτη είναι στους «Πελάτες».",
  },
  { name: "Ιστότοπος", text: "Πατήστε «Άνοιγμα» στη γραμμή του ιστότοπου και συμπληρώστε κείμενα και φωτογραφίες. Ένας ιστότοπος που διαγράφετε πηγαίνει στον «Κάδο» και επανέρχεται με «Επαναφορά»." },
  {
    name: "Δημοσίευση",
    text: "Πατήστε «Πρώτη δημοσίευση…» στη γραμμή του ιστότοπου (μετά: «Δημοσίευση»). Πριν από αυτό χρειάζονται οι «Ρυθμίσεις δημοσίευσης…». Για δοκιμή: φτιάξτε έναν ιστότοπο από το «Παράδειγμα ιατρείου» και πατήστε «Δοκιμαστική δημοσίευση…»· μένει κρυφός από το Google.",
  },
  { name: "Παράδοση", text: "Στο μενού ⋯ της γραμμής ανοίξτε τον «Οδηγό παράδοσης…»: δείχνει τι μένει να γίνει με τον ιατρό." },
];

interface HelpShortcut {
  readonly keys: string;
  readonly text: string;
}

export const HELP_SHORTCUTS: readonly HelpShortcut[] = [
  { keys: "Ctrl+K", text: "Βρίσκει έναν ιστότοπο ή μια ενέργεια χωρίς κλικ." },
  { keys: "Tab", text: "Η πρώτη στάση είναι «Μετάβαση στο περιεχόμενο»: πηγαίνει κατευθείαν στη λίστα." },
  { keys: "Esc", text: "Κλείνει το ανοιχτό παράθυρο." },
];
