/**
 * English for the dashboard's screens (`src/app/(control-plane)/restoria/components/**` and the route pages).
 * Greek text → English text; see `ui-text/index.ts` and `plans/39-later-tasks/UI-TEXT-SWEEP.md`. One block per
 * source file.
 */
export const EN: Record<string, string> = {
  // sites-dashboard.tsx — the header
  "Οι ιστότοποί μου": "My sites",
  "Νέος ιστότοπος": "New site",
  "Ιστότοπος χωρίς πελάτη…": "Site without a client…",
  // lib/dashboard-command-copy.ts — the one file door in «Νέος ιστότοπος…» and the command search (UXF-11)
  "Από αρχείο…": "From a file…",
  // lib/clients-copy.ts — the editor's «Καρτέλα πελάτη» (RS-UX-FIX-08)
  "Καρτέλα πελάτη": "Client record",
  "Στοιχεία πελάτη": "Client details",
  "Το αρχείο γρήγορης έναρξης από τον ιατρό, ή αρχείο πελάτη (JSON).": "The doctor's quickstart file, or a client file (JSON).",
  "Η εισαγωγή φόρμας γίνεται πλέον στην αρχική σελίδα: «Νέος ιστότοπος…» → «Από αρχείο…».": "Form import is now on the main page: “New site…” → “From a file…”.",
  // lib/database-errors.ts — the client database cannot be read (AUD-17-d-001, -002)
  "Η λίστα πελατών (το αρχείο control-plane.db) δεν διαβάζεται· μπορεί να έχει χαλάσει. Η επεξεργασία των ιστότοπων συνεχίζει κανονικά. Κλείστε τον επεξεργαστή και επαναφέρετε τη λίστα από το ημερήσιο αντίγραφο ασφαλείας (npm run client-restore).":
    "The client list (the file control-plane.db) cannot be read; it may be damaged. Editing sites carries on as usual. Close the editor and restore the list from the daily backup (npm run client-restore).",
  "Η λίστα πελατών (το αρχείο control-plane.db) δεν μπόρεσε να διαβαστεί ή να γραφτεί. Η επεξεργασία των ιστότοπων συνεχίζει κανονικά. Δοκιμάστε ξανά σε λίγο· αν επαναληφθεί, βεβαιωθείτε ότι ο φάκελος δεδομένων δεν είναι ανοιχτός σε άλλο πρόγραμμα.":
    "The client list (the file control-plane.db) could not be read or written. Editing sites carries on as usual. Try again in a moment; if it keeps happening, make sure the data folder is not open in another program.",
  // lib/clients-copy.ts — the client database was started empty from an existing file (AUD-17-d-003)
  "Η λίστα πελατών ξεκίνησε άδεια στις {date}, επειδή το αρχείο της (control-plane.db) δεν είχε δεδομένα. Αν είχατε πελάτες, κλείστε τον επεξεργαστή και επαναφέρετε τη λίστα από το ημερήσιο αντίγραφο ασφαλείας (npm run client-restore).":
    "The client list started empty on {date}, because its file (control-plane.db) had no data. If you had clients, close the editor and restore the list from the daily backup (npm run client-restore).",
  // lib/dashboard-copy.ts — folder rules; src/lib/slug-sentences.ts
  "Το όνομα φακέλου θέλει τουλάχιστον 2 χαρακτήρες.": "The folder name needs at least 2 characters.",
  "Χρησιμοποιήστε μικρά λατινικά γράμματα, αριθμούς και παύλες, με γράμμα στην αρχή.":
    "Use lower-case Latin letters, digits and hyphens, starting with a letter.",
  "Αυτό το όνομα δεν επιτρέπεται στα Windows· διαλέξτε άλλο.": "This name is not allowed on Windows; choose another.",
  "Χρησιμοποιήστε έως {maxLength} χαρακτήρες.": "Use at most {maxLength} characters.",
  "Από το παράδειγμα ιατρείου, έτοιμο πρότυπο, κενός ή αντίγραφο άλλου.": "From the office example, a ready template, blank, or a copy of another site.",
  "Ιατρός με τα στοιχεία του.": "A doctor with their details.",
  "Σύνδεση φακέλου…": "Link folder…",
  "Ανοίγει τον φάκελο ενός ιστότοπου μόνο για ανάγνωση: τον βλέπετε, δεν τον αλλάζετε.":
    "Opens a site's folder read-only: you can look at it, not change it.",
  // brevo-key-dialog.tsx
  "Γίνεται έλεγχος…": "Checking…",
  // client-dialog.tsx
  "— Διαλέξτε —": "— Choose —",
  "Άλλη…": "Other…",
  "Νέος πελάτης": "New client",
  "Νέος πελάτης…": "New client…",
  "Από τον πελάτη· ελέγξτε ότι είναι του ιατρείου.": "From the client; check that it is the office's.",
  "Κάθε φωτογραφία έως 25 MB.": "Each photo up to 25 MB.",
  "Αργότερα": "Later",
  "Δεν ανέβηκαν: {names}· ανεβάστε τα από τον επεξεργαστή («{media}»).": "Not uploaded: {names}. Upload them from the editor (“{media}”).",
  "Πολυμέσα": "Media",
  "Το αρχείο πελάτη δεν φυλάχτηκε (ο ιστότοπος δημιουργήθηκε κανονικά).": "The client file was not kept (the site was created normally).",
  "Το αρχείο πελάτη φυλάχτηκε.": "The client file was kept.",
  "Ο ιστότοπος δημιουργήθηκε.": "The site was created.",
  "Η καρτέλα του πελάτη στους «Πελάτες» δεν αποθηκεύτηκε: {reason} Φτιάξτε την από «Πελάτες» → «Νέα καρτέλα πελάτη».":
    "The client record in “Clients” was not saved: {reason} Make it from “Clients” → “New client record”.",
  "Πρώτη δημοσίευση…": "First publish…",
  "Άνοιγμα στον επεξεργαστή": "Open in the editor",
  // client-dialog.tsx — the sheet's one file row (UXF-11)
  "Έχετε αρχείο από τον ιατρό; Φορτώστε το για να συμπληρωθούν τα πεδία.": "Have a file from the doctor? Load it to fill in the fields.",
  "Ό,τι δεν έχει πεδίο εδώ (π.χ. υπηρεσίες, σύνδεσμοι, φάκελος φωτογραφιών) κρατιέται από το αρχείο.":
    "What has no field here (e.g. services, links, photos folder) is kept from the file.",
  "Η φόρμα συμπληρώθηκε από το «{file}».": "The form was filled from “{file}”.",
  "Άνοιγμα": "Open",
  "Ιατρός": "Doctor",
  "Όνομα": "Name",
  "Όπως θα φαίνεται, π.χ. Δρ. Ελένη Ιωαννίδου.": "As it will appear, e.g. Dr. Eleni Ioannidou.",
  "Αγγλική έκδοση (EN)": "English version (EN)",
  "{count} συμπληρωμένα": "{count} filled",
  "Όνομα ιατρού (EN)": "Doctor's name (EN)",
  "Όνομα ιατρείου (EN)": "Office name (EN)",
  "Για την αγγλική έκδοση, π.χ. Dr. Eleni Ioannidou.": "For the English version, e.g. Dr. Eleni Ioannidou.",
  "Ειδικότητα": "Specialty",
  "Γράφει τον τίτλο, τον υπότιτλο του ιατρείου και τα κείμενα για το Google.": "It sets the title, the office subtitle and the texts for Google.",
  "Τίτλος": "Title",
  "Η ειδικότητα όπως θα φαίνεται, π.χ. Αγγειοχειρουργός.": "The specialty as it will appear, e.g. Vascular Surgeon.",
  "Τίτλος ειδικότητας (EN)": "Specialty title (EN)",
  "1 συμπληρωμένο": "1 filled",
  "π.χ. Vascular Surgeon.": "e.g. Vascular Surgeon.",
  "Βιογραφικό": "CV",
  "Δύο-τρεις προτάσεις για τη σελίδα «Ο ιατρός».": "Two or three sentences for the “The doctor” page.",
  "Σύντομο βιογραφικό (EN)": "Short biography (EN)",
  "Δεν είναι φωτογραφία JPG, PNG ή WebP: {names}. Διαλέξτε άλλο αρχείο.": "Not a JPG, PNG or WebP photo: {names}. Choose another file.",
  "Το ίδιο στα αγγλικά.": "The same in English.",
  "Του ιατρικού συλλόγου.": "From the medical association.",
  "Ο σύλλογος του αριθμού μητρώου, π.χ. Ιατρικός Σύλλογος Αθηνών.": "The association of the registry number, e.g. Athens Medical Association.",
  "Ιατρικός σύλλογος (EN)": "Medical association (EN)",
  "π.χ. Athens Medical Association.": "e.g. Athens Medical Association.",
  "Ιατρείο": "Office",
  "Π.χ. Ιατρείο Ιωαννίδου· κενό: το όνομα του ιατρού.": "E.g. Ioannidou Office. Empty: the doctor's name.",
  "Π.χ. Ioannidou Medical Office.": "E.g. Ioannidou Medical Office.",
  "Οδός": "Street",
  "Οδός και αριθμός.": "Street and number.",
  "Περιοχή": "Area",
  "Π.χ. Κέντρο.": "E.g. Center.",
  "Πόλη": "City",
  "Π.χ. Θεσσαλονίκη.": "E.g. Thessaloniki.",
  "Περιοχή (EN)": "Area (EN)",
  "Π.χ. Kentro.": "E.g. Kentro.",
  "Πόλη (EN)": "City (EN)",
  "Π.χ. Thessaloniki.": "E.g. Thessaloniki.",
  "Τηλέφωνο": "Phone",
  "Για WhatsApp και Viber.": "For WhatsApp and Viber.",
  "Του ιατρείου, π.χ. info@iatreio.gr.": "The office's, e.g. info@iatreio.gr.",
  "Νομικά": "Legal",
  "Επωνυμία": "Legal name",
  "Όπως στην εφορία. Ζητείται πριν ανοίξει ο ιστότοπος στις μηχανές αναζήτησης.": "As at the tax office. Asked for before the site opens to search engines.",
  "ΑΦΜ": "Tax ID (ΑΦΜ)",
  "9 ψηφία.": "9 digits.",
  "ΔΟΥ": "Tax office (ΔΟΥ)",
  "Π.χ. ΔΟΥ Καλαμαριάς.": "E.g. Kalamaria tax office.",
  "ΓΕΜΗ": "GEMI no. (ΓΕΜΗ)",
  "Αριθμός ΓΕΜΗ, αν υπάρχει.": "The GEMI number, if there is one.",
  "Έδρα": "Registered address",
  "Η έδρα, όπως στην εφορία. Κενή: δεν εμφανίζεται στο υποσέλιδο.": "The registered address, as at the tax office. Empty: not shown in the footer.",
  "Παράδοση": "Handover",
  "Ο λογαριασμός Cloudflare του ιατρού.": "The doctor's Cloudflare account.",
  "Χωρίς κλειδιά Cloudflare· ο λογαριασμός επιλέγεται στην «Πρώτη δημοσίευση…».":
    "No Cloudflare keys yet. The account is chosen in “First publish…”.",
  "Φόρτωση…": "Loading…",
  "Τομέας": "Domain",
  "Ο τομέας που θα αγοράσει, π.χ. iatreio-ioannidou.gr (χωρίς https://).":
    "The domain the doctor will buy, e.g. iatreio-ioannidou.gr (without https://).",
  "Φωτογραφίες": "Photos",
  "Πορτρέτο": "Portrait",
  "Μπαίνει στην αρχική και στη σελίδα «Ο ιατρός».": "Used on the home page and the “The doctor” page.",
  "Λογότυπο": "Logo",
  "PNG, JPG ή WebP.": "PNG, JPG or WebP.",
  "Άλλες": "Others",
  "Του χώρου κ.λπ.· μπαίνουν στα «Πολυμέσα», έτοιμες να τοποθετηθούν.": "Of the space etc.; they go into “Media”, ready to place.",
  "Ωράριο": "Opening hours",
  "Ώρες": "Opening hours",
  "Διαλέξτε ένα συνηθισμένο ωράριο ή «Δικό μου ωράριο…». Με το «Αργότερα» μένει το ωράριο του παραδείγματος και ρυθμίζεται στον επεξεργαστή.":
    "Choose usual hours or “My own hours…”. With “Later” the example's hours stay and are set in the editor.",
  "Δεν έχει οριστεί ωράριο.": "No hours have been set.",
  "Ιστότοπος": "Site",
  "Στη λίστα «Οι ιστότοποί μου».": "In the “My sites” list.",
  "Δημιουργία": "Create",
  // slow-request-note.tsx — lib/dashboard-copy.ts (plan 70)
  "Ακόμη δουλεύει· ο υπολογιστής φαίνεται απασχολημένος. Δεν χάνεται τίποτα: περιμένετε.":
    "Still working. The computer seems busy. Nothing is lost: please wait.",
  "Δεν έχει έρθει ακόμη απάντηση. Περιμένετε ή ανανεώστε τη σελίδα: ό,τι έγινε μένει, και αν ο ιστότοπος φτιάχτηκε, θα είναι στη λίστα «Οι ιστότοποί μου».":
    "No answer yet. Wait, or reload the page: whatever was done stays, and if the site was made, it will be in the “My sites” list.",
  "Ανανέωση σελίδας": "Reload page",
  // client-email.tsx
  "Προς:": "To:",
  // colleagues-section.tsx
  "Η λίστα αποθηκεύτηκε.": "The list is saved.",
  "Συνεργάτες: {count}.": "Colleagues: {count}.",
  "Συνεργάτης {number}": "Colleague {number}",
  "Αφαίρεση του συνεργάτη {number}": "Remove colleague {number}",
  "Αφαίρεση": "Remove",
  "Προσθήκη": "Add",
  "Αποθηκεύεται…": "Saving…",
  // handover-dialog.tsx
  "Αντιγραφή": "Copy",
  "Αντιγράφηκε": "Copied",
  "Αντιγραφή: {name}": "Copy: {name}",
  " · περίπου {minutes} λεπτά": " · about {minutes} min",
  // UXF-21: a step opens with who does it, then one sentence; the vendor's clicks wait in a fold.
  "Ο επεξεργαστής": "The editor",
  "Εσείς": "You",
  "Ο ιατρός": "The doctor",
  "Ο ιατρός και εσείς": "The doctor and you",
  "Ο δικηγόρος": "The lawyer",
  "Βήματα αναλυτικά": "Detailed steps",
  "Άνοιγμα σελίδας ({host})": "Open page ({host})",
  "Άνοιγμα στους «Πελάτες»": "Open in “Clients”",
  "Τα βήματα παράδοσης του «{name}», με τη σειρά: τι έγινε, τι κάνει ο επεξεργαστής και τι χρειάζεται εσάς.":
    "The handover steps of “{name}”, in order: what is done, what the editor does and what needs you.",
  // leftover-list.tsx
  // missing-dialog.tsx (RS-UX-FIX-04)
  "Σταματούν τη δημοσίευση": "Stop the publish",
  "Προειδοποιήσεις (η δημοσίευση προχωρά)": "Warnings (the publish goes ahead)",
  "Δεν λείπει τίποτα στο περιεχόμενο και τα αρχεία του ιστότοπου. Η «Δημοσίευση» ελέγχει επιπλέον την έκδοση της μηχανής του ιστότοπου.":
    "Nothing is missing in the site's content and files. “Publish” also checks the version of the site's engine.",
  "Όσα σταματούν τη δημοσίευση του «{name}» και όσα χρειάζονται προσοχή.": "What stops “{name}” from being published, and what needs attention.",
  "Μετάβαση: {where}": "Go to: {where}",
  // client-dialog.tsx (RS-UX-FIX-04, UX-029)
  "Μία υπηρεσία ανά γραμμή. Αν μείνει κενό, οι υπηρεσίες γράφονται αργότερα στον επεξεργαστή και το «Τι λείπει πριν τη δημοσίευση» τις θυμίζει.":
    "One service per line. If left empty, the services are written later in the editor and “What is missing before publishing” reminds you.",
  "Μετάβαση": "Go to",
  "Όλα τα στοιχεία ήρθαν από τα στοιχεία του πελάτη.": "All details came from the client's details.",
  // preset-dialog.tsx
  "ένα λάθος": "one error",
  "{count} λάθη": "{count} errors",
  "Το αρχείο πελάτη έχει {errors}· διορθώστε το και δοκιμάστε ξανά:": "The client file has {errors}. Fix it and try again:",
  "Όνομα φακέλου": "Folder name",
  // site-dialogs.tsx
  "Οι τελευταίες αλλαγές δεν αποθηκεύτηκαν, οπότε το διπλότυπο θα έχει την τελευταία αποθηκευμένη μορφή.":
    "The latest changes were not saved, so the duplicate will have the last saved version.",
  "Οι τελευταίες αλλαγές δεν αποθηκεύτηκαν, οπότε στον κάδο θα πάει η τελευταία αποθηκευμένη μορφή.":
    "The latest changes were not saved, so the trash will get the last saved version.",
  "Δώστε τη διαδρομή του φακέλου του αποθετηρίου.": "Enter the path of the repository folder.",
  "Διαλέξτε τον ιστότοπο που θα αντιγραφεί.": "Choose the site to copy.",
  "Διαδρομή φακέλου": "Folder path",
  "Ο φάκελος του αποθετηρίου που θα ανοίξει.": "The repository folder to open.",
  "Όνομα φακέλου:": "Folder name:",
  "Αλλαγή": "Change",
  "Το όνομα φακέλου δεν μπορεί να αλλάξει αργότερα.": "The folder name cannot be changed later.",
  "Αφετηρία": "Start from",
  "Ιστότοπος προέλευσης": "Source site",
  "Τυχαία παραλλαγή": "Random look",
  "Ο νέος ιστότοπος ξεκινά με τυχαία χρώματα, γραμματοσειρές και διατάξεις ενοτήτων· τα κείμενα και οι φωτογραφίες μένουν ίδια.":
    "The new site starts with random colors, fonts and section layouts. The texts and photos stay the same.",
  "Ο νέος ιστότοπος αποθηκεύεται σε δικό του φάκελο σε αυτόν τον υπολογιστή.": "The new site is saved in its own folder on this computer.",
  "Δημιουργία διπλότυπου": "Create duplicate",
  "Έτοιμοι για τον πρώτο ιστότοπο": "Ready for the first site",
  "Έτοιμοι για τον πρώτο πελάτη": "Ready for the first client",
  "Καμία αντιστοίχιση": "No match",
  "Καθαρισμός αναζήτησης": "Clear search",
  "Η βιβλιοθήκη είναι άδεια ακόμη": "The library is still empty",
  "Κανένα email ακόμη": "No email yet",
  "Καμία ενέργεια ακόμη": "No actions yet",
  "Τίποτα σε αυτό το φίλτρο": "Nothing in this filter",
  "Δείτε όλους τους ιστοτόπους με «Εμφάνιση όλων».": "See all sites with “Show all”.",
  "Μετονομασία του «{name}»": "Rename “{name}”",
  "Μεταφορά του «{name}» στον κάδο": "Move “{name}” to the trash",
  "Ο νέος ιστότοπος παίρνει όλο το περιεχόμενο και τις εικόνες του «{name}» και επεξεργάζεται χωριστά· το ιστορικό εκδόσεων δεν αντιγράφεται.":
    "The new site gets all the content and images of “{name}” and is edited separately. The version history is not copied.",
  "Σύνδεση φακέλου": "Link folder",
  "Άνοιγμα ιστότοπου": "Open site",
  "Διαλέξτε τον ιστότοπο που θα ανοίξει στον επεξεργαστή.": "Choose the site to open in the editor.",
  "Δεν υπάρχει άλλος ιστότοπος στον χώρο εργασίας.": "There is no other site in the workspace.",
  " · Μόνο για ανάγνωση": " · Read-only",
  // intake/page.tsx
  "Πίσω στους ιστότοπούς μου": "Back to my sites",
  "Επιλογή αρχείου…": "Choose file…",
  // intake/demo-preset.ts, lib/client-preset.ts
  "Ιστότοπος «{slug}»": "Site “{slug}”",
  // lib/site-requests.ts
  "Τα χρώματα του ιστότοπου δεν είναι έγκυρα. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά.": "The site's colors are not valid. Reload the page and try again.",
  // the field names of a record's problems (`describeProblems`); the ones already named elsewhere are not repeated
  "Κοινωνικά δίκτυα": "Social media",
  "Σύνδεσμοι προφίλ": "Profile links",
  // not-found.tsx
  "Η σελίδα δεν βρέθηκε": "Page not found",
  // sites/[slug]/site-editor.tsx
  "Ο νέος ιστότοπος δεν πήρε τις αλλαγές σας": "The new site did not get your changes",
  "Ο ιστότοπος «{name}» δημιουργήθηκε με την τελευταία αποθηκευμένη μορφή, αλλά οι αλλαγές αυτής της καρτέλας δεν γράφτηκαν σε αυτόν· μένουν εδώ, σε αυτή την καρτέλα.":
    "The site “{name}” was created from the last saved version, but this tab's changes were not written to it. They stay here, in this tab.",
  "Η ενέργεια δεν ολοκληρώθηκε": "The action was not completed",
  "Αποθήκευση ως νέος ιστότοπος": "Save as new site",
  // sites/[slug]/view/page.tsx
  // sites-dashboard.tsx — the rest
  "Επαναφορά με άλλο όνομα φακέλου": "Restore with another folder name",
  "Επαναφορά": "Restore",
  "Εμφάνιση όλων": "Show all",
  "· Όνομα φακέλου:": "· Folder name:",
  "Επαναφορά του «{name}»": "Restore “{name}”",
  // trash-section.tsx
  "Οριστική διαγραφή του «{name}»": "Delete “{name}” forever",
  "Ενέργειες για τον ιστότοπο «{name}»": "Actions for the site “{name}”",
  "Μόνο για ανάγνωση": "Read-only",
  "Άνοιγμα του «{name}»": "Open “{name}”",
  "{action} του «{name}»": "{action} “{name}”",
  // publish-dialogs.tsx and its publish-*-dialog.tsx / publish-dialog-parts.tsx
  "Γίνεται έλεγχος· τίποτα δεν αλλάζει ακόμη…": "Checking. Nothing changes yet…",
  "Εκτελείται· μην κλείσετε τον επεξεργαστή…": "Running. Do not close the editor…",
  "Η ενέργεια συνεχίζεται, οπότε το παράθυρο μένει ανοιχτό μέχρι να τελειώσει, για να δείτε το αποτέλεσμα. Μην κλείσετε τον επεξεργαστή…":
    "The action is still running, so this window stays open until it finishes, and you can see the result. Do not close the editor…",
  "Έλεγχος ξανά": "Check again",
  "Δημοσίευση:": "Publishing:",
  "Άνοιγμα της σελίδας": "Open the page",
  "Έγινε ένα βήμα. Δείτε τι απομένει.": "One step is done. See what is left.",
  "{label}: να γίνεται ένα βήμα κάθε φορά, με έλεγχο ανάμεσα.": "{label}: do one step at a time, with a check in between.",
  "Το όνομα φακέλου δεν ταιριάζει. Γράψτε ακριβώς «{name}».": "The folder name does not match. Type exactly “{name}”.",
  "Διεύθυνση:": "Address:",
  "Ο ιστότοπος «{name}» όπως τον βλέπουν τώρα το Cloudflare και το GitHub.": "The site “{name}” as Cloudflare and GitHub see it now.",
  "Έλεγχος μετά τη δημοσίευση": "Check after publishing",
  "Ανανέωση": "Refresh",
  "Έκδοση": "Version",
  "Έκδοση {number}": "Version {number}",
  "Φόρτωση εκδόσεων…": "Loading versions…",
  "Δεν υπάρχει παλαιότερη έκδοση για επαναφορά.": "There is no older version to restore.",
  "Υπάρχει 1 παλαιότερη έκδοση· διαλέξτε την παρακάτω.": "There is 1 older version. Choose it below.",
  "Υπάρχουν {count} παλαιότερες εκδόσεις· διαλέξτε μία παρακάτω.": "There are {count} older versions. Choose one below.",
  "Διαλέξτε την έκδοση του «{name}» που θα βλέπουν οι επισκέπτες. Το περιεχόμενο σε αυτόν τον υπολογιστή δεν αλλάζει.":
    "Choose the version of “{name}” that visitors will see. The content on this computer does not change.",
  "Συνέχεια": "Continue",
  "Κάθε βήμα της πρώτης δημοσίευσης ελέγχεται ξανά, και όποιο λείπει ή άλλαξε γίνεται πάλι (π.χ. μετά από αλλαγή του κλειδιού κατασκευής). Πρώτα θα δείτε τι θα γίνει· τίποτα δεν αλλάζει πριν επιβεβαιώσετε.":
    "Every step of the first publish is checked again, and any that is missing or changed is done again (e.g. after the build key changed). You see what will happen first; nothing changes before you confirm.",
  "Γράψτε το Account ID του λογαριασμού: 32 χαρακτήρες (ψηφία και γράμματα a έως f), από τη σελίδα του λογαριασμού στο Cloudflare.":
    "Type the account's Account ID: 32 characters (digits and letters a to f), from the account page in Cloudflare.",
  "από το αρχείο πελάτη· το κλειδί δεν τον βλέπει ακόμη": "from the client file; the key cannot see it yet",
  "Ιστότοπος «{name}».": "Site “{name}”.",
  "Ο ιστότοπος δημοσιεύεται στον δικό του λογαριασμό Cloudflare. Πρώτα θα δείτε τι θα γίνει· τίποτα δεν αλλάζει πριν επιβεβαιώσετε.":
    "The site is published in its own Cloudflare account. You see what will happen first; nothing changes before you confirm.",
  "Λογαριασμός Cloudflare:": "Cloudflare account:",
  "Λογαριασμός Cloudflare": "Cloudflare account",
  "Φόρτωση των λογαριασμών Cloudflare…": "Loading the Cloudflare accounts…",
  "Κάθε ιστότοπος έχει δικό του λογαριασμό Cloudflare, που τον δημιουργείτε εσείς και προσθέτετε τον επαγγελματικό σας χρήστη ως «Super Administrator» (πλήρης πρόσβαση).":
    "Every site has its own Cloudflare account, which you create and where you add your work user as “Super Administrator” (full access).",
  "Το κλειδί Cloudflare και ο λογαριασμός GitHub με τα οποία δημοσιεύει αυτός ο υπολογιστής. Αποθηκεύονται μόνο εδώ, εκτός κάθε αποθετηρίου.":
    "The Cloudflare key and the GitHub account this computer publishes with. They are stored only here, outside every repository.",
  "Ο έλεγχος πέτυχε.": "The check passed.",
  "Κλειδί Cloudflare": "Cloudflare key",
  "Υπάρχει αποθηκευμένο κλειδί, που δεν εμφανίζεται ποτέ. Αφήστε το πεδίο κενό για να το κρατήσετε ή επικολλήστε νέο για να το αντικαταστήσετε.":
    "A key is stored and is never shown. Leave the field empty to keep it, or paste a new one to replace it.",
  "Οργανισμός GitHub": "GitHub organization",
  "Λογαριασμός GitHub": "GitHub account",
  "εντάξει": "OK",
  "απέτυχε": "failed",
  "Δεν έχει γίνει ακόμη καμία ενέργεια για αυτόν τον ιστότοπο.": "Nothing has been done for this site yet.",
  "Καταχωρίσεις: {count}.": "Entries: {count}.",
  "Αναβαθμίζεται ο «{name}»…": "Upgrading “{name}”…",
  "Γίνεται η αναβάθμιση…": "Upgrading…",
  "Έλεγχος του «{name}»· τίποτα δεν αλλάζει ακόμη…": "Checking “{name}”. Nothing changes yet…",
  "Δεν υπάρχει δημοσιευμένος ιστότοπος για αναβάθμιση.": "There is no published site to upgrade.",
  "Η αναβάθμιση θα σταματήσει μετά από αυτόν.": "The upgrade will stop after this one.",
  "Συνεχίζει και με κλειστό αυτό το παράθυρο· ανοίξτε το ξανά για να δείτε πού βρίσκεται.":
    "It goes on with this window closed too; open it again to see where it stands.",
  "Νέος έλεγχος": "New check",
  "Ιστότοποι": "Sites",
  "Αναβάθμιση 1 ιστότοπου": "Upgrade 1 site",
  "Αναβάθμιση {count} ιστότοπων": "Upgrade {count} sites",
  "Ο ιστότοπος θα σταματήσει να φαίνεται: κλείνει η διεύθυνση workers.dev και αποσυνδέονται οι τομείς του. Η «Δημοσίευση» δεν γίνεται όσο είναι κρυφός από το κοινό.":
    "The site will stop being visible: the workers.dev address is closed and its domains are disconnected. “Publish” does not work while it is hidden from the public.",
  "Ο ιστότοπος θα φαίνεται ξανά στη διεύθυνσή του και στους τομείς που είχε.":
    "The site will be visible again at its address and on the domains it had.",
  "Ο ιστότοπος παίρνει την τρέχουσα έκδοση της μηχανής Restoria· το περιεχόμενό του μένει ίδιο. Πρώτα συγκρίνονται οι σελίδες του με τη νέα έκδοση, κάτι που μπορεί να κρατήσει πάνω από 20 λεπτά· μετά χρειάζονται συνήθως 2–3 λεπτά κατασκευής στο Cloudflare.":
    "The site gets the current version of the Restoria engine; its content stays the same. The pages are compared with the new version first, which can take over 20 minutes; then Cloudflare usually needs 2–3 minutes to build.",
  "Κάθε ιστότοπος επανέρχεται σε αυτόν τον υπολογιστή από το αντίγραφο ασφαλείας του στο GitHub. Χρήσιμο σε νέο υπολογιστή.":
    "Every site is brought back to this computer from its backup on GitHub. Useful on a new computer.",
  "Φόρτωση ξανά": "Reload",
  "Οι αλλαγές του «{name}» θα σταλούν και ο ιστότοπος θα κατασκευαστεί ξανά.": "The changes of “{name}” will be sent and the site will be built again.",
  // lib/component-library.ts, lib/library-requests.ts, publish/library-backup.ts — the component library (plan 42 phase 4)
  "Το στοιχείο δεν βρέθηκε στη βιβλιοθήκη.": "The element was not found in the library.",
  "Αυτή η έκδοση του στοιχείου δεν βρέθηκε στη βιβλιοθήκη.": "This version of the element was not found in the library.",
  "Ένα αρχείο της βιβλιοθήκης δεν διαβάζεται, οπότε το στοιχείο δεν χρησιμοποιήθηκε. Ελέγξτε τον φάκελο data/library.":
    "A library file cannot be read, so the element was not used. Check the folder data/library.",
  "Το στοιχείο δεν βρέθηκε σε αυτόν τον ιστότοπο. Αποθηκεύστε τις αλλαγές και δοκιμάστε ξανά.":
    "The element was not found on this site. Save your changes and try again.",
  "Γράψτε μία σύντομη γραμμή για το τι άλλαξε (έως {max} χαρακτήρες).": "Write one short line about what changed (up to {max} characters).",
  "Ο ιστότοπος άλλαξε στο μεταξύ. Αποθηκεύστε ή ανανεώστε τη σελίδα και δοκιμάστε ξανά.":
    "The site changed in the meantime. Save or reload the page and try again.",
  "Αυτό το στοιχείο περιέχει άλλο στοιχείο, οπότε δεν μπαίνει στη βιβλιοθήκη. Βάλτε πρώτα το εσωτερικό στοιχείο στη βιβλιοθήκη ή αποσυνδέστε το.":
    "This element holds another element, so it cannot go to the library. Put the inner element in the library first, or unlink it.",
  "Αυτό το στοιχείο ανοίγει αναδυόμενη κοινή ενότητα του ιστότοπου, οπότε δεν μπαίνει στη βιβλιοθήκη. Αλλάξτε τον σύνδεσμο και δοκιμάστε ξανά.":
    "This element opens a pop-up shared section of the site, so it cannot go to the library. Change the link and try again.",
  "Αυτό το στοιχείο δείχνει αρχείο που δεν είναι στα «Πολυμέσα», οπότε δεν μπαίνει στη βιβλιοθήκη. Επιλέξτε την εικόνα από τα «Πολυμέσα».":
    "This element shows a file that is not in “Media”, so it cannot go to the library. Pick the image from “Media”.",
  "Η βιβλιοθήκη κρατά μόνο εικόνες (png, jpg, webp, gif). Αφαιρέστε το αρχείο {file} από το στοιχείο και δοκιμάστε ξανά.":
    "The library keeps images only (png, jpg, webp, gif). Remove the file {file} from the element and try again.",
  "Η εικόνα {file} του στοιχείου λείπει από τον ιστότοπο. Επιλέξτε την ξανά και δοκιμάστε πάλι.":
    "The element's image {file} is missing from the site. Pick it again and try again.",
  "Ένας ιστότοπος κρατά έως {max} αποθηκευμένα στοιχεία. Διαγράψτε ένα που δεν χρειάζεται και δοκιμάστε ξανά.":
    "A site keeps up to {max} saved elements. Delete one you do not need and try again.",
  "Αυτό το στοιχείο δεν προέρχεται από τη βιβλιοθήκη, οπότε δεν έχει ενημέρωση.": "This element does not come from the library, so it has no update.",
  "Το στοιχείο έχει ήδη την τελευταία έκδοση της βιβλιοθήκης.": "The element already has the library's latest version.",
  "{count} αλλαγές σε τοποθετήσεις αυτού του στοιχείου αφορούν μέρη που η νέα έκδοση δεν έχει πια. Επιβεβαιώστε για να αφαιρεθούν.":
    "{count} changes in places of this element concern parts the new version no longer has. Confirm to remove them.",
  "1 αλλαγή σε τοποθέτηση αυτού του στοιχείου αφορά μέρος που η νέα έκδοση δεν έχει πια. Επιβεβαιώστε για να αφαιρεθεί.":
    "1 change in a place of this element concerns a part the new version no longer has. Confirm to remove it.",
  "Το αίτημα δεν είναι έγκυρο. Ανανεώστε τη σελίδα και δοκιμάστε ξανά.": "The request is not valid. Reload the page and try again.",
  "Το αποθετήριο GitHub restoria-library ανήκει σε έναν ιστότοπο με το ίδιο όνομα φακέλου, οπότε η βιβλιοθήκη δεν στάλθηκε εκεί. Μετονομάστε τον φάκελο εκείνου του ιστότοπου ή το αποθετήριο στο GitHub και δοκιμάστε ξανά.":
    "The GitHub repository restoria-library belongs to a site with the same folder name, so the library was not sent there. Rename that site's folder or the repository on GitHub and try again.",
  "Ένας άλλος υπολογιστής έστειλε στο GitHub νεότερο αντίγραφο της βιβλιοθήκης, με στοιχεία που δεν υπάρχουν εδώ, οπότε το αντίγραφο από αυτόν τον υπολογιστή δεν στάλθηκε, για να μην το καλύψει.":
    "Another computer sent a newer copy of the library to GitHub, with elements that are not here, so the copy from this computer was not sent, so as not to cover it.",
  // library-dialog.tsx (plan 42 phase 4: «Βιβλιοθήκη…» on the dashboard)
  "Βιβλιοθήκη…": "Library…",
  "{site}: ενημερώθηκε.": "{site}: updated.",
  "{site}: θέλει τη δική του «Ενημέρωση» στον επεξεργαστή (κάποιες αλλαγές θέσεων θα αφαιρεθούν).": "{site}: needs its own “Update” in the editor (some place changes would be removed).",
  "{site}: δεν ενημερώθηκε.": "{site}: not updated.",
  "Τελευταίο αντίγραφο: {date}.": "Last backup: {date}.",
  "Κανένα αντίγραφο ακόμη.": "No backup yet.",
  "Βιβλιοθήκη": "Library",
  "Τα στοιχεία που μοιράζονται οι ιστότοποί σας. Ένας ιστότοπος αλλάζει μόνο όταν το ζητήσετε.": "The elements your sites share. A site changes only when you ask.",
  "Αντίγραφο ασφαλείας τώρα": "Back up now",
  "Γίνεται αντίγραφο ασφαλείας…": "Backing up…",
  "Το αντίγραφο ασφαλείας στάλθηκε.": "The backup was sent.",
  "Η βιβλιοθήκη δεν έχει ακόμη στοιχεία. Στον επεξεργαστή, στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες», ένα στοιχείο μπαίνει εδώ με «Στη βιβλιοθήκη».":
    "The library has no elements yet. In the editor, in “Site settings” → “Shared sections”, an element comes here with “To library”.",
  "Έκδοση {version}": "Version {version}",
  "Ενημέρωση…": "Updating…",
  "Ενημέρωση όλων": "Update all",
  "Ενημέρωση όλων: {name}": "Update all: {name}",
  "{site}: έκδοση {from} → {to}.": "{site}: version {from} → {to}.",
  "Θα μείνει για τη δική του «Ενημέρωση», γιατί κάποιες αλλαγές θέσεων θα αφαιρούνταν.": "Left for its own “Update”, because some place changes would be removed.",
  "Θα αλλάξουν αυτοί οι ιστότοποι:": "These sites will change:",
  "Ενημέρωση {count} ιστότοπων": "Update {count} sites",
  "Ενημέρωση 1 ιστότοπου": "Update 1 site",
  "Έλεγχος…": "Checking…",
  "Κανένας ιστότοπος δεν ενημερώνεται από εδώ:": "No site is updated from here:",
  "Η βιβλιοθήκη άλλαξε στο μεταξύ. Δείτε ξανά ποιοι ιστότοποι θα αλλάξουν.": "The library changed in the meantime. Look again at which sites will change.",
  "Όλοι οι ιστότοποι έχουν ήδη την τελευταία έκδοση.": "Every site already has the latest version.",
  // key-permissions-list.tsx (plan 62 H3): «Άδειες κλειδιού» of «Ρυθμίσεις δημοσίευσης…».
  "Άδειες κλειδιού": "Key permissions",
  "Ο επεξεργαστής τις προσθέτει μόνος του: κλείστε αυτό το παράθυρο και πατήστε «Λογαριασμοί και κλειδιά…» → «Κλειδί για όλους τους πελάτες». Η τιμή του κλειδιού δεν αλλάζει.":
    "The editor adds them itself: close this window and press “Accounts and keys…” → “Key for all clients”. The key's value does not change.",
  "Στο Cloudflare: My Profile → API Tokens → restoria-control-plane → ⋯ → Edit → Add more → οι γραμμές με ✗ (πρώτη, δεύτερη, τρίτη επιλογή όπως γράφονται) → Continue to summary → Update token. Η τιμή του κλειδιού δεν αλλάζει· μετά πατήστε «Αποθήκευση» εδώ για νέο έλεγχο.":
    "In Cloudflare: My Profile → API Tokens → restoria-control-plane → ⋯ → Edit → Add more → the lines marked ✗ (first, second, third choice as written) → Continue to summary → Update token. The key's value does not change; then press “Save” here to check again.",
  "Οι άδειες του κλειδιού δεν διαβάστηκαν (χρειάζεται την άδεια «User → API Tokens → Edit»). Ελέγξτε τες στο Cloudflare με αυτή τη λίστα και πατήστε «Αποθήκευση» ξανά.":
    "The key's permissions could not be read (it needs the permission “User → API Tokens → Edit”). Check them in Cloudflare against this list and press “Save” again.",
  "Το κλειδί έχει όλες τις άδειες που χρειάζεται ο επεξεργαστής.": "The key has every permission the editor needs.",
  "υπάρχει": "present",
  "λείπει": "missing",
  "Λείπουν {count} από τις {total} άδειες.": "{count} of the {total} permissions are missing.",
  "Δεν τις χρειάζεται ο επεξεργαστής, μπορούν να αφαιρεθούν από το κλειδί: {names}.":
    "The editor does not need these, they may be removed from the key: {names}.",
  // «Νέα κατασκευή» on the card and in «Κατάσταση δημοσίευσης…» (plan 62 H1)
  "Η κατασκευή ξεκινά ξανά…":
    "The build is starting again…",
  "{action} για «{name}»":
    "{action} for “{name}”",
  // plan 62 Phase 3: «Λογαριασμοί», the grouped «Οδηγός παράδοσης…»
  "Για το «Πακέτο παράδοσης». Ποτέ κωδικοί: το πακέτο δεν γράφει ποτέ κωδικό· τον ξέρει μόνο ο ιατρός.":
    "For the “Handover pack”. Never passwords: the pack never writes a password; only the doctor knows it.",
  "Λογαριασμοί": "Accounts",
  "Διορθώστε τα πεδία με κόκκινο μήνυμα και πατήστε ξανά «Δημιουργία ιστότοπου».":
    "Fix the fields with a red message and press “Create site” again.",
  "(Ελέγχεται από τον επεξεργαστή.)": "(Checked by the editor.)",
  // plan 62 Phase 5 — dash
  "Φίλτρο": "Filter",
  "Χρειάζονται προσοχή": "Need attention",
  "Η κατασκευή απέτυχε": "The build failed",
  "Το Cloudflare δεν ξεκίνησε κατασκευή": "Cloudflare did not start a build",
  "Κλειδί Cloudflare: λείπει 1 άδεια.": "Cloudflare key: 1 permission is missing.",
  "Κλειδί Cloudflare: λείπουν {count} άδειες.": "Cloudflare key: {count} permissions are missing.",
  "Δείτε τη λίστα": "See the list",
  "Κάδος": "Trash",
  // UXF-27: the sites list's counted chips and the trash that explains itself.
  "Όλοι ({n})": "All ({n})",
  "Δημοσιευμένοι ({n})": "Published ({n})",
  "Σε εκκρεμότητα ({n})": "Pending ({n})",
  "Δεν φαίνονται στο κοινό ({n})": "Not visible to the public ({n})",
  "Μη δημοσιευμένες αλλαγές, κατασκευή σε εξέλιξη, αποτυχία δημοσίευσης ή δημοσιευμένη παλαιότερη έκδοση.":
    "Unpublished changes, a build under way, a failed publish or an older version published.",
  "Ιστότοποι μόνο σε αυτόν τον υπολογιστή ή κρυφοί από το κοινό.": "Sites only on this computer or hidden from the public.",
  "Οι ιστότοποι μένουν στον κάδο μέχρι να τους διαγράψετε οριστικά.": "Sites stay in the trash until you delete them for good.",
  "Εμφάνιση κάδου ({count})": "Show trash ({count})",
  "Απόκρυψη κάδου": "Hide trash",
  "Κανένας ιστότοπος σε αυτό το φίλτρο.": "No site in this filter.",
  "Λογαριασμός (Account)": "Account",
  "Χρήστης (User)": "User",
  "Τομέας (Zone)": "Zone",
  "Ιατρός & ιατρείο": "Doctor & office",
  "Έλεγχος": "Review",
  "Επόμενο": "Next",
  "Τέσσερα σύντομα βήματα. Για τη δημιουργία αρκούν όνομα και ειδικότητα· για τη δημοσίευση χρειάζονται και όσα δείχνει το «Τι λείπει».":
    "Four short steps. Name and specialty are enough to create the site; publishing also needs what “What is missing” shows.",
  // UXF-02: the sheet only creates the site; the first publish comes from the site's «Τι λείπει»
  "Η πρώτη δημοσίευση γίνεται μετά, από το «Τι λείπει» του ιστότοπου, όταν συμπληρωθούν όσα ζητά.":
    "The first publish comes later, from the site's “What is missing”, once what it asks for is filled in.",
  "Ορίστηκε ανά ημέρα": "Set day by day",
  "Αργότερα, στον επεξεργαστή": "Later, in the editor",
  "Καμία καταχώριση": "None entered",
  "{count} καταχωρίσεις, χωρίς κωδικούς": "{count} entries, no passwords",
  "1 καταχώριση, χωρίς κωδικούς": "1 entry, no passwords",
  "Καμία· ανεβαίνουν και αργότερα": "None; they can be uploaded later",
  "{count} αρχεία": "{count} files",
  "Ομάδα βημάτων": "Group of steps",
  "Έγιναν {done} από {total}": "{done} of {total} done",
  "Βρείτε ιστότοπο ή ενέργεια…": "Find a site or action…",
  // domains-section.tsx, lib/domain-copy.ts, domain-rows.ts, domain-store.ts — «Τομείς» (plan 66)
  "Τομείς": "Domains",
  "Έλεγχος τώρα": "Check now",
  "Αλλαγή…": "Change…",
  "Λήξη": "Expires",
  "Αυτόματη ανανέωση": "Auto-renew",
  "Γράψτε την ημερομηνία λήξης (πατήστε «Αλλαγή…»).": "Type the expiry date (press “Change…”).",
  "δεν ελέγχθηκε": "not checked",
  "Ο έλεγχος τελείωσε.": "The check is done.",
  "Άγνωστο": "Unknown",
  "Έχει λήξει πριν από {days} ημέρες": "Expired {days} days ago",
  "Λήγει σήμερα": "Expires today",
  "Απομένει 1 ημέρα": "1 day left",
  "Απομένουν {days} ημέρες": "{days} days left",
  "Έχει λήξει": "Expired",
  "Επείγον": "Urgent",
  "Προσοχή": "Attention",
  "Σύντομα": "Soon",
  "Την γράψατε εσείς": "Typed by you",
  "Αυτόματος έλεγχος": "Automatic check",
  "Αυτός ο τομέας δεν είναι συνδεδεμένος με κανέναν ιστότοπο.": "This domain is not connected to any site.",
  "Γράψτε μια πραγματική ημερομηνία λήξης, π.χ. 2027-03-15.": "Type a real expiry date, e.g. 2027-03-15.",
  "Διαλέξτε αν η αυτόματη ανανέωση είναι Ναι, Όχι ή Άγνωστο.": "Choose whether auto-renew is Yes, No or Unknown.",
  "Λείπει ο τομέας.": "The domain is missing.",
  // onboarding-board-section.tsx, lib/onboarding-board.ts — «Πίνακας παράδοσης» (RS-ONBOARD-07)
  "Άνοιγμα οδηγού": "Open guide",
  "Έλεγχος του DNS…": "Checking the DNS…",
  "Το DNS δείχνει πια στο Cloudflare: ανοίξτε τον οδηγό και επιλέξτε «Σύνδεση τομέα…».": "The DNS now points to Cloudflare: open the guide and choose “Connect domain…”.",
  "Ο τομέας δεν έχει αγοραστεί ακόμη: τον αγοράζει ο ιατρός.": "The domain has not been bought yet: the doctor buys it.",
  "Το DNS δεν διαβάστηκε· δοκιμάστε ξανά.": "The DNS could not be read; try again.",
  // RS-SCALE-08 — the doctor's build key refused by Cloudflare
  "Το κλειδί κατασκευής του ιατρού δεν γίνεται δεκτό από το Cloudflare (διαγράφηκε ή άλλαξε)· χρειάζεται νέο κλειδί":
    "Cloudflare no longer accepts the doctor's build key (it was deleted or changed); a new key is needed",
  "Νέο κλειδί…": "New key…",
  "Επισκευή με τη σειρά ({count})": "Repair in turn ({count})",
  "Εκτύπωση οδηγίας κλειδιού κατασκευής…": "Print the build-key guide…",
  "Βοήθεια…": "Help…",
  "Έλεγχος κλειδιών κατασκευής": "Check build keys",
  "Ρωτά το Cloudflare για κάθε ιστότοπο αν η τελευταία κατασκευή απέτυχε επειδή το κλειδί κατασκευής του ιατρού δεν γίνεται δεκτό· δεν αλλάζει τίποτα.":
    "Asks Cloudflare, for each site, whether its last build failed because the doctor's build key is not accepted; nothing is changed.",
  "Δεν υπάρχει ιστότοπος για έλεγχο: κανένας δεν έχει δημοσιευτεί και είναι ορατός στο κοινό.": "No site to check: none is published and visible to the public.",
  "Ελέγχθηκε 1 ιστότοπος.": "Checked 1 site.",
  "Ελέγχθηκαν {checked} ιστότοποι.": "Checked {checked} sites.",
  "Ελέγχθηκαν {checked} από {total}· {failed} δεν ελέγχθηκαν, δοκιμάστε ξανά.": "Checked {checked} of {total}; {failed} could not be checked, try again.",
  "Ελέγχθηκε {checked} από {total}· {failed} δεν ελέγχθηκε, δοκιμάστε ξανά.": "Checked {checked} of {total}; {failed} could not be checked, try again.",
  "Ελέγχθηκε {checked} από {total}· {failed} δεν ελέγχθηκαν, δοκιμάστε ξανά.": "Checked {checked} of {total}; {failed} could not be checked, try again.",
  "Ελέγχθηκαν {checked} από {total}· {failed} δεν ελέγχθηκε, δοκιμάστε ξανά.": "Checked {checked} of {total}; {failed} could not be checked, try again.",
  "1 χρειάζεται νέο κλειδί κατασκευής (δείτε «Χρειάζονται προσοχή»).": "1 needs a new build key (see “Need attention”).",
  "{refused} χρειάζονται νέο κλειδί κατασκευής (δείτε «Χρειάζονται προσοχή»).": "{refused} need a new build key (see “Need attention”).",
  "Δεν έχει πρόβλημα με το κλειδί κατασκευής.": "It has no problem with its build key.",
  "Κανένας δεν έχει πρόβλημα με το κλειδί κατασκευής.": "None has a problem with its build key.",
  "Έλεγχος κλειδιών κατασκευής: {done}/{total}…": "Checking build keys: {done}/{total}…",
  "Ο έλεγχος κλειδιών διακόπηκε στους {done} από {total} ιστότοπους.": "The build-key check stopped at {done} of {total} sites.",
  "Διακοπή ελέγχου κλειδιών": "Stop the build-key check",
  // UXF-24: the visible stop beside the running check's count
  "Διακοπή ελέγχου": "Stop check",
  // RS-SCALE-08 — the printable sheet the Doctor follows (its English page is these entries)
  "Νέο κλειδί κατασκευής για τον ιστότοπο του ιατρείου σας": "New build key for your office's website",
  "Το Cloudflare δεν δέχεται πια το κλειδί με το οποίο κατασκευάζεται ο ιστότοπός σας, γι' αυτό οι νέες αλλαγές δεν εμφανίζονται στον δημοσιευμένο ιστότοπο. Ο ιστότοπος συνεχίζει να λειτουργεί κανονικά. Χρειάζονται περίπου 5 λεπτά και τα κάνετε εσείς στον υπολογιστή μας.":
    "Cloudflare no longer accepts the key your website is built with, so new changes do not appear on the published site. The website keeps working as before. It takes about 5 minutes and you do it yourself on our computer.",
  "Ανοίξτε το dash.cloudflare.com και συνδεθείτε με το email και τον κωδικό του λογαριασμού σας. Τον κωδικό και τον κωδικό 2FA τους γράφετε μόνο εσείς.":
    "Open dash.cloudflare.com and sign in with the email and password of your account. Only you type the password and the 2FA code.",
  "Πάνω δεξιά πατήστε το εικονίδιο του προφίλ σας → «My Profile» → αριστερά «API Tokens» (ή ανοίξτε απευθείας {address}).":
    "Top right, press your profile icon → “My Profile” → on the left “API Tokens” (or open {address} directly).",
  "Πατήστε «Create Token» → «Start from scratch».": "Press “Create Token” → “Start from scratch”.",
  "Στο όνομα (Token name) γράψτε: restoria-build": "In the name field (Token name) type: restoria-build",
  "Στα «Permissions» προσθέστε αυτές τις τέσσερις άδειες (το κουμπί «Add more» προσθέτει γραμμή):":
    "Under “Permissions” add these four permissions (the “Add more” button adds a row):",
  "Στο «Account Resources» διαλέξτε τον λογαριασμό σας. Στο «Zone Resources» διαλέξτε «All zones from an account» και πάλι τον λογαριασμό σας.":
    "Under “Account Resources” choose your account. Under “Zone Resources” choose “All zones from an account” and your account again.",
  "Πατήστε «Continue to summary» → «Create Token».": "Press “Continue to summary” → “Create Token”.",
  "Πατήστε «Copy» δίπλα στο κλειδί. Το κλειδί φαίνεται μόνο μία φορά: μην κλείσετε τη σελίδα πριν το επικολλήσετε.":
    "Press “Copy” next to the key. The key is shown only once: do not close the page before you paste it.",
  "Επικολλήστε το στη Restoria, στο πεδίο «Κλειδί κατασκευής του ιατρού», και πατήστε «Έλεγχος κλειδιού». Αν δεν γίνει δεκτό, η οθόνη λέει τι λείπει.":
    "Paste it into Restoria, in the field “The doctor's build key”, and press “Check key”. If it is not accepted, the screen says what is missing.",
  "Μην στείλετε το κλειδί με email ή μήνυμα και μην το γράψετε πουθενά. Μόλις επικολληθεί, μπορείτε να κλείσετε τη σελίδα του Cloudflare.":
    "Do not send the key by email or message and do not write it down anywhere. Once it is pasted, you can close the Cloudflare page.",
  // client-dialog.tsx — «Νέος πελάτης…» keeps what was typed (UXF-01); «Όνομα ιατρού», «Όνομα ιατρείου» and «Ταχυδρομικός κώδικας» already have entries in field-specs.ts and labels.ts
  "Κλείσιμο χωρίς αποθήκευση;": "Close without saving?",
  "Όσα γράψατε θα χαθούν.": "What you typed will be lost.",
  "Συνέχεια επεξεργασίας": "Keep editing",
  "Συνέχεια από το πρόχειρο της {date}": "Continue from the draft of {date}",
  "Οι φωτογραφίες δεν κρατούνται στο πρόχειρο· διαλέξτε ξανά: {names}.": "Photos are not kept in the draft; pick them again: {names}.",
  "Λογαριασμοί (προαιρετικά)": "Accounts (optional)",
  "Μπορείτε να τα συμπληρώσετε αργότερα στην καρτέλα του πελάτη.": "You can fill these in later on the client record.",
  // clients-screen.tsx, client-panel.tsx — UXF-03: sort, a row's site and next step, the save question
  "Ταξινόμηση": "Sort",
  "Πρόσφατα": "Recent",
  "Επόμενο βήμα": "Next step",
  "Ιστότοπος: {site}": "Site: {site}",
  "Επόμενο βήμα: {step}": "Next step: {step}",
  "Αποθήκευση αλλαγών του πελάτη;": "Save the client changes?",
  "Η καρτέλα έχει αλλαγές που δεν έχουν αποθηκευτεί.": "The record has changes that were not saved.",
  "Χωρίς αποθήκευση": "Discard",

  // lib/mail-send-copy.ts, components/mail-settings-panel.tsx (UXF-19)
  "Η σύνδεση λειτουργεί.": "The connection works.",
  "Λάθος κωδικός ή όνομα χρήστη.": "Wrong password or user name.",
  "Δεν έγινε σύνδεση με τον διακομιστή. Ελέγξτε τη διεύθυνση, τη θύρα και το internet.":
    "Could not connect to the server. Check the address, the port and the internet.",
  "Η δοκιμή δεν πέτυχε. Ελέγξτε τις ρυθμίσεις και τον κωδικό εφαρμογής.": "The test did not succeed. Check the settings and the app password.",
  "Γράψτε πρώτα τον κωδικό εφαρμογής.": "Write the app password first.",
  "Πάροχος": "Provider",
  "Άλλος": "Other",
  "Διαλέξτε το email σας· ο διακομιστής και η θύρα συμπληρώνονται μόνοι τους.": "Pick your email; the server and the port are filled in for you.",
  "Δοκιμή σύνδεσης": "Test connection",
  "Γίνεται δοκιμή…": "Testing…",
  "Ο διακομιστής δεν απάντησε εγκαίρως. Ελέγξτε τη διεύθυνση, τη θύρα και το internet.":
    "The server did not answer in time. Check the address, the port and the internet.",
  "Αλλάξατε τον διακομιστή· γράψτε ξανά τον κωδικό εφαρμογής.": "You changed the server; write the app password again.",
  // UXF-17: «← Οι ιστότοποί μου» with an edit still to save.
  "Αποθήκευση πριν την έξοδο…": "Saving before you leave…",
  "Οι αλλαγές δεν αποθηκεύτηκαν": "Your changes were not saved",
  "Οι τελευταίες αλλαγές σας δεν αποθηκεύτηκαν. Αν φύγετε τώρα, θα χαθούν.": "Your latest changes were not saved. If you leave now, they will be lost.",
  "Έξοδος χωρίς αποθήκευση": "Leave without saving",
  "Μένω εδώ": "Stay here",

  // lib/dashboard-copy.ts, lib/dashboard-help.ts, components/dashboard-help-dialog.tsx, onboarding-board-section.tsx (UXF-26): the first start, help, landmarks, the limited board
  "Δεν υπάρχει ακόμη ιστότοπος. Ξεκινήστε με «Νέος πελάτης…».": "No site yet. Start with “New client…”.",
  "Εντολές": "Commands",
  "Όλα ({total})": "All ({total})",
  "Λιγότερα": "Fewer",
  "Από έναν νέο πελάτη μέχρι την παράδοση του ιστότοπου.": "From a new client to the handover of the site.",
  "Πελάτης → Ιστότοπος → Δημοσίευση → Παράδοση": "Client → Site → Publish → Handover",
  "Πατήστε «Νέος πελάτης…»: γράφετε τα στοιχεία του ιατρού και φτιάχνεται ο ιστότοπός του. Πριν από τον ιστότοπο: «Κενό αρχείο γρήγορης έναρξης…» κατεβάζει το αρχείο που συμπληρώνει ο ιατρός. Οι επαφές και οι εργασίες κάθε πελάτη είναι στους «Πελάτες».":
    "Press “New client…”: you write the doctor's details and the site is made. Before the site: “Blank quickstart file…” downloads the file the doctor fills in. Each client's contacts and tasks are under “Clients”.",
  // UXF2-B12-E: the header's key line and its count link
  "Κλειδί Cloudflare: δεν έχει αποθηκευτεί· χωρίς αυτό δεν γίνεται δημοσίευση ούτε αντίγραφο ασφαλείας στο GitHub.": "Cloudflare key: not saved; without it there is no publishing and no GitHub backup.",
  "1 θέμα χρειάζεται προσοχή:": "1 thing needs attention:",
  "{count} θέματα χρειάζονται προσοχή:": "{count} things need attention:",
  "Δείτε": "See them",
  "Πατήστε «Άνοιγμα» στη γραμμή του ιστότοπου και συμπληρώστε κείμενα και φωτογραφίες. Ένας ιστότοπος που διαγράφετε πηγαίνει στον «Κάδο» και επανέρχεται με «Επαναφορά».":
    "Press “Open” on the site's row and fill in the texts and photos. A site you delete goes to the “Trash” and comes back with “Restore”.",
  "Πατήστε «Πρώτη δημοσίευση…» στη γραμμή του ιστότοπου (μετά: «Δημοσίευση»). Πριν από αυτό χρειάζονται οι «Ρυθμίσεις δημοσίευσης…». Για δοκιμή: φτιάξτε έναν ιστότοπο από το «Παράδειγμα ιατρείου» και πατήστε «Δοκιμαστική δημοσίευση…»· μένει κρυφός από το Google.":
    "Press “First publish…” on the site's row (after that: “Publish”). Before that you need the “Publish settings…”. To try it out: make a site from the “Office example” and press “Test publish…”; it stays hidden from Google.",
  "Ο κωδικός του δικού σας λογαριασμού Cloudflare που επιτρέπει στη Restoria να δημοσιεύει· τον αποθηκεύετε μία φορά στις «Ρυθμίσεις δημοσίευσης…».":
    "The code from your own Cloudflare account that lets Restoria publish; you save it once in “Publish settings…”.",
  "Στο μενού ⋯ της γραμμής ανοίξτε τον «Οδηγό παράδοσης…»: δείχνει τι μένει να γίνει με τον ιατρό.":
    "In the row's ⋯ menu open the “Handover guide…”: it shows what is left to do with the doctor.",
  "Συντομεύσεις": "Shortcuts",
  "Βρίσκει έναν ιστότοπο ή μια ενέργεια χωρίς κλικ.": "Finds a site or an action without clicking.",
  "Η πρώτη στάση είναι «Μετάβαση στο περιεχόμενο»: πηγαίνει κατευθείαν στη λίστα.": "The first stop is “Skip to content”: it goes straight to the list.",
  "Κλείνει το ανοιχτό παράθυρο.": "Closes the open window.",
  // UXF-28 — dashboard menus and search tell things apart
  "Τα στοιχεία του ιστότοπου σε αρχείο γρήγορης έναρξης (Word, Excel…).": "This site's details in a quickstart file (Word, Excel…).",
  "Ενημερώνει τα στοιχεία του ιστότοπου από αρχείο γρήγορης έναρξης· δείχνει πρώτα τι θα αλλάξει.": "Updates this site's details from a quickstart file; shows first what will change.",
  "Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης.": "Save the publish settings first.",
  "Κανένας ιστότοπος δεν είναι έτοιμος για αναβάθμιση.": "No site is ready to be upgraded.",
  "Κανένας δημοσιευμένος ιστότοπος για έλεγχο.": "No published site to check.",
  "Δεν ανοίγει": "Cannot be opened",
  // words-copy.ts (UXF-41): «Γλωσσάρι» of the publish dialogs
  "Γλωσσάρι": "Glossary",
  "Γλωσσάρι…": "Glossary…",
  // The former name, still a search word of «Γλωσσάρι…» (WORDS_COMMAND_KEYWORDS)
  "Λέξεις που θα δείτε": "Words you will see",
  "Οι λέξεις που εμφανίζονται στα παράθυρα δημοσίευσης, με μία γραμμή η καθεμία.": "The words that appear in the publish windows, one line each.",
  "Η υπηρεσία που φιλοξενεί τον ιστότοπο και τον κάνει ορατό στο διαδίκτυο.": "The service that hosts the site and makes it visible on the internet.",
  "Η υπηρεσία όπου φυλάσσεται το αντίγραφο ασφαλείας του ιστότοπου και του περιεχομένου του.": "The service that keeps the backup of the site and its content.",
  "Η υπηρεσία του newsletter: κρατά τους συνδρομητές και στέλνει τα μηνύματά του. Τα email της φόρμας επικοινωνίας τα στέλνει το Cloudflare.":
    "The newsletter service: it keeps the subscribers and sends its messages. The contact form's emails are sent by Cloudflare.",
  "Η διεύθυνση του ιστότοπου, π.χ. iatreio-papadopoulou.gr.": "The address of the site, e.g. iatreio-papadopoulou.gr.",
  "Κατασκευή": "Build",
  "Αποθετήριο": "Repository",
  "Μηχανή": "Engine",
  "Κλειδί κατασκευής": "Build key",
  "Το στάδιο όπου το Cloudflare φτιάχνει τον ιστότοπο από τις τελευταίες αλλαγές· κρατά την πρώτη φορά συνήθως 4–5 λεπτά και μετά συνήθως 2–3 λεπτά.":
    "The stage where Cloudflare makes the site from the latest changes; it usually takes 4–5 minutes the first time and usually 2–3 minutes after.",
  "Η προσωρινή διεύθυνση του Cloudflare, που δουλεύει μέχρι να συνδεθεί ο τομέας.": "The temporary Cloudflare address, which works until the domain is connected.",
  "Ο φάκελος του ιστότοπου στο GitHub, όπου φυλάσσεται κάθε έκδοσή του.": "The site's folder on GitHub, where every version of it is kept.",
  "Το πρόγραμμα της Restoria που φτιάχνει τις σελίδες από το περιεχόμενο· η «Αναβάθμιση μηχανής…» φέρνει τη νεότερη έκδοσή του.": "Restoria's program that makes the pages from the content; “Upgrade engine…” brings its newest version.",
  "Ο κωδικός στον λογαριασμό Cloudflare του ιατρού που επιτρέπει να κατασκευάζονται οι αλλαγές· τον φτιάχνει ο ιατρός με την «Εκτύπωση οδηγίας κλειδιού κατασκευής…».": "The code in the doctor's Cloudflare account that lets the changes be built; the doctor makes it with “Print the build-key guide…”.",
  "Οι δύο διευθύνσεις που ορίζονται στον καταχωρητή του τομέα και τον στέλνουν στο Cloudflare.": "The two addresses set at the domain's registrar that send it to Cloudflare.",
  "Η λίστα των σελίδων του ιστότοπου που διαβάζει το Google.": "The list of the site's pages that Google reads.",
  "Η κύρια διεύθυνση που δηλώνει κάθε σελίδα στο Google.": "The main address each page tells Google.",
  "Η σελίδα του Google που δείχνει πώς βρίσκουν τον ιστότοπο στην αναζήτηση.": "Google's page that shows how people find the site in search.",
  // UXF2-B12-D: asking the doctor by e-mail (clients-copy.ts, mail-send-copy.ts)
  "Στοιχεία για τον ιστότοπο": "Details for the website",
  "Ένα μήνυμα κάθε φορά, μόνο προς αυτόν τον πελάτη. «Άνοιγμα email» ανοίγει έτοιμο μήνυμα (με το αρχείο ή την εικόνα που χρειάζεται) στο πρόγραμμα email σας· για Gmail ή Outlook στο πρόγραμμα περιήγησης, δείτε τους «Άλλους τρόπους».":
    "One message at a time, only to this client. “Open email” opens a ready message (with the file or image it needs) in your email program; for Gmail or Outlook in the browser, see “Other ways”.",
  "Αποθήκευση ως αρχείο (.eml)": "Save as a file (.eml)",
  "Άλλοι τρόποι": "Other ways",
  "Λήψη κενού αρχείου (.docx)": "Download the blank file (.docx)",
  "Άνοιγμα με το πρόγραμμα περιήγησης": "Open with the browser's mail app",
  "Η αντιγραφή δεν επιτράπηκε από το πρόγραμμα περιήγησης· χρησιμοποιήστε το «Άνοιγμα με το πρόγραμμα περιήγησης».":
    "The browser did not allow copying. Use “Open with the browser's mail app” instead.",
  "Το πρόγραμμα email δεν άνοιξε. Στους «Άλλους τρόπους» πατήστε «Αποθήκευση ως αρχείο (.eml)» και ανοίξτε το αρχείο, ή «Άνοιγμα με το πρόγραμμα περιήγησης».":
    "Your mail program did not open. Under “Other ways” press “Save as a file (.eml)” and open the file, or “Open with the browser's mail app”.",
  // UXF2-B12-A — «Πίνακας παράδοσης»: one line per row, plain wait words, nameservers explained
  "Πίνακας παράδοσης": "Handover board",
  "Ο πίνακας παράδοσης δεν φορτώθηκε. Οι πελάτες σας δεν επηρεάζονται.": "The handover board did not load. Your clients are not affected.",
  "από σήμερα": "since today",
  "από χθες": "since yesterday",
  "εδώ και {days} ημέρες": "for {days} days",
  "Επόμενο βήμα: {step} · {holder} · {wait}": "Next step: {step} · {holder} · {wait}",
  "το κρατάτε εσείς": "with you",
  "το κρατά ο ιατρός": "with the doctor",
  "το κρατά ο δικηγόρος": "with the lawyer",
  "1 πελάτης σε παράδοση.": "1 client in handover.",
  "{count} πελάτες σε παράδοση.": "{count} clients in handover.",
  "Ο τομέας υπάρχει, αλλά οι διευθύνσεις του (nameservers) δεν δείχνουν ακόμη στο Cloudflare· περιμένουμε την αλλαγή στον καταχωρητή (έως 48 ώρες).":
    "The domain exists, but its addresses (nameservers) do not point to Cloudflare yet; we are waiting for the change at the registrar (up to 48 hours).",
  // UXF2-B12-F — site row, row menu, attention list, tray
  "Χρειάζονται ρυθμίσεις": "Needs settings",
  "Όνομα φακέλου: {folder}": "Folder name: {folder}",
  "Χωρίς αντίγραφο ασφαλείας: 1 ιστότοπος ({sites}). Το αυτόματο αντίγραφο δεν έγινε· πατήστε για να το κάνετε τώρα.":
    "No backup: 1 site ({sites}). The automatic backup did not happen; press to back it up now.",
  "Αντίγραφο ασφαλείας τώρα…": "Back up now…",
  "Δείτε τα": "See them",
  "Μόνο οι ιστότοποι χωρίς αντίγραφο ασφαλείας.": "Only the sites without a backup.",
  "{count} δημοσιεύσεις σε εξέλιξη": "{count} publishes in progress",
  "Σε εξέλιξη: {running} · Τελείωσαν: {ended}": "In progress: {running} · Ended: {ended}",
  "Σύμπτυξη": "Collapse",
  // UXF2-B12-I: why a row of «Τι λείπει» is listed.
  "από το παράδειγμα": "from the example",
  "δεν είναι σωστό": "not valid",
  // UXF2-B12-K: new-site and duplicate names.
  " (διπλότυπο {n})": " (duplicate {n})",
  "Υπάρχει ήδη ιστότοπος με αυτό το όνομα· θα ξεχωρίζει μόνο από το όνομα φακέλου.":
    "A site with this name already exists; only its folder name tells them apart.",
  "Θα χρησιμοποιηθεί «{folder}».": "“{folder}” will be used.",
  // UXF2-B12-H — handover pack: the button says it prints; the text file is a plain .txt
  "Εκτύπωση πακέτου παράδοσης…": "Print the handover pack…",
  "Ανοίγει την εκτύπωση· για αρχείο διαλέξτε «Αποθήκευση ως PDF».": "Opens printing; for a file choose “Save as PDF”.",
  "Λήψη ως αρχείο κειμένου (.txt)": "Download as a text file (.txt)",
  "Ή πατήστε «Λήψη ως αρχείο κειμένου (.txt)».": "Or press “Download as a text file (.txt)”.",
  "Όλα τα απαραίτητα βήματα έγιναν. Πατήστε «Εκτύπωση πακέτου παράδοσης…», δώστε το στον ιατρό και πατήστε «Σήμανση ως παραδομένο».":
    "Every required step is done. Press “Print the handover pack…”, give it to the doctor and press “Mark as handed over”.",
  // UXF2-B12-H review — the «Παράδοση οδηγού» step names the guide's buttons as they are now
  "Πατήστε «Εκτύπωση πακέτου παράδοσης…» και δώστε το πακέτο στον ιατρό.": "Press “Print the handover pack…” and give the pack to the doctor.",
  "Το «Εκτύπωση πακέτου παράδοσης…» κάτω από τα βήματα ανοίγει για εκτύπωση τους λογαριασμούς του ιατρού (σύνδεση, πού φυλάσσει την 2FA και τους κωδικούς ανάκτησης, ποτέ κωδικός) και τον «ΟΔΗΓΟ ΙΑΤΡΟΥ» (πώς ζητά αλλαγές, οι λογαριασμοί του, το newsletter). Δώστε του τις σελίδες· το «Λήψη ως αρχείο κειμένου (.txt)» αποθηκεύει το ίδιο ως αρχείο κειμένου. Τα στοιχεία ανάκτησης μένουν δικά του. Όταν έχουν γίνει όλα τα βήματα, πατήστε «Σήμανση ως παραδομένο»: στους «Πελάτες» ο πελάτης του ιστότοπου γίνεται «Παραδόθηκε» (η «Αναίρεση» τον γυρίζει πίσω). Το πακέτο μόνο του δεν αλλάζει τίποτα στους «Πελάτες». Ο πλήρης «ΟΔΗΓΟΣ ΔΙΑΧΕΙΡΙΣΗΣ» είναι για εσάς.":
    "“Print the handover pack…” below the steps opens for printing the doctor's accounts (sign-in, where the 2FA and recovery codes are kept, never a password) and the “ΟΔΗΓΟΣ ΙΑΤΡΟΥ” (doctor's guide: how to ask for changes, their accounts, the newsletter). Give them the pages; “Download as a text file (.txt)” saves the same as a text file. The recovery details stay theirs. When every step is done, press “Mark as handed over”: in “Clients” the site's client becomes “Handed over” (“Undo” puts them back). The pack alone changes nothing in “Clients”. The full “ΟΔΗΓΟΣ ΔΙΑΧΕΙΡΙΣΗΣ” is for you.",
  // client-dialog.tsx, leftover-list.tsx, lib/client-wizard-copy.ts — the new-client sheet (UXF2-B12-B)
  "Κενό αρχείο γρήγορης έναρξης και μετατροπή": "Blank quickstart file and convert",
  "Περισσότερα για τον ιατρό": "More about the doctor",
  "Το όνομα του φακέλου στον υπολογιστή (λατινικά, χωρίς κενά)· δεν φαίνεται στους επισκέπτες.":
    "The folder's name on this computer (Latin letters, no spaces); visitors never see it.",
  "Κρατήθηκε ως πρόχειρο.": "Kept as a draft.",
  "Διαγραφή πρόχειρου και νέα φόρμα": "Discard draft and start a new form",
  "Ανέβηκε 1 φωτογραφία στα «Πολυμέσα» του ιστότοπου.": "1 photo was uploaded to the site's “Media”.",
  "Ανέβηκαν {count} φωτογραφίες στα «Πολυμέσα» του ιστότοπου.": "{count} photos were uploaded to the site's “Media”.",
  "Μένει 1 στοιχείο του παραδείγματος να αντικατασταθεί.": "1 example detail is still to be replaced.",
  "Μένουν {count} στοιχεία του παραδείγματος να αντικατασταθούν.": "{count} example details are still to be replaced.",
  "Όλα ({count})": "All ({count})",
  // restoria/lib/clients-copy.ts — «Πελάτες» page layout (UXF2-B12-G)
  "Λογαριασμοί ({count} συμπληρωμένοι)": "Accounts ({count} filled in)",
  "Λογαριασμοί (1 συμπληρωμένος)": "Accounts (1 filled in)",
  // restoria — what a button does, new tabs, tab titles (UXF2-B7-C)
  "Διακοπή μετά τον τρέχοντα ιστότοπο": "Stop after the current site",
  "Η αποθήκευση ελέγχει και ότι τα κλειδιά δουλεύουν.": "Saving also checks that the keys work.",
  "(ανοίγει σε νέα καρτέλα)": "(opens in a new tab)",
  "{name} — Επεξεργασία — Restoria": "{name} — Edit — Restoria",
  "{name} — Προβολή — Restoria": "{name} — View — Restoria",
  "Ανοίγει σε νέα καρτέλα.": "Opens in a new tab.",
  // restoria — the key's creation steps, the organisation hint, the client panel, the handover pack menu (UXF2-B5-G)
  "Πατήστε «Create Token» → «Create Custom Token».": "Press “Create Token” → “Create Custom Token”.",
  "Προσθέστε μία μία τις γραμμές της λίστας με «Add more».": "Add the list's rows one by one with “Add more”.",
  "«Account Resources» και «Zone Resources»: All.": "“Account Resources” and “Zone Resources”: All.",
  "«Continue to summary» → «Create Token», και επικολλήστε το κλειδί εδώ.": "“Continue to summary” → “Create Token”, and paste the key here.",
  "Το όνομα του οργανισμού στο github.com όπου μπαίνουν τα αντίγραφα των ιστότοπων (το δίνει ο τεχνικός σας).":
    "The organization name on github.com that holds the sites' copies (your technician gives it).",
  "Ο ιστότοπος του πελάτη στον δικό του λογαριασμό Cloudflare· τα κουμπιά έχουν τα ίδια ονόματα με το μενού «⋯» στο «Οι ιστότοποί μου».":
    "The client's site in their own Cloudflare account; the buttons have the same names as the “⋯” menu in “My sites”.",
  "Ο ιστότοπος είναι κρυφός από το κοινό· πρώτα «{name}».": "The site is hidden from the public; first “{name}”.",
  "Ιστότοπος στο Cloudflare (Worker)": "Site on Cloudflare (Worker)",
  "Πακέτο παράδοσης": "Handover pack",
};
