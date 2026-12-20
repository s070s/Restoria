/**
 * English for the editor (`src/app/admin/**`). Greek text → English text; see `ui-text/index.ts` and
 * `plans/39-later-tasks/UI-TEXT-SWEEP.md`. One block per source file, in the order the file shows them.
 */
export const EN: Record<string, string> = {
  // lib/block-id.ts — the block name dialog and the hidden-block notice
  "Χρησιμοποιήστε γράμματα (ελληνικά ή λατινικά) ή αριθμούς.": "Use letters (Greek or Latin) or numbers.",
  "Γράψτε ένα όνομα.": "Type a name.",
  "Γράψτε μια σημείωση.": "Type a note.",
  "Γράψτε έναν τίτλο.": "Type a title.",
  "Υπάρχει ήδη κοινή ενότητα με αυτό το όνομα.": "A shared section with this name already exists.",
  "Όσο είναι κρυφή, δεν εμφανίζεται στις σελίδες όπου είναι τοποθετημένη: {pages}. Ανοίγει μόνο από κουμπί ή σύνδεσμο.":
    "While it is hidden, it does not show on the pages where it is placed: {pages}. It opens only from a button or link.",
  "Θα αποθηκευτεί με το όνομα: {id}": "It will be saved as: {id}",

  // editor-settings-dialog.tsx and editor-settings-label.ts — «Ρυθμίσεις επεξεργαστή…» (RS-EDITOR-EN)
  "Ρυθμίσεις επεξεργαστή…": "Editor settings…",
  "Οι ρυθμίσεις του ίδιου του επεξεργαστή, όχι των ιστότοπων. Ισχύουν σε κάθε πρόγραμμα περιήγησης αυτού του υπολογιστή.":
    "The settings of the editor itself, not of the sites. They apply in every browser on this computer.",
  "Η γλώσσα των μενού, των κουμπιών και των μηνυμάτων του επεξεργαστή. Τα κείμενα του ιστότοπου δεν αλλάζουν.":
    "The language of the editor's menus, buttons and messages. The site's own texts do not change.",
  "Η γλώσσα αποθηκεύτηκε.": "The language was saved.",
  "Η γλώσσα άλλαξε εδώ, αλλά δεν αποθηκεύτηκε· δοκιμάστε ξανά.": "The language changed here but was not saved. Try again.",

  // editor-shell.tsx — the menubar
  "Αρχείο": "File",
  "Επεξεργασία": "Edit",
  "Προβολή": "View",
  "Βοήθεια": "Help",
  "Επιλογές δημοσίευσης": "Publishing options",
  "Νέος ιστότοπος…": "New site…",
  "Άνοιγμα…": "Open…",
  "Διπλότυπο ιστότοπου…": "Duplicate site…",
  "Μετονομασία…": "Rename…",
  "Ιστορικό εκδόσεων…": "Version history…",
  "Μεταφορά ιστότοπου στον κάδο…": "Move site to trash…",
  "Πίσω στους ιστότοπούς μου": "Back to my sites",
  "Προσθήκη ενότητας…": "Add section…",
  "Διπλότυπο ενότητας": "Duplicate section",
  "Μετακίνηση πάνω": "Move up",
  "Μετακίνηση κάτω": "Move down",
  "Εμφάνιση ενότητας": "Show section",
  "Απόκρυψη ενότητας": "Hide section",
  "Διαγραφή ενότητας": "Delete section",
  "Γλώσσα": "Language",
  "Συσκευή προεπισκόπησης": "Preview device",
  "Προβολή: {device}": "View: {device}",
  "Τώρα: {device}": "Now: {device}",
  "Περιγράμματα ενοτήτων": "Section outlines",
  "Συντομεύσεις πληκτρολογίου": "Keyboard shortcuts",
  "Δεδομένα JSON": "JSON data",
  // UXF-42 (R-182): the menu items that open a dialog or a sheet end in «…».
  "Δεδομένα JSON…": "JSON data…",
  "Συντομεύσεις πληκτρολογίου…": "Keyboard shortcuts…",
  "Ρυθμίσεις σελίδας…": "Page settings…",
  // UXF-42 review: Ctrl K's group of sections is named apart from the toolbar's «Ενότητες» action listed above it.
  "Ενότητες σελίδων": "Page sections",
  // UXF-42 review (R-182): the dashboard's help item opens a dialog.
  "Βοήθεια…": "Help…",
  // shell/editor-menus.ts — a narrow task bar's switches in «Περισσότερα» (ΕΛ stays the Greek name of Greek)
  // UXF-30: the site-text switch's names (its group name in the bar and the toolbar row, its accessible name and tooltip on the bar)
  "Γλώσσα κειμένων": "Text language",
  "Γλώσσα των κειμένων του ιστότοπου που επεξεργάζεστε": "The language of the site texts you are editing",

  // live-preview.tsx — DEVICE_LABELS (the menubar's device items)
  "Υπολογιστής": "Desktop",
  "Κινητό": "Mobile",

  // editor-style.ts — the «Μενού» group of the style panel (the interface switch is «Γλώσσα επεξεργαστή» since UXF-30)
  "Μενού": "Menus",
  // ui-language-switch.tsx
  "Γλώσσα επεξεργαστή": "Editor language",
  "Η γλώσσα των μενού και των κουμπιών του επεξεργαστή. Τα κείμενα του ιστότοπου δεν αλλάζουν.":
    "The language of the editor's menus and buttons. The site's texts do not change.",

  // dialogs.tsx
  "Όνομα ιατρείου": "Office name",
  "Όνομα στη λίστα": "Name in the list",
  "Το κείμενο δεν ταιριάζει ακόμη με το όνομα που ζητείται· η διαγραφή ενεργοποιείται μόλις ταιριάξει.":
    "The text does not match the name yet. Delete turns on as soon as it matches.",

  // spec-editor.tsx
  "Περιεχόμενο": "Content",
  "Εμφάνιση": "Look",

  // AdminApp.tsx
  "Δοκιμή ξανά": "Try again",

  // tab-forms.tsx
  "Αφαίρεση φόρμας": "Remove form",
  "Αφαίρεση": "Remove",
  "Η φόρμα «{name}» αφαιρέθηκε.": "Form “{name}” removed.",

  // freeform-fields.tsx
  "εικόνα": "image",

  // link-target-field.tsx (the freeform buttons' picker, and the intro video's «Διεύθυνση κουμπιού»)
  "— καμία —": "— none —",
  "Εξωτερικός σύνδεσμος": "External link",

  // data-source-form.tsx
  "Κοινά δεδομένα ιστότοπου": "Shared site data",
  // UXF-32: a services section lists its own selection, the list itself is edited in the site settings.
  "Εμφανίζονται οι πρώτες {shown} από τις {total} υπηρεσίες.": "The first {shown} of {total} services are shown.",
  "Εμφανίζονται όλες οι {total} υπηρεσίες.": "All {total} services are shown.",
  "Εμφανίζεται 1 υπηρεσία.": "1 service is shown.",
  "Επεξεργασία υπηρεσιών…": "Edit services…",
  "Ρυθμίσεις ιστότοπου": "Site settings",
  "Αυτά τα στοιχεία υπάρχουν μόνο σε ιστότοπο ιατρείου.": "These details exist only on a medical office site.",
  "Άνοιγμα στις Ρυθμίσεις ιστότοπου": "Open in Site settings",
  "Επεξεργασία στις Ρυθμίσεις ιστότοπου": "Edit in Site settings",
  "Άνοιγμα ρυθμίσεων": "Open settings",

  // section-editors.tsx
  "Αυτός ο τύπος ενότητας δεν επεξεργάζεται από εδώ.": "This section type cannot be edited from here.",
  "Χωρίς ρυθμίσεις.": "No settings.",

  // preview/surface.ts
  "Η κράτηση εμφανίζεται στον δημοσιευμένο ιστότοπο.": "The booking widget appears on the published site.",
  "Ο έλεγχος ασφαλείας της φόρμας εμφανίζεται στον δημοσιευμένο ιστότοπο.":
    "The form's security check appears on the published site.",

  // history-dialog.tsx
  "Ιστορικό εκδόσεων": "Version history",

  // tab-style.tsx
  "Χρώματα και γραμματοσειρές του ιστότοπου, με αυτόματο έλεγχο ότι τα κείμενα διαβάζονται.":
    "Colors and fonts of the site, with an automatic check that the text stays readable.",

  // tab-blocks.tsx
  "Η κοινή ενότητα «{id}» διαγράφηκε.": "Shared section “{id}” deleted.",

  // newsletter-settings.tsx
  "Οι ρυθμίσεις του Brevo, της υπηρεσίας που κρατά τη λίστα των συνδρομητών και στέλνει το email επιβεβαίωσης. Η φόρμα εγγραφής μπαίνει ως ενότητα «Newsletter» σε μια σελίδα ή στο υποσέλιδο.":
    "Settings for Brevo, the service that keeps the subscriber list and sends the confirmation email. The sign-up form goes in as a “Newsletter” section on a page or in the footer.",

  // live-preview.tsx — the iframe's title
  "Ζωντανή προεπισκόπηση περιεχομένου": "Live preview of the content",

  // id-field.tsx
  "{reason} Δεν αποθηκεύτηκε.": "{reason} Not saved.",

  // finder-dialog.tsx
  "Αναζήτηση": "Search",

  // preview/PreviewApp.tsx
  "Η προεπισκόπηση δεν σχεδιάζει κάποιες ενότητες αυτής της σελίδας· εμφανίζονται τα πεδία τους.":
    "The preview cannot draw some sections of this page; their fields are shown.",
  "Ανενεργή σελίδα — δεν δημοσιεύεται": "Inactive page — not published",
  "Η προεπισκόπηση δεν μπόρεσε να αποδώσει αυτή τη σελίδα: ": "The preview could not draw this page: ",
  "Αυτή η ενότητα δεν μπορεί να εμφανιστεί. Ελέγξτε τα πεδία της στις ρυθμίσεις.":
    "This section cannot be shown. Check its fields in the settings.",
  "Προεπισκόπηση": "Preview",
  "Αναμονή για περιεχόμενο από τον επεξεργαστή…": "Waiting for content from the editor…",
  "Καμία σελίδα επιλεγμένη.": "No page selected.",
  "Χωρίς περιεχόμενο.": "No content.",
  "Κείμενο": "Text",
  "Εικόνα": "Image",
  "Κουμπί": "Button",
  "Σύνδεσμος": "Link",
  "Διαχωριστικό": "Divider",
  "Κενό": "Space",
  "Συλλογή εικόνων": "Image gallery",
  "Βίντεο": "Video",
  "Χάρτης": "Map",

  // preview/preview-overlay.tsx
  "Η ενότητα «{name}» δεν έχει ακόμη περιεχόμενο.": "The “{name}” section has no content yet.",
  "Επεξεργασία στοιχείων": "Edit details",
  "Απόκρυψη": "Hide",
  "Προσθήκη κάτω…": "Add below…",
  "Πατήστε ένα κείμενο για να το αλλάξετε· Enter: τέλος επεξεργασίας, Esc: ακύρωση.":
    "Select a text to change it. Enter: finish editing, Esc: cancel.",
  "Οι σύνδεσμοι προς τηλέφωνο, email ή άλλους ιστότοπους δεν ανοίγουν στην προεπισκόπηση.":
    "Links to a phone, email or other sites do not open in the preview.",
  "Το κείμενο είναι πολύ μεγάλο για αλλαγή μέσα στην προεπισκόπηση (πάνω από 20.000 χαρακτήρες). Γράψτε το στο πεδίο της ενότητας, που άνοιξε στις ρυθμίσεις.":
    "The text is too long to change inside the preview (over 20,000 characters). Write it in the section's field, which opened in the settings.",
  "Ενέργειες ενότητας: {name}": "Section actions: {name}",

  // host.ts
  "Το όνομα του ιστότοπου άλλαξε σε «{name}».": "The site name changed to “{name}”.",
  "Ο ιστότοπος δεν βρέθηκε. Επιστρέψτε στη λίστα «Οι ιστότοποί μου».":
    "The site was not found. Go back to the “My sites” list.",
  "Ο τοπικός επεξεργαστής δέχεται μόνο αιτήματα από αυτόν τον υπολογιστή. Ανοίξτε τον από τη διεύθυνση {address}.":
    "The local editor accepts requests only from this computer. Open it from the address {address}.",
  "Ο επεξεργαστής δεν απαντά. Αν έκλεισε, ανοίξτε ξανά το εικονίδιο «Restoria» και δοκιμάστε ξανά.":
    "The editor is not answering. If it closed, open the “Restoria” icon again and try again.",
  "Ο επεξεργαστής απάντησε με σφάλμα. Δοκιμάστε ξανά· αν επαναληφθεί, κλείστε τον επεξεργαστή και ανοίξτε τον ξανά από το εικονίδιο «Restoria».":
    "The editor answered with an error. Try again; if it happens again, close the editor and open it again from the “Restoria” icon.",

  // editor-context.ts — the site groups and the tabs (shown through ui() where they are drawn)
  "Ταυτότητα": "Identity",
  "Επικοινωνία & ωράριο": "Contact & hours",
  "Βαθμολογία": "Rating",
  "Ιατρείο": "Office",
  "Κεφαλίδα & υποσέλιδο": "Header & footer",
  "Ανακοίνωση": "Announcement",
  "Διαδίκτυο": "Online presence",
  "Για προχωρημένους": "Advanced",
  "Σελίδες": "Pages",
  "Ιστότοπος": "Site",
  "Πολυμέσα": "Media",
  "Στυλ": "Style",
  "Φόρμες": "Forms",
  "Κοινές ενότητες": "Shared sections",
  "Από την αρχή": "From scratch",

  // invalid-field.ts — where an invalid field is (a sentence part)
  "στις «Ρυθμίσεις ιστότοπου» → «Στυλ»": "in “Site settings” → “Style”",
  "στις «Ρυθμίσεις ιστότοπου» → «Φόρμες»": "in “Site settings” → “Forms”",
  "στις ενότητες «Χωρίς θέση» της λίστας «Ενότητες»": "in the “Unplaced” sections of the “Sections” list",
  "στην κοινή ενότητα «{name}», στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες»": "in the shared section “{name}”, in “Site settings” → “Shared sections”",
  "στις «Ρυθμίσεις ιστότοπου», κάρτα «{group}»{detail}": "in “Site settings”, card “{group}”{detail}",
  ", ώρες {number}": ", time range {number}",
  ", στο ωράριο «{day}»{range}": ", in the hours of “{day}”{range}",
  "στις ρυθμίσεις της σελίδας «{name}»": "in the settings of the page “{name}”",
  "στην ενότητα «{section}» της σελίδας «{name}»": "in the section “{section}” of the page “{name}”",

  // panels/section-catalogue.tsx
  "Καμία ενότητα δεν ταιριάζει με την αναζήτηση.": "No section matches the search.",
  "1 ενότητα ταιριάζει με την αναζήτηση.": "1 section matches the search.",
  "{count} ενότητες ταιριάζουν με την αναζήτηση.": "{count} sections match the search.",
  "Προσθήκη ενότητας": "Add section",
  "Η νέα ενότητα μπαίνει στη θέση {position} της σελίδας.": "The new section goes at position {position} of the page.",
  "Αναζήτηση ενότητας…": "Search sections…",
  "Αναζήτηση στοιχείου…": "Search elements…",
  "Κατηγορία": "Category",
  "Όλες": "All",

  // field-kit.tsx — where an empty field's derived value comes from (RS-UX-FIX-02)
  "από «Όνομα ιατρού»": "from “Doctor's name”",
  "από «Ειδικότητα»": "from “Specialty”",
  "από «Όνομα ιατρού» και «Ειδικότητα»": "from “Doctor's name” and “Specialty”",
  "από τα μέρη της διεύθυνσης": "from the address parts",
  "από «Email επικοινωνίας»": "from “Contact email”",

  // practice-forms.tsx — the group of the texts one specialty choice wrote
  "Η «Ειδικότητα» φαίνεται στην πρώτη σελίδα και στο όνομα για το Google. Το «Σλόγκαν» (στην «Ταυτότητα») και η «Ειδικότητα στο Google» δεν αλλάζουν μαζί της.":
    "The “Specialty” shows on the first page and in the name for Google. The “Slogan” (in “Identity”) and the “Specialty in Google” do not change with it.",

  // content-forms.tsx
  "Το όνομα του ιατρείου είναι κενό στα ελληνικά, οπότε η κεφαλίδα και ο τίτλος της σελίδας θα μείνουν χωρίς όνομα.":
    "The office name is empty in Greek, so the header and the page title will have no name.",
  "Ονόματα": "Names",
  "Τομέας και αναζήτηση": "Domain and search",
  "Νομικά στοιχεία": "Legal details",
  "Διαφέρει από τα μέρη της διεύθυνσης.": "Differs from the address parts.",
  "Χρήση των μερών": "Use the parts",
  "Άλλα κουμπιά": "Other buttons",
  "Αφαίρεση νομικών στοιχείων": "Remove legal details",
  "Τα νομικά στοιχεία που έχετε γράψει (επωνυμία, ΑΦΜ, ΔΟΥ, ΓΕΜΗ, έδρα) διαγράφονται όλα μαζί. Επιστρέφουν μόνο με «Αναίρεση», όσο ο επεξεργαστής μένει ανοιχτός, ή από το ιστορικό εκδόσεων.":
    "The legal details you wrote (Legal name, Tax ID (ΑΦΜ), Tax office (ΔΟΥ), GEMI no. (ΓΕΜΗ), Registered address) are all deleted together. They come back only with “Undo”, while the editor stays open, or from the version history.",
  "Ωράριο λειτουργίας": "Opening hours",
  "Αφαίρεση ωραρίου {open}–{close} ({day})": "Remove hours {open}–{close} ({day})",
  "Κλειστά": "Closed",
  // UXF-34: the hours shortcut, the contact form's delivery group and its status line, the «Περισσότερα» disclosure.
  "Τρίτη–Παρασκευή": "Tue–Fri",
  "Οι ώρες της Δευτέρας αντιγράφηκαν: {days}. Αναίρεση με Ctrl+Z.": "Monday's hours were copied: {days}. Undo with Ctrl+Z.",
  "Οι ώρες της Δευτέρας αντιγράφηκαν: {days}.": "Monday's hours were copied: {days}.",
  "{day}: ανοιχτά": "{day}: open",
  "+ δεύτερο διάστημα": "+ second time range",
  "+ δεύτερο διάστημα ({day})": "+ second time range ({day})",
  "Ίδιο για όλες τις καθημερινές": "Same for all weekdays",
  "Συνηθισμένο ωράριο": "Usual hours",
  "Δικό μου ωράριο…": "My own hours…",
  "Αλλαγή ανά ημέρα": "Change day by day",
  "Η φόρμα δεν στέλνει ακόμη: {reason}.": "The form does not send yet: {reason}.",
  "η αποστολή φορμών είναι απενεργοποιημένη": "form sending is switched off",
  "δεν έχει οριστεί έγκυρο email παραλαβής": "no valid email address is set to receive the messages",
  "ο ιστότοπος δεν έχει ακόμη έλεγχο κατά των spam": "the site has no spam check yet",
  "Αφαίρεση βαθμολογίας": "Remove rating",
  "Εμφάνιση βαθμολογίας": "Show rating",
  "— η βαθμολογία είναι μία για όλο τον ιστότοπο και εμφανίζεται σε κάθε ενότητα κριτικών. Αν την αφαιρέσετε, αφαιρούνται μαζί της και οι κριτικές που είναι αποθηκευμένες με αυτήν.":
    "— the rating is one for the whole site and appears in every reviews section. If you remove it, the reviews stored with it are removed too.",
  "{stars} αστέρια · {date}": "{stars} stars · {date}",
  "Νέες κριτικές": "New reviews",
  "Βρέθηκαν στις πλατφόρμες κριτικών και δεν φαίνονται ακόμη στον ιστότοπο. «Ανάδειξη» τις εμφανίζει μετά τη δημοσίευση· «Απόρριψη» τις διαγράφει.":
    "Found on the review platforms and not shown on the site yet. “Feature” shows one after publishing; “Discard” deletes it.",
  "Ανάδειξη: {name}": "Feature: {name}",
  "Αναδείχθηκε: {name}.": "Featured: {name}.",
  "Αφαιρέθηκε: {name}.": "Removed: {name}.",
  "Κριτική: {name}": "Review: {name}",
  "Ανάδειξη": "Feature",
  "Απόρριψη: {name}": "Discard: {name}",
  "Αναδεδειγμένες κριτικές": "Featured reviews",
  "Αυτές φαίνονται στον ιστότοπο. «Αφαίρεση» τις επιστρέφει στις νέες κριτικές.":
    "These show on the site. “Remove” puts one back among the new reviews.",

  // machine-translation.tsx («Αυτόματη μετάφραση» itself is in labels.ts)
  "Η αυτόματη μετάφραση δεν έχει ρυθμιστεί σε αυτόν τον υπολογιστή. Γράψτε τα αγγλικά στα πεδία με την τελεία στο EN.":
    "Automatic translation is not set up on this computer. Type the English in the fields with the dot on EN.",
  "Ο μεταφραστής δεν απάντησε. Βεβαιωθείτε ότι τρέχει το LibreTranslate και δοκιμάστε ξανά, ή γράψτε τα αγγλικά με το χέρι.":
    "The translator did not answer. Make sure LibreTranslate is running and try again, or type the English by hand.",
  "Αυτόματη μετάφραση…": "Machine translation…",
  "Ο μεταφραστής δεν έδωσε κανένα κείμενο.": "The translator gave no text.",
  "Μεταφράστηκαν {count} πεδία. Ελέγξτε τα πριν από τη δημοσίευση.": "{count} fields were translated. Check them before publishing.",
  "Γράφει τα αγγλικά όσων κειμένων έχουν μόνο ελληνικά, με το LibreTranslate αυτού του υπολογιστή. Κάθε πεδίο που μεταφράζεται γράφει «Ελέγχθηκε» από κάτω, και η δημοσίευση περιμένει μέχρι να τα διαβάσετε όλα.":
    "Writes the English of the texts that have only Greek, with this computer's LibreTranslate. Each translated field shows “Checked” under it, and publishing waits until you have read them all.",
  "Μετάφραση κενών": "Translate empty",
  "Κείμενα χωρίς αγγλικά: {count}": "Texts without English: {count}",
  "Γίνεται μετάφραση…": "Translating…",

  // translation-review-mark.tsx
  "Ελέγχθηκε": "Checked",
  "Η μετάφραση σημειώθηκε ως ελεγμένη.": "The translation was marked as checked.",
  "Αυτόματη μετάφραση: διαβάστε τα αγγλικά πριν από τη δημοσίευση.": "Machine translation: read the English before publishing.",

  // media-crop-editor.tsx
  "Το GIF αποθηκεύεται ως σταθερή εικόνα PNG, χωρίς κίνηση.":
    "The GIF is saved as a still PNG image, without movement.",
  "Ελεύθερο": "Free",
  "Πλάτος %": "Width %",
  "Από αριστερά %": "From left %",
  "Από πάνω %": "From top %",
  "Η περικοπή ξεκίνησε από την αρχή.": "The crop was reset.",
  "Ύψος %": "Height %",
  "Η εικόνα δεν φορτώθηκε. Πατήστε «Άκυρο» και δοκιμάστε ξανά.": "The image did not load. Press “Cancel” and try again.",
  "Η αποθήκευση απέτυχε — δοκιμάστε ξανά.": "Saving failed — try again.",
  "Περικοπή / περιστροφή — {name}": "Crop / rotate — {name}",
  "Αριστερά 90°": "Left 90°",
  "Δεξιά 90°": "Right 90°",
  "Φόρτωση…": "Loading…",
  "Αποθήκευση…": "Saving…",
  "Θα ξαναδοκιμάσει μόνος του.": "It will try again by itself.",
  "Αποθήκευση ως νέα εικόνα": "Save as new image",

  // blocks-library.tsx
  "Δεν υπάρχουν κοινές ενότητες ακόμη. Μια κοινή ενότητα εμφανίζεται σε πολλές σελίδες με το ίδιο περιεχόμενο. Για να φτιάξετε μία, στις «Ενότητες» πατήστε τη λαβή ⋮⋮ της ενότητας που θέλετε και διαλέξτε «Αποθήκευση ως κοινή ενότητα…».":
    "There are no shared sections yet. A shared section shows on many pages with the same content. To make one, in “Sections” press the ⋮⋮ handle of the section you want and choose “Save as shared section…”.",
  "Για να προσθέσετε μια κοινή ενότητα σε μια σελίδα, επιλέξτε «Προσθήκη ενότητας…» και την κατηγορία «Κοινές ενότητες». Οι αλλαγές μιας κοινής ενότητας ισχύουν σε κάθε σελίδα που τη δείχνει.":
    "To add a shared section to a page, choose “Add section…” and the category “Shared sections”. Changes to a shared section apply on every page that shows it.",
  " (αναδυόμενο)": " (popup)",
  "Τύπος: {type}": "Type: {type}",
  "Για να διαγράψετε αυτή την κοινή ενότητα, αφαιρέστε πρώτα κάθε θέση όπου εμφανίζεται, σε σελίδα ή στο «Χωρίς θέση», και κάθε κουμπί που την ανοίγει.":
    "To delete this shared section, first remove every place where it appears, on a page or in “Unplaced”, and every button that opens it.",
  "Αυτή η κοινή ενότητα δεν εμφανίζεται πουθενά, οπότε μπορείτε να τη διαγράψετε.":
    "This shared section appears nowhere, so you can delete it.",

  // rating-scan.tsx
  "Ανάγνωση αριθμών": "Read figures",
  "Εφαρμογή": "Apply",
  "Η ανάγνωση δεν ολοκληρώθηκε. Ο επεξεργαστής δεν απαντά· αν έκλεισε, ανοίξτε ξανά το εικονίδιο «Restoria» και δοκιμάστε ξανά.":
    "The reading did not finish. The editor is not answering; if it closed, open the “Restoria” icon again and try again.",
  "Η ανάγνωση δεν ολοκληρώθηκε. Δοκιμάστε ξανά σε λίγο.": "The reading did not finish. Try again in a moment.",
  "Ένας σύνδεσμος δεν είναι σελίδα του DoctorAnytime ή του Google Maps. Διορθώστε τον στην ομάδα «Διαδίκτυο».":
    "A link is not a DoctorAnytime or Google Maps page. Correct it in the “Online presence” group.",
  "{count} κριτική · {average}": "{count} review · {average}",
  "{count} κριτικές · {average}": "{count} reviews · {average}",
  "Οι αριθμοί κριτικών ενημερώθηκαν από {names}.": "The review figures were updated from {names}.",
  " και ": " and ",
  "Δείτε τι βρέθηκε. Τίποτα δεν αλλάζει πριν πατήσετε «Εφαρμογή».":
    "See what was found. Nothing changes until you press “Apply”.",
  "τώρα {now} → {result}": "now {now} → {result}",
  "βρέθηκαν {figures}": "found {figures}",
  "Στον ιστότοπο:": "On the site:",
  "χωρίς αλλαγή": "no change",
  "Ανάγνωση αριθμών κριτικών…": "Reading the review figures…",
  "Διαβάζει τον αριθμό και τη μέση βαθμολογία των κριτικών από τους συνδέσμους DoctorAnytime και Google Maps της ομάδας «Διαδίκτυο». Το Google διαβάζεται με τον Chrome αυτού του υπολογιστή και παίρνει έως 20 δευτερόλεπτα.":
    "Reads the number and the average rating of the reviews from the DoctorAnytime and Google Maps links in the “Online presence” group. Google is read with this computer's Chrome and takes up to 20 seconds.",
  "Γίνεται ανάγνωση…": "Reading…",

  // history-panel.tsx
  "Οι αποθηκευμένες εκδόσεις αυτού του ιστότοπου (κρατιούνται οι 20 πιο πρόσφατες, μία ανά ώρα για 2 ημέρες, μία ανά ημέρα για 30 ημέρες, οι «Πριν από την επαναφορά» για 30 ημέρες και η αρχική). «Προεπισκόπηση» φορτώνει μια έκδοση στον επεξεργαστή χωρίς να την αποθηκεύσει (με «Αναίρεση» επιστρέφετε στην τρέχουσα μορφή)· αν την αλλάξετε ή την αποθηκεύσετε, η τρέχουσα μορφή κρατιέται πρώτα στο ιστορικό. «Επαναφορά» φορτώνει την έκδοση και την αποθηκεύει αμέσως, κρατώντας κι αυτή πρώτα την τρέχουσα μορφή στο ιστορικό, ώστε να μπορείτε να επιστρέψετε σε αυτήν.":
    "The saved versions of this site (kept: the 20 most recent, one per hour for 2 days, one per day for 30 days, the “Before the restore” ones for 30 days, and the first one). “Preview” loads a version into the editor without saving it (“Undo” takes you back to the current state). If you change or save it, the current state is first kept in the history. “Restore” loads the version and saves it right away, also keeping the current state in the history first, so you can go back to it.",
  "Δεν υπάρχουν ακόμη αποθηκευμένες εκδόσεις. Η πρώτη εμφανίζεται εδώ μόλις αποθηκεύσετε.": "There are no saved versions yet. The first one appears here as soon as you save.",
  "{date}, {position} από {total}": "{date}, {position} of {total}",
  "πιο πρόσφατη": "most recent",
  "(χωρίς μήνυμα)": "(no message)",
  "Προεπισκόπηση έκδοσης {version}": "Preview version {version}",
  "Επαναφορά έκδοσης {version}": "Restore version {version}",
  "Επαναφορά": "Restore",

  // tab-site.tsx
  "Εδώ ορίζετε το όνομα, το σλόγκαν, το λογότυπο και τα νομικά στοιχεία του ιατρείου.":
    "Here you set the name, the slogan, the logo and the legal details of the office.",
  "Εδώ ορίζετε το τηλέφωνο, το email, τη διεύθυνση και το ωράριο λειτουργίας.":
    "Here you set the phone, the email, the address and the opening hours.",
  "Εδώ ορίζετε τη βαθμολογία και τον αριθμό κριτικών που εμφανίζονται στον ιστότοπο, σε κάθε ενότητα κριτικών.":
    "Here you set the rating and the number of reviews shown on the site, in every reviews section.",
  "Εδώ ορίζετε τα στοιχεία του ιατρού: το ονοματεπώνυμό του, την ειδικότητα, τους τίτλους, τις υπηρεσίες και το βιογραφικό.":
    "Here you set the doctor's details: name, specialty, titles, services and résumé.",
  "Εδώ ορίζετε το κουμπί και το μενού της κεφαλίδας και τα κείμενα του υποσέλιδου. Ισχύουν σε κάθε σελίδα.":
    "Here you set the button and the menu of the header and the texts of the footer. They apply on every page.",
  "Η ανακοίνωση είναι μια μπάρα με ένα σύντομο μήνυμα στην κορυφή κάθε σελίδας, για όσο διάστημα ορίσετε.":
    "The announcement is a bar with a short message at the top of every page, for as long as you set.",
  "Η μπάρα ενεργειών δείχνει κουμπιά γρήγορων ενεργειών στο κάτω μέρος της οθόνης των κινητών.":
    "The action bar shows quick-action buttons at the bottom of the phone screen.",
  "Εδώ ορίζετε τους συνδέσμους προς τα προφίλ του ιατρείου σε άλλες πλατφόρμες και στα κοινωνικά δίκτυα. Ένας σύνδεσμος που μένει κενός δεν εμφανίζεται.":
    "Here you set the links to the office's profiles on other platforms and social media. A link left empty is not shown.",
  "Οι ρυθμίσεις αυτές χρειάζονται σπάνια. Αλλάξτε τες μόνο αν γνωρίζετε τι κάνουν.":
    "These settings are rarely needed. Change them only if you know what they do.",
  "Σελίδες υπηρεσιών": "Service pages",
  "Κεφαλίδα": "Header",
  "Υποσέλιδο": "Footer",
  "Σελίδα 404": "Page 404",
  "Τεχνικά δεδομένα": "Technical data",
  "— προσθέτει στο μενού «Βοήθεια» το περιεχόμενο του ιστότοπου σε μορφή JSON, μόνο για ανάγνωση. Η επιλογή σας κρατιέται σε αυτόν τον περιηγητή.":
    "— adds the site's content as JSON, read-only, to the “Help” menu. Your choice is remembered in this browser.",

  // page-settings.tsx
  "Η σελίδα «{name}» θα διαγραφεί.": "The page “{name}” will be deleted.",
  "Η σελίδα «{name}» θα διαγραφεί μαζί με την ενότητά της.":
    "The page “{name}” will be deleted together with its section.",
  "Η σελίδα «{name}» θα διαγραφεί μαζί με τις {sections} ενότητές της.":
    "The page “{name}” will be deleted together with its {sections} sections.",
  "{what} Όσο ο επεξεργαστής μένει ανοιχτός, μπορείτε να την επαναφέρετε με «Αναίρεση».":
    "{what} While the editor stays open, you can bring it back with “Undo”.",
  "{undo} Μετά δεν επαναφέρεται: η σελίδα αυτή έχει σταθερή διάταξη και δεν δημιουργείται ξανά με το «Νέα σελίδα». Αν θέλετε μόνο να μην εμφανίζεται στον ιστότοπο, απενεργοποιήστε το «Ενεργή σελίδα» στις ρυθμίσεις της.":
    "{undo} After that it cannot be brought back: this page has a fixed layout and “New page” does not create it again. If you only want it not to appear on the site, turn off “Active page” in its settings.",
  "Η σελίδα «{name}» δημιουργήθηκε.": "The page “{name}” was created.",
  "Δημιουργήθηκε διπλότυπο της σελίδας «{name}»: «{other}».": "The page “{name}” was duplicated as “{other}”.",
  "Η σελίδα «{name}» μετονομάστηκε σε «{other}».": "The page “{name}” was renamed to “{other}”.",
  "Η σελίδα «{name}» διαγράφηκε.": "The page “{name}” was deleted.",
  "Ο τίτλος και η περιγραφή που μένουν κενά συμπληρώνονται αυτόματα από τα προεπιλεγμένα κείμενα. Η εικόνα κοινοποίησης ισχύει για όλες τις σελίδες του ιστότοπου.":
    "A title and description left empty are filled in automatically from the default texts. The share image applies to all pages of the site.",
  "Αν η εικόνα μείνει κενή, χρησιμοποιείται το λογότυπο και, όταν αυτό λείπει ή είναι αρχείο .svg, ο σύνδεσμος εμφανίζεται χωρίς εικόνα.":
    "If the image is left empty, the logo is used and, when that is missing or is an .svg file, the link is shown without an image.",
  "Ο τίτλος και η περιγραφή που μένουν κενά συμπληρώνονται αυτόματα από τα προεπιλεγμένα κείμενα. Η εικόνα κοινοποίησης είναι μία για όλο τον ιστότοπο: την ορίζετε στις ρυθμίσεις της αρχικής σελίδας.":
    "A title and description left empty are filled in automatically from the default texts. The share image is one for the whole site: you set it in the settings of the home page.",
  "Νέα σελίδα": "New page",
  "Διπλότυπο σελίδας": "Duplicate page",
  "Διπλότυπο σελίδας…": "Duplicate page…",
  "Η νέα σελίδα ξεκινά με τις ενότητες του τύπου της και μπαίνει στο τέλος του μενού.":
    "The new page starts with the sections of its type and goes at the end of the menu.",
  "Τύπος σελίδας": "Page type",
  "Κείμενο: ένας τίτλος και ελεύθερο κείμενο. Πολυμέσα: βίντεο από το YouTube και επεισόδια podcast.":
    "Text: a heading and free text. Media: YouTube videos and podcast episodes.",
  "— ο σύνδεσμος εμφανίζεται και στο κάτω μέρος κάθε σελίδας.": "— the link also appears at the bottom of every page.",
  "Το διπλότυπο παίρνει τις ενότητες της σελίδας «{name}» και μπαίνει στο μενού με τον δικό του τίτλο.":
    "The duplicate takes the sections of the page “{name}” and goes in the menu with its own title.",
  "Τίτλος σελίδας": "Page title",
  "Διεύθυνση σελίδας": "Page address",
  "Διεύθυνση σελίδας:": "Page address:",
  "Αλλαγή": "Change",
  "Η διεύθυνση δεν μπορεί να αλλάξει αργότερα.": "The address cannot be changed later.",
  "Δημιουργία": "Create",
  "Σελίδα «{name}», στη διεύθυνση {address}.": "Page “{name}”, at the address {address}.",
  "Η αρχική σελίδα είναι πάντα ενεργή.": "The home page is always active.",
  "Οι νομικές σελίδες είναι πάντα ενεργές.": "Legal pages are always active.",
  "Η αρχική σελίδα δεν μπορεί να διαγραφεί.": "The home page cannot be deleted.",
  "Οι νομικές σελίδες δεν διαγράφονται· ο ιστότοπος τις συνδέει στο υποσέλιδο.": "Legal pages cannot be deleted; the site links to them in the footer.",
  "Η αρχική σελίδα χρειάζεται τουλάχιστον μία ορατή ενότητα.": "The home page needs at least one visible section.",
  "Μια νομική σελίδα χρειάζεται τουλάχιστον μία ορατή ενότητα.": "A legal page needs at least one visible section.",
  "Το κείμενο του συνδέσμου προς την αρχική σελίδα. Στο μενού του κινητού εμφανίζεται πάντα πρώτος· στο μενού του υπολογιστή μόνο αν το ορίσετε στις «Ρυθμίσεις ιστότοπου».":
    "The text of the link to the home page. In the phone menu it is always first; in the desktop menu only if you set it in “Site settings”.",
  "Εμφάνιση στο μενού": "Show in menu",
  "— αν είναι ανενεργό, κανένας σύνδεσμος του ιστότοπου δεν οδηγεί σε αυτή τη σελίδα.":
    "— if it is off, no link on the site leads to this page.",
  "Καμία ομάδα (κύριο στοιχείο του μενού)": "No group (main menu item)",

  // tab-pages.tsx
  "Ρυθμίσεις σελίδας": "Page settings",
  "Μετονομασία σελίδας": "Rename page",
  "Η σελίδα «{name}» δεν είναι στο μενού, άρα δεν έχει δικό της τίτλο. Για να της δώσετε έναν, ενεργοποιήστε πρώτα το «Εμφάνιση στο μενού» στις ρυθμίσεις της.":
    "The page “{name}” is not in the menu, so it has no title of its own. To give it one, first turn on “Show in menu” in its settings.",
  "Ο τίτλος εμφανίζεται στο μενού του ιστότοπου και στη λίστα σελίδων. Η διεύθυνση της σελίδας δεν αλλάζει.":
    "The title appears in the site's menu and in the page list. The page's address does not change.",
  "Διαγραφή σελίδας": "Delete page",
  " (ανενεργή)": " (inactive)",
  "Ενέργειες σελίδας: {name}": "Page actions: {name}",
  "+ Νέα σελίδα": "+ New page",
  "Χωρίς θέση": "Unplaced",
  "Ενότητες που δεν ανήκουν σε καμία σελίδα και δεν εμφανίζονται στον ιστότοπο. Τοποθετήστε τες στη σελίδα που επεξεργάζεστε ή διαγράψτε τες.":
    "Sections that belong to no page and do not appear on the site. Place them on the page you are editing, or delete them.",
  "Τοποθέτηση: {name}": "Place: {name}",
  "Τοποθέτηση": "Place",
  "Διαγραφή: {name}": "Delete: {name}",
  "Η κοινή ενότητα «{name}» δεν υπάρχει πια στις «Κοινές ενότητες»· η ενότητα δεν εμφανίζεται στον ιστότοπο.":
    "The shared section “{name}” no longer exists in “Shared sections”; the section does not appear on the site.",
  "Κοινή ενότητα: οι αλλαγές της γίνονται στις «Κοινές ενότητες» και ισχύουν σε κάθε σελίδα που τη δείχνει.":
    "Shared section: its changes are made in “Shared sections” and apply on every page that shows it.",
  "Άνοιγμα στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες»": "Open in “Site settings” → “Shared sections”",
  "Άνοιγμα κοινής ενότητας": "Open shared section",
  "Τυχαία παραλλαγή": "Random look",

  // tab-pages.tsx (page menu)
  "Διαγραφή…": "Delete…",

  // outline.tsx
  "Ενέργειες ενότητας {position}: {name}": "Section actions {position}: {name}",
  "Προσθήκη ενότητας στη θέση {position}": "Add a section at position {position}",
  "Στην αρχή": "To start",
  "Στο τέλος": "To end",
  "Προσθήκη πάνω…": "Add above…",
  "Αποθήκευση ως κοινή ενότητα…": "Save as shared section…",
  "Κρυφή": "Hidden",
  "Η ενότητα δεν βρίσκεται πια στη σελίδα· η κοινή ενότητα δεν αποθηκεύτηκε.":
    "The section is no longer on the page; the shared section was not saved.",
  "Η σελίδα δεν έχει ακόμη ενότητες.": "The page has no sections yet.",
  "Όλες οι ενότητες της σελίδας είναι κρυφές.": "Every section of this page is hidden.",
  "+ Προσθήκη ενότητας": "+ Add section",
  "Σύρετε τη λαβή ⋮⋮ μιας ενότητας για να αλλάξετε τη σειρά της, ή πατήστε τη για μετακίνηση, διπλότυπο, απόκρυψη και διαγραφή. Το «+» ανάμεσα σε δύο ενότητες προσθέτει εκεί (με το ποντίκι εμφανίζεται όταν περάσετε από πάνω)· το «+ Προσθήκη ενότητας» προσθέτει στο τέλος. Με το πληκτρολόγιο, το Enter σε μια ενότητα την επιλέγει και ένα δεύτερο Enter σας μεταφέρει στις ρυθμίσεις της.":
    "Drag a section's ⋮⋮ handle to change its order, or press it to move, duplicate, hide or delete. The “+” between two sections adds one there (with a mouse it shows when you point at it); “+ Add section” adds one at the end. With the keyboard, Enter on a section selects it and a second Enter takes you to its settings.",
  "Η ενότητα {name} αποθηκεύτηκε ως κοινή ενότητα «{blockId}».": "The section {name} was saved as the shared section “{blockId}”.",
  "Αποθήκευση ως κοινή ενότητα": "Save as shared section",
  "Η ενότητα {name} γίνεται κοινή ενότητα: μπορείτε να την τοποθετήσετε και σε άλλες σελίδες από «Προσθήκη ενότητας…».":
    "The section {name} becomes a shared section: you can place it on other pages from “Add section…”.",
  "Όνομα κοινής ενότητας": "Shared section name",
  "Τρόπος αποθήκευσης": "How to save",
  "Συγχρονισμένο: οι αλλαγές της κοινής ενότητας ισχύουν σε κάθε σελίδα που τη δείχνει.":
    "Synced: changes to the shared section apply on every page that shows it.",
  "Ανεξάρτητο αντίγραφο: αυτή η ενότητα κρατά το δικό της περιεχόμενο.":
    "Independent copy: this section keeps its own content.",

  // variation-dialog.tsx
  "Χρώματα και γραμματοσειρές": "Colors and fonts",
  "Διατάξεις ενοτήτων": "Section layouts",
  "Σειρά ενοτήτων": "Section order",
  "Επιλέξτε τουλάχιστον ένα από τα παραπάνω.": "Choose at least one of the above.",
  "Η σειρά των ενοτήτων ξεκινά από την αρχή· η σειρά που έχετε τώρα αντικαθίσταται (η «Αναίρεση» τη φέρνει πίσω).":
    "The section order starts over; the order you have now is replaced (“Undo” brings it back).",
  "Δεν έχει εφαρμοστεί ακόμη καμία παραλλαγή.": "No look has been applied yet.",
  "Καμία αλλαγή: η «{name}» είναι ήδη εφαρμοσμένη.": "No change: “{name}” is already applied.",
  "Εφαρμοσμένη: «{name}».": "Applied: “{name}”.",
  "Αλλάζει μόνο την εμφάνιση: τα κείμενα, οι φωτογραφίες και τα στοιχεία του ιατρείου μένουν όπως είναι. Κάθε εφαρμογή αναιρείται με «Αναίρεση».":
    "Changes only the look: the texts, the photos and the office details stay as they are. Each application can be undone with “Undo”.",
  "Τι αλλάζει": "What changes",
  "Παραλλαγή εμφάνισης": "Look variant",
  "Ο ίδιος αριθμός δίνει πάντα την ίδια παραλλαγή· γράψτε έναν παλιό για να την ξαναβρείτε.":
    "The same number always gives the same look. Type an old one to find it again.",
  "Άλλη παραλλαγή": "Another variation",
  "Κλείσιμο": "Close",

  // help-dialogs.tsx
  "Οι εντολές ενότητας ισχύουν για την επιλεγμένη ενότητα, όταν βρίσκεστε στη λίστα των ενοτήτων της σελίδας ή στην προεπισκόπηση, όχι μέσα σε ένα πεδίο.":
    "Section commands work on the selected section when you are in the page's list of sections or in the preview, not inside a field.",
  // UXF-30: the help (menu item «Βοήθεια: από το παράδειγμα στη δημοσίευση») with its task list
  "Βοήθεια: από το παράδειγμα στη δημοσίευση": "Help: from example to publish",
  "Βοήθεια: από το παράδειγμα στη δημοσίευση…": "Help: from example to publish…",
  "Τέσσερα βήματα από το παράδειγμα ως τον ιστότοπο του πελάτη.": "Four steps from the example to the client's site.",
  "Συμπληρώστε τα στοιχεία: όνομα, επικοινωνία, ωράριο και φωτογραφίες.": "Fill in the details: name, contact, opening hours and photos.",
  "Ανοίξτε το «Τι λείπει πριν τη δημοσίευση» και διορθώστε ό,τι τη σταματά.": "Open “What is missing before publishing” and fix whatever stops it.",
  "Πατήστε «Δημοσίευση» και περιμένετε να ανέβει ο ιστότοπος.": "Press “Publish” and wait for the site to go online.",
  "Παραδώστε τον ιστότοπο στον πελάτη με τον οδηγό παράδοσης.": "Hand the site over to the client with the handover guide.",
  "Πώς δουλεύει ο επεξεργαστής": "How the editor works",
  "Εντολή": "Command",
  "Πλήκτρα": "Keys",
  "Μπορείτε επίσης να αγγίξετε μια ενότητα στην προεπισκόπηση· ανοίγουν αμέσως οι ρυθμίσεις της.":
    "You can also select a section in the preview; its settings open at once.",
  "Μπορείτε επίσης να πατήσετε μια ενότητα της προεπισκόπησης.": "You can also select a section in the preview.",
  "Με «Αναίρεση» επιστρέφετε ένα βήμα πίσω, και με «Ιστορικό εκδόσεων…» σε μια παλιότερη αποθηκευμένη μορφή.":
    "With “Undo” you go back one step, and with “Version history…” to an older saved version.",
  "Το περιεχόμενο του ιστότοπου όπως αποθηκεύεται, μόνο για ανάγνωση.":
    "The site's content as it is stored, read-only.",

  // field-kit.tsx
  "Επιλογή εικόνας: {name}": "Choose image: {name}",
  "Αλλαγή εικόνας: {name}": "Change image: {name}",
  "Επιλογή φωτογραφίας: {name}": "Choose photo: {name}",
  "Αλλαγή φωτογραφίας: {name}": "Change photo: {name}",
  "Πλαίσιο φωτογραφίας": "Photo frame",
  "Πλαίσιο εικονιδίου": "Icon frame",
  "Με πλαίσιο": "Framed",
  "Ελεύθερη (χωρίς πλαίσιο)": "Free (no frame)",
  "Ελεύθερο (χωρίς πλαίσιο)": "Free (no frame)",
  "Χωρίς φόντο": "No background",
  "Χωρίς φόντο: ο ίδιος κύκλος, χωρίς το χρώμα του.": "No background: the same circle, without its color.",
  "Με πλαίσιο, Ελεύθερη ή Χωρίς φόντο: πώς φαίνεται η φωτογραφία στη θέση της.":
    "Framed, Free or No background: how the photo shows in its place.",
  "Με πλαίσιο: το εικονίδιο μέσα σε χρωματιστό κύκλο. Ελεύθερο: μόνο το εικονίδιο, στο μέγεθος του κύκλου, χωρίς φόντο.":
    "Framed: the icon inside a colored circle. Free: only the icon, at the size of the circle, with no background.",
  "Με πλαίσιο: η φωτογραφία μπαίνει στο σχήμα της θέσης της, πάνω σε απαλό φόντο και με στρογγυλεμένες γωνίες, και κόβεται όσο χρειάζεται. Ελεύθερη: φαίνεται ολόκληρη, με το δικό της σχήμα, χωρίς φόντο, γωνίες και σκιά. Ταιριάζει σε φωτογραφία με διάφανο φόντο (.png ή .webp), π.χ. τον ιατρό «κομμένο» από το φόντο του. Χωρίς φόντο: το ίδιο πλαίσιο, χωρίς το απαλό φόντο του· ταιριάζει σε φωτογραφία με διάφανο φόντο.":
    "Framed: the photo takes the shape of its place, on a soft background with rounded corners, and is cropped as needed. Free: it shows whole, in its own shape, with no background, corners or shadow. It suits a photo with a transparent background (.png or .webp), e.g. the doctor cut out from the background. No background: the same frame, without its soft background; it suits a photo with a transparent background.",
  "Αυτή η φωτογραφία (.jpg) δεν έχει διάφανο φόντο: με «Ελεύθερη» φαίνεται ολόκληρη, μαζί με το δικό της φόντο.":
    "This photo (.jpg) has no transparent background: with “Free” it shows whole, together with its own background.",
  "Με «Ελεύθερη» και «Μεγάλο» μέγεθος η φωτογραφία πρέπει να έχει πλάτος τουλάχιστον 1024 px.":
    "With “Free” and the “Large” size the photo must be at least 1024 px wide.",
  "Με «Ελεύθερη» δεν ισχύουν το Σχήμα, η Προσαρμογή, το Περίγραμμα, οι Γωνίες και η Σκιά.":
    "With “Free” the Shape, Fit, Border, Corners and Shadow do not apply.",
  "Επιλογή φωτογραφίας": "Choose a photo",
  "Καμία εικόνα δεν ταιριάζει με την αναζήτηση.": "No image matches the search.",
  "Εμφανίζονται οι πρώτες {shown} από {total} εικόνες — γράψτε στην αναζήτηση για να βρείτε τις υπόλοιπες.":
    "Showing the first {shown} of {total} images — type in the search to find the rest.",
  "Γράψτε έναν αριθμό, π.χ. 4,7.": "Type a number, e.g. 4.7.",
  "Γράψτε έναν αριθμό.": "Type a number.",
  "Γλώσσα πεδίου": "Field language",
  "Λείπει το {language}": "{language} missing",
  "Μετακίνηση πάνω: {name}": "Move up: {name}",
  "Μετακίνηση κάτω: {name}": "Move down: {name}",
  "Αφαίρεση: {name}": "Remove: {name}",
  "Προσθήκη: {name}": "Add: {name}",
  "Αναίρεση: {name}": "Undo: {name}",
  "Καμία εγγραφή ακόμη.": "No entries yet.",
  "+ Προσθήκη": "+ Add",

  // field-kit-lists.tsx
  "Δεν υπάρχει σελίδα «{slug}», οπότε ο σύνδεσμος δεν θα λειτουργεί. Διαλέξτε μια σελίδα από τη λίστα.":
    "There is no page “{slug}”, so the link will not work. Choose a page from the list.",
  "— Καμία —": "— None —",
  "{value} (δεν υπάρχει)": "{value} (does not exist)",
  "Δημιουργήστε πρώτα μια φόρμα στις «Ρυθμίσεις ιστότοπου» → «Φόρμες».": "First create a form in “Site settings” → “Forms”.",
  "{name} (δεν υπάρχει τέτοια φόρμα)": "{name} (no such form)",
  "Μετάβαση στην πρώτη φωτογραφία χωρίς περιγραφή": "Go to the first photo without a description",
  "Πρώτη φωτογραφία": "First photo",
  "Προσθήκη εικόνων": "Add images",
  "Προσθήκη 1 εικόνας": "Add 1 image",
  "Προσθήκη {n} εικόνων": "Add {n} images",
  "Η λίστα έχει ήδη το μέγιστο πλήθος εγγραφών ({max})· αφαιρέστε μία για να προσθέσετε άλλη.":
    "The list already has the maximum number of entries ({max}). Remove one to add another.",
  "Επιλέξτε μία ή περισσότερες εικόνες· κάθε εικόνα γίνεται μια νέα γραμμή της λίστας.":
    "Choose one or more images; each image becomes a new row of the list.",
  "Η λίστα γέμισε και δεν χωράει άλλες εικόνες· αφαιρέστε πρώτα μία γραμμή για να προσθέσετε εικόνα.":
    "The list is full and holds no more images. Remove a row first to add an image.",
  "Επιλέξτε 1 εικόνα· κάθε εικόνα γίνεται μια νέα γραμμή της λίστας.":
    "Choose 1 image; each image becomes a new row of the list.",
  "Επιλέξτε έως {room} εικόνες· κάθε εικόνα γίνεται μια νέα γραμμή της λίστας.":
    "Choose up to {room} images; each image becomes a new row of the list.",
  "Η λίστα δεν χωράει άλλες εικόνες· για να διαλέξετε άλλη, αφαιρέστε πρώτα μία από τις επιλεγμένες.":
    "The list holds no more images. To choose another, first remove one of the chosen.",
  "Κλείσιμο: {name}": "Close: {name}",
  "Πολλές εικόνες…": "Several images…",
  "Πολλές εικόνες": "Several images",

  // style-editor.tsx
  "Μέγεθος (υπολογιστής)": "Size (desktop)",
  "Μέγεθος (tablet)": "Size (tablet)",
  "Μέγεθος (κινητό)": "Size (phone)",
  "Τα μεγέθη ισχύουν για κείμενα και επικεφαλίδες χωρίς δικό τους μέγεθος. Οι τίτλοι των ενοτήτων κρατούν το μέγεθος της διάταξής τους. Μέγεθος 0,5–10 rem, πάχος 100–900, ύψος γραμμής 0,8–3. Ένα κενό μέγεθος tablet ή κινητού ακολουθεί τη μεγαλύτερη οθόνη.":
    "The sizes apply to texts and headings that have no size of their own. Section titles keep the size of their layout. Size 0.5–10 rem, weight 100–900, line height 0.8–3. An empty tablet or phone size follows the larger screen.",
  "Το στυλ κειμένου «{key}» αφαιρέθηκε.": "Text style “{key}” removed.",
  "Όλοι οι συνδυασμοί χρωμάτων διαβάζονται καθαρά.": "All color combinations are easy to read.",
  "Πρόγραμμα περιήγησης": "Browser",
  "1 πρόβλημα αντίθεσης — η δημοσίευση συνεχίζει, αλλά διορθώστε το:": "1 contrast problem — publishing goes ahead, but fix it:",
  "{count} προβλήματα αντίθεσης — η δημοσίευση συνεχίζει, αλλά διορθώστε τα:": "{count} contrast problems — publishing goes ahead, but fix them:",
  "Χρώματα": "Colors",
  "Χρώμα προς προσθήκη": "Color to add",
  "+ Προσθήκη χρώματος": "+ Add color",
  "Φωτεινό": "Light",
  "Σκούρο": "Dark",
  "↻ αυτόματο σκοτεινό": "↻ automatic dark",
  "Αφαίρεση χρώματος {name}": "Remove color {name}",
  "Γραμματοσειρές": "Fonts",
  "Προτεινόμενες": "Suggested",
  "Νέα γραμματοσειρά": "New font",
  "+ Προσθήκη γραμματοσειράς": "+ Add font",
  "όλα (μεταβλητή)": "all (variable)",
  "Αναζήτηση γραμματοσειράς Google": "Search Google fonts",
  "Όνομα γραμματοσειράς": "Font name",
  "Δικό σας αρχείο": "Your own file",
  "Γραμματοσειρά συστήματος": "System font",
  "Άλλη εναλλακτική": "Other fallback",
  "π.χ. Georgia, serif": "e.g. Georgia, serif",
  "Άλλη…": "Other…",
  "Πάχη: {weights}": "Weights: {weights}",
  "Διόρθωση πάχους": "Fix weights",
  "Αφαίρεση γραμματοσειράς {name}": "Remove font {name}",
  "Τα δικά σας αρχεία φαίνονται μόνο στον δημοσιευμένο ιστότοπο, όχι στην προεπισκόπηση.":
    "Your own files show only on the published site, not in the preview.",
  "Ο ιστότοπος χρησιμοποιεί μόνο τις γραμματοσειρές «Τίτλοι» και «Κείμενο».":
    "The site uses only the “Headings” and “Text” fonts.",
  "Στυλ κειμένου": "Text styles",
  "Νέο στυλ": "New style",
  "+ Προσθήκη στυλ": "+ Add style",
  "— καμία γραμματοσειρά —": "— no font —",
  "— λείπει: {name} —": "— missing: {name} —",
  "— κανένα χρώμα —": "— no color —",
  "Πάχος": "Weight",
  "Ύψος γραμμής": "Line height",
  "Αφαίρεση στυλ {name}": "Remove style {name}",
  "Ο ιστότοπος χρησιμοποιεί μόνο τα στυλ «Κείμενο», «Τίτλος 1», «Τίτλος 2», «Τίτλος 3», «Υπέρτιτλος», «Μενού», «Κουμπιά» και «Κείμενο καρτών».":
    "The site uses only the styles “Text”, “Heading 1”, “Heading 2”, “Heading 3”, “Top line”, “Menus”, “Buttons” and “Card text”.",
  "Κείμενο καρτών": "Card text",
  // The «Κεφαλαία γράμματα» rows reuse «Τίτλοι», «Μενού» and «Κουμπιά» from the entries above and in field-specs.ts.
  "Μικρές ετικέτες": "Small labels",
  "Κεφαλαία γράμματα": "Letter case",
  "Πεζά: τα γράμματα όπως γράφτηκαν, χωρίς την αραιή απόσταση γραμμάτων. Μικρές ετικέτες: τα μικρά κείμενα πάνω από τους τίτλους, στο υποσέλιδο και στις κάρτες.":
    "Normal: the letters as typed, without the wide letter spacing. Small labels: the small texts above the titles, in the footer and on the cards.",
  "Κεφαλαία": "Capitals",
  "Πεζά": "Normal",
  "Άνετη ανάγνωση: μεγαλύτερα γράμματα στο κείμενο (τουλάχιστον 18 px), πιο αραιές γραμμές, έως περίπου 66 γράμματα ανά γραμμή και τίτλοι σε σταθερή αναλογία μεγέθους. Όπως είναι: τα σημερινά μεγέθη.":
    "Comfortable reading: bigger letters in the text (at least 18 px), more open lines, up to about 66 letters per line and headings in a steady size ratio. As it is: today's sizes.",
  "Όπως είναι": "As it is",
  "Άνετη ανάγνωση": "Comfortable reading",
  "Αποθήκευση στυλ": "Save style",
  "Δώστε ένα όνομα στην εμφάνιση. Μια εμφάνιση με το ίδιο όνομα αντικαθίσταται.":
    "Give the look a name. A look with the same name is replaced.",
  "Όνομα εμφάνισης": "Look name",
  "Έτοιμες εμφανίσεις": "Ready looks",
  "Οι έτοιμες εμφανίσεις αλλάζουν χρώματα και γραμματοσειρές μαζί και περνούν τον έλεγχο αντίθεσης. Μετά την εφαρμογή μπορείτε να την αναιρέσετε.":
    "The ready looks change colors and fonts together and pass the contrast check. After applying one you can undo it.",
  "Οι εμφανίσεις που αποθηκεύετε εσείς μένουν στη βιβλιοθήκη σας και φαίνονται σε όλους τους ιστοτόπους σας.":
    "The looks you save stay in your library and show on all your sites.",
  "Οι εμφανίσεις που αποθηκεύετε εσείς κρατιούνται μόνο σε αυτό το πρόγραμμα περιήγησης, σε αυτή τη συσκευή.":
    "The looks you save are kept only in this browser, on this device.",
  "Εφαρμογή της εμφάνισης {name}": "Apply the look {name}",
  "Αποθηκευμένες εμφανίσεις": "Saved looks",
  // Contrast problems said in words, with the fix the Owner may apply (UXF-06)
  "{mode}: το χρώμα «{name}» δεν διαβάζεται καλά πάνω στο «{behind}».": "{mode}: the color “{name}” is hard to read on “{behind}”.",
  "Αντίθεση {ratio}:1, χρειάζεται {minimum}:1": "Contrast {ratio}:1, needs {minimum}:1",
  "Διόρθωση: πιο σκούρο κείμενο": "Fix: darker text",
  "Διόρθωση: πιο ανοιχτό κείμενο": "Fix: lighter text",
  "Διόρθωση: πιο σκούρο περίγραμμα": "Fix: darker outline",
  "Διόρθωση: πιο ανοιχτό περίγραμμα": "Fix: lighter outline",
  "Διαλέξτε πιο σκούρο ή πιο ανοιχτό «{name}» στα «Χρώματα».": "Pick a darker or lighter “{name}” in “Colors”.",
  "Διαλέξτε πιο σκούρο ή πιο ανοιχτό «{name}» στα «Χρώματα», ή αλλάξτε το χρώμα ή την ένταση της ζώνης στην «Όψη ενοτήτων».":
    "Pick a darker or lighter “{name}” in “Colors”, or change the band's color or strength in “Look of the sections”.",
  "Διορθώθηκε το χρώμα «{name}» ({mode}).": "The color “{name}” ({mode}) was fixed.",
  // Saved looks of the library (component-library.ts)
  "Γράψτε ένα όνομα για την εμφάνιση (έως {max} χαρακτήρες, σε μία γραμμή).": "Write a name for the look (up to {max} characters, on one line).",
  "Αυτή η εμφάνιση δεν διαβάζεται, οπότε δεν αποθηκεύτηκε.": "This look cannot be read, so it was not saved.",
  "Η βιβλιοθήκη κρατά έως {max} εμφανίσεις. Αντικαταστήστε μία με το ίδιο όνομα.": "The library keeps up to {max} looks. Replace one by saving under the same name.",

  // forms-builder.tsx
  "Μια φόρμα δοκιμάζεται στον δημοσιευμένο ιστότοπο, αφού δημοσιευτεί.": "A form is tested on the published site, once it is published.",
  "Τηλέφωνο": "Phone",
  "Πολυγραμμικό κείμενο": "Multi-line text",
  "Αναπτυσσόμενη λίστα": "Dropdown list",
  "Πλαίσιο επιλογής": "Checkbox",
  "Ημερομηνία": "Date",
  "Φόρμα {number}": "Form {number}",
  // UXF2-B5-C (B5-06)
  "Κάθε φόρμα έχει έλεγχο κατά των spam· ρυθμίζεται μία φορά με «Ρύθμιση ελέγχου κατά των spam…».":
    "Every form has a spam check; you set it up once with “Set up the spam check…”.",
  "Κάθε υποβολή περιορίζεται σε 10 MB συνολικά (άθροισμα όλων των συνημμένων αρχείων), κάτι που ελέγχεται στο πρόγραμμα περιήγησης του επισκέπτη πριν σταλεί οτιδήποτε.":
    "Each submission is limited to 10 MB in total (the sum of all attached files), which is checked in the visitor's browser before anything is sent.",
  "Σύρετε τη λαβή ⋮⋮ ή πατήστε τη για περισσότερες ενέργειες.": "Drag the ⋮⋮ handle, or press it for more actions.",
  "+ Προσθήκη φόρμας": "+ Add form",
  "Καμία φόρμα ακόμη.": "No forms yet.",
  "Ρυθμίσεις φόρμας": "Form settings",
  "Αφαίρεση φόρμας: {name}": "Remove form: {name}",
  "πεδίο {name}": "field {name}",
  "Πεδία φόρμας": "Form fields",
  "Κανένα πεδίο ακόμη.": "No fields yet.",
  "Σύρετε για αλλαγή σειράς": "Drag to reorder",
  "Αφαίρεση πεδίου: {name}": "Remove field: {name}",
  "Τύπος πεδίου προς προσθήκη": "Field type to add",
  "+ Προσθήκη πεδίου": "+ Add field",
  "επιλογή {position}. {name}": "option {position}. {name}",
  "Επιλογές αναπτυσσόμενης λίστας": "Dropdown options",
  "Καμία επιλογή ακόμη.": "No options yet.",
  "Αφαίρεση επιλογής: {position}. {name}": "Remove option: {position}. {name}",
  "+ Προσθήκη επιλογής": "+ Add option",

  // media-library.tsx
  "Η περικοπή γίνεται μόνο σε JPG, PNG, WebP και GIF.": "Cropping works only on JPG, PNG, WebP and GIF.",
  "✓ Νέα εικόνα": "✓ New image",
  "Φόρτωση επεξεργασίας εικόνας…": "Loading the image editor…",
  "αυτή η μορφή εικόνας δεν γίνεται δεκτή — ανεβάστε JPG, PNG, WebP ή GIF.":
    "this image format is not accepted — upload JPG, PNG, WebP or GIF.",
  "μόνο αρχεία εικόνας γίνονται δεκτά.": "only image files are accepted.",
  "υπερβαίνει το όριο των 25 MB ανά αρχείο.": "it is over the 25 MB limit per file.",
  "αποτυχία ανάγνωσης του αρχείου.": "the file could not be read.",
  // video-upload.ts
  "το βίντεο είναι μεγαλύτερο από {mb} MB. Ανεβάστε ένα μικρότερο αρχείο.": "the video is larger than {mb} MB. Upload a smaller file.",
  "το βίντεο διαρκεί περισσότερο από {seconds} δευτερόλεπτα. Ανεβάστε ένα έως {seconds} δευτερόλεπτα.":
    "the video is longer than {seconds} seconds. Upload one of up to {seconds} seconds.",
  "ανεβάστε βίντεο WebM, MP4 ή MOV.": "upload a WebM, MP4 or MOV video.",
  "Η επεξεργασμένη εικόνα αποθηκεύτηκε ως νέο αρχείο: {name}. Εμφανίζεται πρώτη στη λίστα.":
    "The edited image was saved as a new file: {name}. It appears first in the list.",
  "Η εικόνα ανέβηκε: {name}. Εμφανίζεται πρώτη στη λίστα.":
    "The image was uploaded: {name}. It appears first in the list.",
  "Ανέβηκαν {count} εικόνες· εμφανίζονται πρώτες στη λίστα.":
    "{count} images were uploaded. They appear first in the list.",
  "Δεν ανέβηκε το αρχείο {list}· ανεβάστε ξανά μόνο αυτό.":
    "The file {list} was not uploaded. Upload only that one again.",
  "Δεν ανέβηκαν τα αρχεία {list}· ανεβάστε ξανά μόνο αυτά.":
    "The files {list} were not uploaded. Upload only those again.",
  "Οι φωτογραφίες του ιστότοπου. Ό,τι ανεβάζετε ή περικόπτετε αποθηκεύεται αμέσως στον φάκελο του ιστότοπου, ως νέο αρχείο. Δεκτές μορφές: JPG, PNG, WebP και GIF, έως 25 MB η καθεμία· το όνομα του αρχείου απλοποιείται αυτόματα (μικρά λατινικά γράμματα και παύλες).":
    "The photos of the site. Whatever you upload or crop is saved at once in the site's folder, as a new file. Accepted formats: JPG, PNG, WebP and GIF, up to 25 MB each. The file name is simplified automatically (small Latin letters and dashes).",
  "Μεταφόρτωση…": "Uploading…",
  "+ Ανέβασμα φωτογραφίας": "+ Upload photo",
  "Αρχεία του ιστότοπου": "Site files",
  "Δοκιμάστε άλλη λέξη.": "Try another word.",
  "Καμία φωτογραφία ακόμη": "No photos yet",
  "Καμία έκδοση ακόμη": "No versions yet",
  "Δεν υπάρχουν ακόμη αρχεία.": "There are no files yet.",
  "νέο": "new",
  "Περικοπή / περιστροφή: {name}": "Crop / rotate: {name}",
  "Περικοπή / περιστροφή": "Crop / rotate",

  // animations-behaviors.tsx
  "Καμία": "None",
  "Ανύψωση": "Lift",
  "Λάμψη": "Glow",
  "Το στοιχείο {position} («{type}») αφαιρέθηκε.": "Element {position} (“{type}”) removed.",
  "Στοιχεία": "Elements",
  "Κάθε στοιχείο έχει τη δική του θέση σε πλέγμα 12 στηλών ανά μέγεθος οθόνης (προαιρετική — αν δεν ορίσετε θέση, το στοιχείο ρέει κανονικά στη σελίδα), καθώς και δικό του εφέ κατά το πέρασμα του δείκτη, εφέ εμφάνισης και εφέ κύλισης — ένα σταθερό σύνολο έτοιμων επιλογών, όχι ελεύθερη σύνθεση κίνησης. Η σειρά με την οποία εμφανίζονται τα στοιχεία στον κώδικα της σελίδας δεν αλλάζει ποτέ ανά μέγεθος οθόνης — μόνο η οπτική τους θέση.":
    "Each element has its own position in a 12-column grid for each screen size (optional — if you set no position, the element flows normally on the page), and its own hover effect, entrance effect and scroll effect — a fixed set of ready-made choices, not free-form motion. The order in which the elements appear in the page's code never changes per screen size — only their visual position.",
  "Κανένα στοιχείο ακόμη.": "No elements yet.",
  "Τύπος στοιχείου {position}": "Element type {position}",
  "Αφαίρεση στοιχείου {position}: {type}": "Remove element {position}: {type}",
  "στοιχείο {position}": "element {position}",
  "— καμία ενέργεια —": "— no action —",
  "Δεν υπάρχει ακόμη καμία κρυφή κοινή ενότητα — σημειώστε μια κοινή ενότητα ως «κρυφή» στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες» για να τη χρησιμοποιήσετε εδώ ως αναδυόμενο παράθυρο.":
    "There is no hidden shared section yet — mark a shared section as “hidden” in “Site settings” → “Shared sections” to use it here as a popup window.",
  "+ Προσθήκη στοιχείου": "+ Add element",

  // practice-forms.tsx
  "Άλλες γλώσσες": "Other languages",
  "Γράψτε το όνομα της γλώσσας όπως θα φαίνεται, π.χ. «Γερμανικά».":
    "Write the language's name as it should show, e.g. “German”.",
  "Σπουδές": "Studies",
  "Επαγγελματική εμπειρία": "Professional experience",
  "Συνεργασίες με νοσοκομεία και κλινικές": "Hospitals & clinics",
  "Μέλος συλλόγων": "Society memberships",
  "Ακαδημαϊκές δημοσιεύσεις": "Academic publications",
  "Δεν έχει οριστεί": "Not set",
  "Τίτλοι / Πιστοποιήσεις": "Titles / Certifications",
  "Υπηρεσίες": "Services",
  "Βιογραφικό": "CV",
  "Τίτλος {number}": "Title {number}",
  "Κανένας τίτλος ακόμη.": "No titles yet.",
  "+ Προσθήκη τίτλου": "+ Add title",
  "Σελίδα της υπηρεσίας": "Service page",
  "Υπηρεσία {number}": "Service {number}",
  "Προχωρημένα (Google)": "Advanced (Google)",
  "Τίτλος και περιγραφή για τις μηχανές αναζήτησης.": "A title and description for search engines.",
  "χωρίς όνομα": "no name",
  "Η υπηρεσία «{name}» αφαιρείται μαζί με τη σελίδα της (κείμενο, ενότητες, ερωτήσεις, κείμενα για το Google). Αμέσως μετά μπορείτε να την επαναφέρετε με «Αναίρεση» κάτω από τη λίστα.":
    "The service “{name}” is removed together with its page (text, sections, questions, texts for Google). Right after, you can bring it back with “Undo” under the list.",
  "Αφαίρεση υπηρεσίας": "Remove service",
  "Καμία υπηρεσία ακόμη.": "No services yet.",
  "+ Προσθήκη υπηρεσίας": "+ Add service",
  "{group}: εγγραφή {number}": "{group}: entry {number}",

  // editor-shell.tsx
  "Οι τελευταίες αλλαγές σας δεν αποθηκεύτηκαν, οπότε δεν θα κρατηθούν στο ιστορικό. Αν συνεχίσετε, μένουν μόνο στην «Αναίρεση» αυτής της καρτέλας και χάνονται όταν κλείσει. Συνέχεια χωρίς αποθήκευση;":
    "Your latest changes were not saved, so they will not be kept in the history. If you continue, they stay only in this tab's “Undo” and are lost when it closes. Continue without saving?",
  "Βρέθηκαν αλλαγές αυτού του ιστότοπου που δεν είχαν αποθηκευτεί ({date}), κρατημένες σε αυτόν τον περιηγητή.":
    "Found unsaved changes of this site ({date}), kept in this browser.",
  "Κάτι δεν μπόρεσε να εμφανιστεί και ο επεξεργαστής σταμάτησε. Οι αλλαγές σας αποθηκεύονται· αν δεν αποθηκευτούν, μένουν κρατημένες σε αυτόν τον περιηγητή και τις προσφέρει ο ιστότοπος την επόμενη φορά που θα τον ανοίξετε.":
    "Something could not be shown and the editor stopped. Your changes are being saved; if they cannot be saved, they stay kept in this browser and the site offers them the next time you open it.",
  "Κάτι δεν μπόρεσε να εμφανιστεί και ο επεξεργαστής σταμάτησε.": "Something could not be shown and the editor stopped.",
  "Ο ιστότοπος αποθηκεύτηκε ξανά μετά από αυτές τις αλλαγές· η επαναφορά αντικαθιστά τις νεότερες.":
    "The site was saved again after these changes; restoring replaces the newer ones.",
  "Ο ιστότοπος άλλαξε σε άλλη καρτέλα": "The site changed in another tab",
  "Φόρτωση ξανά": "Reload",
  "Οι τελευταίες αλλαγές δεν αποθηκεύτηκαν": "The latest changes were not saved",
  "Συνέχεια": "Continue",
  "Επαναφορά έκδοσης": "Restore version",
  "Επαναφορά της έκδοσης της {date}; Η τρέχουσα μορφή κρατιέται στο ιστορικό· μπορείτε να επιστρέψετε σε αυτήν.":
    "Restore the version of {date}? The current state is kept in the history; you can go back to it.",
  "Η ενότητα «{label}» τοποθετήθηκε στη σελίδα «{page}».": "The section “{label}” was placed on the page “{page}”.",
  "Οι αλλαγές που δεν είχαν αποθηκευτεί επανήλθαν.": "The unsaved changes were restored.",
  "Άνοιξαν οι ρυθμίσεις της σελίδας «{name}».": "Opened the settings of the page “{name}”.",
  "Επαναφορά αλλαγών": "Restore changes",
  "Απόρριψη": "Discard",
  "Απόρριψη αλλαγών": "Discard changes",
  "Να απορριφθούν οι αλλαγές που βρέθηκαν; Δεν μπορούν να επανέλθουν.": "Discard the changes that were found? They cannot be brought back.",
  "Η δημοσίευση δεν επιτρέπεται: {reason}": "Publishing is not allowed: {reason}",
  "Άνοιγμα της κάρτας Στυλ": "Open the Style card",
  "Κείμενα": "Texts",
  " Βρίσκεται {where}.": " It is {where}.",
  "Μετάβαση": "Go to",
  "Αποθήκευση ως νέος ιστότοπος…": "Save as new site…",
  "Έλεγχος ξανά": "Check again",
  "Ποια αρχεία λείπουν": "Which files are missing",
  "Στη θέση τους ο ιστότοπος δείχνει εικόνα «Η εικόνα λείπει», όχι σπασμένη εικόνα.":
    "In their place the site shows an image saying “The image is missing”, not a broken image.",
  // The freeform canvas (plan 42): arranging a «Ελεύθερη σύνθεση» with the mouse, a finger or the arrow keys.
  "Οδηγοί": "Guides",
  "Τα στοιχεία κουμπώνουν στα κελιά του πλέγματος.": "Elements snap to the grid's cells.",
  "Τα στοιχεία κουμπώνουν στο πλέγμα και στις άκρες και στα κέντρα των άλλων στοιχείων.":
    "Elements snap to the grid and to the edges and centers of the other elements.",
  "Το περίγραμμα ακολουθεί τον δείκτη· η θέση αποθηκεύεται στο πλησιέστερο κελί.":
    "The outline follows the pointer; the position is saved to the nearest cell.",
  "Στοιχείο": "Element",
  "— επιλέξτε στοιχείο —": "— choose an element —",
  "Κούμπωμα": "Snapping",
  "Επικάλυψη": "Overlap",
  "Το στοιχείο εμφανίζεται πάνω από τα άλλα όπου επικαλύπτονται.": "The element shows above the others where they overlap.",
  "Μπροστά": "Front",
  "Το στοιχείο εμφανίζεται κάτω από τα άλλα όπου επικαλύπτονται.": "The element shows below the others where they overlap.",
  "Πίσω": "Back",
  "Στήλη {x}, σειρά {y}, πλάτος {w}, ύψος {h}": "Column {x}, row {y}, width {w}, height {h}",
  "Στην προεπισκόπηση: πατήστε ένα στοιχείο, σύρετέ το για να το μετακινήσετε ή σύρετε τα τετραγωνάκια του πλαισίου για να αλλάξετε το μέγεθός του.":
    "In the preview: select an element, drag it to move it, or drag the small squares of its frame to change its size.",

  // rich-text-field.tsx (plan 42)
  "Μορφοποίηση": "Formatting",
  "Έντονα": "Bold",
  "Πλάγια": "Italic",
  "Λίστα": "List",
  "Αρίθμηση": "Numbered",
  "Υπότιτλος": "Subheading",
  "Αυτή η διεύθυνση δεν γίνεται σύνδεσμος. Γράψτε π.χ. www.example.gr, /contact, ένα email ή ένα τηλέφωνο.":
    "This address cannot become a link. Type e.g. www.example.gr, /contact, an email or a phone number.",
  "Μια σελίδα του ιστότοπου (/contact), μια διεύθυνση (www.example.gr), ένα email ή ένα τηλέφωνο. Κενό: ο σύνδεσμος αφαιρείται.":
    "A page of the site (/contact), an address (www.example.gr), an email or a phone number. Empty: the link is removed.",

  // parts-editor.tsx, parts-fields.tsx (plan 42 phase 2: the «Σύνθεση» tree editor)
  "Η τιμή δεν είναι σωστή: ελέγξτε τη διεύθυνση και δοκιμάστε ξανά.": "The value is not valid: check the address and try again.",
  "Η σύνθεση έχει ήδη τα περισσότερα στοιχεία που επιτρέπονται.": "The composition already has the most parts allowed.",
  "Δεν χωρά άλλο επίπεδο: τα κουτιά μέσα σε κουτιά φτάνουν το όριο.": "No room for another level: the boxes inside boxes reach the limit.",
  "Η σύνθεση έχει ήδη τις περισσότερες λίστες που επιτρέπονται.": "The composition already has the most lists allowed.",
  "Μια λίστα έχει ένα μόνο στοιχείο, που εμφανίζεται για κάθε εγγραφή της.": "A list holds one part only, shown for each of its entries.",
  "Εδώ δεν μπαίνει στοιχείο: διαλέξτε ένα κουτί.": "A part cannot go here: choose a box.",
  "Ένα κουτί δεν μπαίνει μέσα στον εαυτό του.": "A box cannot go inside itself.",
  "Γράψτε την περιγραφή της εικόνας και στις δύο γλώσσες, ή ενεργοποιήστε το «Διακοσμητική».": "Write the image's description in both languages, or turn on “Decorative”.",
  "Γράψτε το κείμενο του κουμπιού και στις δύο γλώσσες.": "Write the button's text in both languages.",
  "Γράψτε την περιγραφή της εικόνας ή ενεργοποιήστε το «Διακοσμητική».": "Write the image's description, or turn on “Decorative”.",
  "Γράψτε το κείμενο του κουμπιού.": "Write the button's text.",
  "Η δημοσίευση δεν επιτρέπεται μέχρι να διορθωθούν τα χρώματα του στοιχείου με το σημάδι «Σφάλμα».":
    "Publishing waits until the colors of the part marked “Error” are fixed.",
  "Ο σύνδεσμος δεν είναι σωστός.": "The link is not valid.",
  "Ο σύνδεσμος του κουτιού φαίνεται μόνο πάνω σε ένα κείμενο. Προσθέστε ένα κείμενο μέσα στο κουτί, αλλιώς ο σύνδεσμος δεν εμφανίζεται.":
    "A box's link shows only on a text. Add a text inside the box, or the link is not shown.",
  "Η διεύθυνση του βίντεο δεν είναι σωστή: YouTube, Vimeo ή αρχείο από τα «Πολυμέσα».": "The video address is not valid: YouTube, Vimeo or a file from “Media”.",
  "Διαλέξτε μια εικόνα από τα «Πολυμέσα».": "Choose an image from “Media”.",
  "Διαλέξτε μια φόρμα του ιστότοπου.": "Choose one of the site's forms.",
  "Η διεύθυνση του χάρτη δεν είναι διεύθυνση ενσωμάτωσης των Χαρτών Google.": "The map address is not a Google Maps embed address.",
  "δεν διαβάζεται καλά ({mode}: {ratio}:1, χρειάζεται {needed}:1).": "is hard to read ({mode}: {ratio}:1, needs {needed}:1).",
  "Η σύνθεση δεν έχει ακόμη στοιχεία.": "The composition has no parts yet.",
  "Η σύνθεση πήρε τα αρχικά της στοιχεία.": "The composition got its starting parts.",
  "Νέα σύνθεση": "New composition",
  "Η σύνθεση δεν εμφανίζεται στον ιστότοπο μέχρι να διορθωθεί το στοιχείο με το σημάδι «Σφάλμα».": "The composition does not show on the site until the part marked “Error” is fixed.",
  "Μετακινήθηκε: {name}.": "Moved: {name}.",
  "Δομή": "Structure",
  "Σφάλμα": "Error",
  "Προσοχή": "Attention",
  "Έγινε διπλότυπο: {name}.": "Duplicated: {name}.",
  "Ενέργειες: {name}": "Actions: {name}",
  "Στο κουτί": "Into box",
  "Έξω": "Out",
  "Διπλότυπο": "Duplicate",
  "Διαγράφηκε: {name}.": "Deleted: {name}.",
  "Προστέθηκε: {name}.": "Added: {name}.",
  "Τα «Πολυμέσα» δεν έχουν ακόμη εικόνα: ανεβάστε μία με το «Ανέβασμα φωτογραφίας…» της επιλογής φωτογραφίας ή από τα «Πολυμέσα».": "“Media” has no image yet: upload one with “Upload photo…” in the photo picker or in “Media”.",
  "Ο ιστότοπος δεν έχει ακόμη φόρμα: φτιάξτε μία από τις «Ρυθμίσεις ιστότοπου» → «Φόρμες».": "The site has no form yet: make one in “Site settings” → “Forms”.",
  "Ο ιστότοπος δεν έχει ακόμη αποθηκευμένο στοιχείο.": "The site has no saved element yet.",
  "Το κείμενο σε αυτό το φόντο {reason}": "Text on this background {reason}",
  "σε φόντο «Έμφαση» το κείμενο παίρνει μόνο του το χρώμα του.": "on an “Accent” background the text takes its own color.",
  "Σε αυτό το φόντο {reason}": "On this background it {reason}",
  "Διάταξη, κενά, μέγεθος και απόκρυψη γράφονται για τη συσκευή της προεπισκόπησης: {device}. Τα υπόλοιπα ισχύουν παντού.": "Layout, spacing, size and hiding are saved for the preview's device: {device}. The rest apply everywhere.",
  "Δική τιμή": "Own value",
  "Επαναφορά: {name} ({device})": "Reset: {name} ({device})",
  "Ραντεβού": "Booking",
  "Αναδυόμενο: {name}": "Pop-up: {name}",
  "Η διεύθυνση δεν γράφτηκε ακόμη: ξεκινά με https://, mailto:, tel:, / ή #.": "The address is not saved yet: it starts with https://, mailto:, tel:, / or #.",
  "Πινέζα": "Pin",
  "Ημερολόγιο": "Calendar",
  "Ρολόι": "Clock",
  "Αστέρι": "Star",
  "Τικ": "Tick",
  "Καρδιά": "Heart",
  "Στηθοσκόπιο": "Stethoscope",
  "Άτομο": "Person",
  "Άτομα": "People",
  "Ασπίδα": "Shield",
  "Βραβείο": "Award",
  "Πτυχίο": "Degree",
  "Βέλος": "Arrow",
  "Υδρόγειος": "Globe",
  "Σπίτι": "Home",
  "Παλμός": "Pulse",
  "Διάρκεια": "Duration",
  "Κείμενο σελίδας": "Page text",
  "Κριτική": "Review",
  "Συντάκτης": "Author",
  "Έτος": "Year",
  "Περίοδος": "Period",
  "Ανοίγει": "Opens",
  "Κλείνει": "Closes",
  "Κλειστό": "Closed",
  "{day}: γράψτε ώρα στη μορφή ΩΩ:ΛΛ, π.χ. 09:00.": "{day}: write the time as HH:MM, for example 09:00.",
  "Πλατφόρμα": "Platform",
  "Τιμή από": "Value from",
  "Τιμή από: {name}": "Value from: {name}",
  "Δική του": "Its own",
  "Στοιχείο λίστας: {name}": "List entry: {name}",
  "Ιστότοπος: {name}": "Site: {name}",
  "Θέση ({device})": "Place ({device})",
  // Plan 42 phase 4: the «Σύνθεση» builder in the preview.
  "Δομικά στοιχεία": "Building parts",
  "Πατήστε ένα στοιχείο και μετά ένα κουτί στη «Δομή» για να μπει μέσα του.": "Select a part, then a box in “Structure” to put it inside.",
  "«{name}»: πατήστε ένα κουτί στη «Δομή» για να μπει μέσα του, ή πατήστε ξανά το στοιχείο για να μπει μετά το επιλεγμένο.":
    "“{name}”: select a box in “Structure” to put it inside, or press the tile again to put it after the chosen part.",
  "Σύρετε ένα στοιχείο στην προεπισκόπηση, ή πατήστε το για να μπει μετά το επιλεγμένο.": "Drag a part into the preview, or press it to add it after the chosen one.",
  "Επικολλήθηκε: {name}.": "Pasted: {name}.",
  "Στο πρόχειρο: {name}.": "On the clipboard: {name}.",
  "Διαδρομή": "Path",
  "Δεν έχει αντιγραφεί ακόμη στοιχείο: επιλέξτε ένα και πατήστε Ctrl+C.": "No part has been copied yet: choose one and press Ctrl+C.",
  "Αυτό το στοιχείο θέλει πρώτα μια επιλογή: προσθέστε το από τα «Δομικά στοιχεία» της πλαϊνής στήλης.": "This part needs a choice first: add it from “Building parts” in the side column.",
  "Λάθος τιμή": "Wrong value",
  "Όριο στοιχείων": "Part limit",
  "Όριο επιπέδων": "Level limit",
  "Όριο λιστών": "List limit",
  "Λίστα γεμάτη": "List full",
  "Όχι κουτί": "Not a box",
  "Μέσα του": "Into itself",
  "Κενό πρόχειρο": "Empty clipboard",
  "Θέλει επιλογή": "Needs a choice",
  // parts-editor.tsx, tab-pages.tsx, component-dialogs.tsx, components-picker.tsx, component-block.tsx, panels/section-catalogue.tsx,
  // editor-shell.tsx (plan 42 phase 4: saved components and the library)
  "Αποθήκευση στοιχείου": "Save element",
  "Το στοιχείο έγινε ανεξάρτητο αντίγραφο.": "The element became an independent copy.",
  "Γίνεται ανεξάρτητο αντίγραφο, που δεν αλλάζει πια με το στοιχείο.": "It becomes an independent copy that no longer changes with the element.",
  "Αποσύνδεση": "Detach",
  "Το στοιχείο «{name}» δεν υπάρχει πια στον ιστότοπο.": "The element “{name}” is no longer in the site.",
  "Κείμενα θέσης": "Place texts",
  "Οι αλλαγές εδώ ισχύουν μόνο σε αυτή τη θέση· το στοιχείο μένει ίδιο αλλού.": "Changes here apply only to this place; the element stays the same elsewhere.",
  "Το στοιχείο «{name}» αποθηκεύτηκε· θα το βρείτε στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες» και στην «Προσθήκη ενότητας…».":
    "The element “{name}” was saved; you will find it in “Site settings” → “Shared sections” and in “Add section…”.",
  "Το κουτί δεν βρέθηκε πια. Επιλέξτε το ξανά και δοκιμάστε ξανά.": "The box was not found any more. Choose it again and try again.",
  "Ένα κουτί μέσα σε λίστα παίρνει τις τιμές του από τη λίστα, οπότε δεν γίνεται στοιχείο. Διαλέξτε τη λίστα ή ένα κουτί έξω από αυτήν.":
    "A box inside a list takes its values from the list, so it cannot become an element. Choose the list or a box outside it.",
  "Ο ιστότοπος έχει ήδη τα περισσότερα στοιχεία που επιτρέπονται ({max}). Διαγράψτε ένα που δεν χρειάζεται από τις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες».":
    "The site already has the most elements allowed ({max}). Delete one it does not need in “Site settings” → “Shared sections”.",
  "Λωρίδα": "Band",
  "Άλλο": "Other",
  "Γράψτε ένα όνομα για το στοιχείο.": "Write a name for the element.",
  "Το όνομα είναι μεγάλο: έως {max} χαρακτήρες.": "The name is long: up to {max} characters.",
  "Το όνομα έχει πολλές λέξεις: έως {words}, π.χ. «Κάρτα ιατρού».": "The name has too many words: up to {words}, e.g. “Doctor card”.",
  "Το κουτί γίνεται στοιχείο του ιστότοπου· εδώ μένει μια θέση του, που αλλάζει μαζί του.":
    "The box becomes an element of the site; a place of it stays here and changes with it.",
  "Δύο ή τρεις λέξεις, π.χ. «Κάρτα ιατρού».": "Two or three words, e.g. “Doctor card”.",
  "Ενότητες": "Sections",
  "Από τη βιβλιοθήκη, έκδοση {version}": "From the library, version {version}",
  "Του ιστότοπου": "This site's",
  "Το στοιχείο «{name}» αντιγράφηκε στον ιστότοπο και μπήκε στη σελίδα.": "The element “{name}” was copied into the site and placed on the page.",
  "Βιβλιοθήκη, έκδοση {version}": "Library, version {version}",
  "Κενή σύνθεση": "Empty composition",
  "Ξεκινά άδεια": "Starts empty",
  "Πρότυπο: {name}": "Template: {name}",
  "Βιβλιοθήκη": "Library",
  "Κανένα στοιχείο.": "No elements.",
  "Ο ιστότοπος δεν έχει ακόμη αποθηκευμένα στοιχεία. Φτιάξτε μια «Νέα σύνθεση», διαλέξτε ένα κουτί της και πατήστε «Αποθήκευση στοιχείου».":
    "This site has no saved elements yet. Make a “New composition”, choose one of its boxes and press “Save element”.",
  "Η βιβλιοθήκη σας δεν έχει ακόμη στοιχεία.": "Your library has no elements yet.",
  "Στοιχείο «{name}» · {category} · έκδοση {version}": "Element “{name}” · {category} · version {version}",
  "από τη βιβλιοθήκη": "from the library",
  "Στη βιβλιοθήκη": "To library",
  "Το στοιχείο γίνεται νέα έκδοση στη βιβλιοθήκη, για τους άλλους ιστότοπους. Γράψτε σε μία γραμμή τι είναι ή τι άλλαξε.":
    "The element becomes a new version in the library, for the other sites. Write in one line what it is or what changed.",
  "Σημείωση": "Note",
  "Έως {max} χαρακτήρες.": "Up to {max} characters.",
  "Η έκδοση {version} μπήκε στη βιβλιοθήκη.": "Version {version} went into the library.",
  "Ενημέρωση": "Update",
  "Η βιβλιοθήκη έχει νεότερη έκδοση ({version}).": "The library has a newer version ({version}).",
  "κείμενο": "text",
  "περιγραφή εικόνας": "image description",
  "σύνδεσμος": "link",
  "«{part}»: όλες οι αλλαγές (το μέρος δεν υπάρχει πια)": "“{part}”: all changes (the part is gone)",
  "Το στοιχείο «{name}» ενημερώθηκε στην έκδοση {version}.": "The element “{name}” was updated to version {version}.",
  "Το στοιχείο «{name}»: η έκδοση του ιστότοπου και η νέα της βιβλιοθήκης.": "The element “{name}”: the site's version and the library's new one.",
  "Τώρα (έκδοση {version})": "Now (version {version})",
  "Νέα (έκδοση {version})": "New (version {version})",
  "Έκδοση {version}: {note}": "Version {version}: {note}",
  "Νέα μέρη: {added} · Αφαιρούνται: {removed} · Αλλάζουν: {changed}.": "New parts: {added} · Removed: {removed} · Changed: {changed}.",
  "Το στοιχείο άλλαξε σε αυτόν τον ιστότοπο: η ενημέρωση αντικαθιστά αυτές τις αλλαγές.": "The element was changed in this site: the update replaces those changes.",
  "Οι αλλαγές κειμένων, εικόνων και συνδέσμων στις θέσεις του στοιχείου μένουν.": "The text, image and link changes in the element's places stay.",
  "Αυτές οι αλλαγές θέσεων αφορούν μέρη που η νέα έκδοση δεν έχει πια, οπότε θα αφαιρεθούν:": "These place changes concern parts the new version no longer has, so they will be removed:",
  "Οι αλλαγές σας δεν αποθηκεύτηκαν ακόμη, οπότε η ενέργεια δεν έγινε. Αποθηκεύστε (Ctrl+S) και δοκιμάστε ξανά.":
    "Your changes are not saved yet, so the action did not run. Save (Ctrl+S) and try again.",
  "Η αλλαγή αποθηκεύτηκε, αλλά ο επεξεργαστής δεν μπόρεσε να τη φορτώσει. Ανανεώστε τη σελίδα (F5) πριν συνεχίσετε.":
    "The change was saved, but the editor could not load it. Refresh the page (F5) before you go on.",
  // Plan 42 phase 4, the builder's last pieces: «Γρήγορα», tiles on a touch screen.
  "Γρήγορα": "Quick",
  "Έτοιμοι συνδυασμοί: ένα κλικ αλλάζει μαζί φόντο, περίγραμμα, γωνίες, σκιά και κενά του κουτιού.":
    "Ready combinations: one click changes the box's background, border, corners, shadow and spacing together.",
  "Το κουτί πήρε το στυλ «{name}».": "The box took the style “{name}”.",
  "ένα κείμενο μέσα έχει δικό του χρώμα, που σε αυτό το φόντο δεν επιτρέπεται.": "a text inside has its own color, which this background does not allow.",
  "Ένα κείμενο μέσα {reason}": "A text inside {reason}",
  "Πλαίσιο": "Frame",
  "Επιφάνεια με λεπτή γραμμή, στρογγυλές γωνίες, απαλή σκιά και άνετο εσωτερικό κενό.": "A surface with a thin line, round corners, a soft shadow and roomy inner spacing.",
  "Απαλό φόντο σε όλο το πλάτος, χωρίς γραμμή και σκιά, με μεγάλο εσωτερικό κενό.": "A soft background across the full width, with no line or shadow, and large inner spacing.",
  "Χωρίς φόντο, γραμμή, σκιά και εφέ: μόνο τα στοιχεία του κουτιού.": "No background, line, shadow or effect: only the box's parts.",
  "Χωρίς φόντο, με λεπτή γραμμή, λίγο στρογγυλές γωνίες και μεσαίο εσωτερικό κενό.": "No background, a thin line, slightly round corners and medium inner spacing.",
  "Το χρώμα έμφασης του θέματος, με στρογγυλές γωνίες και άνετο εσωτερικό κενό.": "The theme's accent color, with round corners and roomy inner spacing.",
  "«{name}»: πατήστε ένα κουτί στη «Δομή» ή στην προεπισκόπηση για να μπει μέσα του, ή πατήστε ξανά το στοιχείο για να μπει μετά το επιλεγμένο.":
    "“{name}”: select a box in “Structure” or in the preview to put it inside, or press the tile again to put it after the chosen part.",

  // plan 62 Phase 5 — kit
  "Ενέργειες": "Actions",
  "Ιστότοποι": "Sites",
  "Καμία εντολή δεν ταιριάζει.": "No command matches.",
  "1 αποτέλεσμα": "1 result",
  "{count} αποτελέσματα": "{count} results",
  "Εμφανίζονται {shown} από {total}· γράψτε περισσότερα.": "Showing {shown} of {total}; type more.",
  "Λεπτομέρειες": "Details",
  "ολοκληρώθηκε": "done",
  "σε εξέλιξη": "in progress",
  "σε αναμονή": "waiting",
  "απέτυχε": "failed",

  // plan 62 Phase 5 — panels
  "Ενότητες της «{page}»": "Sections of “{page}”",
  "Εδώ ανεβάζετε και οργανώνετε τις φωτογραφίες και τα αρχεία του ιστότοπου.": "Here you upload and organize the site's photos and files.",
  "Εδώ ορίζετε τις φόρμες του ιστότοπου και πού στέλνονται τα μηνύματά τους.": "Here you set up the site's forms and where their messages go.",
  "Οι κοινές ενότητες μοιράζονται σε πολλές σελίδες: μια αλλαγή τους ισχύει παντού.": "Shared sections appear on many pages: a change to one applies everywhere.",
  "Αναζήτηση ρυθμίσεων": "Search settings",
  "Αναζήτηση ρυθμίσεων…": "Search settings…",
  "Καμία ρύθμιση δεν ταιριάζει με την αναζήτηση.": "No setting matches the search.",
  "Ομάδες ρυθμίσεων": "Setting groups",
  "Στοιχείο {position}: {type}": "Element {position}: {type}",
  "Σύρετε τη λαβή ⋮⋮ μιας ενότητας για να αλλάξετε τη σειρά της, ή πατήστε τη για μετακίνηση, διπλότυπο, απόκρυψη και διαγραφή. Το «+» ανάμεσα σε δύο ενότητες προσθέτει εκεί (με το ποντίκι εμφανίζεται όταν περάσετε από πάνω)· το «+ Προσθήκη ενότητας» προσθέτει στο τέλος. Με το πληκτρολόγιο, το Enter σε μια ενότητα ανοίγει τις ρυθμίσεις της.":
    "Drag a section's ⋮⋮ handle to change its order, or press it to move, duplicate, hide or delete. The “+” between two sections adds one there (with a mouse it shows when you point at it); “+ Add section” adds one at the end. With the keyboard, Enter on a section opens its settings.",

  // plan 62 Phase 5 — shell
  "Τι θέλετε να αλλάξετε;": "What do you want to change?",
  // UXF-13 — the task bar says what it means
  "Ανακοίνωση: ενεργή · Ρύθμιση…": "Announcement: on · Set up…",
  "Ανακοίνωση: ανενεργή · Ρύθμιση…": "Announcement: off · Set up…",
  "Τι λείπει: {count}": "Missing: {count}",
  "{count} λείπει": "{count} missing",
  "{count} λείπουν": "{count} missing",
  "Η αναίρεση ισχύει μέχρι να κλείσει η καρτέλα.": "Undo lasts until this tab is closed.",
  "Γράψτε τι θέλετε: ανακοίνωση, ωράριο, δημοσίευση…": "Type what you want: announcement, hours, publish…",
  "Άνοιξαν οι «Ρυθμίσεις ιστότοπου», στην κάρτα «{group}».": "“Site settings” opened at the card “{group}”.",
  "Άνοιξαν οι «Ρυθμίσεις ιστότοπου», στην κοινή ενότητα «{id}».": "“Site settings” opened at the shared section “{id}”.",
  "+ Ενότητα εδώ": "+ Section here",
  "Ρυθμίσεις": "Settings",
  "Η προεπισκόπηση του ιστότοπου πιάνει όλο το πλάτος και ενημερώνεται με κάθε αλλαγή· όταν διαλέξετε μια ενότητα, οι ρυθμίσεις της ανοίγουν στα δεξιά.":
    "The site's preview takes the full width and updates with every change; when you choose a section, its settings open on the right.",
  "Στο κινητό η προεπισκόπηση πιάνει όλη την οθόνη· όταν διαλέξετε μια ενότητα, οι ρυθμίσεις της ανοίγουν από κάτω.":
    "On the phone the preview takes the whole screen; when you choose a section, its settings open below.",
  "Οι καρτέλες κάτω από την πάνω γραμμή είναι οι σελίδες του ιστότοπου· το κουμπί «Ενότητες» δείχνει τις ενότητες της σελίδας με τη σειρά τους.":
    "The tabs under the top bar are the site's pages; “Sections” shows the page's sections in order.",
  "Το «Οι ιστότοποί μου» (←) αποθηκεύει και σας γυρίζει στη λίστα των ιστότοπων.":
    "“My sites” (←) saves and takes you back to the list of sites.",
  "Η ενότητα που επεξεργάζεστε έχει το ίδιο μπλε χρώμα και το ίδιο όνομα στις «Ενότητες» και στην προεπισκόπηση.":
    "The section you are editing has the same blue color and the same name in “Sections” and in the preview.",
  "Με «Τι θέλετε να αλλάξετε;» ({shortcut}) βρίσκετε γρήγορα μια εντολή, μια σελίδα, μια ενότητα ή μια ρύθμιση και πηγαίνετε εκεί με ένα Enter.":
    "With “What do you want to change?” ({shortcut}) you quickly find a command, a page, a section or a setting and go there with one Enter.",
  "Οι εντολές μιας ενότητας (προσθήκη, αντιγραφή, μετακίνηση, απόκρυψη, διαγραφή) είναι στο μενού ⋮⋮ της γραμμής της στις «Ενότητες», στη γραμμή εργαλείων της στην προεπισκόπηση και στο «Τι θέλετε να αλλάξετε;» ({shortcut}).":
    "A section's commands (add, duplicate, move, hide, delete) are in the ⋮⋮ menu of its row in “Sections”, in its toolbar in the preview and in “What do you want to change?” ({shortcut}).",
  "Στην προεπισκόπηση, το «+ Ενότητα εδώ» πάνω ή κάτω από μια ενότητα προσθέτει νέα ενότητα σε εκείνη τη θέση.":
    "In the preview, “+ Section here” above or below a section adds a new section at that place.",
  "Οι «Ρυθμίσεις ιστότοπου» έχουν ό,τι ισχύει για όλο τον ιστότοπο: όνομα, επικοινωνία, ωράριο, ανακοίνωση, στυλ, φωτογραφίες, φόρμες.":
    "“Site settings” has what applies to the whole site: name, contact, hours, announcement, style, photos, forms.",
  "Οι αλλαγές αποθηκεύονται μόνες τους λίγα δευτερόλεπτα μετά την τελευταία σας αλλαγή· το «Περισσότερα → Αποθήκευση» αποθηκεύει αμέσως.":
    "Changes are saved by themselves a few seconds after your last change. “More → Save” saves at once.",

  // admin/editor-shell.tsx — the skip link (UXF-04)
  "Μετάβαση στο περιεχόμενο": "Skip to content",

  // admin/field-kit.tsx, media-library.tsx, tab-media.tsx — photos: upload from the picker, image field, usage, rename, delete (UXF-05)
  "Ανέβασμα φωτογραφίας…": "Upload photo…",
  "Δεν υπάρχουν ακόμη φωτογραφίες. Ανεβάστε την πρώτη.": "No photos yet. Upload the first one.",
  "Δεν υπάρχουν ακόμη φωτογραφίες.": "No photos yet.",
  "Αλλαγή φωτογραφίας…": "Change photo…",
  "Επιλογή φωτογραφίας…": "Choose photo…",
  "Αφαίρεση φωτογραφίας": "Remove photo",
  "Αφαίρεση φωτογραφίας: {name}": "Remove photo: {name}",
  "Σε χρήση": "In use",
  "Δεν χρησιμοποιείται": "Not used",
  "Μετονομασία: {name}": "Rename: {name}",
  "Μετονομασία φωτογραφίας": "Rename photo",
  "Νέο όνομα": "New name",
  "Μετονομασία": "Rename",
  "Το νέο όνομα απλοποιείται αυτόματα. Οι σελίδες που χρησιμοποιούν τη φωτογραφία ακολουθούν το νέο όνομα.":
    "The new name is simplified automatically. The pages that use the photo follow the new name.",
  "Η φωτογραφία μετονομάστηκε σε «{name}».": "The photo was renamed to “{name}”.",
  "Διαγραφή φωτογραφίας": "Delete photo",
  "Η φωτογραφία «{name}» διαγράφηκε.": "The photo “{name}” was deleted.",
  "Η φωτογραφία «{name}» επανήλθε.": "The photo “{name}” is back.",
  "Η φωτογραφία χρησιμοποιείται": "The photo is in use",
  "Εντάξει": "OK",
  "Σελίδα «{name}»": "Page “{name}”",
  "Χρησιμοποιείται σε: {places}. Αλλάξτε πρώτα αυτά τα σημεία.": "Used in: {places}. Change these first.",
  "Το όνομα πρέπει να έχει γράμματα ή αριθμούς.": "The name must have letters or numbers.",
  "Το αρχείο έχει ήδη αυτό το όνομα.": "The file already has this name.",
  "Υπάρχει ήδη αρχείο με αυτό το όνομα.": "A file with this name already exists.",
  "Αυτό το όνομα δεν γίνεται δεκτό. Δοκιμάστε πιο απλό όνομα.": "This name is not accepted. Try a simpler name.",
  "Η φωτογραφία δεν βρέθηκε.": "The photo was not found.",
  "Λείπει η φωτογραφία που θα διαγραφεί.": "The photo to delete is missing.",
  "Λείπει η φωτογραφία που θα επανέλθει.": "The photo to restore is missing.",
  "Λείπει η φωτογραφία ή το νέο της όνομα.": "The photo or its new name is missing.",
  // UXF-14: the settings sheet's list of cards on a narrow screen.
  "Μετάβαση σε…": "Go to…",
  // UXF-16: a refused value no longer stops saving the rest.
  "Το πεδίο «{label}» δεν αποθηκεύτηκε ακόμη: {reason} Οι υπόλοιπες αλλαγές αποθηκεύτηκαν.":
    "The field “{label}” is not saved yet: {reason} Your other changes were saved.",
  "Το πεδίο «{label}» δεν αποθηκεύτηκε ακόμη: {reason} Οι αλλαγές της ίδιας λίστας περιμένουν μαζί του· οι υπόλοιπες αποθηκεύτηκαν.":
    "The field “{label}” is not saved yet: {reason} Changes in the same list wait with it; your other changes were saved.",
  "Και ένα ακόμη πεδίο περιμένει διόρθωση.": "One more field is waiting to be corrected.",
  "Και {count} ακόμη πεδία περιμένουν διόρθωση.": "{count} more fields are waiting to be corrected.",
  "Μετάβαση στο πεδίο": "Go to field",
  // UXF-17: versions, history and dates the Owner can read.
  "Προβολή έκδοσης": "Viewing version",
  "Προβολή έκδοσης της {date}. Η αυτόματη αποθήκευση είναι σε παύση.": "Viewing the version of {date}. Autosave is paused.",
  "Επανήλθε η έκδοση της {date}.": "Restored the version of {date}.",
  "Πίσω στην τρέχουσα": "Back to current",
  "Πώς κρατιούνται οι εκδόσεις": "How versions are kept",
  "Αλλαγή: {groups}, {fields}": "Changed: {groups}, {fields}",
  "Αλλαγή: {groups}": "Changed: {groups}",
  "Αλλαγή: {groups} και {count} ακόμη": "Changed: {groups} and {count} more",
  "1 πεδίο": "1 field",
  "{count} πεδία": "{count} fields",
  // UXF-15: preview edits on the first click, a phone sheet that can be resized, loading and failure states.
  "Σε αυτή την προβολή η επεξεργασία γίνεται από τις ρυθμίσεις της ενότητας.": "In this view, edit from the section's settings.",
  "Κανονικό μέγεθος": "Normal size",
  "Ύψος ρυθμίσεων": "Settings height",
  "{height}% της οθόνης": "{height}% of the screen",
  "Φόρτωση προεπισκόπησης…": "Loading preview…",
  "Η προεπισκόπηση δεν φόρτωσε. Ξαναδοκιμάστε.": "The preview did not load. Try again.",
  "Δοκιμή τώρα": "Try now",
  // UXF-31: the page strip's menu and phone select, and the editor's loading screen.
  "Περισσότερες σελίδες ({n})": "More pages ({n})",
  "Φόρτωση του ιστότοπου {name}…": "Loading the site {name}…",
  "Η φόρτωση αργεί περισσότερο από το συνηθισμένο.": "Loading is taking longer than usual.",
  "Νέα προσπάθεια σε {seconds} δευτ.": "Trying again in {seconds} s.",
  // UXF2-B4-C: the contact form's status says only what the editor knows.
  "Η φόρμα είναι ρυθμισμένη να στέλνει στο {email}.": "The form is set to send to {email}.",
  "Η φόρμα είναι ρυθμισμένη να στέλνει στο «Email επικοινωνίας» ({email}).": "The form is set to send to the “Contact email” ({email}).",
  "Ο επεξεργαστής δεν μπορεί να ελέγξει αν η διεύθυνση έχει επιβεβαιωθεί στην προώθηση email του τομέα· μετά τη δημοσίευση στείλτε ένα δοκιμαστικό μήνυμα από τη φόρμα.":
    "The editor cannot check that this address is confirmed in the domain's email forwarding; after publishing, send a test message through the form.",
  // UXF2 V3-8: a version row names what changed.
  "Αλλαγή: {place}": "Changed: {place}",
  "Αλλαγή: {place} και {count} ακόμη": "Changed: {place} and {count} more",
  // UXF2-B4-H: the «Ιατρείο» card's specialty group.
  "Ειδικότητα και πού φαίνεται": "Specialty and where it shows",
  // UXF2-V3-6: a notice that can be closed, and the calm unsaved words.
  "Κλείσιμο ειδοποίησης": "Dismiss notice",
  "Θα αποθηκευτεί σε λίγο…": "Saving shortly…",
  "Σε αναμονή": "Pending",
  // UXF2 V3-4: bar and menu words (the on chip's words, the preferences group, the language names).
  "Ανακοίνωση ενεργή": "Announcement on",
  "Προτιμήσεις": "Preferences",
  "Γλώσσα επεξεργαστή: Ελληνικά": "Editor language: Greek",
  "Γλώσσα επεξεργαστή: English": "Editor language: English",
  // UXF2-B4-F: the crop started from a photo field.
  "Περικοπή / περιστροφή…": "Crop / rotate…",
  "Αποθήκευση και χρήση": "Save and use",
  "Η νέα εικόνα μπήκε στο πεδίο· η αρχική μένει στα «Πολυμέσα».": "The new image is now in the field; the original stays in “Media”.",
  // UXF2-B4-B: a page moves in the menu from its ⋯ menu.
  "Μετακίνηση αριστερά στο μενού": "Move left in the menu",
  "Μετακίνηση δεξιά στο μενού": "Move right in the menu",
  "Μετακίνηση πάνω στην ομάδα": "Move up in the group",
  "Μετακίνηση κάτω στην ομάδα": "Move down in the group",
  "Η σελίδα δεν είναι στο μενού.": "The page is not in the menu.",
  "Η σελίδα «{name}» μετακινήθηκε αριστερά στο μενού.": "The page “{name}” moved left in the menu.",
  "Η σελίδα «{name}» μετακινήθηκε δεξιά στο μενού.": "The page “{name}” moved right in the menu.",
  "Η σελίδα «{name}» μετακινήθηκε πάνω στην ομάδα.": "The page “{name}” moved up in the group.",
  "Η σελίδα «{name}» μετακινήθηκε κάτω στην ομάδα.": "The page “{name}” moved down in the group.",
  // UXF2 V3-7 — «Δημοσίευση» goes through «Τι λείπει» first; the first-open line
  "Πρώτα: {count} στοιχείο λείπει.": "First: {count} item is missing.",
  "Πρώτα: {count} στοιχεία λείπουν.": "First: {count} items are missing.",
  "Ο ιστότοπος έχει ακόμη κείμενα και εικόνες του παραδείγματος. Ξεκινήστε από το «Τι λείπει πριν τη δημοσίευση».":
    "The site still has texts and images from the example. Start with “What is missing before publishing”.",
  // UXF2-B4-D: the spam check is set up from the Φόρμες tab.
  "Η φόρμα δεν στέλνει: λείπει ο έλεγχος κατά των spam. Ρυθμίστε τον και δημοσιεύστε ξανά.": "The form does not send: the spam check is missing. Set it up and publish again.",
  "Ρύθμιση ελέγχου κατά των spam…": "Set up the spam check…",
  // UXF2-B4-G: an image field's buttons name what it holds (media-noun.ts); the picker's tiles and the media card say the same words
  "Αλλαγή εικονιδίου…": "Change icon…",
  "Επιλογή εικονιδίου…": "Choose icon…",
  "Αφαίρεση εικονιδίου": "Remove icon",
  "Αφαίρεση εικονιδίου: {name}": "Remove icon: {name}",
  "Επιλογή εικονιδίου: {name}": "Choose icon: {name}",
  "Αλλαγή εικονιδίου: {name}": "Change icon: {name}",
  "Αλλαγή λογοτύπου…": "Change logo…",
  "Επιλογή λογοτύπου…": "Choose logo…",
  "Αφαίρεση λογοτύπου": "Remove logo",
  "Αφαίρεση λογοτύπου: {name}": "Remove logo: {name}",
  "Επιλογή λογοτύπου: {name}": "Choose logo: {name}",
  "Αλλαγή λογοτύπου: {name}": "Change logo: {name}",
  "Αλλαγή εικόνας…": "Change image…",
  "Επιλογή εικόνας…": "Choose image…",
  "Αφαίρεση εικόνας": "Remove image",
  "Αφαίρεση εικόνας: {name}": "Remove image: {name}",
  "Εικόνα: {name}": "Image: {name}",
  "Αναζήτηση με όνομα αρχείου…": "Search by file name…",
  "Να διαγραφεί η φωτογραφία «{name}»; Η «Αναίρεση» δεν τη φέρνει πίσω· αμέσως μετά μπορείτε να πατήσετε «Επαναφορά».":
    "Delete the photo “{name}”? “Undo” does not bring it back; right after, you can press “Restore”.",
  "Αυτό δεν είναι εικόνα από τα Πολυμέσα, γι' αυτό δεν θα φανεί στον ιστότοπο. Πατήστε «{button}» και διαλέξτε μία.":
    "This is not an image from Media, so it will not show on the site. Press “{button}” and pick one.",
  "Δεν υπάρχει τέτοιο αρχείο στα Πολυμέσα, γι' αυτό δεν θα φανεί. Πατήστε «{button}» και ανεβάστε ή διαλέξτε μία εικόνα.":
    "There is no such file in Media, so it will not show. Press “{button}” and upload or pick an image.",
  "Αλλαγή διεύθυνσης σελίδας": "Change the page address",
  "Τυχαία παραλλαγή ιστότοπου…": "Random site variation…",
  "Τυχαία παραλλαγή ιστότοπου": "Random site variation",
  "Τυχαία εμφάνιση ενότητας": "Random look for this section",
  "Τυχαίο στυλ": "Random style",
  "Ρύθμιση με ακρίβεια": "Fine-tuning",
  // UXF2-B4-I: the legal switch and the hours legend.
  "Εμφάνιση νομικών στοιχείων": "Show legal details",
  "— επωνυμία, ΑΦΜ, ΔΟΥ, ΓΕΜΗ και έδρα, στο κάτω μέρος κάθε σελίδας. Αφήστε το ανενεργό αν δεν χρειάζονται.":
    "— legal name, Tax ID, tax office, GEMI number and registered address, at the bottom of every page. Leave it off if they are not needed.",
  "Οι ώρες είναι υποχρεωτικές για κάθε ανοιχτή μέρα.": "Times are required on every open day.",
  // UXF2-B7-D: the second skip link and the F6 area keys
  "Μετάβαση στις ρυθμίσεις": "Go to the settings",
  "Επόμενη περιοχή": "Next area",
  "Προηγούμενη περιοχή": "Previous area",
  // V3-11: the load screens.
  "Αυτός ο ιστότοπος δεν ανοίγει σε αυτή την έκδοση της Restoria. Τα αρχεία του δεν χάθηκαν.":
    "This site does not open in this version of Restoria. Its files are not lost.",
  "Ο επεξεργαστής άργησε πολύ να απαντήσει. Δοκιμάστε ξανά· αν επαναληφθεί, κλείστε τον επεξεργαστή και ανοίξτε τον ξανά από το εικονίδιο «Restoria».":
    "The editor took too long to answer. Try again; if it happens again, close the editor and open it again from the “Restoria” icon.",

  // lib/hours-edit.ts — the usual schedules and the week summary (RS-UX-SCHEDULE)
  "Δευ": "Mon",
  "Τρι": "Tue",
  "Τετ": "Wed",
  "Πεμ": "Thu",
  "Παρ": "Fri",
  "Σαβ": "Sat",
  "Κυρ": "Sun",
  "{days}: κλειστά": "{days}: closed",
  "Κλειστά όλες τις ημέρες": "Closed every day",
  "Δευ–Παρ 09:00–14:00 · Τρι, Πεμ επίσης 17:00–21:00": "Mon–Fri 09:00–14:00 · Tue, Thu also 17:00–21:00",
  "Τα διαστήματα της ημέρας επικαλύπτονται· το καθένα πρέπει να αρχίζει μετά το τέλος του προηγούμενου.":
    "The day's time ranges overlap; each must start after the previous one ends.",
};
