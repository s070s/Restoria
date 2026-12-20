/**
 * The editor's glossary (RS-UX-FIX-08, UX-025): one Greek name per fact, so the same thing is never called two ways on
 * two screens. `npm run lint:editor-labels` fails when a Greek interface text still uses a retired name
 * (`retiredNameIn`) and when the English of a name drifts from `english` (`scripts/ui-text-scan.mjs`).
 *
 * To rename a fact: change `name` and `english` here, move the old name into `retired`, and fix what the lint lists.
 * A name that is only the title of a stored record (a handover step's title is kept in the client's tasks) is not
 * retired: it is no second name for the fact, it is stored data.
 *
 * ui-text-keep-file: these are the editor's words as data (the lint's reference), not texts it shows.
 */

export interface GlossaryEntry {
  /** What the name stands for, in English, for the developer who reads the lint's report. */
  readonly fact: string;
  /** The one Greek name every screen uses. */
  readonly name: string;
  /** Its English entry in `src/lib/ui-text/en/`. */
  readonly english: string;
  /** Greek names the fact had before; no interface text may use them again. */
  readonly retired: readonly string[];
  /** `true`: the retired names are caught as a whole word inside any sentence, not only as a label or a quoted name (a Latin word such as «browser» is written in running text). */
  readonly retiredAnywhere?: boolean;
  /**
   * Word stems of the retired names, matched in any case and any inflection inside any sentence («βιβλιοθήκης πολυμέσων»,
   * «κλειδιά δημοσίευσης»): the exact forms above catch only the name as the audit found it. Each stressed vowel is written
   * as both forms («[ηή]»), because Greek moves the accent in some forms («βιβλιοθηκών») and drops it in capitals.
   */
  readonly retiredStems?: readonly RegExp[];
  /** English names the fact had before; no English value may contain them (any case). */
  readonly retiredEnglish?: readonly string[];
}

