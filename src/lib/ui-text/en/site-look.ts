/**
 * English for the sections' look and the extra entrance time of the Στυλ tab (RS-SITE-LOOK-01,
 * `src/app/admin/section-look-editor.tsx` and the extra-time row of `motion-editor.tsx`). Greek text → English text; see `ui-text/index.ts`.
 */
export const EN: Record<string, string> = {
  "Όψη ενοτήτων": "Look of the sections",
  // UXF-34: the short hints (20 words at most) and what is behind «Περισσότερα» (`section-look-hints.ts`).
  "Ξεχωρίστε τις ενότητες της σελίδας με απαλά φόντα και κάντε την κύλιση πιο ήρεμη. Ισχύει σε όλο τον ιστότοπο.":
    "Set the sections of the page apart with soft backgrounds and make scrolling calmer. It applies to the whole site.",
  "Οι ενότητες που έχουν δικό τους φόντο (η κορυφή της σελίδας, οι φωτογραφίες, ένα χρώμα που διαλέξατε εσείς) το κρατούν και το σβήνουν απαλά στα άκρα του· το κείμενο και οι εικόνες δεν αλλάζουν. Η κεφαλίδα δεν αλλάζει. Η «προεπιλογή» κάθε γραμμής αφήνει την εμφάνιση όπως ήταν και δεν αποθηκεύει τίποτα.":
    "Sections that have a background of their own (the top of the page, photos, a color you chose yourself) keep it and fade it gently at its edges; text and images do not change. The header does not change. The “default” of each row keeps the look as it was and stores nothing.",
  // Background
  "Φόντο ενοτήτων": "Section backgrounds",
  "Εναλλαγή: οι ενότητες παίρνουν με τη σειρά τα χρώματα. Ροή: κάθε ενότητα περνά από το χρώμα της στο επόμενο, σαν μία μεγάλη διαβάθμιση.":
    "Alternate: the sections take the colors in turn. Flow: each section passes from its color to the next one's, like one long gradient.",
  "Εναλλαγή: οι ενότητες παίρνουν με τη σειρά τα χρώματα. Ροή: απαλή διαβάθμιση από τη μία ενότητα στην επόμενη.":
    "Alternate: the sections take the colors in turn. Flow: a gentle gradient from one section to the next.",
  "Χωρίς (προεπιλογή)": "None (default)",
  "Εναλλαγή χρωμάτων": "Alternating colors",
  "Ροή (απαλή διαβάθμιση)": "Flow (gentle gradient)",
  "Πρώτο χρώμα": "First color",
  "Δεύτερο χρώμα": "Second color",
  "Τρίτο χρώμα": "Third color",
  "Από τα χρώματα του ιστότοπου. Ακολουθούν το φωτεινό και το σκούρο θέμα.": "From the site's colors. They follow the light and the dark theme.",
  "Φόντο σελίδας": "Page background",
  "Επιφάνεια": "Surface",
  "Δευτερεύον": "Secondary",
  "Ήπιο": "Muted",
  "Απόχρωση χρώματος": "Color tint",
  "Κανένα": "None",
  // Tint strength
  "Ένταση απόχρωσης": "Tint strength",
  "Πόσο από το χρώμα του ιστότοπου μπαίνει στην απόχρωση: ήπια, μέτρια ή έντονη.":
    "How much of the site's color goes into the tint: soft, medium or strong.",
  "Σε μέτρια ή έντονη απόχρωση, όπου χρειάζεται, τα μικρά κείμενα στο χρώμα του ιστότοπου παίρνουν λίγο πιο σκούρο τόνο, ώστε να διαβάζονται καθαρά· τα κουμπιά δεν αλλάζουν.":
    "On a medium or strong tint, where needed, the small texts in the site's color take a slightly darker shade so they stay easy to read; the buttons do not change.",
  "Ήπια": "Soft",
  "Μέτρια": "Medium",
  "Έντονη": "Strong",
  "Πόσο από το χρώμα του ιστότοπου μπαίνει στην απόχρωση: Ήπια, Μέτρια ή Έντονη. Χωρίς ρύθμιση, Ήπια. Φαίνεται μόνο όταν κάποιο χρώμα ενότητας είναι η απόχρωση.":
    "How much of the site's color goes into the tint: Soft, Medium or Strong. Without a setting, Soft. Shown only when a section color is the tint.",
  // Edge
  "Όριο ανάμεσα στις ενότητες": "Edge between sections",
  "Απαλό: τα χρώματα ανακατεύονται. Καθαρό: σταθερή λωρίδα. Φύλλο: κάθε ενότητα πάνω στην προηγούμενη, με στρογγυλές γωνίες.":
    "Soft: the colors blend. Hard: a solid band. Sheet: each section laid over the one before, with rounded corners.",
  "Το απαλό όριο ανακατεύει τα χρώματα σε ύψος περίπου 180 px (ή όσο έχετε ορίσει στο μήκος μετάβασης) γύρω από το σημείο που συναντιούνται. Το ίδιο γίνεται και με το υποσέλιδο. Το «Φύλλο» δεν ανακατεύει χρώματα: οι στρογγυλές γωνίες δείχνουν το χρώμα της ενότητας από πάνω.":
    "A soft edge blends the colors over about 180 px (or the blend length you set) around the point where they meet. The footer is blended the same way. “Sheet” blends no colors: the rounded corners show the color of the section above.",
  "Απαλό (τα χρώματα ανακατεύονται στο όριο)": "Soft (the colors blend at the boundary)",
  "Καθαρό (σταθερή λωρίδα)": "Hard (a solid band)",
  "Μεγάλο όνομα": "Large name",
  "Πώς εμφανίζεται το κάτω μέρος της σελίδας. Στήλες: όπως σήμερα, το όνομα και τα στοιχεία σε στήλες. Μεγάλο όνομα: μια σύντομη φράση και ένα κουμπί κλήσης αριστερά, οι σύνδεσμοι δεξιά και το όνομα του ιατρείου με πολύ μεγάλα γράμματα στο κάτω μέρος, σε απαλό χρώμα.":
    "How the bottom of the page looks. Columns: as today, the name and the details in columns. Large name: a short line and a call button on the left, the links on the right and the office's name in very large letters at the bottom, on a soft color.",
  "Φύλλο (κάθε ενότητα πάνω στην προηγούμενη, με στρογγυλές γωνίες)": "Sheet (each section laid over the one before, with rounded corners)",
  // Focus
  "Εστίαση στην κύλιση": "Focus while scrolling",
  "Το στοιχείο στο μέσο της ορατής οθόνης είναι καθαρό· όσο πιο μακριά από το μέσο, τόσο πιο αχνό.":
    "The element in the middle of the visible screen is sharp; the further from the middle, the fainter.",
  "Αυτό ισχύει για κάθε στοιχείο της σελίδας (τίτλος, κείμενο, κάρτα, εικόνα, κουμπιά), και προς τα πάνω, κάτω από το μενού, όπως και προς τα κάτω. Το μενού μένει πάντα συμπαγές. Δεν ισχύει για επισκέπτη που έχει ζητήσει λιγότερη κίνηση, και δεν φαίνεται μέσα στον επεξεργαστή.":
    "This applies to every element of the page (a heading, a text, a card, an image, the buttons), upward (under the menu) as well as downward. The menu itself always stays solid. It does not apply to a visitor who has asked for less motion, and it is not shown inside the editor.",
  "Ξεθώριασμα": "Fade",
  // Focus strength
  "Ένταση εστίασης": "Focus strength",
  "Ήπια: το περιεχόμενο ξεθωριάζει ως το 40% στα άκρα της οθόνης. Έντονη: ως το 20%.":
    "Soft: the content fades to 40% at the edges of the screen. Strong: to 20%.",
  "Στην έντονη το ξεθώριασμα φτάνει ήδη στο ένα τρίτο του ύψους της ορατής οθόνης από το μέσο· στην ήπια, στα άκρα της ορατής οθόνης (κάτω από το μενού και στο κάτω άκρο). Το φόντο δεν ξεθωριάζει ποτέ.":
    "On strong the fade is already complete at a third of the visible screen's height from the middle; on soft, at the edges of the visible screen (below the menu and at the bottom edge). The background never fades.",
  "Ήπια: το περιεχόμενο των άλλων στοιχείων ξεθωριάζει ως το 40% στα άκρα της οθόνης. Έντονη: ως το 20%, και φτάνει εκεί ήδη στο ένα τρίτο του ύψους της ορατής οθόνης από το μέσο. Χωρίς ρύθμιση, Ήπια. Φαίνεται μόνο όταν η εστίαση είναι ενεργή.":
    "Soft: the content of the other elements fades to 40% at the edges of the screen. Strong: to 20%, getting there already at a third of the visible screen's height from the middle. Without a setting, Soft. Shown only when the focus is on.",
  // The four sliders (tint percent, blend length, focus floor and reach)
  "Μήκος μετάβασης": "Blend length",
  "Ελάχιστη ορατότητα": "Lowest visibility",
  "Απόσταση εξασθένισης": "Fade distance",
  "% του ύψους της οθόνης": "% of the screen's height",
  "Το ακριβές ποσοστό της απόχρωσης, από 0% ως 40%. Αντικαθιστά την επιλογή Ήπια, Μέτρια ή Έντονη.":
    "The exact share of the tint, from 0% to 40%. It replaces the choice of Soft, Medium or Strong.",
  "Αν διαλέξετε ξανά μία από αυτές, το ποσοστό σβήνει. Ισχύει για όλες τις οθόνες.":
    "If you pick one of those again, the percentage is removed. It applies to every screen size.",
  "Πόσο μακριά από το σημείο επαφής ανακατεύονται τα χρώματα δύο ενοτήτων, από 20 έως 300 px.":
    "How far from the point of contact the colors of two sections blend, from 20 to 300 px.",
  "Η προεπιλογή είναι 180 px. Σε κοντή ενότητα η μετάβαση δεν παίρνει ποτέ πάνω από το 45% του ύψους της ούτε το 24% του ύψους της οθόνης. Ισχύει για όλες τις οθόνες.":
    "The default is 180 px. On a short section the transition never takes more than 45% of its height nor 24% of the screen's height. It applies to every screen size.",
  "Πόσο ορατό μένει το περιεχόμενο μακριά από το μέσο: 0% σβήνει τελείως, 90% ξεθωριάζει ελάχιστα.":
    "How visible the content far from the middle stays: 0% fades out completely, 90% fades hardly at all.",
  "Η ήπια ρύθμιση είναι 40%, η έντονη 20%· αν διαλέξετε ξανά ήπια ή έντονη, το ποσοστό σβήνει. Ισχύει για όλες τις οθόνες.":
    "The soft setting is 40%, the strong one 20%; if you pick soft or strong again, the percentage is removed. It applies to every screen size.",
  "Σε ποια απόσταση από το μέσο της οθόνης το περιεχόμενο φτάνει στην ελάχιστη ορατότητα· πιο μακριά μένει σταθερό.":
    "At what distance from the middle of the screen the content reaches its lowest visibility; further away it stays constant.",
  "Το 50% είναι το άκρο της οθόνης (ήπια), το 33% το ένα τρίτο του ύψους της (έντονη). Μικρότερη τιμή σημαίνει πιο απότομο ξεθώριασμα. Ισχύει για όλες τις οθόνες.":
    "50% is the edge of the screen (soft), 33% a third of its height (strong). A smaller value means a steeper fade. It applies to every screen size.",
  // The schema labels (`editor-labels.el.ts`)
  "Ένταση απόχρωσης (ακριβής)": "Tint strength (exact)",
  "Το ακριβές ποσοστό του χρώματος του ιστότοπου μέσα στην απόχρωση, από 0% ως 40%. Αντικαθιστά την επιλογή Ήπια, Μέτρια ή Έντονη. Χωρίς ρύθμιση, ισχύει η επιλογή.":
    "The exact share of the site's color in the tint, from 0% to 40%. It replaces the choice of Soft, Medium or Strong. Without a setting, the choice applies.",
  "Πόσο μακριά από το όριο δύο ενοτήτων ανακατεύονται τα χρώματά τους, από 20 έως 300 px. Χωρίς ρύθμιση, 180 px. Ισχύει μόνο στο απαλό όριο της εναλλαγής χρωμάτων.":
    "How far from the boundary of two sections their colors blend, from 20 to 300 px. Without a setting, 180 px. It applies only to the soft edge of alternating colors.",
  "Πόσο ορατό μένει το ξεθωριασμένο περιεχόμενο, από 0% ως 90%. Χωρίς ρύθμιση, ισχύει η ένταση της εστίασης (ήπια 40%, έντονη 20%). Φαίνεται μόνο όταν η εστίαση είναι ενεργή.":
    "How visible the faded content stays, from 0% to 90%. Without a setting, the focus strength applies (soft 40%, strong 20%). Shown only when the focus is on.",
  "Σε ποια απόσταση από το μέσο της ορατής οθόνης το περιεχόμενο φτάνει στην ελάχιστη ορατότητα, από 10% ως 50% του ύψους της. Χωρίς ρύθμιση, ισχύει η ένταση της εστίασης (ήπια 50%, έντονη 33%). Φαίνεται μόνο όταν η εστίαση είναι ενεργή.":
    "At what distance from the middle of the visible screen the content reaches its lowest visibility, from 10% to 50% of its height. Without a setting, the focus strength applies (soft 50%, strong 33%). Shown only when the focus is on.",
  "Χιλιοστά του δευτερολέπτου (0 έως 1000, ανά 50) που προστίθενται στη διάρκεια κάθε εισόδου που δεν έχει δική της διάρκεια. Χωρίς ρύθμιση, καμία προσθήκη.":
    "Milliseconds (0 to 1000, in steps of 50) added to the duration of every entrance that has no duration of its own. Without a setting, nothing is added.",
  "Φόντο που ξεχωρίζει τις ενότητες της σελίδας και εστίαση στην κύλιση. Χωρίς ρύθμιση, οι ενότητες μένουν όπως ήταν.":
    "A background that sets the sections of the page apart, and focus while scrolling. Without a setting, the sections stay as they were.",
  "Μια λωρίδα χρώματος πίσω από κάθε ενότητα. Οι ενότητες με δικό τους φόντο το σβήνουν απαλά στα άκρα του· η κεφαλίδα δεν αλλάζει.":
    "A band of color behind each section. Sections with a background of their own fade it gently at its edges; the header does not change.",
  "Τρόπος": "Pattern",
  "Χρώματα ενοτήτων": "Section colors",
  "Από ένα έως τρία χρώματα του ιστότοπου (φόντο σελίδας, επιφάνεια, δευτερεύον, ήπιο).": "One to three of the site's colors (page background, surface, secondary, muted).",
  "Απαλό: τα χρώματα δύο ενοτήτων ανακατεύονται σε μια ζώνη γύρω από το όριο, χωρίς γραμμή. Καθαρό: σταθερή λωρίδα. Φύλλο: κάθε ενότητα μπαίνει λίγο πάνω στην προηγούμενη, με μεγάλες στρογγυλές γωνίες επάνω.":
    "Soft: the colors of two sections blend in a zone around the boundary, with no line. Hard: a solid band. Sheet: each section comes a little over the one before, with large rounded corners at its top.",
  "Κάθε στοιχείο (τίτλος, κείμενο, κάρτα, εικόνα, κουμπιά) ξεθωριάζει ανάλογα με τη δική του θέση: αυτό που βρίσκεται στο μέσο της οθόνης, κάτω από το μενού, φαίνεται πλήρως, των άλλων ξεθωριάζει ομαλά ως το 40% στα άκρα της οθόνης, πάνω και κάτω, ενώ το φόντο και το μενού δεν ξεθωριάζουν ποτέ. Δεν ισχύει όταν ο επισκέπτης έχει ζητήσει λιγότερη κίνηση.":
    "Each element (a heading, a text, a card, an image, the buttons) fades by its own place: the one in the middle of the screen, below the menu, is at full strength; the others fade smoothly to 40% at the edges of the screen, above and below, while the background and the menu never fade. It does not apply when the visitor has asked for less motion.",
  // Extra entrance time
  "Επιπλέον χρόνος εισόδου": "Extra entrance time",
  "Κάνει πιο αργή την είσοδο κάθε στοιχείου που δεν έχει δική του διάρκεια. Μια κίνηση στην οποία έχετε ορίσει εσείς διάρκεια δεν αλλάζει. Με «Καμία κίνηση» δεν έχει αποτέλεσμα.":
    "Slows down the entrance of every element that has no duration of its own. A motion whose duration you set yourself does not change. With “No motion” it has no effect.",
  // Color roles of the Στυλ tab (UXF-06, `color-token-names.ts`); «Φόντο σελίδας» and «Κείμενο» are entered above and elsewhere
  "Απαλό φόντο ενοτήτων": "Soft section background",
  "Χρώμα έμφασης": "Accent color",
  "Χρώμα έμφασης, ελαφρύτερο": "Accent color, lighter",
  "Φόντο καρτών": "Card background",
  "Κείμενο σε κάρτες": "Text on cards",
  "Φόντο αναδυόμενων πλαισίων": "Pop-up background",
  "Κείμενο σε αναδυόμενα πλαίσια": "Text in pop-ups",
  "Κύριο κουμπί": "Main button",
  "Κείμενο σε κύριο κουμπί": "Text on the main button",
  "Δευτερεύον κουμπί": "Secondary button",
  "Κείμενο σε δευτερεύον κουμπί": "Text on the secondary button",
  "Ήσυχο φόντο": "Quiet background",
  "Δευτερεύον κείμενο": "Secondary text",
  "Φόντο επισήμανσης": "Highlight background",
  "Κείμενο σε επισήμανση": "Text on a highlight",
  "Χρώμα σφάλματος": "Error color",
  "Περιγράμματα": "Borders",
  "Περίγραμμα πεδίων": "Field outline",
  "Περίγραμμα εστίασης": "Focus outline",
  "Χρώμα γραφήματος 1": "Chart color 1",
  "Χρώμα γραφήματος 2": "Chart color 2",
  "Χρώμα γραφήματος 3": "Chart color 3",
  "Χρώμα γραφήματος 4": "Chart color 4",
  "Χρώμα γραφήματος 5": "Chart color 5",
  "Φόντο πλευρικής στήλης": "Sidebar background",
  "Κείμενο σε πλευρική στήλη": "Text in the sidebar",
  "Κύριο κουμπί πλευρικής στήλης": "Sidebar main button",
  "Κείμενο σε κύριο κουμπί πλευρικής στήλης": "Text on the sidebar main button",
  "Επισήμανση πλευρικής στήλης": "Sidebar highlight",
  "Κείμενο σε επισήμανση πλευρικής στήλης": "Text on the sidebar highlight",
  "Περιγράμματα πλευρικής στήλης": "Sidebar borders",
  "Περίγραμμα εστίασης πλευρικής στήλης": "Sidebar focus outline",
  "Βασικά": "Main",
};
