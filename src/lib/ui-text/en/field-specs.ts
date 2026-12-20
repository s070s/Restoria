/**
 * English for the field specs and the editor's libraries: `src/lib/field-specs/**`, `src/lib/editor-labels.el.ts`
 * (every content field's label and hint) and the editor libs the lint lists (`scripts/ui-text-scan.mjs`,
 * `UI_TEXT_LIB_FILES`). Greek text → English text; see `ui-text/index.ts` and
 * `plans/39-later-tasks/UI-TEXT-SWEEP.md`. One block per source file.
 */
export const EN: Record<string, string> = {
  // cal-booking-page.ts, form-ids.ts, intro-video.ts, media-path-check.ts (RS-EDITOR-EN: libs whose messages the editor shows)
  "Το Cal.com είναι ρυθμισμένο, αλλά καμία σελίδα δεν έχει την ενότητα «Κράτηση ραντεβού». Το κουμπί κράτησης online της κεντρικής εικόνας δεν εμφανίζεται μέχρι να την προσθέσετε.":
    "Cal.com is set up, but no page has the “Book appointment” section. The online booking button of the main image does not show until you add it.",
  "άλλη φόρμα": "another form",
  "άλλο πεδίο αυτής της φόρμας": "another field of this form",
  "άλλη επιλογή αυτού του πεδίου": "another option of this field",
  "Το αναγνωριστικό δεν μπορεί να είναι κενό.": "The identifier cannot be empty.",
  "Θέλει λατινικά γράμματα, ψηφία, «-» ή «_», χωρίς κενά, π.χ. kratisi.": "It needs Latin letters, digits, “-” or “_”, with no spaces, e.g. kratisi.",
  "Το αναγνωριστικό το έχει ήδη {owner}.": "The identifier is already used by {owner}.",
  "Γράψτε τη διαδρομή του αρχείου. Χωρίς αυτήν η γραμμή δεν θα χρησιμοποιηθεί.": "Type the file's path. Without it the row will not be used.",
  "Η διαδρομή πρέπει να αρχίζει με / (π.χ. /images/video/intro-720.mp4) ή με content/media/. Αλλιώς η γραμμή δεν θα χρησιμοποιηθεί.":
    "The path must start with / (e.g. /images/video/intro-720.mp4) or with content/media/. Otherwise the row will not be used.",
  "Το όνομα του αρχείου δεν δείχνει τι βίντεο είναι: διαλέξτε τον «Τύπο αρχείου». Αλλιώς η γραμμή δεν θα χρησιμοποιηθεί.":
    "The file name does not show what kind of video it is: choose the “File type”. Otherwise the row will not be used.",
  "Γράψτε το πλάτος του αρχείου σε pixel. Χωρίς αυτό η γραμμή δεν θα χρησιμοποιηθεί.": "Type the file's width in pixels. Without it the row will not be used.",

  // builders.ts
  "Τίτλος": "Title",
  "Χωρίς φόντο": "No background",
  "Απαλό φόντο": "Soft background",
  "Απαλό χρώμα": "Soft color",
  "Ήπια διαβάθμιση": "Gentle gradient",
  "Χρωματική διαβάθμιση": "Color gradient",
  "Το χρώμα πίσω από την ενότητα. Απαλό φόντο: ξεχωρίζει ελαφρά από τις διπλανές. Χωρίς φόντο: όπως η σελίδα. Απαλό χρώμα και διαβαθμίσεις: από τα χρώματα του ιστότοπου, πάντα ευανάγνωστα, σε φωτεινό και σκούρο θέμα.":
    "The color behind the section. Soft background: stands out slightly from its neighbors. No background: like the page. Soft color and gradients: from the site's colors, always readable, in the light and the dark theme.",
  "Κανονικό": "Normal",
  "Όπως παραπάνω": "As above",
  "Μέγεθος": "Size",
  "Στο κινητό": "On phones",
  "Σε υπολογιστή και tablet": "On computer and tablet",
  "Πόσο μεγάλα δείχνουν οι κάρτες, τα εικονίδια, οι φωτογραφίες, τα κείμενα και τα κενά της ενότητας. Μικρό: πιο πυκνά. Μεγάλο: πιο αραιά. Ο τίτλος δεν αλλάζει.":
    "How big the section's cards, icons, photos, texts and gaps look. Small: closer together. Large: more spaced out. The title does not change.",
  "Όπως παραπάνω: το ίδιο μέγεθος με το «Μέγεθος». Με «Μικρό» οι κάρτες και οι φωτογραφίες μπαίνουν πιο πυκνά, όπου η ενότητα τις έχει (π.χ. οι κάρτες υπηρεσιών δύο σε κάθε σειρά). Δείτε το στην προεπισκόπηση «Κινητό».":
    "As above: the same size as “Size”. With “Small” the cards and photos sit closer together, where the section has them (for example the service cards two to a row). Check it in the “Mobile” preview.",

  // page.ts
  "Μενού κεφαλίδας": "Header menu",
  "Νομικοί σύνδεσμοι": "Legal links",
  "Ρυθμίσεις σελίδας": "Page settings",
  "Google και κοινοποίηση": "Google and sharing",

  // text.ts
  "Στενή στήλη": "Narrow column",
  "Φαρδιά στήλη": "Wide column",
  "Δήλωση": "Statement",
  "Τίτλος αριστερά": "Title on the left",
  "Απλό": "Plain",
  "Κάρτα": "Card",
  "Κάρτες": "Cards",
  "Με χάρτη": "With map",
  "Πλάτος κειμένου": "Text width",
  "Στενή στήλη: το κείμενο σε άνετο πλάτος ανάγνωσης, κατάλληλο για μεγάλα κείμενα. Φαρδιά στήλη: το κείμενο απλώνεται σε μεγαλύτερο πλάτος στις μεγάλες οθόνες· στο κινητό οι δύο επιλογές δείχνουν ίδιες. Δήλωση: μία σύντομη παράγραφος με μεγάλα γράμματα, στο κέντρο, για μια φράση για το πώς δουλεύει το ιατρείο· ένα μεγαλύτερο κείμενο εμφανίζεται όπως στη στενή στήλη. Τίτλος αριστερά: ο τίτλος σε αριστερή στήλη, το κείμενο και ένα κουμπί δεξιά· στο κινητό ο τίτλος μπαίνει πρώτος.":
    "Narrow column: the text has a comfortable reading width, good for long texts. Wide column: the text spreads wider on large screens. On a phone the two look the same. Statement: one short paragraph in large letters, centered, for a line about how the office works; a longer text shows as in the narrow column. Title on the left: the title in a left column, the text and one button on the right; on a phone the title comes first.",
  "Τίτλος πάνω από το κείμενο. Αν μείνει κενός, δεν εμφανίζεται.":
    "A title above the text. If it is left empty, it is not shown.",
  "Το κείμενο της ενότητας. Μια κενή γραμμή ανάμεσα σε δύο κομμάτια τα χωρίζει σε παραγράφους.":
    "The text of the section. An empty line between two pieces splits them into paragraphs.",
  "Διάταξη": "Layout",
  "Κάρτες: η διεύθυνση, το τηλέφωνο, το ωράριο και η στάθμευση σε κάρτες, δύο σε κάθε σειρά. Με χάρτη: οι κάρτες αριστερά και ο χάρτης Google δεξιά· στο κινητό ο χάρτης εμφανίζεται κάτω από τις κάρτες. Ο χάρτης φορτώνει μόνο αφού ο επισκέπτης πατήσει «Φόρτωση χάρτη», εκτός αν είναι ανενεργή η «Φόρτωση με κλικ». Ο χάρτης παίρνει τη διεύθυνση από «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο». Άνοιγμα με φωτογραφία: στην αρχή της σελίδας ένα πλαίσιο στο σκούρο χρώμα του ιστότοπου με τον τίτλο, το κείμενο και τα κουμπιά κλήσης και μηνυμάτων, δίπλα σε μια φωτογραφία· στο κινητό η φωτογραφία πρώτα. Οι κάρτες ακολουθούν από κάτω.":
    "Cards: the address, phone, opening hours and parking in cards, two to a row. With map: the cards on the left and the Google map on the right; on a phone the map is shown below the cards. The map loads only after the visitor presses “Load map”, unless “Load on click” is off. The map takes its address from “Site settings → Contact & hours”. Opening with a photo: at the start of the page a panel in the site's dark color with the title, the text and the call and message buttons, beside a photo; on a phone the photo comes first. The cards follow below.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος. Αν μείνει κενή, δεν εμφανίζεται.":
    "The short line, in capital letters, above the title. If the title is left empty, this becomes the title. If it is left empty, it is not shown.",
  "Ο μεγάλος τίτλος της σελίδας επικοινωνίας. Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος, σε μέγεθος τίτλου.":
    "The big title of the contact page. If it is left empty, the top line is shown in its place, in title size.",
  "Πρόλογος": "Introduction",
  "Η σύντομη πρόταση κάτω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.":
    "The short sentence below the title. If it is left empty, it is not shown.",
  "Τίτλος διεύθυνσης": "Address title",
  "Ο τίτλος πάνω από τη διεύθυνση. Η διεύθυνση και ο σύνδεσμος οδηγιών προέρχονται από τα στοιχεία επικοινωνίας του ιατρείου.":
    "The title above the address. The address and the directions link come from the office's contact details.",
  "Τίτλος τηλεφώνου": "Phone title",
  "Ο τίτλος πάνω από το τηλέφωνο. Το τηλέφωνο προέρχεται από τα στοιχεία επικοινωνίας του ιατρείου.":
    "The title above the phone number. The phone number comes from the office's contact details.",
  "Τίτλος ωραρίου": "Hours title",
  "Ο τίτλος πάνω από το ωράριο. Οι ώρες προέρχονται από το ωράριο λειτουργίας του ιατρείου.":
    "The title above the opening hours. The hours come from the office's opening hours.",
  "Τίτλος στάθμευσης": "Parking title",
  "Ο τίτλος πάνω από το κείμενο για τη στάθμευση.": "The title above the parking text.",
  "Όσο είναι ενεργό (η προεπιλογή), ο χάρτης φορτώνεται μόνο αφού ο επισκέπτης πατήσει «Φόρτωση χάρτη». Ανενεργό, ο χάρτης φορτώνεται μόνος του όταν ο επισκέπτης φτάσει σε αυτόν και η Google λαμβάνει τη διεύθυνση IP του· τότε πρέπει να το αναφέρουν η πολιτική απορρήτου και η πολιτική cookies του ιστότοπου.":
    "While it is on (the default), the map loads only after the visitor presses “Load map”. Off, the map loads by itself when the visitor reaches it and Google receives their IP address; then the site's privacy policy and cookie policy must mention it.",
  "Κείμενο στάθμευσης": "Parking text",
  "Οδηγίες για τη στάθμευση. Αν μείνει κενό (και στις δύο γλώσσες), ολόκληρη η κάρτα στάθμευσης δεν εμφανίζεται.":
    "Directions for parking. If it is left empty (in both languages), the whole parking card is not shown.",
  "Η διεύθυνση, το τηλέφωνο και το ωράριο είναι κοινά για όλο τον ιστότοπο.":
    "The address, phone and opening hours are shared by the whole site.",
  "Ο τίτλος πάνω από τη φόρμα, π.χ. «Στείλτε μας μήνυμα». Αν μείνει κενός, δεν εμφανίζεται.":
    "The title above the form, for example “Send us a message”. If it is left empty, it is not shown.",
  "Κείμενο συγκατάθεσης": "Consent text",
  "Εμφανίζεται δίπλα στο πλαίσιο συγκατάθεσης, πριν τον σύνδεσμο «Πολιτική Απορρήτου». Αν η φόρμα δεν έχει υποχρεωτικό πλαίσιο συγκατάθεσης, εμφανίζεται ως σημείωση πάνω από το κουμπί αποστολής.":
    "Shown next to the consent box, before the “Privacy Policy” link. If the form has no required consent box, it is shown as a note above the send button.",
  "Μήνυμα κλειστής φόρμας": "Form-off message",
  "Εμφανίζεται στη θέση της φόρμας όσο η αποστολή φορμών δεν έχει ενεργοποιηθεί, μαζί με το τηλέφωνο και το email του ιατρείου. Αν μείνει κενό, εμφανίζεται ένα γενικό μήνυμα.":
    "Shown in place of the form while sending forms is not switched on, with the office phone and email. If it is left empty, a general message is shown.",
  "Ποια φόρμα": "Which form",
  "Το αναγνωριστικό από τη λίστα «Φόρμες». Αν μείνει κενό, χρησιμοποιείται η φόρμα «contact». Αν δεν υπάρχει φόρμα με αυτό το αναγνωριστικό, η ενότητα δεν εμφανίζεται.":
    "The code from the “Forms” list. If it is left empty, the form “contact” is used. If no form has this code, the section is not shown.",
  "Εμφάνιση φόρμας": "Form style",
  "Απλό: ο τίτλος και η φόρμα εγγραφής πάνω στο φόντο της σελίδας. Κάρτα: ο τίτλος και η φόρμα μέσα σε ένα πλαίσιο με απαλό φόντο, ώστε η εγγραφή να ξεχωρίζει από τα γύρω κείμενα.":
    "Plain: the title and the sign-up form on the page background. Card: the title and the form inside a frame with a soft background, so the sign-up stands out from the text around it.",
  "Ο τίτλος πάνω από τη φόρμα εγγραφής. Αν μείνει κενός, δεν εμφανίζεται.":
    "The title above the sign-up form. If it is left empty, it is not shown.",
  "Παλιός τίτλος": "Old title",
  "Ο τίτλος όπως τον αποθήκευε μια παλαιότερη έκδοση. Ισχύει σε κάθε γλώσσα όσο το πεδίο «Τίτλος» εκείνης της γλώσσας είναι κενό· μόλις γράψετε εκεί, ισχύει το «Τίτλος». Γράψτε τον τίτλο στο πεδίο «Τίτλος».":
    "The title as an older version saved it. It applies in each language while that language's “Title” field is empty; as soon as you write there, the “Title” field applies. Write the title in the “Title” field.",
  "Η πρόταση κάτω από το πεδίο του email, πριν από τον σύνδεσμο «Πολιτική Απορρήτου», ο οποίος εμφανίζεται πάντα. Αν μείνει κενό, εμφανίζεται μια προεπιλεγμένη πρόταση.":
    "The sentence under the email field, before the “Privacy Policy” link, which always shows. If empty, a default sentence shows.",
  "Μήνυμα επιτυχίας": "Success message",
  "Το μήνυμα που βλέπει ο επισκέπτης μόλις ολοκληρωθεί η εγγραφή του. Αν μείνει κενό, εμφανίζεται ένα γενικό μήνυμα επιτυχίας.":
    "The message the visitor sees once their sign-up is done. If it is left empty, a general success message is shown.",
  "Ο τίτλος της σελίδας, π.χ. «Πολιτική Απορρήτου».": "The title of the page, for example “Privacy Policy”.",
  "Τελευταία ενημέρωση": "Last update",
  "Ολόκληρη η γραμμή κάτω από τον τίτλο, π.χ. «Τελευταία ενημέρωση: Ιούλιος 2026». Αν μείνει κενή, δεν εμφανίζεται.":
    "The whole line below the title, for example “Last updated: July 2026”. If it is left empty, it is not shown.",
  "παράγραφος": "paragraph",
  "Παράγραφοι": "Paragraphs",
  "Οι παράγραφοι του κειμένου, κάθε μία με τίτλο και κείμενο, με τη σειρά που εμφανίζονται.":
    "The paragraphs of the text, each with a title and a text, in the order they are shown.",
  "Τίτλος παραγράφου": "Paragraph title",
  "Ο τίτλος αυτής της παραγράφου, π.χ. «Ποια δεδομένα συλλέγουμε».":
    "The title of this paragraph, for example “What data we collect”.",
  "Κείμενο παραγράφου": "Paragraph text",
  "Το κείμενο αυτής της παραγράφου. Χωρίς μορφοποίηση εμφανίζεται ως μία συνεχής παράγραφος.":
    "The text of this paragraph. Without formatting it is shown as one continuous paragraph.",
  "Η ενότητα δεν έχει δικές της ρυθμίσεις: δείχνει το ημερολόγιο κρατήσεων Cal.com, που συνδέεται κατά την εγκατάσταση του ιστότοπου. Χωρίς αυτή τη σύνδεση η ενότητα δεν εμφανίζεται· το τηλέφωνο και το ωράριο για κρατήσεις βρίσκονται στις «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο».":
    "This section has no settings of its own. It shows the Cal.com booking calendar, which is connected when the site is set up. Without that connection the section is not shown. The phone and opening hours for bookings are in “Site settings → Contact & hours”.",

  // added.ts
  "Μία στήλη": "One column",
  "Ομάδες": "Groups",
  "Δύο στήλες": "Two columns",
  "Στη σειρά": "In a row",
  "Κάθετη χρονογραμμή": "Vertical timeline",
  "Σειρά λογοτύπων": "Logo row",
  "Λίστα ονομάτων": "Name list",
  "Μία στήλη: όλες οι ερωτήσεις η μία κάτω από την άλλη. Ομάδες: οι ερωτήσεις με την ίδια «Ομάδα» μπαίνουν κάτω από έναν κοινό τίτλο. Δύο στήλες: οι ερωτήσεις μοιράζονται σε δύο στήλες στις μεγάλες οθόνες. Όλες ανοιχτές: κάθε ερώτηση με έντονα γράμματα και η απάντησή της ολόκληρη από κάτω, χωρίς άνοιγμα και κλείσιμο. Χρωματιστές γραμμές: κάθε ερώτηση σε μια γραμμή με δικό της απαλό χρώμα, από τα χρώματα του ιστότοπου· με ένα πάτημα ανοίγει και δείχνει την απάντηση και, αν υπάρχει, μια μικρή φωτογραφία.":
    "One column: all the questions one below the other. Groups: questions with the same “Group” go under a shared title. Two columns: the questions are split into two columns on large screens. All open: each question in bold with its whole answer under it, with no opening and closing. Colored rows: each question on a row with its own soft color, taken from the site's colors; one press opens it and shows the answer and, if there is one, a small photo.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Ερωτήσεις» και «Συχνές ερωτήσεις». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.":
    "The short line, in capital letters, above the title. If both the top line and the title are left empty, “Questions” and “Frequently asked questions” are shown (“Ερωτήσεις” and “Συχνές ερωτήσεις” on the Greek page). If the title is left empty, this becomes the title.",
  "Ο μεγάλος τίτλος της ενότητας, π.χ. «Συχνές ερωτήσεις». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.":
    "The big title of the section, for example “Frequently asked questions”. If it is left empty, the top line is shown in its place.",
  "Ερωτήσεις": "Questions",
  "Οι ερωτήσεις με τη σειρά που εμφανίζονται. Ο επισκέπτης πατά μια ερώτηση για να δει την απάντηση. Μια ερώτηση χωρίς κείμενο ή χωρίς απάντηση δεν εμφανίζεται· χωρίς καμία ερώτηση, η ενότητα δεν εμφανίζεται.":
    "The questions in the order they are shown. The visitor presses a question to see the answer. A question without text or without an answer is not shown. With no questions at all, the section is not shown.",
  "Ερώτηση": "Question",
  "Η ερώτηση όπως θα τη διατύπωνε ένας ασθενής, π.χ. «Χρειάζεται παραπεμπτικό;».":
    "The question as a patient would ask it, for example “Do I need a referral?”.",
  "Απάντηση": "Answer",
  "Η απάντηση. Μια κενή γραμμή ανάμεσα σε δύο κομμάτια τα χωρίζει σε παραγράφους.":
    "The answer. An empty line between two pieces splits them into paragraphs.",
  "Ομάδα": "Group",
  "Οι ερωτήσεις με την ίδια ομάδα μπαίνουν κάτω από αυτόν τον τίτλο, π.χ. «Ραντεβού». Αν μείνει κενή, η ερώτηση μπαίνει πρώτη, χωρίς τίτλο. Οι ομάδες εμφανίζονται μόνο στη διάταξη «Ομάδες».":
    "Questions with the same group go under this title, for example “Appointments”. If it is left empty, the question goes first, without a title. Groups show only in the “Groups” layout.",
  "Στη σειρά: τα βήματα δίπλα δίπλα, ενωμένα με μια γραμμή (στο κινητό το ένα κάτω από το άλλο). Κάθετη χρονογραμμή: τα βήματα το ένα κάτω από το άλλο, πάνω σε μια γραμμή. Κάρτες: κάθε βήμα σε δικό του πλαίσιο. Μεγάλοι αριθμοί: κάθε βήμα κάτω από έναν μεγάλο αριθμό (01, 02, …), με δύο κουμπιά από κάτω και μια φωτογραφία στο πλάι σε υπολογιστή. Κάρτες με φωτογραφία: κάθε βήμα σε κάρτα με τη φωτογραφία του, τον αριθμό του πάνω αριστερά και τον τίτλο και την περιγραφή γραμμένα πάνω στη φωτογραφία· ένα βήμα χωρίς φωτογραφία έχει απαλό χρώμα.":
    "In a row: the steps side by side, joined by a line (on a phone, one below the other). Vertical timeline: the steps one below the other, on a line. Cards: each step in its own frame. Large numbers: each step under a large number (01, 02, …), with two buttons below and a photo beside them on a computer. Photo cards: each step on a card with its photo, its number at the top left and its title and description written over the photo; a step without a photo has a soft color.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Βήμα βήμα» και «Η πρώτη σας επίσκεψη». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.":
    "The short line, in capital letters, above the title. If both the top line and the title are left empty, “Step by step” and “Your first visit” are shown. If the title is left empty, this becomes the title.",
  "Ο μεγάλος τίτλος της ενότητας, π.χ. «Η πρώτη σας επίσκεψη». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.":
    "The big title of the section, for example “Your first visit”. If it is left empty, the top line is shown in its place.",
  "βήμα": "step",
  "Βήματα": "Steps",
  "Τα βήματα με τη σειρά τους· ο αριθμός κάθε βήματος μπαίνει αυτόματα. Στη σειρά χωράνε έως τέσσερα βήματα· τα επόμενα πάνε από κάτω.":
    "The steps in their order; each step's number is added automatically. Up to four steps fit in a row; the next ones go below.",
  "Τίτλος βήματος": "Step title",
  "Το βήμα σε λίγες λέξεις, π.χ. «Κλείστε ραντεβού».": "The step in a few words, for example “Book an appointment”.",
  "Περιγραφή": "Description",
  "Μία ή δύο προτάσεις για το τι γίνεται σε αυτό το βήμα. Αν μείνει κενή, δεν εμφανίζεται.":
    "One or two sentences about what happens in this step. If it is left empty, it is not shown.",
  "Τίτλος λίστας": "List title",
  "Ο τίτλος πάνω από τη λίστα «Φέρτε μαζί σας». Αν μείνει κενός, εμφανίζεται «Φέρτε μαζί σας».":
    "The title above the “Bring with you” list. If it is left empty, “What to bring” is shown (“Φέρτε μαζί σας” on the Greek page).",
  "γραμμή": "line",
  "Φέρτε μαζί σας": "Bring with you",
  "Ό,τι καλό είναι να έχει μαζί του ο ασθενής, μία γραμμή για το καθένα, π.χ. «Προηγούμενες εξετάσεις». Αν η λίστα μείνει άδεια, δεν εμφανίζεται.":
    "What the patient should have with them, one line for each, for example “Previous tests”. If the list is empty, it is not shown.",
  "Ο τίτλος της λωρίδας, π.χ. «Κλείστε το ραντεβού σας». Αν μείνει κενός, εμφανίζεται «Επικοινωνήστε μαζί μας».":
    "The title of the strip, for example “Book your appointment”. If it is left empty, “Get in touch” is shown (“Επικοινωνήστε μαζί μας” on the Greek page).",
  "Μία σύντομη πρόταση κάτω από τον τίτλο. Αν μείνει κενό, δεν εμφανίζεται.":
    "One short sentence below the title. If it is left empty, it is not shown.",
  "Κουμπί κράτησης": "Booking button",
  "Το κείμενο του κουμπιού κράτησης. Το κουμπί οδηγεί εκεί που οδηγεί και το κουμπί της κεφαλίδας, αλλιώς στο προφίλ DoctorAnytime· αν δεν υπάρχει κανένα από τα δύο, δεν εμφανίζεται. Αν το κείμενο μείνει κενό, εμφανίζεται το κείμενο του κουμπιού της κεφαλίδας, αλλιώς «Κάντε κράτηση».":
    "The text of the booking button. The button goes where the header button goes, otherwise to the DoctorAnytime profile; if neither exists, it is not shown. If the text is left empty, the header button's text is shown, otherwise “Book now”.",
  "Κουμπί κλήσης": "Call button",
  "Το κείμενο του κουμπιού κλήσης. Το κουμπί καλεί το τηλέφωνο από «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο»· χωρίς τηλέφωνο δεν εμφανίζεται. Αν το κείμενο μείνει κενό, εμφανίζεται «Καλέστε μας».":
    "The text of the call button. The button calls the phone from “Site settings → Contact & hours”; without a phone it is not shown. If the text is left empty, “Call us” is shown.",
  "Σειρά λογοτύπων: τα λογότυπα στο κέντρο, ασπρόμαυρα μέχρι να περάσει το ποντίκι από πάνω τους. Λίστα ονομάτων: το όνομα κάθε φορέα με ένα μικρό λογότυπο δίπλα.":
    "Logo row: the logos in the center, in black and white until the mouse moves over them. Name list: each organization's name with a small logo beside it.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Συνεργασίες» και «Φορείς και σύλλογοι». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.":
    "The short line, in capital letters, above the title. If both the top line and the title are left empty, “Affiliations” and “Organizations and memberships” are shown (“Συνεργασίες” and “Φορείς και σύλλογοι” on the Greek page). If the title is left empty, this becomes the title.",
  "Ο μεγάλος τίτλος της ενότητας, π.χ. «Μέλος των συλλόγων». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.":
    "The big title of the section, for example “Member of societies”. If it is left empty, the top line is shown in its place.",
  "φορέας": "organization",
  "Το λογότυπο δεν έχει όνομα φορέα. Συμπληρώστε το, γιατί αυτό διαβάζουν οι αναγνώστες οθόνης στη θέση του λογοτύπου.":
    "The logo has no organization name. Fill it in, because this is what screen readers read in place of the logo.",
  "Φορείς": "Organizations",
  "Οι σύλλογοι, τα νοσοκομεία ή οι εταιρείες με τις οποίες συνεργάζεται το ιατρείο, με τη σειρά που εμφανίζονται. Βάλτε μόνο φορείς των οποίων τη συγκατάθεση έχετε για τη χρήση του λογοτύπου. Χωρίς κανέναν φορέα, η ενότητα δεν εμφανίζεται.":
    "The societies, hospitals or companies the office works with, in the order they are shown. Add only organizations whose consent you have to use their logo. With no organizations, the section is not shown.",
  "Λογότυπο": "Logo",
  "Το λογότυπο του φορέα, κατά προτίμηση .png με διάφανο φόντο. Αν λείπει, εμφανίζεται μόνο το όνομα.":
    "The organization's logo, preferably a .png with a transparent background. If it is missing, only the name is shown.",
  "Όνομα φορέα": "Organization name",
  "Το όνομα του φορέα. Το διαβάζουν οι αναγνώστες οθόνης στη θέση του λογοτύπου, γι' αυτό συμπληρώστε το πάντα.":
    "The organization's name. Screen readers read it in place of the logo, so always fill it in.",
  "Σύνδεσμος": "Link",
  "Προαιρετικά, η διεύθυνση του ιστότοπου του φορέα, π.χ. https://www.example.gr. Ανοίγει σε νέα καρτέλα.":
    "Optional: the address of the organization's website, for example https://www.example.com. It opens in a new tab.",

  // media.ts
  "Τετράγωνο": "Square",
  "Οριζόντιο (4:3)": "Landscape (4:3)",
  "Κάθετο (3:4)": "Portrait (3:4)",
  "Πλέγμα": "Grid",
  "Στήλες": "Columns",
  "Κυλιόμενη προβολή": "Carousel",
  "Μικρογραφίες": "Thumbnails",
  "Προβολή διαφανειών": "Slideshow",
  "Κυλιόμενες κριτικές": "Scrolling reviews",
  "Κάρτες κριτικών": "Review cards",
  "Μόνο βαθμολογία": "Rating only",
  "Απλοί σύνδεσμοι": "Plain links",
  "Κουμπιά": "Buttons",
  "Με εικονίδια": "With icons",
  "Μεσαίο": "Medium",
  "Μικρό": "Small",
  "Μεγάλο": "Large",
  "Όνομα Google": "Google name",
  "Το κείμενο του συνδέσμου προς τις κριτικές στο Google. Αν μείνει κενό, εμφανίζεται «Google».":
    "The text of the link to the reviews on Google. If it is left empty, “Google” is shown.",
  "Το κείμενο του συνδέσμου προς το Google Maps. Αν μείνει κενό, εμφανίζεται «Google Maps». Σε σελίδα που δείχνει ήδη χάρτη ο σύνδεσμος αυτός δεν εμφανίζεται, γιατί ο χάρτης έχει δικό του σύνδεσμο προς τους Χάρτες Google.":
    "The text of the link to Google Maps. If it is left empty, “Google Maps” is shown. On a page that already shows a map this link is left out, because the map has its own link to Google Maps.",
  "Όνομα DoctorAnytime": "DoctorAnytime name",
  "Το κείμενο του συνδέσμου προς το προφίλ στο DoctorAnytime. Αν μείνει κενό, εμφανίζεται «DoctorAnytime».":
    "The text of the link to the profile on DoctorAnytime. If it is left empty, “DoctorAnytime” is shown.",
  "Το κείμενο του συνδέσμου προς τον Χρυσό Οδηγό. Αν μείνει κενό, εμφανίζεται «Χρυσός Οδηγός».":
    "The text of the link to the Golden Guide (Χρυσός Οδηγός). If it is left empty, “Χρυσός Οδηγός” is shown.",
  "Όνομα Google Maps": "Google Maps name",
  "Όνομα Χρυσού Οδηγού": "Golden Guide name",
  "Χρυσός Οδηγός": "Golden Guide",
  "Όνομα Vrisko": "Vrisko name",
  "Το κείμενο του συνδέσμου προς το Vrisko. Αν μείνει κενό, εμφανίζεται «Vrisko».":
    "The text of the link to Vrisko. If it is left empty, “Vrisko” is shown.",
  "Κανονικές": "Normal",
  "Μικρότερες": "Tighter",
  "Πλέγμα: όλες οι φωτογραφίες σε σειρές, στο ίδιο σχήμα. Στήλες: κάθε φωτογραφία στο δικό της σχήμα, χωρίς κόψιμο. Κυλιόμενη προβολή: μία φωτογραφία τη φορά στο κέντρο, με λεπτό περίγραμμα, και ο επισκέπτης περνά στην επόμενη με τα βέλη ή με το δάχτυλο. Μικρογραφίες: μία φαρδιά φωτογραφία και από κάτω μικρές εικόνες για να διαλέξει ο επισκέπτης. Προβολή διαφανειών: μία φαρδιά φωτογραφία που αλλάζει με σύρσιμο, με τα βέλη ή με τη ροδέλα του ποντικιού, και από κάτω όλες οι φωτογραφίες σε μικρό πλέγμα· η τρέχουσα ξεχωρίζει με ένα λεπτό περίγραμμα και ένα πάτημα σε μικρογραφία τη δείχνει. Ψηφιδωτό τεσσάρων φωτογραφιών: οι τέσσερις πρώτες φωτογραφίες, μία μεγάλη και τρεις μικρές, με ένα κουμπί προς τη σελίδα της γκαλερί· χωρίς μεγέθυνση.":
    "Grid: all the photos in rows, in the same shape. Columns: each photo in its own shape, without cropping. Carousel: one photo at a time in the center, with a thin border, and the visitor moves to the next with the arrows or a finger. Thumbnails: one wide photo with small images below for the visitor to choose. Slideshow: one wide photo that changes by swiping, with the arrows or with the mouse wheel, and below it all the photos in a small grid; the current one has a thin border and pressing a thumbnail shows it. Four-photo mosaic: the first four photos, one large and three small, with a button to the gallery page; no enlarging.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.":
    "The short line, in capital letters, above the title. If it is left empty, it is not shown.",
  "Ο μεγάλος τίτλος της συλλογής. Αν μείνει κενός, εμφανίζεται «Συλλογή φωτογραφιών».":
    "The big title of the gallery. If it is left empty, “Photo gallery” is shown.",
  "Προαιρετικά, μία ή δύο προτάσεις κάτω από τον τίτλο. Αν μείνει κενό, δεν εμφανίζεται.":
    "Optional: one or two sentences below the title. If it is left empty, it is not shown.",
  "φωτογραφία": "photo",
  "Οι φωτογραφίες της συλλογής, με τη σειρά που εμφανίζονται. Με το «Πολλές εικόνες…» διαλέγετε πολλές μαζί από τα «Πολυμέσα». Ταιριάζουν αρχεία JPG, PNG, WebP ή GIF με μακριά πλευρά τουλάχιστον 1200 px. Μη δείχνετε πρόσωπα χωρίς τη συγκατάθεσή τους, ούτε οθόνες ή έγγραφα με προσωπικά δεδομένα.":
    "The photos of the gallery, in the order they are shown. With “Several images…” you choose several at once from “Media”. Files that fit are JPG, PNG, WebP or GIF with a long side of at least 1200 px. Do not show faces without the person's consent, nor screens or documents with personal data.",
  "Φωτογραφία": "Photo",
  "Το αρχείο της φωτογραφίας· διαλέξτε το από τα «Πολυμέσα». Μια γραμμή χωρίς φωτογραφία δεν εμφανίζεται στη σελίδα.":
    "The photo file; choose it from “Media”. A row without a photo does not show on the page.",
  "Περιγραφή φωτογραφίας": "Photo description",
  "Μία σύντομη πρόταση που λέει τι δείχνει η φωτογραφία, για όσους δεν τη βλέπουν, π.χ. «Ο χώρος αναμονής με καθίσματα». Δεν εμφανίζεται στη σελίδα· τη διαβάζουν οι αναγνώστες οθόνης.":
    "One short sentence saying what the photo shows, for people who cannot see it, for example “The waiting room with seats”. It is not shown on the page; screen readers read it.",
  "Λεζάντα": "Caption",
  "Κείμενο που εμφανίζεται κάτω από τη φωτογραφία. Αν μείνει κενή, δεν εμφανίζεται.":
    "Text shown below the photo. If it is left empty, it is not shown.",
  "Σχήμα φωτογραφιών": "Photo shape",
  "Το σχήμα κάθε φωτογραφίας στο πλέγμα ή στην κυλιόμενη προβολή. Το οριζόντιο κόβει λιγότερο τις φωτογραφίες που τραβήχτηκαν με κινητό· το κάθετο ταιριάζει σε όρθιες φωτογραφίες.":
    "The shape of each photo in the grid or the carousel. Landscape crops less of photos taken with a phone; portrait suits upright photos.",
  "Μεγέθυνση": "Enlarge",
  "Όταν είναι ενεργό, ο επισκέπτης πατά μια φωτογραφία και τη βλέπει μεγάλη σε όλη την οθόνη, με βέλη για τις επόμενες. Κλείνει με το Esc ή με το κουμπί «Κλείσιμο».":
    "When it is on, the visitor presses a photo and sees it large across the screen, with arrows for the next ones. It closes with Esc or the “Close” button.",
  "Αυτόματη εναλλαγή": "Autoplay",
  "Όταν είναι ενεργό, οι φωτογραφίες αλλάζουν μόνες τους κάθε λίγα δευτερόλεπτα και μετά την τελευταία ξαναρχίζουν από την πρώτη. Στις Μικρογραφίες και στην Προβολή διαφανειών το πλαίσιο δείχνει μία μόνο φωτογραφία σε όλο του το πλάτος και η μικρογραφία της ξεχωρίζει. Σταματά όσο ο επισκέπτης έχει το ποντίκι ή το δάχτυλο πάνω της, με το κουμπί παύσης και για όσους έχουν ζητήσει λιγότερη κίνηση. Στην προεπισκόπηση ξεκινά σε παύση.":
    "When it is on, the photos change by themselves every few seconds and start again from the first after the last. In Thumbnails and Slideshow the frame shows a single photo across its whole width and its thumbnail stands out. It stops while the visitor's mouse or finger is on it, with the pause button, and for people who asked for less motion. In the preview it starts paused.",
  "Κυλιόμενες κριτικές: οι επιλεγμένες κριτικές περνούν η μία μετά την άλλη· αν δεν υπάρχουν, εμφανίζονται σε κάρτες. Κάρτες κριτικών: οι κριτικές σε σειρά από κάρτες. Μόνο βαθμολογία: η μέση βαθμολογία και οι σύνδεσμοι προς τις πλατφόρμες, χωρίς κείμενα κριτικών. Οι κανόνες ιατρικής δεοντολογίας περιορίζουν τη δημοσίευση σχολίων ασθενών. Μία κριτική τη φορά: μία κριτική σε μεγάλα γράμματα, με τα αστέρια από πάνω και τα αρχικά από κάτω· οι τελείες δείχνουν την επόμενη, χωρίς να αλλάζει μόνη της. Βαθμολογία ως τίτλος: ο αριθμός των κριτικών και τα αστέρια σε μεγάλα γράμματα, π.χ. «28 κριτικές, 5 αστέρια», πάνω από τέσσερις ή πέντε κριτικές. Εμφανίζεται μόνο αν ο ιστότοπος έχει βαθμολογία. Λίστα κριτικών: οι τρεις πρώτες κριτικές η μία κάτω από την άλλη και ένα κουμπί «Περισσότερες κριτικές» για τις υπόλοιπες· τίποτα δεν κινείται μόνο του.":
    "Scrolling reviews: the chosen reviews pass one after another; if there are none, they are shown as cards. Review cards: the reviews as a row of cards. Rating only: the average rating and the links to the platforms, without review texts. Medical ethics rules limit publishing patients' comments. One review at a time: one review in large letters, with the stars above and the initials below; the dots show the next one, and it never changes by itself. Rating as headline: the number of reviews and the stars in large letters, e.g. “28 reviews, 5 stars”, above four or five reviews. It shows only if the site has a rating. Reviews list: the first three reviews one under the other and a “More reviews” button for the rest; nothing moves by itself.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται «Κριτικές». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.":
    "The short line, in capital letters, above the title. If it is left empty, “Reviews” is shown. If the title is left empty, this becomes the title.",
  "Ο μεγάλος τίτλος της ενότητας, π.χ. «Τι λένε οι ασθενείς μας». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος, σε μέγεθος τίτλου.":
    "The big title of the section, for example “What our patients say”. If it is left empty, the top line is shown in its place, in title size.",
  "Γραμμή βαθμολογίας": "Rating line",
  "Το κείμενο κάτω από τη μέση βαθμολογία. Γράψτε {count} εκεί που θέλετε τον αριθμό των κριτικών και, προαιρετικά, {date} για τον μήνα και το έτος που καταγράφηκε η βαθμολογία, π.χ. «με βάση {count} κριτικές ({date})». Η ημερομηνία εμφανίζεται μόνο όπου γράψετε {date}. Αν μείνει κενό, η γραμμή δεν εμφανίζεται.":
    "The text below the average rating. Write {count} where you want the number of reviews and, optionally, {date} for the month and year the rating was recorded, for example “based on {count} reviews ({date})”. The date is shown only where you write {date}. If it is left empty, the line is not shown.",
  "Σημείωση βαθμολογίας": "Rating note",
  "Μικρό κείμενο κάτω από τη βαθμολογία, π.χ. «βάσει DoctorAnytime», όταν ο μέσος όρος προέρχεται από μία μόνο πηγή. Γράψτε {doctorAnytime} ή {google} εκεί που θέλετε τον αριθμό κριτικών κάθε πλατφόρμας, π.χ. «{doctorAnytime} στο DoctorAnytime · {google} στο Google»· ένα κομμάτι χωρίς αριθμό ακόμη δεν εμφανίζεται. Αν μείνει κενό, δεν εμφανίζεται.":
    "A small text below the rating, for example “based on DoctorAnytime”, when the average comes from a single source. Write {doctorAnytime} or {google} where you want each platform's number of reviews, for example “{doctorAnytime} on DoctorAnytime · {google} on Google”. A part without a number is not shown yet. If it is left empty, it is not shown.",
  "Πόσες κριτικές": "How many reviews",
  "Πόσες από τις κριτικές εμφανίζονται στην ενότητα, από 0 έως 30. Με 0 εμφανίζεται μόνο η μέση βαθμολογία. Αν το πεδίο μείνει κενό, ισχύει η προεπιλογή 3. Η «Βαθμολογία ως τίτλος» δείχνει τέσσερις από προεπιλογή και το πολύ πέντε. Η «Λίστα κριτικών», χωρίς αριθμό, τις δείχνει όλες.":
    "How many of the reviews are shown in the section, from 0 to 30. With 0 only the average rating is shown. If the field is left empty, the default 3 applies. “Rating as headline” shows four by default and at most five. “Reviews list” shows them all when no number is given.",
  "Πηγές κριτικών": "Review sources",
  "Σημειώστε τις πλατφόρμες προς τις οποίες θέλετε έναν σύνδεσμο «όλες οι κριτικές». Σύνδεσμος εμφανίζεται μόνο για όσες έχουν διεύθυνση στις «Ρυθμίσεις ιστότοπου», στην κάρτα «Διαδίκτυο», με τη σειρά αυτής της λίστας. Όταν είναι σημειωμένη έστω και μία, ο σύνδεσμος προς τη σελίδα κριτικών του ιστότοπου δεν εμφανίζεται.":
    "Tick the platforms you want an “all reviews” link to. A link is shown only for those that have an address in “Site settings”, in the “Online presence” card, in the order of this list. When at least one is ticked, the link to the site's reviews page is not shown.",
  "Κείμενο πλατφορμών": "Platform text",
  "Το κείμενο κάθε συνδέσμου πλατφόρμας. Γράψτε {platform} εκεί που θέλετε το όνομα της πλατφόρμας, π.χ. «Όλες οι κριτικές στο {platform}». Αν μείνει κενό, ο σύνδεσμος γράφει μόνο το όνομα της πλατφόρμας. Με τη μορφή «Μία κάρτα με κουμπιά» φαίνεται μόνο το όνομα της πλατφόρμας και αυτό το κείμενο το διαβάζουν οι αναγνώστες οθόνης.":
    "The text of each platform link. Write {platform} where you want the platform's name, for example “All reviews on {platform}”. If it is left empty, the link shows only the platform's name. With the “One card with buttons” style only the platform's name is shown, and screen readers read this text.",
  "Σύνδεσμος κριτικών": "Reviews link",
  "Το κείμενο του συνδέσμου προς τη σελίδα κριτικών του ιστότοπου, π.χ. «Όλες οι κριτικές». Εμφανίζεται μόνο όταν ο ιστότοπος έχει σελίδα κριτικών και δεν έχει σημειωθεί καμία από τις «Πηγές κριτικών». Αν μείνει κενό, ο σύνδεσμος δεν εμφανίζεται.":
    "The text of the link to the site's reviews page, for example “All reviews”. It is shown only when the site has a reviews page and none of the “Review sources” is ticked. If it is left empty, the link is not shown.",
  "Αποστάσεις": "Spacing",
  "Πόσο κενό μένει πάνω και κάτω από την ενότητα και ανάμεσα στα μέρη της.":
    "How much space is left above and below the section and between its parts.",
  "Η μέση βαθμολογία και οι κριτικές είναι κοινές για όλο τον ιστότοπο. Από τον επεξεργαστή αλλάζει μόνο η βαθμολογία· τα κείμενα των κριτικών τα ενημερώνει ο διαχειριστής του ιστότοπου.":
    "The average rating and the reviews are shared by the whole site. From the editor only the rating can be changed; the site administrator updates the review texts.",
  "Μορφή συνδέσμων": "Links style",
  "Απλοί σύνδεσμοι: τα ονόματα των πλατφορμών σε μία σειρά. Κουμπιά: κάθε σύνδεσμος σε στρογγυλεμένο πλαίσιο. Με εικονίδια: ένα μικρό εικονίδιο πριν από κάθε όνομα. Το όνομα της πλατφόρμας φαίνεται πάντα.":
    "Plain links: the names of the platforms in one row. Buttons: each link in a rounded frame. With icons: a small icon before each name. The platform's name is always shown.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τους συνδέσμους, π.χ. «Βρείτε μας σε». Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Βρείτε μας σε».":
    "The short line, in capital letters, above the links, for example “Find us on”. If it is left empty, the default “Find us on” is shown.",
  "Ονόματα πλατφορμών": "Platform names",
  "Το κείμενο κάθε συνδέσμου, ανά πλατφόρμα. Συμπληρώστε μόνο όσες θέλετε να ονομάσετε αλλιώς: μια πλατφόρμα που μένει κενή εμφανίζεται με το συνηθισμένο όνομά της, π.χ. «Google». Όσες δεν έχουν διεύθυνση στα στοιχεία του ιστότοπου δεν εμφανίζονται καθόλου.":
    "The text of each link, per platform. Fill in only those you want to name differently: a platform left empty is shown with its usual name, for example “Google”. Platforms with no address in the site's details are not shown at all.",
  "Πόσο κενό μένει πάνω και κάτω από τους συνδέσμους.": "How much space is left above and below the links.",
  "Οι σύνδεσμοι προς τις πλατφόρμες είναι κοινοί για όλο τον ιστότοπο.":
    "The links to the platforms are shared by the whole site.",
  "Διεύθυνση χάρτη": "Map address",
  "Η διεύθυνση (το src) που δίνει το Google Maps στο «Κοινοποίηση → Ενσωμάτωση χάρτη». Δεκτές είναι μόνο διευθύνσεις ενσωμάτωσης του Google Maps (https://). Κενό ή άλλη τιμή: εμφανίζεται ο χάρτης από τη διεύθυνση και τον σύνδεσμο Google Maps του ιατρείου.":
    "The address (the src) Google Maps gives under “Share → Embed a map”. Only Google Maps embed addresses (https://) are accepted. Empty or anything else: the map from the office's address and Google Maps link shows.",
  "Φόρτωση με κλικ": "Load on click",
  "Όσο είναι ενεργό, ο χάρτης φορτώνεται μόνο αφού ο επισκέπτης πατήσει «Φόρτωση χάρτη». Ανενεργό (η προεπιλογή), ο χάρτης φορτώνεται μόνος του όταν ο επισκέπτης φτάσει σε αυτόν και η Google λαμβάνει τη διεύθυνση IP του· τότε πρέπει να το αναφέρουν η πολιτική απορρήτου και η πολιτική cookies του ιστότοπου.":
    "While it is on, the map loads only after the visitor presses “Load map”. Off (the default), the map loads by itself when the visitor reaches it and Google receives their IP address; then the site's privacy policy and cookie policy must mention it.",
  "Ύψος χάρτη": "Map height",
  "Πόσο ψηλός είναι ο χάρτης στη σελίδα. Το μεσαίο ταιριάζει στις περισσότερες σελίδες.":
    "How tall the map is on the page. Medium suits most pages.",
  "Ο χάρτης παίρνει τη διεύθυνση από «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο».":
    "The map takes its address from “Site settings → Contact & hours”.",
  "Google (κριτικές)": "Google (reviews)",
  "Google Maps (χάρτης)": "Google Maps (map)",
  "DoctorAnytime (προφίλ)": "DoctorAnytime (profile)",
  "Vrisko (κατάλογος)": "Vrisko (directory)",

  // people.ts
  "Με πορτρέτο": "With portrait",
  "Κεντραρισμένο": "Centered",
  "Πλήρης φωτογραφία": "Full photo",
  "Μόνο κείμενο": "Text only",
  "Φωτογραφία αριστερά": "Photo left",
  "Φωτογραφία δεξιά": "Photo right",
  "Φωτογραφία πάνω": "Photo on top",
  "Εικονίδια": "Icons",
  "Σύντομη λίστα": "Short list",
  "Φωτογραφίες με τίτλο": "Photos with title",
  "Λίστα με σημάδια": "Ticked list",
  "Φωτογραφία και χρώμα": "Photo and color",
  "Εναλλάξ με φωτογραφία": "Alternating with photo",
  "Μωσαϊκό": "Mosaic",
  "Φωτογραφία δίπλα στη λίστα": "Photo beside the list",
  "Μία φωτογραφία δίπλα στη λίστα, σε υπολογιστή, από τα «Πολυμέσα». Στο κινητό δεν εμφανίζεται. Αν λείπει, η λίστα πιάνει όλο το πλάτος.":
    "One photo beside the list, on a computer, from “Media”. It does not show on a phone. If missing, the list takes the whole width.",
  "Γραμμές": "Rows",
  "Πώς δείχνουν οι υπηρεσίες σε οθόνη κινητού. Κάρτες: όπως πάντα, μία κάρτα σε κάθε σειρά (δύο με «Μικρό» στο «Μέγεθος»). Γραμμές: κάθε υπηρεσία σε μία χαμηλή γραμμή, με μικρή φωτογραφία ή το εικονίδιο αριστερά, τον τίτλο και μία γραμμή της περιγραφής· όλη η γραμμή ανοίγει τη σελίδα της υπηρεσίας. Σε tablet και υπολογιστή δεν αλλάζει τίποτα.":
    "How the services look on a phone screen. Cards: as always, one card per row (two with “Small” in “Size”). Rows: each service in one low row, with a small photo or the icon on the left, the title and one line of the description; the whole row opens the service's page. Nothing changes on a tablet or computer.",
  "Αναδιπλούμενη λίστα": "Collapsible list",
  "Βίντεο κάτω": "Video below",
  "Δίπλα-δίπλα": "Side by side",
  "Πάνω": "Top",
  "Στο κέντρο": "Center",
  "Κάτω": "Bottom",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από το όνομα. Δεν εμφανίζεται στην κεντραρισμένη διάταξη· αν μείνει κενή, δεν εμφανίζεται.":
    "The short line, in capital letters, above the name. It is not shown in the centered layout. If it is left empty, it is not shown.",
  "Όνομα ιατρού": "Doctor's name",
  "Το όνομα του ιατρού, ο κύριος τίτλος της σελίδας. Αν μείνει κενό, εμφανίζεται το όνομα από τα στοιχεία του ιατρείου.":
    "The doctor's name, the main title of the page. If it is left empty, the name from the office details is shown.",
  "Ειδικότητα": "Specialty",
  "Η ειδικότητα κάτω από το όνομα. Αν μείνει κενή, εμφανίζεται η ειδικότητα από τα στοιχεία του ιατρείου.":
    "The specialty below the name. If it is left empty, the specialty from the office details is shown.",
  "Σύντομη πρόταση": "Short sentence",
  "Μία πρόταση κάτω από την ειδικότητα, π.χ. για την εμπειρία του ιατρού.":
    "One sentence under the specialty, e.g. about the doctor's experience.",
  "Σημεία με τικ": "Ticked points",
  "Τι σας απασχολεί": "What concerns you",
  "Συμπτώματα και ανησυχίες με απλά λόγια, το καθένα με σύνδεσμο στη σελίδα της υπηρεσίας του.":
    "Symptoms and concerns in plain words, each with a link to the page of its service.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.":
    "The short phrase in capital letters above the title. If the title is empty, this becomes the title.",
  "Ο μεγάλος τίτλος της ενότητας, π.χ. «Τι σας απασχολεί;». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.":
    "The section's large title, e.g. “What concerns you?”. If empty, the top line shows in its place.",
  "Μία ή δύο προτάσεις κάτω από τον τίτλο. Αν μείνει κενό, δεν εμφανίζεται.": "One or two sentences under the title. If empty, it is not shown.",
  "Ανησυχίες": "Concerns",
  "ανησυχία": "concern",
  "Έως δέκα σύντομες φράσεις με τα λόγια του ασθενούς, π.χ. «Πόνος στο στήθος», η καθεμία με τη σελίδα της υπηρεσίας που τη λύνει. Μια φράση χωρίς σελίδα εμφανίζεται χωρίς σύνδεσμο.":
    "Up to ten short phrases in the patient's words, e.g. “Chest pain”, each with the page of the service that solves it. A phrase without a page shows without a link.",
  "Το σύμπτωμα ή η ανησυχία με απλά λόγια. Μια γραμμή χωρίς φράση δεν εμφανίζεται.":
    "The symptom or concern in plain words. A row without a phrase is not shown.",
  "Η σελίδα που ανοίγει, συνήθως μια σελίδα υπηρεσίας.": "The page it opens, usually a service page.",
  "Το μικρό σχέδιο μπροστά από τη φράση.": "The small drawing in front of the phrase.",
  "Στήλη δίπλα": "Side column",
  "Μία φωτογραφία στη στήλη δίπλα στις φράσεις, μόνο σε υπολογιστή.": "One photo in the column beside the phrases, on a computer only.",
  "Σύντομη περιγραφή της φωτογραφίας για όσους δεν τη βλέπουν. Αν μείνει κενή, η φωτογραφία θεωρείται διακοσμητική.":
    "A short description of the photo for those who cannot see it. If empty, the photo counts as decorative.",
  "Τίτλος κάρτας": "Card title",
  "Ο τίτλος της μικρής κάρτας στη στήλη δίπλα στις φράσεις. Αν μείνει κενός, δεν εμφανίζεται.":
    "The title of the small card in the column beside the phrases. If empty, it is not shown.",
  "Κείμενο κάρτας": "Card text",
  "Μία ή δύο προτάσεις στην κάρτα. Αν μείνει κενό, δεν εμφανίζεται.": "One or two sentences in the card. If empty, it is not shown.",
  "Το κείμενο του κουμπιού της κάρτας. Το κουμπί εμφανίζεται μόνο όταν υπάρχει και διεύθυνση.":
    "The text of the card's button. The button shows only when there is also an address.",
  "Συνήθως η σελίδα ραντεβού του ιατρείου.": "Usually the office's appointment page.",
  "Μία κριτική τη φορά": "One review at a time",
  "Όλες ανοιχτές": "All open",
  "Χρωματιστές γραμμές": "Colored rows",
  "Μικρή φωτογραφία": "Small photo",
  "Μια μικρή φωτογραφία κάτω από την απάντηση, από τα «Πολυμέσα». Αν λείπει, εμφανίζεται μόνο η απάντηση.":
    "A small photo under the answer, from “Media”. Without one, only the answer is shown.",
  "Ψηφιδωτό τεσσάρων φωτογραφιών": "Four-photo mosaic",
  "Π.χ. «Δείτε το ιατρείο». Εμφανίζεται μόνο μαζί με τη «Διεύθυνση κουμπιού».": "E.g. “See the office”. It shows only together with the “Button address”.",
  "Η σελίδα με όλες τις φωτογραφίες. Αν μείνει «— καμία —», το κουμπί δεν εμφανίζεται.": "The page with all the photos. If it stays “— none —”, the button is not shown.",
  "Άνοιγμα με φωτογραφία": "Opening with a photo",
  "Μια ήρεμη φωτογραφία του ιατρείου δίπλα στο πλαίσιο.": "A calm photo of the office beside the panel.",
  "Θέματα δίπλα στο πορτρέτο": "Topics beside the portrait",
  "Ένα σύντομο κείμενο κάτω από τον τίτλο.": "A short text under the title.",
  "Η φωτογραφία του ιατρού δίπλα στους τομείς. Το όνομα και η ειδικότητα έρχονται από «Ρυθμίσεις ιστότοπου → Ιατρείο».":
    "The doctor's photo beside the topics. The name and the specialty come from “Site settings → Office”.",
  "Βαθμολογία ως τίτλος": "Rating as headline",
  "Λίστα κριτικών": "Reviews list",
  "Μεγάλοι αριθμοί": "Large numbers",
  "Κάρτες με φωτογραφία": "Photo cards",
  "Φωτογραφία βήματος": "Step photo",
  "Μια φωτογραφία για το βήμα, από τα «Πολυμέσα». Ο τίτλος και η περιγραφή γράφονται πάνω της. Αν λείπει, η κάρτα έχει απαλό χρώμα.":
    "A photo for the step, from “Media”. The title and the description are written over it. If missing, the card has a soft color.",
  "Μία φωτογραφία δίπλα στα βήματα, μόνο σε υπολογιστή· στο κινητό δεν εμφανίζεται.": "One photo beside the steps, on a computer only; on a phone it is not shown.",
  "Κείμενο κύριου κουμπιού": "Main button text",
  "Διεύθυνση κύριου κουμπιού": "Main button link",
  "Κείμενο δεύτερου κουμπιού": "Second button text",
  "Διεύθυνση δεύτερου κουμπιού": "Second button link",
  "Το κείμενο του κύριου κουμπιού κάτω από τα βήματα. Το κουμπί εμφανίζεται μόνο όταν υπάρχουν και το κείμενο και η διεύθυνση.":
    "The text of the main button under the steps. The button shows only when it has both its text and its address.",
  "Η σελίδα που ανοίγει το κύριο κουμπί. Το κουμπί εμφανίζεται μόνο όταν υπάρχουν και το κείμενο και η διεύθυνση.":
    "The page the main button opens. The button shows only when it has both its text and its address.",
  "Το κείμενο του δεύτερου κουμπιού, δίπλα στο κύριο. Το κουμπί εμφανίζεται μόνο όταν υπάρχουν και το κείμενο και η διεύθυνση.":
    "The text of the second button, beside the main one. The button shows only when it has both its text and its address.",
  "Η σελίδα που ανοίγει το δεύτερο κουμπί. Το κουμπί εμφανίζεται μόνο όταν υπάρχουν και το κείμενο και η διεύθυνση.":
    "The page the second button opens. The button shows only when it has both its text and its address.",
  "Αριθμοί": "Numbers",
  "Λωρίδα αριθμών": "Number band",
  "αριθμός": "number",
  "Αριθμός": "Number",
  "Διαλέξτε πώς εμφανίζονται οι αριθμοί.": "Choose how the numbers are shown.",
  "Διαλέξτε πώς εμφανίζεται η λωρίδα.": "Choose how the band is shown.",
  "Λωρίδα: ο τίτλος, το κείμενο και τα κουμπιά στο κέντρο, πάνω στο φόντο της ενότητας. Φωτογραφία με φράση: μια μεγάλη φωτογραφία με στρογγυλεμένες γωνίες και πάνω της ο τίτλος με μεγάλα γράμματα και ένα κουμπί· χωρίς φωτογραφία η λωρίδα μένει όπως είναι.":
    "Band: the title, the text and the buttons in the center, on the section's background. Photo with a line: a large photo with rounded corners with the title over it in large letters and one button; without a photo the band stays as it is.",
  "Φωτογραφία με φράση": "Photo with a line",
  "Η φωτογραφία πίσω από τη φράση, από τα «Πολυμέσα». Ο τίτλος γράφεται πάνω της με λευκά γράμματα. Αν λείπει, η λωρίδα εμφανίζεται όπως πάντα.":
    "The photo behind the line, from “Media”. The title is written over it in white letters. If missing, the band is shown as usual.",
  "Κάρτες με πηγή": "Cards with a source",
  "Λωρίδα αριθμών: οι αριθμοί μεγάλοι στη σειρά, ο καθένας με τη λεζάντα του από κάτω. Κάρτες με πηγή: κάθε αριθμός σε δική του κάρτα· όταν έχει «Πηγή», ο επισκέπτης πατά την κάρτα, αυτή γυρίζει και δείχνει από πού προέρχεται ο αριθμός.":
    "Number band: the numbers large in a row, each with its caption under it. Cards with a source: each number on its own card; when it has a “Source”, the visitor presses the card, it turns over and shows where the number comes from.",
  "Από πού προέρχεται ο αριθμός, σε μία σύντομη γραμμή, π.χ. «Αρχείο ιατρείου, 2025». Εμφανίζεται στην πίσω πλευρά της κάρτας· αν μείνει κενή, η κάρτα δεν γυρίζει.":
    "Where the number comes from, in one short line, e.g. “Office records, 2025”. It shows on the back of the card; if left empty, the card does not turn.",
  "Ο μεγάλος τίτλος της ενότητας. Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.":
    "The section's large title. If empty, the top line shows in its place.",
  "Έως τέσσερα στοιχεία, π.χ. «25+» με λεζάντα «χρόνια εμπειρίας». Γράψτε μόνο αληθινά στοιχεία του ιατρείου. Χωρίς κανέναν αριθμό, η ενότητα δεν εμφανίζεται.":
    "Up to four items, e.g. “25+” with the caption “years of experience”. Write only true facts about the office. With no number, the section is not shown.",
  "Ο αριθμός όπως θα φαίνεται, π.χ. «25+» ή «1.200».": "The number as it will be shown, e.g. “25+” or “1.200”.",
  "Μία σύντομη γραμμή κάτω από τον αριθμό.": "One short line under the number.",
  "Προαιρετικά, έως πέντε σύντομες φράσεις με ένα τικ μπροστά, κάτω από το όνομα και την ειδικότητα και πάνω από τα κουμπιά, π.χ. «Ραντεβού την ίδια εβδομάδα». Αν μείνει κενό, δεν εμφανίζεται τίποτα.":
    "Optional, up to five short phrases with a tick in front, under the name and the specialty and above the buttons, e.g. “Appointment the same week”. If left empty, nothing is shown.",
  "σημείο": "point",
  "Φράση": "Phrase",
  "Μία γραμμή, χωρίς τελεία στο τέλος.": "One line, no period at the end.",
  "Πορτρέτο": "Portrait",
  "Η φωτογραφία του ιατρού, δεξιά από τα κείμενα, από τα «Πολυμέσα». Εμφανίζεται στις διατάξεις «Με πορτρέτο» και «Χρώμα και φωτογραφία». Στη «Χρώμα και φωτογραφία», μια φωτογραφία που έχει πλαίσιο «Ελεύθερη» (αποκομμένη, με διάφανο φόντο) στέκεται στο κάτω άκρο· κάθε άλλη φωτογραφία μπαίνει σε πλαίσιο με στρογγυλεμένες ή τετράγωνες γωνίες (το πεδίο «Γωνίες πλαισίου»). Στη διάταξη «Χρώμα και φωτογραφία» μπορεί να πάρει και ένα σύντομο βίντεο· μέσα στο πλαίσιο το βίντεο κόβεται από το πλαίσιο, χωρίς σβήσιμο στις άκρες· η φωτογραφία μένει υποχρεωτική.":
    "The doctor's photo, to the right of the texts, from “Media”. It shows in the “With portrait” and “Color and photo” layouts. In “Color and photo”, a photo whose frame is “Free” (a cut-out with a transparent background) stands on the lower edge; any other photo sits in a frame with rounded or square corners (the “Frame corners” field). The “Color and photo” layout can also take a short video; inside the frame the frame crops the video, with no fade at its edges; the photo stays required.",
  "Χρώμα και φωτογραφία": "Color and photo",
  "Γωνίες πλαισίου": "Frame corners",
  "Στρογγυλεμένες": "Rounded",
  "Οι γωνίες του πλαισίου της φωτογραφίας και του βίντεο στη «Χρώμα και φωτογραφία». Δεν ισχύει όταν η φωτογραφία είναι «Ελεύθερη» (αποκομμένη).":
    "The corners of the frame around the photo and the video in “Color and photo”. Does not apply when the photo is “Free” (a cut-out).",
  "Φωτογραφία, κείμενο κάτω αριστερά": "Photo, text low left",
  "Κάρτα στη φωτογραφία": "Card on the photo",
  "Σημερινό ωράριο": "Today's hours",
  "Μια μικρή κάρτα πάνω στη φωτογραφία: η βαθμολογία Google του ιατρείου με τα αστέρια και τον αριθμό των κριτικών, ή το σημερινό ωράριο. Τα στοιχεία έρχονται από τις «Ρυθμίσεις ιστότοπου» (Βαθμολογία, Επικοινωνία & ωράριο)· αν λείπουν, η κάρτα δεν εμφανίζεται. Στο κινητό μπαίνει κάτω από τη φωτογραφία.":
    "A small card on the photo: the office's Google rating with the stars and the number of reviews, or today's opening hours. The facts come from “Site settings” (Rating, Contact & hours); if they are missing, the card is not shown. On a phone it goes under the photo.",
  "Έντονο χρώμα": "Strong color",
  "Χρώμα φόντου": "Background color",
  "Το χρώμα της πρώτης οθόνης, από τα χρώματα του ιστότοπου. Έντονο χρώμα: σκούρος τόνος του χρώματος του ιστότοπου με λευκά γράμματα. Απαλό χρώμα: ένα ελαφρύ χρώμα με τα γράμματα της σελίδας. Τα γράμματα μένουν πάντα ευανάγνωστα.":
    "The color of the first screen, taken from the site's own colors. Strong color: a dark tone of the site's color with white letters. Soft color: a light color with the page's own letters. The letters always stay easy to read.",
  "Περιγραφή πορτρέτου": "Portrait description",
  "Σύντομη περιγραφή της φωτογραφίας για όσους δεν τη βλέπουν, π.χ. το όνομα του ιατρού. Αν μείνει κενή, η φωτογραφία θεωρείται διακοσμητική.":
    "A short description of the photo for people who cannot see it, for example the doctor's name. If it is left empty, the photo counts as decoration.",
  "Φωτογραφία φόντου": "Background photo",
  "Η φωτογραφία πίσω από το όνομα (jpg ή png), από τα «Πολυμέσα». Εμφανίζεται στις διατάξεις «Με πορτρέτο», «Κεντραρισμένο», «Πλήρης φωτογραφία» και «Φωτογραφία, κείμενο κάτω αριστερά».":
    "The photo behind the name (jpg or png), from “Media”. It shows in the “With portrait”, “Centered”, “Full photo” and “Photo, text low left” layouts.",
  "Σκίαση φόντου (%)": "Background shade (%)",
  "50–95. Μεγαλύτερη τιμή = πιο ξεθωριασμένη φωτογραφία και πιο ευανάγνωστο κείμενο. Αν το πεδίο μείνει κενό, ισχύει η προεπιλογή 70.":
    "50–95. A higher value = a more faded photo and easier-to-read text. If the field is left empty, the default 70 applies.",
  "Θέση φωτογραφίας": "Photo position",
  "Ποιο μέρος της φωτογραφίας μένει ορατό όταν κόβεται για να χωρέσει: το πάνω, το μεσαίο ή το κάτω.":
    "Which part of the photo stays visible when it is cropped to fit: the top, the middle or the bottom.",
  "Κουμπί online κράτησης": "Online booking button",
  "Το κείμενο του κουμπιού που οδηγεί στη φόρμα κράτησης της σελίδας (Cal.com), π.χ. «Κλείστε ραντεβού online». Εμφανίζεται μόνο όταν η κράτηση Cal.com είναι ενεργή και κάποια σελίδα έχει την ενότητα «Κράτηση ραντεβού»· το κουμπί οδηγεί σε εκείνη τη σελίδα. Αν μείνει κενό, το κουμπί δεν εμφανίζεται.":
    "The text of the button that leads to the page's booking form (Cal.com), for example “Book online”. It is shown only when Cal.com booking is on and some page has the “Book appointment” section; the button leads to that page. If it is left empty, the button is not shown.",
  "Το κείμενο του κουμπιού προς το προφίλ στο DoctorAnytime όταν είναι το μοναδικό κουμπί κράτησης, π.χ. «Κλείστε ραντεβού». Εμφανίζεται μόνο όταν υπάρχει σύνδεσμος DoctorAnytime· αν μείνει κενό, το κουμπί δεν εμφανίζεται.":
    "The text of the button to the DoctorAnytime profile when it is the only booking button, for example “Book an appointment”. It is shown only when there is a DoctorAnytime link. If it is left empty, the button is not shown.",
  "Δεύτερο κουμπί DoctorAnytime": "Second DoctorAnytime button",
  "Το κείμενο του κουμπιού DoctorAnytime όταν δίπλα του υπάρχει και το κουμπί online κράτησης, π.χ. «…στο DoctorAnytime». Αν μείνει κενό, το κουμπί δεν εμφανίζεται.":
    "The DoctorAnytime button's text when the online booking button is beside it, e.g. “…on DoctorAnytime”. If empty, the button does not show.",
  "Το κείμενο ενός κουμπιού που καλεί το τηλέφωνο του ιατρείου, π.χ. «Καλέστε μας». Εμφανίζεται μόνο όταν υπάρχει τηλέφωνο στις «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο»· αν μείνει κενό, το κουμπί δεν εμφανίζεται.":
    "The text of a button that calls the office's phone, for example “Call us”. It is shown only when there is a phone in “Site settings → Contact & hours”. If it is left empty, the button is not shown.",
  "Κουμπιά σε υπολογιστή": "Buttons on computers",
  "Όταν είναι ενεργό, τα κουμπιά ραντεβού και τηλεφώνου φαίνονται κάτω από το όνομα και σε υπολογιστή και σε tablet. Ανενεργό: μόνο στο κινητό, γιατί στις μεγάλες οθόνες το κουμπί ραντεβού είναι ήδη στην κορυφή της σελίδας.":
    "When on, the appointment and phone buttons show under the name on computers and tablets too. Off: only on phones, because on bigger screens the appointment button is already at the top of the page.",
  "Ελληνικά": "Greek",
  "Αγγλικά": "English",
  "Αυτόματα": "Automatic",
  "Βίντεο MP4": "MP4 video",
  "Βίντεο WebM": "WebM video",
  "Βίντεο MOV": "MOV video",
  "Η φωτογραφία του ιατρού αριστερά, δεξιά ή πάνω από το κείμενο, πλατιά· ή μόνο το κείμενο, χωρίς φωτογραφία· ή «Προσωπική ιστορία»: η φωτογραφία σε κορνίζα, λίγο γερτή, με λεζάντα, δίπλα σε σύντομα κείμενα με μικρούς τίτλους (γράψτε τους στο κείμενο με «### »). Στο κινητό η φωτογραφία και το κείμενο μπαίνουν πάντα το ένα κάτω από το άλλο.":
    "The doctor's photo on the left, on the right, or above the text, wide; or the text alone, without a photo; or “Personal story”: the photo in a frame, slightly tilted, with a caption, beside short texts with small headings (write them in the text with “### ”). On a phone the photo and the text are always one below the other.",
  "Προσωπική ιστορία": "Personal story",
  "Λεζάντα φωτογραφίας": "Photo caption",
  "Μια σύντομη λεζάντα κάτω από τη φωτογραφία, π.χ. «Στο ιατρείο, 2024». Αν μείνει κενή, δεν εμφανίζεται.":
    "A short caption under the photo, e.g. “At the office, 2024”. If left empty, it is not shown.",
  "Ο μεγάλος τίτλος της παρουσίασης του ιατρού. Αν μείνει κενός, δεν εμφανίζεται.":
    "The big title of the doctor's introduction. If it is left empty, it is not shown.",
  "Το κείμενο για τον ιατρό: η πορεία του, η προσέγγισή του. Αν μείνει κενό, δεν εμφανίζεται.":
    "The text about the doctor: their career, their approach. If it is left empty, it is not shown.",
  "Η φωτογραφία του ιατρού, από τα «Πολυμέσα». Όταν πρέπει να κοπεί, μένει ορατό το πάνω μέρος της.":
    "The doctor's photo, from “Media”. When it has to be cropped, its top part stays visible.",
  "Εικονίδια: κάθε υπηρεσία σε κάρτα με το εικονίδιό της. Φωτογραφίες: πάνω από κάθε κάρτα η φωτογραφία της υπηρεσίας, ή το εικονίδιό της όταν δεν έχει φωτογραφία. Σύντομη λίστα: μία γραμμή με το όνομα για κάθε υπηρεσία, σε δύο στήλες. Αναδιπλούμενη λίστα: μία γραμμή για κάθε υπηρεσία με το όνομα και τη σύντομη περιγραφή της· με ένα κλικ ανοίγει και δείχνει τη φωτογραφία της, το κείμενο της σελίδας της και τον σύνδεσμο «Περισσότερα» (ανοιχτή μένει μία κάθε φορά). Φωτογραφίες με τίτλο: μεγάλες φωτογραφίες, τρεις σε κάθε σειρά στον υπολογιστή, με τον τίτλο πάνω στη φωτογραφία· μια υπηρεσία χωρίς φωτογραφία δείχνει ένα απαλό χρωματιστό πλαίσιο. Λίστα με σημάδια: κάθε υπηρεσία σε μία γραμμή με ένα σημάδι και το όνομά της· με ένα πάτημα ανοίγει και δείχνει τη σύντομη περιγραφή της. Σε υπολογιστή μία φωτογραφία μπαίνει δίπλα στη λίστα. Όταν κάποια υπηρεσία έχει «Ομάδα», οι υπηρεσίες χωρίζονται κάτω από τον τίτλο της ομάδας τους. Φωτογραφία και χρώμα: κάθε υπηρεσία σε δύο ίσες κάρτες, τη φωτογραφία της και μια κάρτα σε απαλό χρώμα με το όνομα πάνω και το κείμενο κάτω· η φωτογραφία αλλάζει πλευρά από ζευγάρι σε ζευγάρι. Στο κινητό οι κάρτες μπαίνουν η μία κάτω από την άλλη. Εναλλάξ με φωτογραφία: κάθε υπηρεσία σε μια γραμμή με μια μεγάλη στρογγυλεμένη φωτογραφία και δίπλα το όνομα και λίγες γραμμές· η φωτογραφία αλλάζει πλευρά από γραμμή σε γραμμή. Στο κινητό η φωτογραφία μπαίνει πρώτη. Μωσαϊκό: οι υπηρεσίες σε ίσα τετράγωνα που εναλλάσσονται με σταθερή σειρά, φωτογραφία, απαλό χρώμα και απλό κείμενο· η σειρά των υπηρεσιών αποφασίζει ποια μπαίνει σε ποιο τετράγωνο. Τρία στη σειρά σε υπολογιστή, δύο σε tablet, ένα στο κινητό.":
    "Icons: each service in a card with its icon. Photos: above each card the service's photo, or its icon when it has no photo. Short list: one line with the name for each service, in two columns. Collapsible list: one line for each service with its name and short description; one click opens it and shows its photo, the text of its page and the “More” link (one stays open at a time). Photos with title: large photos, three in each row on a computer, with the title on the photo; a service without a photo shows a soft tinted box. Ticked list: each service on one line with a tick and its name; one press opens it and shows its short description. On a computer a photo sits beside the list. When a service has a “Group”, the services are split under their group's title. Photo and color: each service in two equal cards, its photo and a soft-colored card with the name at the top and the text at the bottom; the photo changes sides from pair to pair. On a phone the cards go one under the other. Alternating with photo: each service on a row with a large rounded photo and beside it the name and a few lines; the photo changes sides from row to row. On a phone the photo comes first. Mosaic: the services in equal squares that take turns in a fixed order, photo, soft color and plain text; the order of the services decides which one goes into which square. Three in a row on a computer, two on a tablet, one on a phone.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Υπηρεσίες». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.":
    "The short line, in capital letters, above the title. If it is left empty, the default “Services” is shown. If the title is left empty, this becomes the title.",
  "Ο μεγάλος τίτλος πάνω από τις κάρτες των υπηρεσιών. Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος, σε μέγεθος τίτλου.":
    "The big title above the service cards. If it is left empty, the top line is shown in its place, in title size.",
  "Προεπιλεγμένο εικονίδιο": "Default icon",
  "Το εικονίδιο στην κάρτα κάθε υπηρεσίας που δεν έχει δικό της, από τα «Πολυμέσα». Αν μείνει κενό, αυτές οι κάρτες εμφανίζονται χωρίς εικονίδιο.":
    "The icon on the card of every service that has none of its own, from “Media”. If empty, those cards show without an icon.",
  "Πόσες εμφανίζονται": "How many show",
  "Πόσες υπηρεσίες δείχνει η ενότητα, οι πρώτες της λίστας, π.χ. 6 στην αρχική σελίδα· από κάτω μπαίνει τότε ο σύνδεσμος «Όλες οι υπηρεσίες», αν ο ιστότοπος έχει σελίδα «Υπηρεσίες». Αν μείνει κενό, εμφανίζονται όλες.":
    "How many services the section shows, the first ones of the list, for example 6 on the home page; the “All services” link then goes below, if the site has a “Services” page. If it is left empty, all of them are shown.",
  "Οι υπηρεσίες είναι κοινές για όλο τον ιστότοπο· αλλάζουν με «Επεξεργασία υπηρεσιών…» πιο κάτω ή από «Ρυθμίσεις ιστότοπου → Ιατρείο».":
    "The services are shared by the whole site; change them with “Edit services…” below or in “Site settings → Office”.",
  "Βίντεο κάτω: ο τίτλος και το κείμενο στο κέντρο, πάνω από το βίντεο. Δίπλα-δίπλα: σε μεγάλη οθόνη ο τίτλος και το κείμενο αριστερά και το βίντεο δεξιά· στο κινητό το ένα κάτω από το άλλο.":
    "Video below: the title and the text in the center, above the video. Side by side: on a large screen the title and the text on the left and the video on the right; on a phone one below the other.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Γνωρίστε τον ιατρό». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.":
    "The short line, in capital letters, above the title. If it is left empty, the default “Meet the doctor” is shown. If the title is left empty, this becomes the title.",
  "Χωρίς υπέρτιτλο": "No top line",
  "Όταν είναι ενεργό, δεν εμφανίζεται καθόλου υπέρτιτλος, ούτε η προεπιλεγμένη φράση «Γνωρίστε τον ιατρό». Αν και ο τίτλος μείνει κενός, η ενότητα δεν έχει καθόλου επικεφαλίδα.":
    "When this is on, no top line is shown at all, not even the default “Meet the doctor”. If the title is also left empty, the section has no heading at all.",
  "Ο μεγάλος τίτλος της ενότητας, π.χ. «Μια εισαγωγή». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος, σε μέγεθος τίτλου.":
    "The big title of the section, for example “An introduction”. If it is left empty, the top line is shown in its place, in title size.",
  "Λίγες προτάσεις κάτω από τον τίτλο, π.χ. τι θα δει ο επισκέπτης στο βίντεο. Αφήστε μια κενή γραμμή για νέα παράγραφο. Αν μείνει κενό, δεν εμφανίζεται.":
    "A few sentences below the title, for example what the visitor will see in the video. Leave an empty line for a new paragraph. If it is left empty, it is not shown.",
  "Περιγραφή βίντεο": "Video description",
  "Σύντομη περιγραφή του βίντεο για όσους δεν το βλέπουν, π.χ. «Ο ιατρός συστήνεται». Αν μείνει κενή, χρησιμοποιείται το «Εισαγωγικό βίντεο: όνομα ιατρού»· σε έγγραφο χωρίς ιατρό, ο τίτλος της ενότητας.":
    "A short description of the video for people who cannot see it, for example “The doctor introduces themselves”. If it is left empty, “Intro video: doctor's name” is used; on a document without a doctor, the section's title.",
  "αρχείο βίντεο": "video file",
  "Αρχεία βίντεο": "Video files",
  "Τα αρχεία του βίντεο δεν ανεβαίνουν από τον επεξεργαστή: τα τοποθετεί στα αρχεία του ιστότοπου ο διαχειριστής του, που σας δίνει και τη διαδρομή καθενός· μέχρι τότε η ενότητα δεν εμφανίζεται. Εδώ δηλώνετε το ίδιο βίντεο σε ένα ή περισσότερα μεγέθη, με οποιαδήποτε σειρά. Όταν ο επισκέπτης πατήσει αναπαραγωγή, φορτώνεται ΜΟΝΟ ένα από αυτά, ανάλογα με το πλάτος του παίκτη και τη σύνδεσή του. Αν δεν υπάρχει κανένα έγκυρο αρχείο, η ενότητα δεν εμφανίζεται καθόλου.":
    "The video files are not uploaded from the editor: the site's administrator places them in the site's files and gives you the path of each one; until then the section is not shown. Here you list the same video in one or more sizes, in any order. When the visitor presses play, ONLY one of them is loaded, depending on the player's width and the connection. If there is no valid file, the section is not shown at all.",
  "Διαδρομή βίντεο": "Video path",
  "Πού βρίσκεται το αρχείο: μια διαδρομή που ξεκινά με /, π.χ. /images/video/intro-720.mp4 (αρχείο του φακέλου public — μόνο εκεί το βίντεο παίζει σε Safari και iPhone), ή μια διαδρομή των «Πολυμέσων» (content/media/…).":
    "Where the file is: a path that starts with /, for example /images/video/intro-720.mp4 (a file in the public folder — only there does the video play on Safari and iPhone), or a path in “Media” (content/media/…).",
  "Τύπος αρχείου": "File type",
  "Τι είδους βίντεο είναι το αρχείο. Το «Αυτόματα» αρκεί όταν το όνομά του τελειώνει σε .mp4, .m4v ή .webm· για αρχείο .mov διαλέξτε MOV.":
    "What kind of video the file is. “Automatic” is enough when its name ends in .mp4, .m4v or .webm; for a .mov file choose MOV.",
  "Πλάτος αρχείου (pixel)": "File width (pixels)",
  "Το πλάτος του βίντεο σε pixel, π.χ. 1280 για το αρχείο 720p. Με βάση αυτό επιλέγεται το κατάλληλο αρχείο. Γράψτε πάντα το πραγματικό πλάτος του αρχείου και μην αφήνετε το πεδίο κενό: ένα αρχείο χωρίς πλάτος αγνοείται.":
    "The video's width in pixels, for example 1280 for a 720p file. The right file is chosen from it. Always write the file's real width and do not leave the field empty: a file without a width is ignored.",
  "εικόνα": "image",
  "Εξώφυλλο": "Cover",
  "Το ακίνητο κάδρο που φαίνεται πριν πατηθεί η αναπαραγωγή, σε ένα ή περισσότερα πλάτη· ο περιηγητής παίρνει το κατάλληλο. Αν δεν υπάρχει, εμφανίζεται μόνο το κουμπί αναπαραγωγής.":
    "The still frame shown before play is pressed, in one or more widths; the browser takes the right one. If there is none, only the play button is shown.",
  "Διαδρομή εικόνας": "Image path",
  "Όπως στα αρχεία βίντεο: μια διαδρομή που ξεκινά με /, π.χ. /images/video/intro-poster.webp, ή μια διαδρομή των «Πολυμέσων» (content/media/…).":
    "As for the video files: a path that starts with /, for example /images/video/intro-poster.webp, or a path in “Media” (content/media/…).",
  "Πλάτος εικόνας (pixel)": "Image width (pixels)",
  "Το πλάτος αυτής της εικόνας σε pixel, π.χ. 640. Γράψτε πάντα το πραγματικό πλάτος και μην αφήνετε το πεδίο κενό: μια εικόνα χωρίς πλάτος αγνοείται.":
    "The width of this image in pixels, for example 640. Always write the real width and do not leave the field empty: an image without a width is ignored.",
  "Πλάτος βίντεο (pixel)": "Video width (pixels)",
  "Το πλάτος του βίντεο σε pixel, π.χ. 1920. Μαζί με το ύψος ορίζει το σχήμα του παίκτη πριν φορτώσει οτιδήποτε· αν λείπει το ένα από τα δύο, το σχήμα είναι 16:9.":
    "The video's width in pixels, for example 1920. Together with the height it sets the player's shape before anything loads; if one of the two is missing, the shape is 16:9.",
  "Ύψος βίντεο (pixel)": "Video height (pixels)",
  "Το ύψος του βίντεο σε pixel, π.χ. 1080. Ισχύει μόνο μαζί με το πλάτος· αν λείπει το ένα από τα δύο, το σχήμα είναι 16:9.":
    "The video's height in pixels, for example 1080. It counts only together with the width; if one of the two is missing, the shape is 16:9.",
  "αρχείο υποτίτλων": "subtitle file",
  "Υπότιτλοι": "Subtitles",
  "Οι υπότιτλοι του βίντεο, ένα αρχείο WebVTT (.vtt) για κάθε γλώσσα. Όπως τα αρχεία βίντεο, τα τοποθετεί ο διαχειριστής του ιστότοπου και σας δίνει τη διαδρομή τους. Το κείμενο των υποτίτλων χρειάζεται την έγκριση του ιατρού. Αν δεν υπάρχει κανένα, το βίντεο παίζει χωρίς υπότιτλους.":
    "The video's subtitles, one WebVTT (.vtt) file for each language. Like the video files, the site's administrator places them and gives you their path. The subtitle text needs the doctor's approval. If there are none, the video plays without subtitles.",
  "Υπάρχει ήδη αρχείο υποτίτλων για αυτή τη γλώσσα. Η γραμμή δεν θα χρησιμοποιηθεί· αλλάξτε τη γλώσσα ή αφαιρέστε τη.":
    "There is already a subtitle file for this language. This row will not be used. Change the language or remove it.",
  "Γλώσσα υποτίτλων": "Subtitle language",
  "Η γλώσσα στην οποία είναι γραμμένοι οι υπότιτλοι αυτού του αρχείου.":
    "The language the subtitles of this file are written in.",
  "Διαδρομή υποτίτλων": "Subtitle path",
  "Πού βρίσκεται το αρχείο: μια διαδρομή που ξεκινά με /, π.χ. /images/video/intro.el.vtt.":
    "Where the file is: a path that starts with /, for example /images/video/intro.el.vtt.",
  "Το κείμενο ενός κουμπιού κάτω από το εισαγωγικό κείμενο, π.χ. «Βιογραφικό». Εμφανίζεται μόνο μαζί με τη «Διεύθυνση κουμπιού»· αν μείνει κενό, το κουμπί δεν εμφανίζεται.":
    "The text of a button below the intro text, for example “CV”. It is shown only together with the “Button address”; if it is left empty, the button is not shown.",
  "Το κείμενο ενός κουμπιού κάτω από το κείμενο, π.χ. «Πλήρες βιογραφικό». Εμφανίζεται μόνο μαζί με τη «Διεύθυνση κουμπιού»· αν μείνει κενό, το κουμπί δεν εμφανίζεται.":
    "The text of a button below the text, for example “Full biography”. It is shown only together with the “Button address”; if it is left empty, the button is not shown.",
  "Διεύθυνση κουμπιού": "Button address",
  "Πού οδηγεί το κουμπί: διαλέξτε μια σελίδα του ιστότοπου ή «Εξωτερικός σύνδεσμος» για μια διεύθυνση που γράφετε εσείς. Αν μείνει «— καμία —», το κουμπί δεν εμφανίζεται.":
    "Where the button leads: choose a page of the site, or “External link” for an address you type yourself. If it stays “— none —”, the button is not shown.",
  "Κουμπί DoctorAnytime": "DoctorAnytime button",

  // practice.ts
  "Ο τίτλος πάνω από τις σπουδές, π.χ. «Σπουδές».": "The title above the education, for example “Education”.",
  "Εμπειρία": "Experience",
  "Ο τίτλος πάνω από την επαγγελματική εμπειρία.": "The title above the professional experience.",
  "Συνεργασίες": "Collaborations",
  "Ο τίτλος πάνω από τις συνεργασίες με νοσοκομεία και κλινικές.":
    "The title above the collaborations with hospitals and clinics.",
  "Σύλλογοι": "Associations",
  "Ο τίτλος πάνω από τις συμμετοχές σε επιστημονικούς συλλόγους.":
    "The title above the memberships of scientific societies.",
  "Δημοσιεύσεις": "Publications",
  "Ο τίτλος πάνω από τις ακαδημαϊκές δημοσιεύσεις.": "The title above the academic publications.",
  "Ο τίτλος πάνω από τις ξένες γλώσσες, π.χ. «Ξένες γλώσσες».":
    "The title above the foreign languages, for example “Foreign languages”.",
  "Χρονολόγιο": "Timeline",
  "Ετικέτες": "Tags",
  "Λίστα ελέγχου": "Checklist",
  "Εμφάνιση λίστας": "List style",
  "Χρονολόγιο: κάθε ομάδα του βιογραφικού κάτω από την προηγούμενη, με μια κάθετη γραμμή. Δύο στήλες: οι ίδιες ομάδες δίπλα δίπλα σε tablet και υπολογιστή· στο κινητό μένει μία στήλη. Σύντομη λίστα: μία γραμμή για κάθε εγγραφή, για μεγάλα βιογραφικά.":
    "Timeline: each group of the CV below the previous one, along a vertical line. Two columns: the same groups side by side on tablets and computers; on a phone it stays one column. Short list: one line for each entry, for long CVs.",
  "Ο μεγάλος τίτλος του βιογραφικού. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Βιογραφικό & καριέρα».":
    "The big title of the CV. If it is left empty, the default “CV & career” is shown.",
  "Τίτλοι ομάδων": "Group titles",
  "Οι τίτλοι πάνω από κάθε ομάδα του βιογραφικού. Ένας τίτλος που μένει κενός δεν εμφανίζεται· η ομάδα εμφανίζεται κανονικά χωρίς αυτόν.":
    "The titles above each group of the CV. A title that is left empty is not shown; the group is shown normally without it.",
  "Ετικέτα μητρώου": "Registration label",
  "Το κείμενο πριν τον αριθμό μητρώου, στο τέλος του βιογραφικού, π.χ. «Αρ. Μητρώου Ιατρικού Συλλόγου» (χωρίς άνω-κάτω τελεία). Αν μείνει κενό, ο αριθμός δεν εμφανίζεται εδώ. Ο ίδιος ο αριθμός ορίζεται στα στοιχεία του ιατρείου. Αν η ίδια σελίδα έχει και την ενότητα «Τίτλοι / Πιστοποιήσεις», που δείχνει επίσης τον αριθμό, αφήστε το κενό για να μην εμφανίζεται δύο φορές.":
    "The text before the registration number, at the end of the CV, for example “Medical Association Registration No.” (without a colon). If it is left empty, the number is not shown here. The number itself is set in the office details. If the same page also has the “Titles / Certifications” section, which also shows the number, leave this empty so it is not shown twice.",
  "Σύμπτυξη ομάδων": "Collapse groups",
  "Όταν είναι ενεργό, κάθε ομάδα δείχνει τις πρώτες 6 εγγραφές της· οι υπόλοιπες εμφανίζονται όταν ο επισκέπτης πατήσει «Εμφάνιση όλων».":
    "When it is on, each group shows its first 6 entries; the rest appear when the visitor presses “Show all”.",
  "Οι εγγραφές του βιογραφικού, οι γλώσσες και ο αριθμός μητρώου είναι κοινά για όλο τον ιστότοπο. Τις εγγραφές τις αλλάζετε στη φόρμα πιο κάτω· τις γλώσσες και τον αριθμό μητρώου από «Ρυθμίσεις ιστότοπου → Ιατρείο».":
    "The CV entries, the languages and the registration number are shared by the whole site. Change the entries in the form below; change the languages and the registration number under “Site settings → Office”.",
  "Χρονολόγιο: οι τίτλοι σπουδών ο ένας κάτω από τον άλλο, με μια κάθετη γραμμή. Κάρτες: κάθε τίτλος σε δικό του πλαίσιο, δύο σε κάθε σειρά από το tablet και πάνω.":
    "Timeline: the qualifications one below the other, along a vertical line. Cards: each qualification in its own frame, two to a row from tablets up.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Διαπιστεύσεις».":
    "The short line, in capital letters, above the title. If it is left empty, the default “Credentials” is shown.",
  "Ο μεγάλος τίτλος πάνω από τους τίτλους σπουδών. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Σπουδές & εμπειρία».":
    "The big title above the qualifications. If it is left empty, the default “Education & experience” is shown.",
  "Η ετικέτα πριν από τον αριθμό μητρώου, π.χ. «Αρ. Μητρώου Ιατρικού Συλλόγου». Αν μείνει κενή, εμφανίζεται μόνο ο αριθμός. Ο ίδιος ο αριθμός προέρχεται από τα στοιχεία του ιατρείου.":
    "The label before the registration number, for example “Medical Association Registration No.”. If it is left empty, only the number is shown. The number itself comes from the office details.",
  "Ετικέτα γλωσσών": "Languages label",
  "Η ετικέτα πριν από τις γλώσσες, π.χ. «Γλώσσες». Αν μείνει κενή, εμφανίζονται μόνο οι γλώσσες. Οι ίδιες οι γλώσσες προέρχονται από τα στοιχεία του ιατρείου.":
    "The label before the languages, for example “Languages”. If it is left empty, only the languages are shown. The languages themselves come from the office details.",
  "Οι τίτλοι και οι πιστοποιήσεις, ο αριθμός μητρώου και οι γλώσσες είναι κοινά για όλο τον ιστότοπο. Τους τίτλους και τις πιστοποιήσεις τα αλλάζετε στη φόρμα πιο κάτω· τον αριθμό μητρώου και τις γλώσσες από «Ρυθμίσεις ιστότοπου → Ιατρείο».":
    "The qualifications and certificates, the registration number and the languages are shared by the whole site. Change the qualifications and certificates in the form below; change the registration number and the languages under “Site settings → Office”.",
  "Ως ετικέτες στο κέντρο ή ως λίστα σε μία ή δύο στήλες, με ένα σημάδι ελέγχου μπροστά από τον κάθε τομέα. Ή οι τομείς ως ετικέτες δίπλα στο πορτρέτο του ιατρού, με το όνομα και την ειδικότητα από κάτω· κάθε ετικέτα με το ίδιο όνομα με μια σελίδα υπηρεσίας ανοίγει αυτή τη σελίδα. Στο κινητό το πορτρέτο εμφανίζεται πρώτο.":
    "As tags in the center, or as a list in one or two columns, with a tick mark before each area. Or the topics as tags beside the doctor's portrait, with the name and the specialty under it; each tag with the same name as a service page opens that page. On a phone the portrait shows first.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Εξειδίκευση».":
    "The short line, in capital letters, above the title. If it is left empty, the default “Expertise” is shown.",
  "Ο μεγάλος τίτλος πάνω από τους τομείς εξειδίκευσης. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Σχετική εμπειρία».":
    "The big title above the fields of expertise. If it is left empty, the default “Relevant experience” is shown.",
  "Οι τομείς εξειδίκευσης είναι κοινοί για όλο τον ιστότοπο. Προσθέστε ή αλλάξτε τους στη φόρμα πιο κάτω ή από «Ρυθμίσεις ιστότοπου → Ιατρείο».":
    "The fields of expertise are shared by the whole site. Add or change them in the form below or under “Site settings → Office”.",
  "Ως ετικέτες στο κέντρο ή ως λίστα σε μία ή δύο στήλες, με ένα σημάδι ελέγχου μπροστά από το κάθε ταμείο. Ή ως μία λεπτή λωρίδα: ο τίτλος, τα ονόματα των ταμείων σε μία σειρά (στο κινητό κυλούν οριζόντια) και ένα κουμπί.":
    "As tags in the center, or as a list in one or two columns, with a tick mark before each fund. Or as one slim strip: the title, the funds' names in one row (on a phone they scroll sideways) and one button.",
  "Λωρίδα με ονόματα": "Strip with names",
  "Το κείμενο του κουμπιού στη λωρίδα, π.χ. «Κλείστε ραντεβού». Εμφανίζεται μόνο μαζί με τη «Διεύθυνση κουμπιού».":
    "The text of the button on the strip, e.g. “Book an appointment”. It shows only together with the “Button address”.",
  "Πού οδηγεί το κουμπί, π.χ. η σελίδα επικοινωνίας ή ραντεβού του ιατρείου. Αν μείνει «— καμία —», το κουμπί δεν εμφανίζεται.":
    "Where the button leads, e.g. the office's contact or appointment page. If left at “— none —”, the button is not shown.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Ασφάλιση».":
    "The short line, in capital letters, above the title. If it is left empty, the default “Insurance” is shown.",
  "Ο μεγάλος τίτλος πάνω από τα ασφαλιστικά ταμεία. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Αποδεκτοί φορείς / ασφάλειες».":
    "The big title above the insurance funds. If it is left empty, the default “Accepted insurers / funds” is shown.",
  "Τιμοκατάλογος": "Price list",
  "Προαιρετικά, οι τιμές των υπηρεσιών, σε πίνακα κάτω από τα ασφαλιστικά ταμεία. Μια γραμμή χωρίς όνομα υπηρεσίας δεν εμφανίζεται. Αν το ιατρείο δεν δέχεται ασφάλειες, η ενότητα δείχνει μόνο τον πίνακα, με τίτλο τον «Τίτλο τιμοκαταλόγου» αντί για τον τίτλο των ασφαλειών.":
    "Optional: the prices of the services, in a table below the insurance funds. A row without a service name is not shown. If the office does not accept insurance, the section shows only the table, with the “Price list title” instead of the insurance title.",
  "υπηρεσία": "service",
  "Υπηρεσία": "Service",
  "Το όνομα της υπηρεσίας, π.χ. «Πρώτη επίσκεψη».": "The name of the service, for example “First visit”.",
  "Τιμή": "Price",
  "Η τιμή όπως θα εμφανίζεται, π.χ. «50 €» ή «από 80 €».":
    "The price as it will be shown, for example “€50” or “from €80”.",
  "Τίτλος τιμοκαταλόγου": "Price list title",
  "Ο τίτλος πάνω από τον πίνακα τιμών. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Τιμοκατάλογος».":
    "The title above the price table. If it is left empty, the default “Fees” is shown (“Τιμοκατάλογος” on the Greek page).",
  "Σημείωση τιμών": "Price note",
  "Μια σύντομη σημείωση κάτω από τον πίνακα, π.χ. «Οι τιμές περιλαμβάνουν ΦΠΑ.». Αν μείνει κενή, δεν εμφανίζεται.":
    "A short note below the table, for example “Prices include VAT.”. If it is left empty, it is not shown.",
  "Τα ασφαλιστικά ταμεία είναι κοινά για όλο τον ιστότοπο. Προσθέστε ή αλλάξτε τα στη φόρμα πιο κάτω ή από «Ρυθμίσεις ιστότοπου → Ιατρείο».":
    "The insurance funds are shared by the whole site. Add or change them in the form below or under “Site settings → Office”.",

  // site.ts
  "Μόνο σελίδες": "Pages only",
  "Και υπηρεσίες": "And services",
  "Όνομα αριστερά": "Name on the left",
  "Λογότυπο κέντρο": "Logo in center",
  "Πλαϊνό": "Side",
  "Μπάρα": "Bar",
  "Καρτέλες": "Tabs",
  "Πάνω μπάρα": "Top bar",
  "Αυτόματα, όπου χωράει": "Automatic, where it fits",
  "Ποτέ (μόνο το λογότυπο)": "Never (logo only)",
  "ομάδα": "group",
  "Ομάδα μενού {number} (χωρίς τίτλο: δεν εμφανίζεται)": "Menu group {number} (no title: not shown)",
  "Η ομάδα αυτή δεν έχει ελληνικό τίτλο, οπότε δεν εμφανίζεται στο μενού, ούτε οι σελίδες της. Γράψτε τον τίτλο της από «Ρυθμίσεις ιστότοπου → Κεφαλίδα & υποσέλιδο».":
    "This group has no Greek title, so it is not shown in the menu, and neither are its pages. Write its title under “Site settings → Header & footer”.",
  "Το κουμπί «{label}» δεν θα εμφανιστεί χωρίς σύνδεσμο. Γράψτε τον στο «Σύνδεσμος κουμπιού» ή στο «Σύνδεσμος DoctorAnytime».":
    "The button “{label}” will not be shown without a link. Write the link in “Button link” or in “DoctorAnytime link”.",
  "Όχι": "No",
  "Με ποντίκι": "With mouse",
  "Πάντα": "Always",
  "Σε όλες τις σελίδες": "On every page",
  "Μόνο αρχική και επικοινωνία": "Home and contact only",
  "Πληροφορία": "Information",
  "Προειδοποίηση": "Warning",
  "Η ανακοίνωση είναι ενεργή αλλά δεν έχει ελληνικό μήνυμα, οπότε δεν θα εμφανιστεί.":
    "The announcement is on but has no Greek message, so it will not be shown.",
  "Η λήξη είναι πριν από την έναρξη, οπότε η ανακοίνωση δεν θα εμφανιστεί ποτέ.":
    "The end date is before the start date, so the announcement will never be shown.",
  "Η ημερομηνία λήξης έχει περάσει, οπότε η ανακοίνωση δεν εμφανίζεται πια.":
    "The end date has passed, so the announcement is no longer shown.",
  "Κλήση": "Call",
  "Η μπάρα είναι ενεργή αλλά δεν έχει επιλεγμένο κουμπί, οπότε δεν θα φανεί τίποτα.":
    "The bar is on but no button is chosen, so nothing will show.",
  "ανακατεύθυνση": "redirect",
  "Ανακατεύθυνση {number}": "Redirect {number}",
  "{who}: συμπληρώστε και την παλιά και τη νέα διαδρομή — μια γραμμή με κενό πεδίο δεν λειτουργεί.":
    "{who}: fill in both the old and the new path. A row with an empty field does not work.",
  "{who}: η παλιά διαδρομή πρέπει να ξεκινά με «/», π.χ. /el/palia-selida.":
    "{who}: the old path must start with “/”, for example /el/old-page.",
  "{who}: η νέα διαδρομή πρέπει να ξεκινά με «/», π.χ. /el/nea-selida, ή με «https://» — αλλιώς η ανακατεύθυνση δεν λειτουργεί.":
    "{who}: the new path must start with “/”, for example /el/new-page, or with “https://”. Otherwise the redirect does not work.",
  "{who}: οι διαδρομές δεν πρέπει να έχουν κενά διαστήματα.": "{who}: the paths must not contain spaces.",
  "{who}: η παλιά και η νέα διαδρομή είναι η ίδια — η ανακατεύθυνση γυρίζει στον εαυτό της και δεν θα λειτουργήσει.":
    "{who}: the old and the new path are the same. The redirect loops back on itself and will not work.",
  "{who}: η παλιά διαδρομή «{from}» υπάρχει ήδη στην ανακατεύθυνση {earlier} — θα ισχύσει μόνο η πρώτη.":
    "{who}: the old path “{from}” is already used by redirect {earlier}. Only the first one will apply.",
  "{who}: η παλιά διαδρομή μπορεί να έχει μόνο ένα «*» — με περισσότερα η ανακατεύθυνση δεν λειτουργεί.":
    "{who}: the old path can have only one “*”. With more, the redirect does not work.",
  "{who}: κάθε «:όνομα» της παλιάς διαδρομής πρέπει να υπάρχει μία φορά — με το ίδιο όνομα δύο φορές η ανακατεύθυνση δεν λειτουργεί.":
    "{who}: each “:name” of the old path must appear once. With the same name twice, the redirect does not work.",
  "{who}: η παλιά διαδρομή «{from}» καλύπτει τη διεύθυνση του επεξεργαστή («{path}»), που δεν θα άνοιγε πια — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή.":
    "{who}: the old path “{from}” covers the editor's address (“{path}”), which would no longer open. Publishing will not succeed until you change the path.",
  "{who}: η παλιά διαδρομή «{from}» καλύπτει τα αρχεία του ίδιου του ιστότοπου (φάκελος «{path}»), χωρίς τα οποία οι σελίδες και ο επεξεργαστής δεν λειτουργούν — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή.":
    "{who}: the old path “{from}” covers the site's own files (folder “{path}”), without which the pages and the editor do not work. Publishing will not succeed until you change the path.",
  "{who}: η παλιά διαδρομή «{from}» καλύπτει και τη σελίδα «{path}», που λειτουργεί — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή.":
    "{who}: the old path “{from}” also covers the page “{path}”, which works. Publishing will not succeed until you change the path.",
  "{who}: η παλιά διαδρομή «{from}» είναι σελίδα του ιστότοπου που λειτουργεί — η δημοσίευση δεν θα πετύχει μέχρι να αλλάξετε τη διαδρομή ή να απενεργοποιήσετε τη σελίδα.":
    "{who}: the old path “{from}” is a page of the site that works. Publishing will not succeed until you change the path or turn the page off.",

  // contrast.ts
  "Φωτεινό θέμα": "Light theme",
  "{mode}: το χρώμα {name} («{value}») δεν είναι έγκυρο χρώμα — διαλέξτε το ξανά.":
    "{mode}: the color {name} (“{value}”) is not a valid color. Choose it again.",
  "{mode}: το περίγραμμα πεδίων (--input) έχει αντίθεση {ratio}:1 πάνω σε {behind} — χρειάζεται τουλάχιστον {needed}:1.":
    "{mode}: the field border (--input) has a contrast of {ratio}:1 on {behind}. It needs at least {needed}:1.",
  "{mode}: το χρώμα σφάλματος (--destructive) έχει αντίθεση {ratio}:1 πάνω σε {behind} — χρειάζεται τουλάχιστον {needed}:1.":
    "{mode}: the error color (--destructive) has a contrast of {ratio}:1 on {behind}. It needs at least {needed}:1.",
  "{mode}: --{name} έχει αντίθεση {ratio}:1 πάνω σε {behind} — χρειάζεται τουλάχιστον {needed}:1.":
    "{mode}: --{name} has a contrast of {ratio}:1 on {behind}. It needs at least {needed}:1.",

  // editor-crumbs.ts
  "Οι ιστότοποί μου": "My sites",
  "Σελίδα «{page}»": "Page “{page}”",

  // shared nouns (once editor-finder.ts's place kinds)
  "Σελίδα": "Page",
  "Ενότητα": "Section",
  "Ρυθμίσεις ιστότοπου": "Site settings",

  // editor-shortcuts.ts
  "Διπλότυπο ενότητας": "Duplicate section",
  "Απόκρυψη / Εμφάνιση": "Hide / Show",
  "Ακύρωση επιλογής": "Deselect",
  "Αναζήτηση": "Search",

  // editor-style.ts
  "Τίτλοι": "Headings",
  "Κείμενο": "Text",
  "Τίτλος 1": "Heading 1",
  "Τίτλος 2": "Heading 2",
  "Τίτλος 3": "Heading 3",
  "Υπέρτιτλος": "Top line",
  "Το χρώμα «{name}» αφαιρέθηκε.": "The color “{name}” was removed.",
  "Το στυλ κειμένου «{style}» δεν έχει πια δικό του χρώμα.": "The text style “{style}” no longer has its own color.",
  "Τα στυλ κειμένου {styles} δεν έχουν πια δικό τους χρώμα.":
    "The text styles {styles} no longer have their own color.",
  "Η γραμματοσειρά «{name}» αφαιρέθηκε.": "The font “{name}” was removed.",
  "Το στυλ κειμένου «{style}» δεν έχει πια δική του γραμματοσειρά.":
    "The text style “{style}” no longer has its own font.",
  "Τα στυλ κειμένου {styles} δεν έχουν πια δική τους γραμματοσειρά.":
    "The text styles {styles} no longer have their own font.",

  // field-checks.ts
  "Μέχρι να διορθωθεί, το πεδίο δεν αποθηκεύεται.": "Until this is fixed, this field is not saved.",
  "Ο σύνδεσμος πρέπει να είναι πλήρης διεύθυνση που αρχίζει με https:// (π.χ. https://www.facebook.com/iatreio).":
    "The link must be a full address that starts with https:// (for example https://www.facebook.com/doctorsoffice).",
  "Γράψτε ώρα στη μορφή ΩΩ:ΛΛ, π.χ. 09:00.": "Write the time as HH:MM, for example 09:00.",
  "Δεν μοιάζει με διεύθυνση email (π.χ. info@iatreio.gr).":
    "This does not look like an email address (for example info@doctorsoffice.com).",
  "Δεν μοιάζει με αριθμό τηλεφώνου (π.χ. 210 1234567 ή +30 210 1234567).":
    "This does not look like a phone number (for example 210 1234567 or +30 210 1234567).",
  "Δεν μοιάζει με αριθμό κινητού (π.χ. 6912345678 ή +30 691 234 5678).":
    "This does not look like a mobile number (for example 6912345678 or +30 691 234 5678).",
  "Γράψτε μόνο το όνομα του ιστότοπου, π.χ. www.iatreio.gr, χωρίς https://, κάθετους ή κενά.":
    "Write only the site's address, for example www.doctorsoffice.com, without https://, slashes or spaces.",
  "Το αναγνωριστικό της φόρμας θέλει λατινικά γράμματα, ψηφία, «-» ή «_», χωρίς κενά, π.χ. contact.":
    "The form code needs Latin letters, digits, “-” or “_”, with no spaces, for example contact.",
  "Το αναγνωριστικό θέλει λατινικά πεζά γράμματα και ψηφία, με μία παύλα ανάμεσά τους (π.χ. prostate-exam), και όχι όνομα που δεν επιτρέπεται στα Windows, όπως aux ή con.":
    "The code needs lowercase Latin letters and digits, with a single dash between words (for example prostate-exam), and not a name Windows does not allow, such as aux or con.",
  "Ένας ελληνικός ταχυδρομικός κώδικας γράφεται με 5 ψηφία, 3 και 2, π.χ. 115 28.":
    "A Greek postal code is 5 digits, written 3 and 2, e.g. 115 28.",
  "Αυτός ο σύνδεσμος δεν θα χρησιμοποιηθεί στον ιστότοπο. Γράψτε μια σελίδα του ιστότοπου που αρχίζει με / (π.χ. /contact) ή μια πλήρη διεύθυνση με https://, mailto: ή tel:.":
    "The site will not use this link. Write a page of the site that starts with / (for example /contact), or a full address with https://, mailto: or tel:.",
  "Αυτή η διεύθυνση δεν θα χρησιμοποιηθεί για τον χάρτη. Γράψτε μόνο το src από το Google Maps (Κοινοποίηση → Ενσωμάτωση χάρτη), που αρχίζει με https://www.google.com/maps/embed.":
    "The site will not use this address for the map. Write only the src from Google Maps (Share → Embed a map), which starts with https://www.google.com/maps/embed.",
  "Γράψτε μόνο το src (τη διεύθυνση μέσα στα εισαγωγικά), όχι ολόκληρο τον κώδικα <iframe>.":
    "Write only the src (the address inside the quotation marks), not the whole <iframe> code.",
  "Αυτή η διεύθυνση δεν θα χρησιμοποιηθεί για το βίντεο. Γράψτε σύνδεσμο YouTube ή Vimeo με https:// ή αρχείο από τα «Πολυμέσα» (content/media/…).":
    "The site will not use this address for the video. Write a YouTube or Vimeo link with https://, or a file from “Media” (content/media/…).",
  "Χωρίς {platform} όλοι οι σύνδεσμοι γράφουν το ίδιο κείμενο. Γράψτε π.χ. «Όλες οι κριτικές στο {platform}».":
    "Without {platform} every link shows the same text. Write for example “All reviews on {platform}”.",
  "Το ΑΦΜ έχει 9 ψηφία, χωρίς κενά ή γράμματα (π.χ. 123456789).":
    "A tax ID (ΑΦΜ) has 9 digits, with no spaces or letters (for example 123456789).",
  "Αυτό το ΑΦΜ δεν φαίνεται σωστό. Ελέγξτε τα ψηφία.": "This tax ID (ΑΦΜ) does not look right. Check the digits.",
  "Ο αριθμός ΓΕΜΗ έχει συνήθως 12 ψηφία, χωρίς κενά ή γράμματα.":
    "A GEMI number (ΓΕΜΗ) usually has 12 digits, with no spaces or letters.",

  // field-spec-helpers.ts
  "Η φωτογραφία δεν έχει περιγραφή για άτομα με προβλήματα όρασης.":
    "This photo has no description for people with poor eyesight.",
  "1 φωτογραφία δεν έχει περιγραφή για άτομα με προβλήματα όρασης.":
    "1 photo has no description for people with poor eyesight.",
  "{count} φωτογραφίες δεν έχουν περιγραφή για άτομα με προβλήματα όρασης.":
    "{count} photos have no description for people with poor eyesight.",

  // form-usage.ts
  "σελίδα «{name}»": "page “{name}”",
  "κοινή ενότητα «{name}»": "shared section “{name}”",
  "ενότητα χωρίς θέση": "unplaced section",
  "Εμφανίζεται σε: {places}· εκεί δεν θα εμφανίζεται πια καμία φόρμα.":
    "It is shown in: {places}. No form will be shown there any more.",
  "Η φόρμα «{name}» αφαιρείται μαζί με τα πεδία της.{blank} Αμέσως μετά μπορείτε να την επαναφέρετε με «Αναίρεση».":
    "The form “{name}” is removed together with its fields.{blank} Right afterwards you can bring it back with “Undo”.",
  "Η φόρμα δεν εμφανίζεται ακόμη σε καμία ενότητα «Φόρμα επικοινωνίας» ή «Σύνθεση».":
    "The form is not shown in any “Contact form” or “Composition” section yet.",
  "Η φόρμα εμφανίζεται σε: {places}. Ο κωδικός της («Για προχωρημένους») δεν αλλάζει όσο χρησιμοποιείται· για να τον αλλάξετε, διαλέξτε πρώτα άλλη φόρμα σε αυτές τις ενότητες.":
    "The form is shown in: {places}. Its code (“Advanced”) cannot change while it is in use. To change it, first choose another form in those sections.",

  // history.ts
  "πριν από 1 λεπτό": "1 minute ago",
  "πριν από {count} λεπτά": "{count} minutes ago",
  "πριν από 1 ώρα": "1 hour ago",
  "πριν από {count} ώρες": "{count} hours ago",
  "πριν από 1 ημέρα": "1 day ago",
  "πριν από {count} ημέρες": "{count} days ago",
  "μόλις τώρα": "just now",
  "Αυτή η έκδοση δεν είναι συμβατή με την τρέχουσα δομή περιεχομένου του ιστότοπου και δεν μπορεί να επαναφερθεί αυτόματα. Το τρέχον πρόχειρο δεν άλλαξε.":
    "This version does not match the site's current structure and cannot be restored automatically. The current draft did not change.",
  "Η φόρτωση του ιστορικού απέτυχε ({message}).": "Loading the history failed ({message}).",

  // list-rows.ts
  "Αφαιρέθηκε: {label}.": "Removed: {label}.",

  // mobile-status.ts
  "Δεν αναγνωρίζεται ως κινητό: δεν θα εμφανιστούν κουμπιά και η αποθήκευση θα αποτύχει. Γράψτε π.χ. 69XXXXXXXX ή +30 69X XXX XXXX.":
    "This is not recognized as a mobile number. No buttons will show and saving will fail. Write for example 69XXXXXXXX or +30 69X XXX XXXX.",
  "Δοκιμαστικός αριθμός: αντικαταστήστε τον με τον πραγματικό πριν τη δημοσίευση.":
    "Sample number. Replace it with the real one before publishing.",
  "Θα εμφανιστούν κουμπιά: {buttons}.": "Buttons that will show: {buttons}.",
  "Και οι δύο εφαρμογές είναι απενεργοποιημένες: δεν θα εμφανιστούν κουμπιά.":
    "Both apps are turned off, so no buttons will show.",

  // newsletter-setup.ts
  "«Λίστα παραληπτών ενημερωτικού»": "“Newsletter list”",
  "«Πρότυπο email»": "“Email template”",
  "«Τομέας» («Ρυθμίσεις ιστότοπου» → «Ταυτότητα»)": "“Domain” (“Site settings” → “Identity”)",
  "{names} και {last}": "{names} and {last}",
  "Ο ιστότοπος δείχνει φόρμα newsletter, αλλά δεν έχει οριστεί {fields}.":
    "The site shows a newsletter form, but {fields} is not set.",
  "Ο ιστότοπος δείχνει φόρμα newsletter, αλλά δεν έχουν οριστεί {fields}.":
    "The site shows a newsletter form, but {fields} are not set.",
  "Μέχρι να συμπληρωθεί, η εγγραφή δεν γίνεται και ο επισκέπτης βλέπει ότι δεν είναι διαθέσιμη.":
    "Until it is filled in, signing up does not work and the visitor sees that it is not available.",
  "Μέχρι να συμπληρωθούν, η εγγραφή δεν γίνεται και ο επισκέπτης βλέπει ότι δεν είναι διαθέσιμη.":
    "Until they are filled in, signing up does not work and the visitor sees that it is not available.",
  "Θα χρειαστεί επίσης το «Κλειδί Brevo…» από το μενού ⋯ του ιστότοπου στην αρχική σελίδα της Restoria.":
    "You will also need the “Brevo key…” from the site's ⋯ menu on the Restoria home page.",
  "Ο ιστότοπος δείχνει φόρμα newsletter, αλλά δεν έχει οριστεί {fields}, οπότε κανείς δεν θα μπορούσε να εγγραφεί.":
    "The site shows a newsletter form, but {fields} is not set, so nobody could sign up.",
  "Ο ιστότοπος δείχνει φόρμα newsletter, αλλά δεν έχουν οριστεί {fields}, οπότε κανείς δεν θα μπορούσε να εγγραφεί.":
    "The site shows a newsletter form, but {fields} are not set, so nobody could sign up.",
  "Συμπληρώστε το στις «Ρυθμίσεις ιστότοπου» → «Φόρμες» → «Newsletter» ή κρύψτε τη φόρμα newsletter (ενότητα και υποσέλιδο).":
    "Fill it in under “Site settings” → “Forms” → “Newsletter”, or hide the newsletter form (section and footer).",
  "Συμπληρώστε τα στις «Ρυθμίσεις ιστότοπου» → «Φόρμες» → «Newsletter» ή κρύψτε τη φόρμα newsletter (ενότητα και υποσέλιδο).":
    "Fill them in under “Site settings” → “Forms” → “Newsletter”, or hide the newsletter form (section and footer).",
  "Αρχική σελίδα (προεπιλογή)": "Home page (default)",
  "/{page} (η σελίδα δεν εμφανίζεται πια· ανοίγει η αρχική)":
    "/{page} (this page is no longer shown; the home page opens)",

  // outline-dnd.ts
  "Η ενότητα «{label}» μετακινήθηκε από τη θέση {from} στη θέση {to}.":
    "The section “{label}” moved from position {from} to position {to}.",
  "Η ενότητα «{name}» αντιγράφηκε.": "The section “{name}” was duplicated.",
  "Η ενότητα «{name}» κρύφτηκε.": "The section “{name}” was hidden.",
  "Η ενότητα «{name}» εμφανίζεται ξανά.": "The section “{name}” is shown again.",
  "Η ενότητα «{name}» διαγράφηκε.": "The section “{name}” was deleted.",
  "Η ενότητα «{name}» προστέθηκε.": "The section “{name}” was added.",
  "Η ενότητα «{name}» προστέθηκε στη θέση {position}.": "The section “{name}” was added at position {position}.",

  // page-labels.ts
  "Αρχική": "Home",
  "Μενού": "Menus",
  "Σχετικά": "About",
  "Επικοινωνία": "Contact",
  "Φωτογραφίες": "Photos",
  "Κριτικές": "Reviews",
  "Συχνές ερωτήσεις": "FAQ",
  "Απόρρητο": "Privacy",
  "Όροι": "Terms",
  "Υπηρεσίες": "Services",

  // page-ops.ts
  "Ο ιστότοπος έχει ήδη {count} σελίδες, όσες επιτρέπονται το πολύ.":
    "The site already has {count} pages, the most that are allowed.",
  "Υπάρχει ήδη σελίδα με αυτή τη διεύθυνση.": "A page with this address already exists.",
  "Η διεύθυνση /el/{slug} ανήκει σε σελίδα του συστήματος· διαλέξτε άλλη.":
    "The address /el/{slug} belongs to a system page. Choose another.",
  "Γράψτε τον τίτλο της σελίδας.": "Write the page title.",
  "Χωρίς τίτλο, η σελίδα δεν εμφανίζεται στο μενού. Γράψτε έναν τίτλο ή απενεργοποιήστε το «Εμφάνιση στο μενού».":
    "Without a title, the page does not show in the menu. Write a title, or turn off “Show in menu”.",

  // rating-check.ts
  "Η βαθμολογία χρειάζεται μέσο όρο 1–5, αριθμό κριτικών και ημερομηνία πηγής.":
    "The rating needs an average from 1 to 5, a number of reviews and a source date.",
  "Μαζί με τη βαθμολογία θα αφαιρεθεί από τον ιστότοπο και η 1 κριτική που είναι αποθηκευμένη με αυτήν. Ο επεξεργαστής δεν έχει πεδία για να την ξαναγράψετε: επιστρέφει μόνο με «Αναίρεση», όσο ο επεξεργαστής μένει ανοιχτός, ή από το ιστορικό εκδόσεων.":
    "Along with the rating, the 1 review saved with it will be removed from the site. The editor has no fields to write it again. It comes back only with “Undo” while the editor stays open, or from the version history.",
  "Μαζί με τη βαθμολογία θα αφαιρεθούν από τον ιστότοπο και οι {count} κριτικές που είναι αποθηκευμένες με αυτήν. Ο επεξεργαστής δεν έχει πεδία για να τις ξαναγράψετε: επιστρέφουν μόνο με «Αναίρεση», όσο ο επεξεργαστής μένει ανοιχτός, ή από το ιστορικό εκδόσεων.":
    "Along with the rating, the {count} reviews saved with it will be removed from the site. The editor has no fields to write them again. They come back only with “Undo” while the editor stays open, or from the version history.",

  // translation-review.ts
  "1 αυτόματη μετάφραση περιμένει έλεγχο: πατήστε «Ελέγχθηκε» κάτω από το πεδίο της.":
    "1 machine translation waits to be checked: press “Checked” under its field.",
  "{count} αυτόματες μεταφράσεις περιμένουν έλεγχο: πατήστε «Ελέγχθηκε» κάτω από το πεδίο καθεμίας.":
    "{count} machine translations wait to be checked: press “Checked” under the field of each.",

  // redirect-check.ts
  "{count} ανακατευθύνσεις ξεκινούν από διευθύνσεις σελίδων που λειτουργούν (η πρώτη από «{from}»). Αλλάξτε τις παλιές διαδρομές τους ή απενεργοποιήστε τις σελίδες.":
    "{count} redirects start from addresses of pages that work (the first from “{from}”). Change their old paths, or turn the pages off.",
  "{count} ανακατευθύνσεις καλύπτουν διευθύνσεις που λειτουργούν, σελίδων του ιστότοπου ή του επεξεργαστή (η πρώτη από «{from}»). Αλλάξτε τις παλιές διαδρομές τους.":
    "{count} redirects cover addresses that work, of the site's pages or of the editor (the first from “{from}”). Change their old paths.",
  "Η ανακατεύθυνση από «{from}» ξεκινά από διεύθυνση σελίδας που λειτουργεί. Αλλάξτε την παλιά διαδρομή της ή απενεργοποιήστε τη σελίδα.":
    "The redirect from “{from}” starts from the address of a page that works. Change its old path, or turn the page off.",
  "Η ανακατεύθυνση από «{from}» καλύπτει τα αρχεία του ίδιου του ιστότοπου (φάκελος «{path}»): αν δημοσιευτεί, οι σελίδες και ο επεξεργαστής δεν θα λειτουργούν. Αλλάξτε την παλιά διαδρομή της.":
    "The redirect from “{from}” covers the site's own files (folder “{path}”). If published, the pages and the editor would stop working. Change its old path.",
  "Η ανακατεύθυνση από «{from}» καλύπτει τη διεύθυνση του επεξεργαστή («{path}»): αν δημοσιευτεί, ο επεξεργαστής δεν θα ανοίγει. Αλλάξτε την παλιά διαδρομή της.":
    "The redirect from “{from}” covers the editor's address (“{path}”). If published, the editor would not open. Change its old path.",
  "Η ανακατεύθυνση από «{from}» καλύπτει και διευθύνσεις σελίδων που λειτουργούν, όπως την «{path}». Αλλάξτε την παλιά διαδρομή της.":
    "The redirect from “{from}” also covers addresses of pages that work, such as “{path}”. Change its old path.",
  // redirect-check.ts: what the host drops for the list's size (plan 40 A22)
  "Οι ανακατευθύνσεις χωρίς «*» ή «:όνομα» ξεπερνούν το όριο του διακομιστή ({max}, μαζί με μία που προστίθεται μόνη της για την αρχική διεύθυνση). Από την ανακατεύθυνση {first} και μετά ({dropped}) δεν θα λειτουργήσουν· διαγράψτε ή ενώστε μερικές.":
    "The redirects without “*” or “:name” are over the server's limit ({max}, counting one that is added by itself for the home address). From redirect {first} on ({dropped} in all) they will not work. Delete or merge some.",
  "Οι ανακατευθύνσεις με «*» ή «:όνομα» ξεπερνούν το όριο του διακομιστή ({max}). Από την ανακατεύθυνση {first} και μετά ({dropped}) δεν θα λειτουργήσουν· αντικαταστήστε μερικές με απλές διαδρομές.":
    "The redirects with “*” or “:name” are over the server's limit ({max}). From redirect {first} on ({dropped} in all) they will not work. Replace some with plain paths.",
  "Ανακατεύθυνση {number}: οι δύο διαδρομές μαζί ξεπερνούν τους {max} χαρακτήρες και ο διακομιστής την αγνοεί — κοντύνετέ τες.":
    "Redirect {number}: the two paths together are over {max} characters, so the server ignores it. Shorten them.",
  "πάνω από το όριο των απλών ανακατευθύνσεων": "over the limit of plain redirects",
  "πάνω από το όριο των ανακατευθύνσεων με «*» ή «:όνομα»": "over the limit of redirects with “*” or “:name”",
  "πολύ μεγάλες διαδρομές": "paths that are too long",
  "περισσότερα από ένα «*»": "more than one “*”",
  "το ίδιο «:όνομα» δύο φορές": "the same “:name” twice",

  // save-policy.ts
  "Αποθηκεύτηκε στις {time}": "Saved at {time}",
  "Αποθηκεύτηκε": "Saved",
  "Δεν αποθηκεύτηκε — διορθώστε το πεδίο με την προειδοποίηση": "Not saved. Fix the field with the warning.",
  "Η αποθήκευση απέτυχε": "Saving failed",
  "Μόνο για ανάγνωση": "Read-only",
  // The phone's one-word status (RS-UX-FIX-08)
  "Δεν αποθηκεύτηκε": "Not saved",
  "Αποθηκεύτηκε.": "Saved.",

  // service-form.ts
  "ενότητα": "section",
  "ερώτηση": "question",
  "«{slug}» (η ίδια η υπηρεσία)": "“{slug}” (this service itself)",
  "«{slug}» (δεν υπάρχει πια)": "“{slug}” (no longer exists)",
  "Υπηρεσία {number} («{name}»)": "Service {number} (“{name}”)",
  "Υπηρεσία {number}": "Service {number}",
  "{who}: λείπει το αναγνωριστικό — γράψτε ένα όνομα στα Ελληνικά ή συμπληρώστε το· μέχρι τότε η υπηρεσία μένει έξω από την αποθήκευση, ενώ οι υπόλοιπες αλλαγές αποθηκεύονται κανονικά.":
    "{who}: the code is missing. Type a Greek name or fill it in. Until then this service is left out of the save, while your other changes save as usual.",
  "{who}: το αναγνωριστικό «{slug}» δεν είναι έγκυρο — μόνο λατινικά πεζά γράμματα και ψηφία, με μία παύλα ανάμεσά τους (π.χ. prostate-exam)· η αποθήκευση δεν θα πετύχει μέχρι να διορθωθεί.":
    "{who}: the code “{slug}” is not valid. Use only lowercase Latin letters and digits, with a single dash between words (for example prostate-exam). Saving will not work until it is fixed.",
  "{who}: το αναγνωριστικό «{slug}» δεν επιτρέπεται στα Windows· η αποθήκευση δεν θα πετύχει μέχρι να αλλάξει.":
    "{who}: the code “{slug}” is not allowed on Windows. Saving will not work until it is changed.",
  "{who}: το αναγνωριστικό «{slug}» το έχει ήδη η υπηρεσία {first} — πρέπει να είναι μοναδικό· η αποθήκευση δεν θα πετύχει μέχρι να αλλάξει.":
    "{who}: the code “{slug}” is already used by service {first}. It must be unique. Saving will not work until it is changed.",
  "{who}: λείπει το όνομα στα Ελληνικά — ο ιστότοπος δείχνει στη θέση του το αναγνωριστικό «{slug}».":
    "{who}: the Greek name is missing, so the site shows the identifier “{slug}” in its place.",
  "{who}: η φωτογραφία πρέπει να είναι αρχείο των «Πολυμέσων» (διαδρομή που αρχίζει με {prefix}) — αλλιώς δεν θα εμφανιστεί.":
    "{who}: the photo must be a file in “Media” (a path that starts with {prefix}). Otherwise it will not show.",
  "{who}: η φωτογραφία δεν έχει περιγραφή — θα θεωρηθεί διακοσμητική· συμπληρώστε το πεδίο «Περιγραφή φωτογραφίας» αν δείχνει κάτι σημαντικό.":
    "{who}: the photo has no description, so it will count as decoration. If it shows something important, fill in “Photo description”.",
  "{who}: προτείνει τον εαυτό της στις «Σχετικές υπηρεσίες» — δεν θα εμφανιστεί· αφαιρέστε το σημάδι της.":
    "{who}: it suggests itself in “Related services”. It will not show. Untick it.",
  "{who}: η σχετική υπηρεσία «{slug}» δεν υπάρχει πια στη λίστα (αλλάξατε το αναγνωριστικό της ή τη διαγράψατε) — δεν θα εμφανιστεί· αφαιρέστε το σημάδι της ή επιλέξτε άλλη.":
    "{who}: the related service “{slug}” is no longer in the list (you changed its code or deleted it). It will not show. Untick it or choose another.",
  "Προσοχή: η διεύθυνση {address} υπήρχε όταν ανοίξατε τη σελίδα διαχείρισης και δεν υπάρχει πια στη λίστα (αλλάξατε το αναγνωριστικό ή διαγράψατε την υπηρεσία). Αν η σελίδα είναι ήδη δημοσιευμένη, ο παλιός σύνδεσμος θα σταματήσει να δουλεύει. Αν δεν το θέλατε, πατήστε «Αναίρεση».":
    "Warning: the address {address} existed when you opened the management page and is no longer in the list (you changed the code or deleted the service). If the page is already published, the old link will stop working. If you did not mean this, press “Undo”.",

  // theme-kits.ts
  "Χρυσό και κρεμ": "Gold and cream",
  "Θαλασσί": "Sea blue",
  "Πράσινο φασκόμηλο": "Sage green",
  "Γραφίτης": "Graphite",
  "Μπλε της νύχτας": "Midnight blue",
  "Ελιά": "Olive",
  "Πετρόλ": "Petrol blue",
  "Γαλάζιο ουρανού": "Sky blue",
  "Κοβάλτιο": "Cobalt",
  "Μπλε ατσάλι": "Steel blue",
  "Ινδικό μπλε": "Indigo",
  "Τζιν": "Denim",
  "Τιρκουάζ": "Turquoise",
  "Ακουαμαρίνα": "Aquamarine",
  "Λιμνοθάλασσα": "Lagoon",
  "Παγώνι": "Peacock",
  "Σμαράγδι": "Emerald",
  "Πράσινο του δάσους": "Forest green",
  "Μέντα": "Mint",
  "Βρύο": "Moss",
  "Ευκάλυπτος": "Eucalyptus",
  "Άμμος": "Sand",
  "Μέλι": "Honey",
  "Χαλκός": "Copper",
  "Σοκολάτα": "Chocolate",
  "Σχιστόλιθος": "Slate",
  "Ασπρόμαυρο": "Black and white",
  "Πέτρα": "Stone",
  "Ελεφαντόδοντο": "Ivory",
  "Βούτυρο": "Butter",
  "Φυστικί": "Pistachio",
  "Απαλό γαλάζιο": "Baby blue",
  "Υψηλή αντίθεση, μπλε": "High contrast, blue",
  "Υψηλή αντίθεση, πράσινο": "High contrast, green",
  "Κλασικό μπλε": "Classic blue",
  "Λατέ": "Latte",
  "Μπλε του λιμανιού": "Harbor blue",
  "Καραμέλα και κρεμ": "Caramel and cream",
  "Φτέρη": "Fern",
  "Φύλλο άνοιξης": "Spring leaf",
  "Γκριζογάλανο και κρεμ": "Dusty blue and cream",
  "Κακάο": "Cocoa",
  "Βασιλικό μπλε": "Royal blue",
  "Σελαδόν": "Celadon",
  "Φιόρδ": "Fjord",
  "Φύκι": "Seaweed",
  "Παραλιακό μπλε": "Coastal blue",
  "Αφρός θάλασσας": "Seafoam",
  "Μπλε μελάνι": "Ink blue",
  "Βαθιά θάλασσα": "Deep sea",
  "Άρκευθος": "Juniper",
  "Κεχριμπάρι": "Amber",
  "Σιτάρι": "Wheat",
  "Μπλε λυκόφωτος": "Twilight blue",
  "Καλάμι": "Reed",
  "Θαλασσινό γυαλί": "Sea glass",
  "Νεφρίτης": "Jade",
  "Τοφί": "Toffee",
  "Μπλε ομίχλης": "Mist blue",
  "Μπλε του σούρουπου": "Dusk blue",
  "Λιβάδι": "Meadow",
  "Τιρκουάζ και άμμος": "Turquoise and sand",
  "Μπλε λάπις": "Lapis blue",
  "Μπλε αγριολούλουδο": "Cornflower blue",
  "Μόκα": "Mocha",
  "Πράσινο χορτάρι": "Grass green",
  "Βερίκοκο και λιβάδι": "Apricot and meadow",
  "Αλκυόνα": "Kingfisher",
  "Καπνισμένο τιρκουάζ": "Smoky turquoise",
  "Πράσινο μπουκαλιού": "Bottle green",
  "Τιρκουάζ και λινό": "Turquoise and linen",
  "Χακί": "Khaki",
  "Βαθιά λίμνη": "Deep lake",
  "Βαθύ τιρκουάζ": "Deep turquoise",
  "Εσπεριδοειδή": "Citrus",
  "Ψαμμίτης": "Sandstone",
  "Σορμπέ λάιμ": "Lime sorbet",
  "Ώχρα": "Ochre",
  "Λαμπερό γαλάζιο": "Bright azure",
  "Μπλε": "Blues",
  "Τιρκουάζ και πετρόλ": "Turquoise and petrol",
  "Πράσινα": "Greens",
  "Ζεστοί γήινοι τόνοι": "Warm earth tones",
  "Ουδέτερα και μονόχρωμα": "Neutral and monochrome",
  "Απαλά παστέλ": "Soft pastels",
  "Υψηλή αντίθεση": "High contrast",

  // variation.ts
  "Παραλλαγή #{seed}": "Look #{seed}",
  "Γράψτε έναν αριθμό από {min} έως {max}.": "Write a number from {min} to {max}.",
  "Η ενότητα «{name}» πήρε μια τυχαία παραλλαγή.": "The section “{name}” got a random look.",
  "Εφαρμόστηκε η εμφάνιση «{name}».": "Applied the look “{name}”.",
  "Εφαρμόστηκε η «{name}» στον ιστότοπο.": "Applied “{name}” to the site.",

  // publish-status.ts
  "Αυτός ο ιστότοπος ανοίγει μόνο για ανάγνωση — οι αλλαγές δεν αποθηκεύονται. Για να τον επεξεργαστείτε, φτιάξτε αντίγραφο.":
    "This site opens read-only, so changes are not saved. To edit it, make a copy.",
  "Ο ιστότοπος άλλαξε σε άλλη καρτέλα ή παράθυρο. Φορτώστε ξανά τη σελίδα· οι τελευταίες αλλαγές αυτής της καρτέλας δεν αποθηκεύτηκαν.":
    "The site was changed in another tab or window. Reload the page. The latest changes in this tab were not saved.",
  "Κάποιο πεδίο έχει τιμή που δεν γίνεται δεκτή.": "A field has a value that is not accepted.",
  "Αυτή η έκδοση δεν είναι συμβατή με την τρέχουσα δομή περιεχομένου του ιστότοπου και δεν μπορεί να επαναφερθεί αυτόματα.":
    "This version does not match the site's current structure and cannot be restored automatically.",
  "Η έκδοση που ζητήθηκε δεν έχει έγκυρο αναγνωριστικό.": "The requested version does not have a valid ID.",
  "Ο τοπικός επεξεργαστής απέρριψε το αίτημα, επειδή δεν ήρθε από τη σελίδα του επεξεργαστή. Ανοίξτε τον από τη διεύθυνση {url} και δοκιμάστε ξανά.":
    "The local editor refused the request because it did not come from the editor page. Open it from the address {url} and try again.",
  "Ο τοπικός επεξεργαστής δεν δέχτηκε τη μορφή του αιτήματος. Φορτώστε ξανά τη σελίδα (F5) και δοκιμάστε ξανά.":
    "The local editor did not accept the request's format. Reload the page (F5) and try again.",
  "Το αίτημα ξεπερνά το όριο μεγέθους του τοπικού επεξεργαστή (8 MB για το περιεχόμενο, περίπου {mb} MB εικόνων ανά μεταφόρτωση). Ανεβάστε λιγότερες ή μικρότερες εικόνες τη φορά.":
    "The request is over the local editor's size limit (8 MB for the content, about {mb} MB of images per upload). Upload fewer or smaller images at a time.",
  "Ο τοπικός επεξεργαστής δεν μπόρεσε να διαβάσει το αίτημα. Φορτώστε ξανά τη σελίδα (F5) και δοκιμάστε ξανά.":
    "The local editor could not read the request. Reload the page (F5) and try again.",
  "Ο τοπικός επεξεργαστής δεν δέχτηκε το αίτημα, επειδή λείπουν ή δεν είναι σωστά κάποια στοιχεία του.":
    "The local editor did not accept the request, because some of its details are missing or wrong.",
  "Το όνομα φακέλου δεν γίνεται δεκτό. Χρησιμοποιήστε μικρά λατινικά γράμματα, αριθμούς και παύλες, με γράμμα στην αρχή.":
    "The folder name is not accepted. Use lowercase Latin letters, numbers and dashes, starting with a letter.",
  "Υπάρχει ήδη ιστότοπος με αυτό το όνομα φακέλου.": "A site with this folder name already exists.",
  "Υπάρχει ήδη ιστότοπος με αυτό το όνομα φακέλου. Γράψτε άλλο όνομα φακέλου.": "A site with this folder name already exists. Type another folder name.",
  "Το περιεχόμενο έχει πεδία που αυτή η έκδοση του επεξεργαστή δεν γνωρίζει και θα χάνονταν, γι' αυτό δεν γράφτηκε τίποτα.":
    "The content has fields this version of the editor does not know and would lose, so nothing was written.",
  "Η μεταφόρτωση δεν έγινε: δεκτές είναι εικόνες JPG, PNG, WebP ή GIF, έως 25 MB η καθεμία, το πολύ 50 και περίπου {mb} MB όλες μαζί τη φορά, και το περιεχόμενο κάθε αρχείου πρέπει να είναι πράγματι εικόνα αυτής της μορφής.":
    "The upload did not happen. Images must be JPG, PNG, WebP or GIF, up to 25 MB each, at most 50, and about {mb} MB in total at a time, and each file must really be an image of that type.",
  "Η διαδρομή βρίσκεται έξω από τον φάκελο του ιστότοπου· η ενέργεια σταμάτησε.":
    "The path is outside the site's folder. The action was stopped.",
  "Ο φάκελος προέλευσης περιέχει συντομεύσεις προς άλλους φακέλους· η αντιγραφή σταμάτησε. Αντιγράψτε τα αρχεία σε έναν κανονικό φάκελο και δοκιμάστε ξανά.":
    "The source folder contains shortcuts to other folders. The copy was stopped. Copy the files into an ordinary folder and try again.",
  "Ο επεξεργαστής δεν υποστηρίζει αυτό το είδος ιστότοπου· μπορείτε να τον μεταφέρετε στον κάδο.":
    "The editor does not support this kind of site. You can move it to the trash.",
  "Ο τοπικός επεξεργαστής δεν μπόρεσε να διαβάσει ή να γράψει τα αρχεία του ιστότοπου στον δίσκο. Βεβαιωθείτε ότι ο φάκελος δεν είναι ανοιχτός σε άλλο πρόγραμμα και δοκιμάστε ξανά.":
    "The local editor could not read or write the site's files on the disk. Make sure the folder is not open in another program, and try again.",
  "Η δημοσίευση δεν έχει ρυθμιστεί ακόμη σε αυτόν τον υπολογιστή. Ανοίξτε τις «Ρυθμίσεις δημοσίευσης…» και αποθηκεύστε το κλειδί Cloudflare, τον οργανισμό GitHub και τον λογαριασμό GitHub.":
    "Publishing is not set up on this computer yet. Open “Publish settings…” and save the Cloudflare key, the GitHub organization and the GitHub account.",
  "Το Cloudflare ή το GitHub απάντησε με σφάλμα ή δεν απάντησε. Τα βήματα που ολοκληρώθηκαν κρατιούνται· δοκιμάστε ξανά σε λίγο και η ενέργεια θα συνεχίσει από εκεί που σταμάτησε. Ελέγξτε και τη σύνδεσή σας στο internet.":
    "Cloudflare or GitHub answered with an error or did not answer. The steps already done are kept. Try again in a moment and the action will continue from where it stopped. Also check your internet connection.",
  "Ο δημοσιευμένος ιστότοπος έχει αλλαγές από τη δική του διαχείριση που δεν υπάρχουν σε αυτόν τον υπολογιστή. Πατήστε «Λήψη αλλαγών» πριν δημοσιεύσετε, για να μη χαθούν.":
    "The published site has changes made in its own management page that are not on this computer. Press “Get changes” before you publish, so they are not lost.",
  "Ο έλεγχος πριν από τη δημοσίευση βρήκε προβλήματα που πρέπει να διορθωθούν πρώτα. Η δημοσίευση δεν έγινε και ο δημοσιευμένος ιστότοπος έμεινε αμετάβλητος.":
    "The check before publishing found problems that must be fixed first. Nothing was published and the published site did not change.",
  "Εκτελείται ήδη άλλη ενέργεια δημοσίευσης για αυτόν τον ιστότοπο. Περιμένετε να ολοκληρωθεί και δοκιμάστε ξανά. Αν ο επεξεργαστής έκλεισε στη μέση της ενέργειας, δοκιμάστε ξανά σε {minutes} λεπτά.":
    "Another publishing action is already running for this site. Wait for it to finish and try again. If the editor was closed in the middle of the action, try again in {minutes} minutes.",
  "Ο ιστότοπος είναι «Κρυφός από το κοινό», οπότε δεν δημοσιεύεται. Επιλέξτε πρώτα «Επανεμφάνιση στο κοινό…».":
    "The site is “Hidden from the public”, so it is not published. First choose “Show to the public again…”.",
  "Ο ιστότοπος δεν έχει δημοσιευτεί ακόμη. Ξεκινήστε με την «Πρώτη δημοσίευση…».":
    "The site has not been published yet. Start with “First publish…”.",
  "Η κατάσταση άλλαξε από τη στιγμή που εμφανίστηκαν τα βήματα. Δείτε ξανά τα ενημερωμένα βήματα και επιβεβαιώστε τα.":
    "Things changed since the steps were shown. Look at the updated steps again and confirm them.",
  "Το αίτημα απέτυχε ({reason}). Δοκιμάστε ξανά σε λίγο.": "The request failed ({reason}). Try again in a moment.",
  "Λείπει 1 αρχείο πολυμέσων.": "1 media file is missing.",
  "Λείπουν {count} αρχεία πολυμέσων.": "{count} media files are missing.",
  "το πεδίο «{field}» έχει τιμή που δεν γίνεται δεκτή": "the field “{field}” has a value that is not accepted",
  "κάποιο πεδίο έχει τιμή που δεν γίνεται δεκτή": "a field has a value that is not accepted",
  "Διορθώστε το πριν αποθηκεύσετε": "Fix it before you save",
  "Ελέγξτε ό,τι αλλάξατε τελευταία και διορθώστε το πριν αποθηκεύσετε":
    "Check what you changed last and fix it before you save",
  "Η αποθήκευση δεν έγινε": "Nothing was saved",
  "{lead}: {clause}. {advice}· οι αλλαγές σας δεν χάθηκαν.": "{lead}: {clause}. {advice}. Your changes were not lost.",
  "Ο επεξεργαστής δεν απαντά — οι αλλαγές δεν αποθηκεύτηκαν ακόμη.":
    "The editor is not answering; your changes are not saved yet.",
  "Αν έκλεισε, ανοίξτε ξανά το εικονίδιο «Restoria»· μην κλείσετε αυτή τη σελίδα.":
    "If it closed, open the “Restoria” icon again. Do not close this page.",
  "Οι αλλαγές σας κρατιούνται σε αυτή την καρτέλα· μην την κλείσετε.":
    "Your changes are kept in this tab. Do not close it.",
  "Η αποθήκευση δεν έγινε.": "Nothing was saved.",
  "Η αποθήκευση δεν έγινε ({reason}).": "Nothing was saved ({reason}).",
  "Αποθήκευση…": "Saving…",

  // section-types.ts
  "Κεντρική εικόνα": "Main image",
  "Παρουσίαση": "Presentation",
  "Εμπιστοσύνη": "Trust",
  "Εικόνες & χάρτης": "Images & map",
  "Επικοινωνία & κρατήσεις": "Contact & booking",
  "Κείμενο & πληροφορίες": "Text & info",
  "Λωρίδα κριτικών": "Reviews strip",
  "Σύνδεσμοι πλατφορμών": "Platform links",
  "Κράτηση ραντεβού": "Book appointment",
  "Ελεύθερο κείμενο": "Free text",
  "Εγγραφή newsletter": "Newsletter signup",
  "Βίντεο εισαγωγής": "Intro video",
  "Τίτλοι / Πιστοποιήσεις": "Titles / Certifications",
  "Ασφαλιστικά ταμεία": "Insurance funds",
  "Ενσωματωμένος χάρτης": "Embedded map",
  "Βιογραφικό": "CV",
  "Τομείς εξειδίκευσης": "Areas of expertise",
  "Παρουσίαση ιατρού": "About the doctor",
  "Στοιχεία επικοινωνίας": "Contact details",
  "Φόρμα επικοινωνίας": "Contact form",
  "Νομικό κείμενο": "Legal text",
  "Συλλογή φωτογραφιών": "Photo gallery",
  "Ελεύθερη διάταξη": "Free layout",
  "Βήματα επίσκεψης": "Visit steps",
  "Λωρίδα κλήσης": "Call strip",
  "Λογότυπα συνεργασιών": "Partner logos",
  "Τρεις ή τέσσερις μεγάλοι αριθμοί με μια σύντομη λεζάντα ο καθένας, π.χ. χρόνια εμπειρίας.":
    "Three or four large numbers, each with a short caption, e.g. years of experience.",
  "Σύνθεση": "Composition",
  "Κοινή ενότητα «{name}» (ανεξάρτητο αντίγραφο)": "Shared section “{name}” (independent copy)",
  "Κοινή ενότητα «{name}» (συγχρονισμένη)": "Shared section “{name}” (synced)",

  // font-check.ts
  "Η «{name}» δεν έχει πάχος {weights}. Πατήστε «Διόρθωση πάχους».": "“{name}” has no weight {weights}. Press “Fix weights”.",
  "Η «{name}» χρειάζεται πάχη για να φορτωθεί. Πατήστε «Διόρθωση πάχους».": "“{name}” needs weights to load. Press “Fix weights”.",
  "Κενό όνομα: ο ιστότοπος δείχνει την προεπιλεγμένη γραμματοσειρά.": "No name: the site shows the default font.",
  "Το «{family}» δεν είναι όνομα γραμματοσειράς Google (μόνο γράμματα, αριθμοί και κενά).":
    "“{family}” is not a Google font name (letters, digits and spaces only).",
  "Η «{name}» δεν υπάρχει στις γραμματοσειρές Google. Διαλέξτε μία από τη λίστα.": "“{name}” is not a Google font. Choose one from the list.",
  "Η «{name}» δεν έχει ελληνικά γράμματα: τα ελληνικά δείχνονται με την εναλλακτική γραμματοσειρά.":
    "“{name}” has no Greek letters: Greek text shows in the fallback font.",
  "Χωρίς αρχείο: ο ιστότοπος δείχνει την προεπιλεγμένη γραμματοσειρά.": "No file: the site shows the default font.",
  "Το αρχείο πρέπει να είναι στον φάκελο {folder} (π.χ. {folder}my-font.woff2).": "The file must be in the folder {folder} (e.g. {folder}my-font.woff2).",
  "Το αρχείο «{url}» δεν υπάρχει στον ιστότοπο.": "The file “{url}” is not in the site.",
  "Το όνομα «{family}» έχει χαρακτήρες που η προεπισκόπηση αγνοεί (μόνο γράμματα, αριθμοί, κενά και παύλες).":
    "The name “{family}” has characters the preview ignores (letters, digits, spaces and hyphens only).",
  "Η εναλλακτική «{fallback}» έχει χαρακτήρες που δεν επιτρέπονται (μόνο γράμματα, αριθμοί, κενά, κόμματα, εισαγωγικά και παύλες), οπότε αγνοείται.":
    "The fallback “{fallback}” has characters that are not allowed (letters, digits, spaces, commas, quotes and hyphens only), so it is ignored.",
  "Η «{family}» δεν φορτώνει πάχος {weight} (φορτώνει {weights}), οπότε δείχνεται το {shown}. Πατήστε «Διόρθωση πάχους».":
    "“{family}” does not load weight {weight} (it loads {weights}), so {shown} shows. Press “Fix weights”.",

  // editor-style.ts: «Εναλλακτική γραμματοσειρά»'s ready stacks
  "Χωρίς πατούρες (sans-serif)": "Without serifs (sans-serif)",
  "Με πατούρες (serif)": "With serifs (serif)",
  "Του συστήματος (system-ui)": "The system's (system-ui)",

  // editor-values.ts
  "από {min} έως {max}": "from {min} to {max}",
  "τουλάχιστον {min}": "at least {min}",
  "το πολύ {max}": "at most {max}",
  "ακέραιος αριθμός": "a whole number",
  "Η τιμή πρέπει να είναι {range}· κρατήθηκε το {kept}.": "The value must be {range}; {kept} was kept.",
  "Η τιμή πρέπει να είναι {range}.": "The value must be {range}.",
  "Η ημερομηνία είναι στο μέλλον. Γράψτε την ημέρα που διαβάσατε τη βαθμολογία.":
    "The date is in the future. Write the day you read the rating.",

  // hours-edit.ts
  "Δευτέρα": "Monday",
  "Τρίτη": "Tuesday",
  "Τετάρτη": "Wednesday",
  "Πέμπτη": "Thursday",
  "Παρασκευή": "Friday",
  "Σάββατο": "Saturday",
  "Κυριακή": "Sunday",
  "Η ώρα κλεισίματος είναι πριν από την ώρα ανοίγματος. Ελέγξτε τις ώρες· ο ιστότοπος θα τις εμφανίσει όπως τις γράψατε.":
    "The closing time is before the opening time. Check the times; the site will show them as you wrote them.",

  // parts-lists.ts («Πλέγμα» and «Καρτέλες» are above)
  "Στήλη": "Column",
  "Καρουζέλ": "Carousel",
  "Ακορντεόν": "Accordion",
  "Συλλογή": "Gallery",
  "Πώς δείχνει η λίστα τα στοιχεία της. Καρουζέλ: ένα έως τρία τη φορά, με βέλη και παύση. Ακορντεόν και Καρτέλες: κάθε στοιχείο κάτω από τον τίτλο του, που είναι το πρώτο κείμενο του στοιχείου. Συλλογή: φωτογραφίες που ανοίγουν σε πλήρη οθόνη.":
    "How the list shows its items. Carousel: one to three at a time, with arrows and a pause. Accordion and Tabs: each item under its title, which is the item's first text. Gallery: photos that open full screen.",

  // seo-lengths.ts
  "{count} από {max} χαρακτήρες": "{count} of {max} characters",
  "{count} από {max} χαρακτήρες, μαζί με το «{ending}»": "{count} of {max} characters, including “{ending}”",
  "Πολύ μεγάλος τίτλος: οι μηχανές αναζήτησης θα τον κόψουν. Κρατήστε τον έως {max} χαρακτήρες, μαζί με το όνομα του ιστότοπου.":
    "Title too long: search engines will cut it. Keep it to {max} characters, including the site name.",
  "Πολύ μεγάλο κείμενο: οι μηχανές αναζήτησης θα το κόψουν. Κρατήστε το έως {max} χαρακτήρες.":
    "Text too long: search engines will cut it. Keep it to {max} characters.",

  // parts.ts (plan 42 phase 2: the parts' own fields)
  "Χωρίς": "None",
  "Εικονίδιο": "Icon",
  "Ετικέτα": "Label",
  "Πηγή": "Source",
  "Αρχή": "Start",
  "Κέντρο": "Center",
  "Τέλος": "End",
  "Απόσταση": "Gap",
  "Εσωτερικό κενό": "Inner space",
  "Πόσα στοιχεία μπαίνουν σε κάθε σειρά του πλέγματος.": "How many parts sit in each row of the grid.",
  "Στοίχιση": "Alignment",
  "Αυτόματο": "Automatic",
  "Απαλό": "Soft",
  "Έμφαση": "Accent",
  "Χρώμα": "Color",
  "Αυτόματο: το χρώμα που ταιριάζει στο φόντο. Προσφέρονται μόνο χρώματα που διαβάζονται καλά στο φωτεινό και στο σκούρο θέμα.": "Automatic: the color that suits the background. Only colors that read well in both the light and the dark theme are offered.",
  "Γραμμή": "Line",
  "Περίγραμμα": "Border",
  "Μια λεπτή γραμμή γύρω από το στοιχείο.": "A thin line around the part.",
  "Ίσιες": "Square",
  "Στρογγυλές": "Round",
  "Γωνίες": "Corners",
  "Πόσο στρογγυλεμένες είναι οι γωνίες.": "How rounded the corners are.",
  "Απαλή": "Soft",
  "Σκιά": "Shadow",
  "Μια απαλή σκιά κάτω από το στοιχείο.": "A soft shadow under the part.",
  "Σταδιακά": "Gradually",
  "Το στοιχείο δεν εμφανίζεται στη συσκευή που δείχνει η προεπισκόπηση (Υπολογιστής, Tablet ή Κινητό).": "The part does not show on the device the preview shows (Desktop, Tablet or Mobile).",
  "Δικά της": "Its own",
  "Ταμεία": "Insurance funds",
  "Εξειδίκευση": "Expertise",
  "Πλατφόρμες": "Platforms",
  "Κουτί": "Box",
  "Αν οριστεί, όλο το κουτί ανοίγει αυτόν τον προορισμό (ένα κλικ, ένα πλήκτρο Tab).": "If set, the whole box opens this destination (one click, one Tab key).",
  "Σειρά": "Row",
  "Ελεύθερο πλέγμα": "Free grid",
  "Πώς μπαίνουν τα στοιχεία του κουτιού: το ένα κάτω από το άλλο, δίπλα δίπλα, σε πλέγμα ή σε ελεύθερες θέσεις.": "How the box's parts are placed: one under the other, side by side, in a grid or in free places.",
  "Το κενό ανάμεσα στα στοιχεία του κουτιού.": "The space between the box's parts.",
  "Το κενό ανάμεσα στο περίγραμμα του κουτιού και στα στοιχεία του.": "The space between the box's edge and its parts.",
  "Όλο": "Full",
  "Φαρδύ": "Wide",
  "Κειμένου": "Text",
  "Στενό": "Narrow",
  "Πλάτος": "Width",
  "Πόσο φαρδύ είναι το κουτί: όλο το πλάτος, όσο οι ενότητες, όσο ένα κείμενο ή στενό.": "How wide the box is: the full width, as wide as the sections, as wide as a text, or narrow.",
  "Πού στέκονται τα στοιχεία του κουτιού: στην αρχή, στο κέντρο ή στο τέλος.": "Where the box's parts stand: at the start, in the center or at the end.",
  "Απλωμένα": "Spread",
  "Κατανομή": "Distribution",
  "Σε σειρά: πού μαζεύονται τα στοιχεία, ή αν απλώνονται σε όλο το πλάτος.": "In a row: where the parts gather, or whether they spread across the width.",
  "Πόσο μεγάλα δείχνουν τα κείμενα, τα εικονίδια και τα κενά μέσα στο κουτί. Το κινητό μπορεί να έχει δικό του.": "How big the texts, icons and spaces inside the box look. The phone can have its own.",
  "Επιφάνεια": "Surface",
  "Φόντο": "Background",
  "Υφή": "Texture",
  "Μια απαλή υφή υφάσματος πάνω στο χρώμα της ενότητας, αντί για επίπεδο χρώμα. Ισχύει για «Απαλό φόντο» και «Απαλό χρώμα». Στην εκτύπωση φαίνεται το επίπεδο χρώμα.":
    "A soft fabric-like grain over the section's color instead of a flat color. Applies to “Soft background” and “Soft color”. Printing shows the flat color.",
  "Μια απαλή υφή υφάσματος πάνω στο χρώμα της ενότητας, αντί για επίπεδο χρώμα. Ισχύει για «Έντονο χρώμα» και «Απαλό χρώμα». Στην εκτύπωση φαίνεται το επίπεδο χρώμα.":
    "A soft fabric-like grain over the section's color instead of a flat color. Applies to “Strong color” and “Soft color”. Printing shows the flat color.",
  "Ένα χρώμα του θέματος, ή μια διαβάθμιση από τα χρώματα του ιστότοπου. Το κείμενο παίρνει μόνο του το χρώμα που διαβάζεται πάνω του.":
    "A color of the theme, or a gradient from the site's colors. The text takes the color that reads on it by itself.",
  "Αντίστροφα": "Reversed",
  "Στο κινητό τα δύο στοιχεία του κουτιού αλλάζουν θέση. Μόνο για κουτί με δύο στοιχεία.": "On phones the box's two parts swap places. Only for a box with two parts.",
  "Το κείμενο, στα ελληνικά και στα αγγλικά.": "The text, in Greek and in English.",
  "Παράγραφος": "Paragraph",
  "Είδος κειμένου": "Text type",
  "Τι είναι το κείμενο. Ο τίτλος και ο υπότιτλος γίνονται επικεφαλίδες στο σωστό επίπεδο μόνοι τους.": "What the text is. A title and a subtitle become headings at the right level by themselves.",
  "Πού στοιχίζεται το κείμενο.": "Where the text aligns.",
  "Μέγεθος γραμμάτων": "Letter size",
  "Το μέγεθος των γραμμάτων, μέσα στα όρια του ρόλου του κειμένου.": "The size of the letters, within the range of the text's role.",
  "Πλούσιο κείμενο": "Rich text",
  "Κείμενο με έντονα, πλάγια, συνδέσμους και λίστες, στα ελληνικά και στα αγγλικά.": "Text with bold, italics, links and lists, in Greek and in English.",
  "Η φωτογραφία, από τα «Πολυμέσα».": "The photo, from “Media”.",
  "Τι δείχνει η φωτογραφία, για όσους δεν τη βλέπουν. Χρειάζεται και στις δύο γλώσσες, εκτός αν η εικόνα είναι διακοσμητική.": "What the photo shows, for those who cannot see it. Needed in both languages, unless the image is decorative.",
  "Διακοσμητική": "Decorative",
  "Η εικόνα δεν λέει κάτι δικό της, οπότε δεν χρειάζεται περιγραφή. Αν δείχνει κάτι, γράψτε την περιγραφή και απενεργοποιήστε αυτόν τον διακόπτη.": "The image says nothing of its own, so it needs no description. If it shows something, write the description and turn this switch off.",
  "Αυτόματη": "Automatic",
  "Σχήμα": "Shape",
  "Το σχήμα της εικόνας. Αυτόματη: όπως είναι η φωτογραφία.": "The image's shape. Automatic: as the photo is.",
  "Γέμισμα": "Fill",
  "Ολόκληρη": "Whole",
  "Προσαρμογή": "Fit",
  "Γέμισμα: η φωτογραφία γεμίζει το σχήμα και κόβεται λίγο. Ολόκληρη: φαίνεται όλη.": "Fill: the photo fills the shape and is cropped a little. Whole: all of it shows.",
  "Τι γράφει το κουμπί, στα ελληνικά και στα αγγλικά.": "What the button says, in Greek and in English.",
  "Πού οδηγεί το κουμπί.": "Where the button leads.",
  "Κύριο": "Main",
  "Ήσυχο": "Quiet",
  "Όψη": "Look",
  "Κύριο: γεμάτο χρώμα. Περίγραμμα: μόνο γραμμή. Ήσυχο: χωρίς πλαίσιο. Σύνδεσμος: υπογραμμισμένο κείμενο.": "Main: full color. Border: a line only. Quiet: no frame. Link: underlined text.",
  "Ένα μικρό εικονίδιο πριν από το κείμενο (προαιρετικό).": "A small icon before the text (optional).",
  "Το κενό γύρω από το κείμενο του κουμπιού.": "The space around the button's text.",
  "Ποιο εικονίδιο εμφανίζεται.": "Which icon shows.",
  "Μόνο όταν το εικονίδιο λέει κάτι δικό του: το όνομα που ακούει όποιος χρησιμοποιεί αναγνώστη οθόνης.": "Only when the icon says something of its own: the name a screen-reader user hears.",
  "Από πού έρχονται τα στοιχεία της λίστας: δικά της, ή τα στοιχεία του ιστότοπου (υπηρεσίες, κριτικές…).": "Where the list's entries come from: its own, or the site's data (services, reviews…).",
  "στοιχείο": "entry",
  "Τα στοιχεία μιας λίστας με πηγή «Δικά της».": "The entries of a list whose source is “Its own”.",
  "Ο τίτλος του στοιχείου.": "The entry's title.",
  "Ένα σύντομο κείμενο για το στοιχείο.": "A short text for the entry.",
  "Μια φωτογραφία για το στοιχείο (προαιρετική).": "A photo for the entry (optional).",
  "Τι δείχνει η φωτογραφία του στοιχείου.": "What the entry's photo shows.",
  "Πού οδηγεί το στοιχείο (προαιρετικό).": "Where the entry leads (optional).",
  "Μέγιστο πλήθος": "Maximum count",
  "Πόσα στοιχεία δείχνει η λίστα το πολύ.": "The most entries the list shows.",
  "Όνομα λίστας": "List name",
  "Σε καρουζέλ ή καρτέλες: το όνομα που ακούει όποιος χρησιμοποιεί αναγνώστη οθόνης (προαιρετικό).": "In a carousel or tabs: the name a screen-reader user hears (optional).",
  "Κενή λίστα": "Empty list",
  "Τι γράφει η λίστα όταν δεν έχει κανένα στοιχείο (προαιρετικό).": "What the list says when it has no entries (optional).",
  "Το κενό ανάμεσα στα στοιχεία της λίστας.": "The space between the list's entries.",
  "Η διεύθυνση του βίντεο στο YouTube ή στο Vimeo, ή ένα αρχείο από τα «Πολυμέσα». Ο επισκέπτης το ανοίγει αφού συμφωνήσει.": "The video's address on YouTube or Vimeo, or a file from “Media”. The visitor opens it after agreeing.",
  "Η εικόνα που φαίνεται πριν παίξει το βίντεο (προαιρετική).": "The image shown before the video plays (optional).",
  "Το αρχείο υποτίτλων .vtt από τα «Πολυμέσα», για όσους δεν ακούν.": "The .vtt subtitle file from “Media”, for those who cannot hear.",
  "Χάρτης Google": "Google map",
  "Κενό: ο χάρτης της διεύθυνσης του ιστότοπου. Αλλιώς η διεύθυνση ενσωμάτωσης από τους Χάρτες Google.": "Empty: the map of the site's address. Otherwise the embed address from Google Maps.",
  "Φόρμα": "Form",
  "Ποια από τις φόρμες του ιστότοπου εμφανίζεται.": "Which of the site's forms shows.",
  "Συγκατάθεση": "Consent",
  "Το κείμενο συγκατάθεσης κάτω από τη φόρμα (προαιρετικό).": "The consent text under the form (optional).",
  "Ύψος": "Height",
  "Πόσο κενό αφήνει.": "How much space it leaves.",
  "Ποιο αποθηκευμένο στοιχείο του ιστότοπου εμφανίζεται εδώ.": "Which saved element of the site shows here.",

  // plan 62 Phase 5 — kit (field-specs/parts.ts: the room above and below a part)
  "Απόσταση πάνω": "Space above",
  "Απόσταση κάτω": "Space below",
  "Το κενό πάνω από το στοιχείο, ως το προηγούμενο.": "The room above the part, up to the one before it.",
  "Το κενό κάτω από το στοιχείο, ως το επόμενο.": "The room below the part, down to the next one.",
  // plan 62 Phase 5 — kit (section-types.ts: the catalogue)
  "Ενότητα που μοιράζεστε σε πολλές σελίδες.": "A section you share across many pages.",
  "Βαθμολογία και επιλεγμένες κριτικές επισκεπτών.": "Rating and selected visitor reviews.",
  "Κουμπιά προς τις σελίδες του ιατρείου σε καταλόγους και χάρτες (DoctorAnytime, Google, Χρυσός Οδηγός, Vrisko), από τις «Ρυθμίσεις ιστότοπου» → «Διαδίκτυο».":
    "Buttons to the office's listings in directories and maps (DoctorAnytime, Google, Golden Guide, Vrisko), from “Site settings” → “Online presence”.",
  "Ημερολόγιο για ραντεβού online.": "A calendar for online appointments.",
  "Τίτλος και παράγραφοι, όπως σε ένα άρθρο.": "A title and paragraphs, as in an article.",
  "Ο επισκέπτης γράφει το e-mail του για ενημερώσεις.": "Visitors leave their email for updates.",
  "Όνομα, ειδικότητα και κουμπί ραντεβού, με φωτογραφία ή χωρίς.": "Name, specialty and a booking button, with or without a photo.",
  "Ένα σύντομο βίντεο γνωριμίας.": "A short introduction video.",
  "Κάρτες με τις υπηρεσίες του ιατρείου.": "Cards with the office's services.",
  "Πτυχία, μέλος συλλόγων, πιστοποιήσεις.": "Degrees, memberships, certifications.",
  "Με ποια ταμεία συνεργάζεται το ιατρείο.": "Which insurance funds the office works with.",
  "Χάρτης με τη διεύθυνση του ιστότοπου.": "A map with the site's address.",
  "Σπουδές και εμπειρία σε χρονολογική σειρά.": "Studies and experience in date order.",
  "Τα θέματα που ο ιατρός γνωρίζει καλύτερα.": "The fields the doctor knows best.",
  "Ποιος είναι ο ιατρός, με φωτογραφία και λίγα λόγια.": "Who the doctor is, with a photo and a few words.",
  "Τηλέφωνα, διεύθυνση και ωράριο.": "Phones, address and opening hours.",
  "Ο επισκέπτης στέλνει μήνυμα από τον ιστότοπο.": "Visitors send a message from the site.",
  "Όροι, απόρρητο και άλλα νομικά κείμενα.": "Terms, privacy and other legal texts.",
  "Φωτογραφίες του χώρου σε πλέγμα ή κυλιόμενη προβολή.": "Photos of the place in a grid or a slideshow.",
  "Βάλτε στοιχεία όπου θέλετε σε έναν καμβά, με δική τους θέση για υπολογιστή, tablet και κινητό.": "Place elements anywhere on a canvas, with their own position for desktop, tablet and phone.",
  "Ερωτήσεις που ανοίγουν με κλικ.": "Questions that open with a click.",
  "Τι γίνεται πριν, κατά και μετά την επίσκεψη.": "What happens before, during and after the visit.",
  "Μια έντονη λωρίδα με κουμπί κλήσης ή ραντεβού.": "A bold strip with a call or booking button.",
  "Συνεργάτες σε μια σειρά λογότυπων.": "Partners in a row of logos.",
  "Φτιάξτε μια ενότητα από κουτιά, κείμενα, εικόνες και κουμπιά. Προσαρμόζεται μόνη της σε κάθε οθόνη.": "Build a section from boxes, texts, images and buttons. It adapts to every screen by itself.",

  // plan 71 — media lists (section-types.ts, field-specs/media-lists.ts)
  "Βίντεο YouTube": "YouTube videos",
  "Κάρτες με βίντεο YouTube που φορτώνουν μόνο με κλικ.": "Cards with YouTube videos that load only on a click.",
  "Επεισόδια podcast": "Podcast episodes",
  "Τα επεισόδια ενός podcast με συνδέσμους προς τις πλατφόρμες.": "The episodes of a podcast, with links to the platforms.",
  "Ηχητικό βιβλίο": "Audiobook",
  "Εξώφυλλο, κείμενο και σύνδεσμοι για ένα ηχητικό βιβλίο.": "Cover, text and links for an audiobook.",
  "Το όνομα στο κουμπί, π.χ. Spotify. Αν μείνει κενό, εμφανίζεται το όνομα του ιστότοπου του συνδέσμου.":
    "The name on the button, e.g. Spotify. If left empty, the name of the link's website is shown.",
  "Η διεύθυνση της σελίδας στην πλατφόρμα, π.χ. https://open.spotify.com/show/… . Ανοίγει σε νέα καρτέλα. Χωρίς σύνδεσμο το κουμπί δεν εμφανίζεται.":
    "The address of the page on the platform, e.g. https://open.spotify.com/show/… . Opens in a new tab. Without a link the button is not shown.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Πολυμέσα» και «Βίντεο». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.":
    "The short phrase, in capitals, above the title. If both the top line and the title are left empty, “Media” and “Videos” are shown (“Πολυμέσα” and “Βίντεο” on the Greek page). If the title is empty, this becomes the title.",
  "Ο μεγάλος τίτλος της ενότητας, π.χ. «Βίντεο». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.":
    "The section's large title, e.g. “Videos”. If left empty, the top line is shown in its place.",
  "βίντεο": "video",
  "Τα βίντεο YouTube που εμφανίζονται, με τη σειρά τους. Ο επισκέπτης βλέπει πρώτα μια κάρτα· το YouTube φορτώνει μόνο όταν πατήσει αναπαραγωγή. Μια γραμμή χωρίς σύνδεσμο YouTube δεν εμφανίζεται· αν δεν υπάρχει καμία έγκυρη, δεν εμφανίζεται η ενότητα.":
    "The YouTube videos shown, in order. The visitor first sees a card; YouTube loads only when they press play. A row without a YouTube link is not shown; if no row is valid, the section is not shown.",
  "Η κάρτα έχει εικόνα αλλά όχι τίτλο. Συμπληρώστε τον, γιατί αυτόν διαβάζουν οι αναγνώστες οθόνης για το βίντεο.":
    "The card has an image but no title. Fill it in, because screen readers read it for the video.",
  "Η διεύθυνση του βίντεο, όπως τη βλέπετε στο YouTube, π.χ. https://www.youtube.com/watch?v=… ή https://youtu.be/… . Δεκτοί και οι σύνδεσμοι shorts, live και embed.":
    "The video's address as you see it on YouTube, e.g. https://www.youtube.com/watch?v=… or https://youtu.be/… . Shorts, live and embed links are accepted too.",
  "Τίτλος βίντεο": "Video title",
  "Ο τίτλος κάτω από την κάρτα. Τον διαβάζουν και οι αναγνώστες οθόνης στο κουμπί αναπαραγωγής.":
    "The title under the card. Screen readers also read it on the play button.",
  "Μία ή δύο προτάσεις κάτω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.": "One or two sentences under the title. If left empty, nothing is shown.",
  "Εικόνα κάρτας": "Card image",
  "Προαιρετικά, μια δική σας εικόνα για την κάρτα, ή πατήστε «Εικόνα από το YouTube» κάτω από τον σύνδεσμο. Ο ιστότοπος δεν φορτώνει τίποτα από το YouTube πριν από το κλικ: η εικόνα του βίντεο αντιγράφεται στα Πολυμέσα. Αν λείπει, η κάρτα έχει απαλό φόντο με κουμπί αναπαραγωγής.":
    "Optionally, your own image for the card, or press “Image from YouTube” under the link. The site loads nothing from YouTube before the click: the video's image is copied into Media. If it is missing, the card has a soft background with a play button.",
  "Κουμπί καναλιού": "Channel button",
  "Το κείμενο του κουμπιού προς το κανάλι σας στο YouTube. Αν μείνει κενό, εμφανίζεται «Δείτε στο YouTube».":
    "The text of the button to your YouTube channel. If left empty, “Watch on YouTube” is shown.",
  "Σύνδεσμος καναλιού": "Channel link",
  "Η διεύθυνση του καναλιού σας στο YouTube. Ανοίγει σε νέα καρτέλα. Αν μείνει κενή, το κουμπί δεν εμφανίζεται.":
    "The address of your YouTube channel. Opens in a new tab. If left empty, the button is not shown.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Podcast» και «Επεισόδια». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.":
    "The short phrase, in capitals, above the title. If both the top line and the title are left empty, “Podcast” and “Episodes” are shown. If the title is empty, this becomes the title.",
  "Ο μεγάλος τίτλος της ενότητας, π.χ. «Podcast». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.":
    "The section's large title, e.g. “Podcast”. If left empty, the top line is shown in its place.",
  "πλατφόρμα": "platform",
  "Τα κουμπιά προς το podcast στις πλατφόρμες (Spotify, Apple Podcasts…), πάνω από τη λίστα. Μια γραμμή χωρίς σύνδεσμο δεν εμφανίζεται.":
    "The buttons to the podcast on the platforms (Spotify, Apple Podcasts…), above the list. A row without a link is not shown.",
  "επεισόδιο": "episode",
  "Επεισόδια": "Episodes",
  "Τα επεισόδια του podcast, με τη σειρά που εμφανίζονται. Κάθε επεισόδιο έχει έναν σύνδεσμο «Ακούστε» που ανοίγει σε νέα καρτέλα. Ένα επεισόδιο χωρίς σύνδεσμο δεν εμφανίζεται· αν δεν υπάρχει κανένα, δεν εμφανίζεται η ενότητα.":
    "The podcast's episodes, in the order shown. Each episode has a “Listen” link that opens in a new tab. An episode without a link is not shown; if there is none, the section is not shown.",
  "Τίτλος επεισοδίου": "Episode title",
  "Ο τίτλος του επεισοδίου.": "The episode's title.",
  "Μία ή δύο προτάσεις για το επεισόδιο. Αν μείνει κενή, δεν εμφανίζεται.": "One or two sentences about the episode. If left empty, nothing is shown.",
  "Προαιρετικά, με μορφή ΕΕΕΕ-ΜΜ ή ΕΕΕΕ-ΜΜ-ΗΗ, π.χ. 2026-03 ή 2026-03-14. Εμφανίζεται γραμμένη στη γλώσσα της σελίδας. Αν μείνει κενή ή δεν είναι έγκυρη, δεν εμφανίζεται.":
    "Optionally, as YYYY-MM or YYYY-MM-DD, e.g. 2026-03 or 2026-03-14. It is written in the page's language. If left empty or not valid, it is not shown.",
  "Σύνδεσμος επεισοδίου": "Episode link",
  "Η διεύθυνση του επεισοδίου στην πλατφόρμα. Ανοίγει σε νέα καρτέλα. Χωρίς σύνδεσμο το επεισόδιο δεν εμφανίζεται.":
    "The address of the episode on the platform. Opens in a new tab. Without a link the episode is not shown.",
  "Ο τίτλος του ηχητικού βιβλίου. Αν μείνει κενός, δεν εμφανίζεται.": "The audiobook's title. If left empty, nothing is shown.",
  "Λίγα λόγια για το ηχητικό βιβλίο. Αφήστε μια κενή γραμμή για νέα παράγραφο. Αν μείνει κενό, δεν εμφανίζεται.":
    "A few words about the audiobook. Leave an empty line for a new paragraph. If left empty, nothing is shown.",
  "Το εξώφυλλο του βιβλίου. Αν λείπει, το κείμενο εμφανίζεται μόνο του.": "The book's cover. If missing, the text is shown alone.",
  "Περιγραφή εξωφύλλου": "Cover description",
  "Τι δείχνει το εξώφυλλο, για όσους δεν το βλέπουν. Αν μείνει κενή, η εικόνα θεωρείται διακοσμητική.":
    "What the cover shows, for those who cannot see it. If left empty, the image counts as decorative.",
  "Λείπει ο σύνδεσμος": "Link missing",
  "Δεν είναι σύνδεσμος YouTube": "Not a YouTube link",
  "Λείπει το όνομα": "Name missing",
  "Σύνδεσμοι": "Links",
  "Τα κουμπιά προς το βιβλίο, π.χ. σε βιβλιοπωλείο ή πλατφόρμα ήχου. Μια γραμμή χωρίς σύνδεσμο δεν εμφανίζεται.":
    "The buttons to the book, e.g. at a bookshop or audio platform. A row without a link is not shown.",
  // V3-9: short lines of the layout choices (the rest keeps its older text above).
  "Διαλέξτε πού μπαίνουν τα κείμενα και η φωτογραφία.": "Choose where the texts and the photo go.",
  "Διαλέξτε πού μπαίνει η φωτογραφία σε σχέση με το κείμενο.": "Choose where the photo goes next to the text.",
  "Διαλέξτε πώς εμφανίζονται οι υπηρεσίες.": "Choose how the services are shown.",
  "Διαλέξτε πού μπαίνει το βίντεο σε σχέση με το κείμενο.": "Choose where the video goes next to the text.",
  "Διαλέξτε πώς εμφανίζεται το βιογραφικό.": "Choose how the CV is shown.",
  "Διαλέξτε πώς εμφανίζονται οι τίτλοι σπουδών.": "Choose how the degrees are shown.",
  "Διαλέξτε πώς εμφανίζονται οι φωτογραφίες.": "Choose how the photos are shown.",
  "Για ιατρεία προτείνεται η «Μόνο βαθμολογία», λόγω ιατρικής δεοντολογίας· ρωτήστε τον ιατρό πριν δείξετε κριτικές.":
    "For offices “Rating only” is recommended, because of medical ethics; ask the doctor before you show reviews.",
  "Διαλέξτε πώς εμφανίζονται οι σύνδεσμοι.": "Choose how the links are shown.",
  "Διαλέξτε το πλάτος του κειμένου.": "Choose the width of the text.",
  "Διαλέξτε πώς εμφανίζονται τα στοιχεία επικοινωνίας.": "Choose how the contact details are shown.",
  "Διαλέξτε πώς εμφανίζεται η εγγραφή.": "Choose how the sign-up is shown.",
  "Διαλέξτε πώς εμφανίζονται οι ερωτήσεις.": "Choose how the questions are shown.",
  "Διαλέξτε πώς εμφανίζονται τα βήματα.": "Choose how the steps are shown.",
  "Διαλέξτε πώς εμφανίζονται τα λογότυπα.": "Choose how the logos are shown.",
  "Διαλέξτε πώς εμφανίζονται οι τομείς εξειδίκευσης.": "Choose how the areas of expertise are shown.",
  "Διαλέξτε πώς εμφανίζονται τα ασφαλιστικά ταμεία.": "Choose how the insurance funds are shown.",
  "Το λογότυπο είναι πάντα το λογότυπο της Ταυτότητας του ιστότοπου, όχι ρύθμιση αυτής της ενότητας· ο υπέρτιτλος και το πορτρέτο δεν εμφανίζονται στην κεντραρισμένη διάταξη.":
    "The logo is always the logo of the site's Identity, not a setting of this section; the top line and the portrait are not shown in the centered layout.",
};