export const EDITOR_GLOSSARY: readonly GlossaryEntry[] = [
  { fact: "the site's folder name", name: "Όνομα φακέλου", english: "Folder name", retired: ["Φάκελος"] },
  { fact: "the site's domain", name: "Τομέας", english: "Domain", retired: ["Domain ιστότοπου"] },
  { fact: "the office's name on the site (identity.name)", name: "Όνομα ιατρείου", english: "Office name", retired: ["Όνομα επιχείρησης", "Όνομα ιστότοπου", "επιχείρηση"] },
  { fact: "the name a site has in the dashboard's list (displayName, kept apart from the office's name)", name: "Όνομα στη λίστα", english: "Name in the list", retired: [] },
  { fact: "the short line under the name", name: "Σλόγκαν", english: "Slogan", retired: ["Υπότιτλος κάτω από το όνομα"] },
  { fact: "the registered seat", name: "Έδρα", english: "Registered address", retired: ["Καταστατική έδρα"] },
  { fact: "the registered name", name: "Επωνυμία", english: "Legal name", retired: ["Επωνυμία επιχείρησης", "Επίσημη επωνυμία"] },
  { fact: "the registry number", name: "Αριθμός μητρώου", english: "Registration no.", retired: ["Αρ. μητρώου"] },
  { fact: "the Google verification code", name: "Κωδικός Google", english: "Google code", retired: ["Κωδικός επαλήθευσης Google"] },
  { fact: "the site's settings", name: "Ρυθμίσεις ιστότοπου", english: "Site settings", retired: ["Στοιχεία του ιστότοπου"] },
  { fact: "making a client and his site (the dashboard's sheet; its title is «Νέος πελάτης»)", name: "Νέος πελάτης…", english: "New client…", retired: [] },
  // «Νέος πελάτης» alone is the sheet's title, so only the old «Νέος υποψήφιος» can be retired for the record.
  { fact: "a client's contact record in «Πελάτες» (no site)", name: "Νέα καρτέλα πελάτη", english: "New client record", retired: ["Νέος υποψήφιος"] },
  { fact: "the demo site of a prospect", name: "Δείγμα ιστότοπου", english: "Site sample", retired: ["Δημιουργία demo"] },
  { fact: "the file that holds a whole client's details in one of 14 formats (template, import, export, update, convert)", name: "Αρχείο γρήγορης έναρξης", english: "Quickstart file", retired: ["Αρχείο δεδομένων"], retiredStems: [/αρχε[ιί]\p{L}* δεδομ[εέ]νων/iu] },
  { fact: "making a second site with the same content and images", name: "Διπλότυπο ιστότοπου…", english: "Duplicate site…", retired: ["Αντίγραφο ιστότοπου"] },
  { fact: "making a second copy of one section (the clipboard's «Αντιγραφή» is another thing)", name: "Διπλότυπο ενότητας", english: "Duplicate section", retired: ["Αντίγραφο ενότητας"] },
  { fact: "making a second copy of one page", name: "Διπλότυπο σελίδας…", english: "Duplicate page…", retired: ["Αντίγραφο σελίδας"] },
  { fact: "a stale tab's work saved as a new site", name: "Αποθήκευση ως νέος ιστότοπος…", english: "Save as new site…", retired: ["Αποθήκευση αντιγράφου…"] },
  { fact: "a cropped or turned picture saved beside the original", name: "Αποθήκευση ως νέα εικόνα", english: "Save as new image", retired: ["Αποθήκευση αντιγράφου"] },
  { fact: "the dark colour mode of the editor and of the contrast messages", name: "Σκούρο θέμα", english: "Dark theme", retired: ["Σκοτεινό θέμα"] },
  // UXF2-B12-I (B1-13): the settings dialog's field and the ΕΛ/EN switch have one name.
  { fact: "the language of the editor's own menus, buttons and messages", name: "Γλώσσα επεξεργαστή", english: "Editor language", retired: ["Γλώσσα περιβάλλοντος", "Μενού: ΕΛ/EN"], retiredStems: [/γλ[ωώ]σσ\p{L}* περιβ[αά]λλοντος/iu] },
  { fact: "the office's legal details (ΑΦΜ, ΔΟΥ, ΓΕΜΗ, seat); the client checklist's step keeps its stored title", name: "Νομικά στοιχεία", english: "Legal details", retired: ["Στοιχεία επιχείρησης (ΑΦΜ, ΓΕΜΗ)"] },
  { fact: "taking the rating off the site; a featured review leaves its list with «Αφαίρεση» too", name: "Αφαίρεση βαθμολογίας", english: "Remove rating", retired: ["Απόσυρση βαθμολογίας"] },
  // UXF2-B4-J (B4-11): the three random buttons are named for what each one changes. «Τυχαία παραλλαγή» stays the name of the New-site checkbox, so it is not retired.
  { fact: "the random variation of the whole site (More → dialog)", name: "Τυχαία παραλλαγή ιστότοπου…", english: "Random site variation…", retired: [] },
  { fact: "the random variation of one section's look (section settings → Εμφάνιση)", name: "Τυχαία εμφάνιση ενότητας", english: "Random look for this section", retired: [] },
  { fact: "a random ready look for the colours and fonts (Style tab)", name: "Τυχαίο στυλ", english: "Random style", retired: [] },
  { fact: "a section shared by many pages (content.blocks)", name: "Κοινές ενότητες", english: "Shared sections", retired: ["Μπλοκ", "Κοινόχρηστα μπλοκ", "Κοινόχρηστη ενότητα"] },
  { fact: "the titled parts inside a service page (practice.services[].sections)", name: "Τμήματα κειμένου", english: "Text parts", retired: ["Ενότητες κειμένου"] },
  { fact: "one part of a page", name: "Ενότητες", english: "Sections", retired: ["Διάρθρωση"] },
  { fact: "a saved Σύνθεση box placed again (the «Στοιχεία» tab of the catalogue)", name: "Στοιχεία", english: "Elements", retired: [] },
  { fact: "the layout tool made of building parts (type parts)", name: "Σύνθεση", english: "Composition", retired: ["Κενό κουτί"] },
  // The vendor and technical words the publish dialogs explain in «Γλωσσάρι» (UXF-41): Latin names are their own English.
  { fact: "the service that hosts the site (a vendor name)", name: "Cloudflare", english: "Cloudflare", retired: [] },
  { fact: "the service that keeps the site's backup (a vendor name)", name: "GitHub", english: "GitHub", retired: [] },
  { fact: "the newsletter service (a vendor name)", name: "Brevo", english: "Brevo", retired: [] },
  // UXF2-B5-D (B5-08): more words of the plans, explained in «Γλωσσάρι»; the English names are Cloudflare's own screens'.
  { fact: "Cloudflare's check that keeps spam programs out of the forms (needs no key)", name: "Turnstile", english: "Turnstile", retired: [] },
  { fact: "the records that tell the internet where the domain lives", name: "DNS", english: "DNS", retired: [] },
  { fact: "the site as it runs on Cloudflare (its name on the account's Workers page)", name: "Worker", english: "Worker", retired: [] },
  { fact: "the 32-character code of a Cloudflare account", name: "Account ID", english: "Account ID", retired: [] },
  { fact: "the Cloudflare role with full access to an account", name: "Super Administrator", english: "Super Administrator", retired: [] },
  { fact: "the stage where Cloudflare makes the site from the latest changes", name: "Κατασκευή", english: "Build", retired: ["Χτίσιμο"] },
  { fact: "the temporary Cloudflare address of a site", name: "workers.dev", english: "workers.dev", retired: [] },
  { fact: "the title of a page in Google's results (V3-9)", name: "Τίτλος στο Google", english: "Title in Google", retired: ["Τίτλος SEO"] },
  { fact: "the description of a page in Google's results (V3-9)", name: "Περιγραφή στο Google", english: "Description in Google", retired: ["Περιγραφή SEO"] },
  { fact: "the group of a page's settings for Google and the share card (V3-9)", name: "Google και κοινοποίηση", english: "Google and sharing", retired: ["Αναζήτηση & κοινοποίηση"] },
  // UXF2-B4-G: the search box of «Πολυμέσα» and of the image picker says what it searches (the file name).
  { fact: "the search box of the media cards and of the image picker (it searches the file name)", name: "Αναζήτηση με όνομα αρχείου…", english: "Search by file name…", retired: ["Αναζήτηση διαδρομής…", "Αναζήτηση πολυμέσων", "Αναζήτηση εικόνας"] },
  // UXF-42 (B1-29, B5-04, B5-17, B2-08, A4-01, A2-18): the last names of the glossary pass; every retired name below fails the lint.
  { fact: "a site that is published (dashboard chip, badge and filter; also «Δημοσιευμένη έκδοση»)", name: "Δημοσιευμένος", english: "Published", retired: ["Online"], retiredEnglish: ["online site"] },
  { fact: "the key of the Cloudflare account the editor publishes with (settings field, header line, attention card)", name: "Κλειδί Cloudflare", english: "Cloudflare key", retired: ["Κλειδί δημοσίευσης"], retiredStems: [/κλειδ\p{L}* δημοσ[ιί]ευσης/iu], retiredEnglish: ["Publishing key"] },
  { fact: "a site that visitors cannot see (state; a site switched off is not «offline» in the network sense)", name: "Κρυφός από το κοινό", english: "Hidden from the public", retired: ["Σε σύνδεση", "Εκτός σύνδεσης"] },
  { fact: "the specialty a page tells Google (settings field)", name: "Ειδικότητα στο Google", english: "Specialty in Google", retired: ["Ειδικότητα SEO"] },
  { fact: "the settings card of the pictures and files", name: "Πολυμέσα", english: "Media", retired: ["Βιβλιοθήκη πολυμέσων"], retiredStems: [/βιβλιοθ[ηή]κ\p{L}* πολυμ[εέ]σ\p{L}*/iu], retiredEnglish: ["media library"] },
  { fact: "the number that picks one look (quick-start summary and catalogue)", name: "Παραλλαγή εμφάνισης", english: "Look variant", retired: ["Αριθμός παραλλαγής"], retiredStems: [/αριθμ\p{L}* παραλλαγ[ηή]ς/iu] },
  // UXF-42 (B4-29, B2-30): the Owner reads «πρόγραμμα περιήγησης», never «browser»; the dashboard's board has one name.
  { fact: "the program that opens web pages (Chrome, Edge, Firefox, Safari)", name: "Πρόγραμμα περιήγησης", english: "Browser", retired: ["browser"], retiredAnywhere: true },
  // UXF2-B8-E (B8-05): the words of the plans the Owner has to act on, explained in «Γλωσσάρι»; Latin names are their own English.
  { fact: "the site's folder on GitHub, where every version of it is kept", name: "Αποθετήριο", english: "Repository", retired: [] },
  { fact: "Restoria's program that makes the pages from the content (the «Αναβάθμιση μηχανής…» command brings its newest version)", name: "Μηχανή", english: "Engine", retired: [] },
  { fact: "the code in the doctor's Cloudflare account that lets the changes be built", name: "Κλειδί κατασκευής", english: "Build key", retired: [] },
  { fact: "the two addresses set at the domain's registrar that send it to Cloudflare", name: "Nameservers", english: "Nameservers", retired: [] },
  { fact: "the list of the site's pages that Google reads", name: "Sitemap", english: "Sitemap", retired: [] },
  { fact: "the main address each page tells Google", name: "Canonical", english: "Canonical", retired: [] },
  { fact: "Google's page that shows how people find the site in search", name: "Search Console", english: "Search Console", retired: [] },
  { fact: "the dashboard's list of sites waiting for the Doctor's Cloudflare account", name: "Πίνακας παράδοσης", english: "Handover board", retired: ["Πίνακας ένταξης"] },
];

/** `word` on its own, in any case: not inside a longer word of either alphabet. */
function wholeWord(word: string): RegExp {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu");
}

/** A retired name `text` still uses, with the name to write instead, or `null`. */
export function retiredNameIn(text: string, glossary: readonly GlossaryEntry[] = EDITOR_GLOSSARY): { retired: string; use: string } | null {
  for (const entry of glossary) {
    for (const retired of entry.retired) {
      // The name alone (a label), quoted («…», as a sentence names a button), before its value («Φάκελος: x»), before a
      // remark («Φάκελος (το όνομα…)») or an ellipsis («Φάκελος…», a button that opens a dialog).
      const named = [`«${retired}»`, `${retired}:`, `${retired} (`, `${retired}…`];
      if (text === retired || named.some((form) => text.includes(form))) return { retired, use: entry.name };
      if (entry.retiredAnywhere && wholeWord(retired).test(text)) return { retired, use: entry.name };
    }
    for (const stem of entry.retiredStems ?? []) {
      const found = stem.exec(text);
      if (found) return { retired: found[0], use: entry.name };
    }
  }
  return null;
}

/**
 * The retired names of every glossary name `label` contains, so a search still finds a renamed setting by the word
 * people learned first («SEO» finds «Τίτλος στο Google», V3-9 review).
 */
export function formerNamesIn(label: string, glossary: readonly GlossaryEntry[] = EDITOR_GLOSSARY): string[] {
  return glossary.filter((entry) => label.includes(entry.name)).flatMap((entry) => entry.retired);
}

/** The entries whose English entry differs from `english` (a name missing from it counts as differing). */
export function driftedEnglish(english: Readonly<Record<string, string>>, glossary: readonly GlossaryEntry[] = EDITOR_GLOSSARY): GlossaryEntry[] {
  // A Latin name (a vendor's) is shown as it is, so it needs no English entry.
  const hasGreek = (name: string) => /\p{Script=Greek}/u.test(name);
  return glossary.filter((entry) => (hasGreek(entry.name) ? english[entry.name] !== entry.english : entry.name !== entry.english));
}
