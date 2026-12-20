/**
 * English for the field labels of the animation setting (RS-ANIM-02, `editor-labels.el.ts`): the section's entrance, the site's
 * component kinds and the groups under them, then the editor panel's own texts (RS-ANIM-05, `admin/animation-panel.tsx`). Greek text → English
 * text; see `ui-text/index.ts`.
 */
export const EN: Record<string, string> = {
  "Εφέ εμφάνισης":
    "Entrance effect",
  "Πώς εμφανίζεται: σταδιακά, με ολίσθηση, με μεγέθυνση και άλλα. Με την επιλογή «Κανένα» δεν έχει εφέ εμφάνισης.":
    "How it appears: fading in, sliding, zooming and more. With “None” it has no entrance effect.",
  "Πότε ξεκινά":
    "When it starts",
  "Όταν φορτώνει η σελίδα ή όταν ο επισκέπτης φτάνει στο σημείο κυλώντας.":
    "When the page loads, or when the visitor scrolls to it.",
  "Διάρκεια εμφάνισης":
    "Entrance duration",
  "Πόσο διαρκεί η εμφάνιση, σε χιλιοστά του δευτερολέπτου (100 έως 3000). Χωρίς τιμή, ακολουθεί το επίπεδο κίνησης του ιστότοπου.":
    "How long the entrance lasts, in milliseconds (100 to 3000). Without a value, it follows the site's motion level.",
  "Καθυστέρηση εμφάνισης":
    "Entrance delay",
  "Πόσο περιμένει πριν ξεκινήσει, σε χιλιοστά του δευτερολέπτου (0 έως 3000).":
    "How long it waits before it starts, in milliseconds (0 to 3000).",
  "Καμπύλη εμφάνισης: x1":
    "Entrance curve: x1",
  "Η δική σας καμπύλη επιτάχυνσης της εμφάνισης: οριζόντια θέση του πρώτου σημείου ελέγχου (0 έως 1).":
    "Your own entrance easing curve: horizontal position of the first control point (0 to 1).",
  "Καμπύλη εμφάνισης: y1":
    "Entrance curve: y1",
  "Η δική σας καμπύλη επιτάχυνσης της εμφάνισης: κατακόρυφη θέση του πρώτου σημείου ελέγχου (-1 έως 2).":
    "Your own entrance easing curve: vertical position of the first control point (-1 to 2).",
  "Καμπύλη εμφάνισης: x2":
    "Entrance curve: x2",
  "Η δική σας καμπύλη επιτάχυνσης της εμφάνισης: οριζόντια θέση του δεύτερου σημείου ελέγχου (0 έως 1).":
    "Your own entrance easing curve: horizontal position of the second control point (0 to 1).",
  "Καμπύλη εμφάνισης: y2":
    "Entrance curve: y2",
  "Η δική σας καμπύλη επιτάχυνσης της εμφάνισης: κατακόρυφη θέση του δεύτερου σημείου ελέγχου (-1 έως 2).":
    "Your own entrance easing curve: vertical position of the second control point (-1 to 2).",
  "Απόσταση εμφάνισης":
    "Entrance distance",
  "Από πόσο μακριά ξεκινά η κίνηση, σε pixel (0 έως 200).":
    "How far away the movement starts, in pixels (0 to 200).",
  "Ένταση εμφάνισης":
    "Entrance strength",
  "Πόσο έντονο είναι το εφέ εμφάνισης, από 0 έως 100.":
    "How strong the entrance effect is, from 0 to 100.",
  "Κατεύθυνση εμφάνισης":
    "Entrance direction",
  "Προς ποια κατεύθυνση κινείται καθώς εμφανίζεται: για παράδειγμα «πάνω» σημαίνει ότι ανεβαίνει στη θέση του.":
    "Which way it travels as it appears: for example “up” means it rises into place.",
  "Με σταδιακή εμφάνιση":
    "With fading",
  "Αν είναι κλειστό, κινείται χωρίς να ξεθωριάζει.":
    "When off, it moves without fading in.",
  "Επανάληψη εμφάνισης":
    "Entrance replay",
  "Μία φορά, κάθε φορά που ξαναφαίνεται, ή και αντίστροφα όταν φεύγει από την οθόνη.":
    "Once, every time it comes back into view, or also backwards when it leaves the screen.",
  "Γραμμή εκκίνησης":
    "Start line",
  "Η γραμμή της οθόνης που πρέπει να περάσει για να ξεκινήσει: κάτω ή στη μέση.":
    "The line of the screen it has to pass before it starts: bottom or middle.",
  "Πόσο πρέπει να φαίνεται":
    "How much must show",
  "Το ποσοστό του που πρέπει να φανεί πριν ξεκινήσει, από 0 έως 100.":
    "The share of it that has to show before it starts, from 0 to 100.",
  "Ένα-ένα":
    "One by one",
  "Τα περιεχόμενα εμφανίζονται το ένα μετά το άλλο, αντί για όλα μαζί.":
    "The contents appear one after another instead of all together.",
  "Διάστημα ανάμεσά τους":
    "Gap between them",
  "Πόσο περιμένει το καθένα μετά το προηγούμενο, σε χιλιοστά του δευτερολέπτου (0 έως 300).":
    "How long each one waits after the one before, in milliseconds (0 to 300).",
  "Εφέ ποντικιού και πληκτρολογίου":
    "Pointer and keyboard effect",
  "Πώς αντιδρά όταν περνά από πάνω το ποντίκι ή όταν το επιλέγει το πληκτρολόγιο. Με την επιλογή «Κανένα» δεν αντιδρά καθόλου.":
    "How it reacts when the pointer passes over it or the keyboard focuses it. With “None” it does not react at all.",
  "Διάρκεια αντίδρασης":
    "Reaction duration",
  "Πόσο διαρκεί η αντίδραση, σε χιλιοστά του δευτερολέπτου (100 έως 1000). Χωρίς τιμή, ακολουθεί το επίπεδο κίνησης του ιστότοπου.":
    "How long the reaction lasts, in milliseconds (100 to 1000). Without a value, it follows the site's motion level.",
  "Καμπύλη αντίδρασης: x1":
    "Reaction curve: x1",
  "Η δική σας καμπύλη επιτάχυνσης της αντίδρασης: οριζόντια θέση του πρώτου σημείου ελέγχου (0 έως 1).":
    "Your own reaction easing curve: horizontal position of the first control point (0 to 1).",
  "Καμπύλη αντίδρασης: y1":
    "Reaction curve: y1",
  "Η δική σας καμπύλη επιτάχυνσης της αντίδρασης: κατακόρυφη θέση του πρώτου σημείου ελέγχου (-1 έως 2).":
    "Your own reaction easing curve: vertical position of the first control point (-1 to 2).",
  "Καμπύλη αντίδρασης: x2":
    "Reaction curve: x2",
  "Η δική σας καμπύλη επιτάχυνσης της αντίδρασης: οριζόντια θέση του δεύτερου σημείου ελέγχου (0 έως 1).":
    "Your own reaction easing curve: horizontal position of the second control point (0 to 1).",
  "Καμπύλη αντίδρασης: y2":
    "Reaction curve: y2",
  "Η δική σας καμπύλη επιτάχυνσης της αντίδρασης: κατακόρυφη θέση του δεύτερου σημείου ελέγχου (-1 έως 2).":
    "Your own reaction easing curve: vertical position of the second control point (-1 to 2).",
  "Απόσταση ανύψωσης":
    "Lift distance",
  "Πόσο ανασηκώνεται, σε pixel (0 έως 40). Το στοιχείο πρέπει να μένει κάτω από το ποντίκι.":
    "How far it lifts, in pixels (0 to 40). The element has to stay under the pointer.",
  "Ένταση αντίδρασης":
    "Reaction strength",
  "Πόσο έντονη είναι η αντίδραση, από 0 έως 100.":
    "How strong the reaction is, from 0 to 100.",
  "Κατεύθυνση αντίδρασης":
    "Reaction direction",
  "Προς ποια κατεύθυνση ανασηκώνεται: πάνω, κάτω, αριστερά ή δεξιά.":
    "Which way it lifts: up, down, left or right.",
  "Παραλλαγή αντίδρασης":
    "Reaction variant",
  "Μια παραλλαγή του ίδιου εφέ, για παράδειγμα από ποια πλευρά γεμίζει το χρώμα. Χωρίς τιμή, το εφέ είναι στην απλή του μορφή.":
    "A variation of the same effect, for example from which side the color fills. Without a value, the effect is in its plain form.",
  "Χρώμα αντίδρασης":
    "Reaction color",
  "Ένα από τα χρώματα του ιστότοπου: έμφαση, κύριο ή χρώμα κειμένου. Ποτέ ελεύθερο χρώμα.":
    "One of the site's colors: accent, primary or text color. Never a free color.",
  "Τι κινείται στην αντίδραση":
    "What moves on reaction",
  "Το ίδιο το στοιχείο, το εικονίδιο ή η εικόνα μέσα του.":
    "The element itself, or the icon or image inside it.",
  "Σκιά αντίδρασης":
    "Reaction shadow",
  "Αν θα εμφανίζεται σκιά κάτω από το στοιχείο καθώς αντιδρά.":
    "Whether a shadow shows under the element as it reacts.",
  "Εφέ προσοχής":
    "Attention effect",
  "Μια σύντομη κίνηση που τραβά το βλέμμα: παλμός, κούνημα, αναπήδηση και άλλα. Με την επιλογή «Κανένα» δεν παίζει.":
    "A short movement that draws the eye: pulse, shake, bounce and more. With “None” it does not play.",
  "Πότε παίζει":
    "When it plays",
  "Όταν φορτώνει η σελίδα, όταν ο επισκέπτης φτάνει κυλώντας, όταν περνά το ποντίκι ή όταν πατά.":
    "When the page loads, when the visitor scrolls to it, on pointer hover or on a click.",
  "Διάρκεια κίνησης":
    "Movement duration",
  "Πόσο διαρκεί κάθε κύκλος, σε χιλιοστά του δευτερολέπτου (300 έως 3000). Χωρίς τιμή, κρατά τη φυσική διάρκεια του εφέ.":
    "How long each cycle lasts, in milliseconds (300 to 3000). Without a value, it keeps the effect's own length.",
  "Καθυστέρηση κίνησης":
    "Movement delay",
  "Πόσο περιμένει πριν παίξει, σε χιλιοστά του δευτερολέπτου (0 έως 3000).":
    "How long it waits before it plays, in milliseconds (0 to 3000).",
  "Καμπύλη κίνησης: x1":
    "Movement curve: x1",
  "Η δική σας καμπύλη επιτάχυνσης της κίνησης: οριζόντια θέση του πρώτου σημείου ελέγχου (0 έως 1).":
    "Your own movement easing curve: horizontal position of the first control point (0 to 1).",
  "Καμπύλη κίνησης: y1":
    "Movement curve: y1",
  "Η δική σας καμπύλη επιτάχυνσης της κίνησης: κατακόρυφη θέση του πρώτου σημείου ελέγχου (-1 έως 2).":
    "Your own movement easing curve: vertical position of the first control point (-1 to 2).",
  "Καμπύλη κίνησης: x2":
    "Movement curve: x2",
  "Η δική σας καμπύλη επιτάχυνσης της κίνησης: οριζόντια θέση του δεύτερου σημείου ελέγχου (0 έως 1).":
    "Your own movement easing curve: horizontal position of the second control point (0 to 1).",
  "Καμπύλη κίνησης: y2":
    "Movement curve: y2",
  "Η δική σας καμπύλη επιτάχυνσης της κίνησης: κατακόρυφη θέση του δεύτερου σημείου ελέγχου (-1 έως 2).":
    "Your own movement easing curve: vertical position of the second control point (-1 to 2).",
  "Ένταση κίνησης":
    "Movement strength",
  "Πόσο έντονη είναι η κίνηση, από 0 έως 100.":
    "How strong the movement is, from 0 to 100.",
  "Κατεύθυνση κίνησης":
    "Movement direction",
  "Πάνω ή κάτω, για τα εφέ που κινούνται κατακόρυφα.":
    "Up or down, for the effects that move vertically.",
  "Παραλλαγή κίνησης":
    "Movement variant",
  "Μια παραλλαγή του ίδιου εφέ. Χωρίς τιμή, το εφέ είναι στην απλή του μορφή.":
    "A variation of the same effect. Without a value, the effect is in its plain form.",
  "Επαναλήψεις":
    "Repeats",
  "Πόσες φορές παίζει (1 έως 10). Το «Συνεχώς» επιτρέπεται μόνο όταν η κίνηση ξεκινά με το ποντίκι. Ό,τι ξεκινά μόνο του σταματά μέσα σε 5 δευτερόλεπτα.":
    "How many times it plays (1 to 10). “Endlessly” is allowed only when the movement starts on hover. Anything that starts by itself stops within 5 seconds.",
  "Τι κινείται στην κίνηση":
    "What moves in the movement",
  "Εφέ με την κύλιση":
    "Scroll-linked effect",
  "Κίνηση που ακολουθεί την κύλιση της σελίδας: ξεθώριασμα ή παράλλαξη. Δουλεύει μόνο σε προγράμματα περιήγησης που το υποστηρίζουν.":
    "Movement that follows the page's scrolling: fading or parallax. It works only in browsers that support it.",
  "Ένταση με την κύλιση":
    "Scroll-linked strength",
  "Πόσο έντονο είναι το εφέ με την κύλιση, από 0 έως 100.":
    "How strong the scroll-linked effect is, from 0 to 100.",
  "Κατεύθυνση με την κύλιση":
    "Scroll-linked direction",
  "Πάνω ή κάτω, για την παράλλαξη.":
    "Up or down, for the parallax.",
  "Όταν ζητείται λιγότερη κίνηση":
    "When less motion is asked for",
  "Τι βλέπει ένας επισκέπτης που έχει ζητήσει λιγότερη κίνηση από τη συσκευή του: καμία κίνηση ή μόνο σταδιακή εμφάνιση.":
    "What a visitor sees who has asked their device for less motion: no motion, or only a fade-in.",
  "Κίνηση ενότητας":
    "Section motion",
  "Η κίνηση αυτής της ενότητας: πώς εμφανίζεται και τι ακολουθούν τα στοιχεία μέσα της. Χωρίς ρύθμιση, ακολουθεί την κίνηση του ιστότοπου.":
    "This section's motion: how it appears and what the elements inside follow. Without a setting, it follows the site's motion.",
  "Κίνηση ανά είδος στοιχείου":
    "Motion per kind of element",
  "Κίνηση που παίρνουν όλα τα κουμπιά, όλες οι κάρτες, όλες οι εικόνες ή όλα τα εικονίδια του ιστότοπου. Χωρίς ρύθμιση, κρατούν όποια κίνηση έχουν ήδη.":
    "Motion that all buttons, all cards, all images or all icons of the site get. Without a setting, they keep whatever motion they already have.",
  "Κουμπιά":
    "Buttons",
  "Η κίνηση όλων των κουμπιών των ενοτήτων.":
    "The motion of all buttons in the sections.",
  "Κάρτες":
    "Cards",
  "Η κίνηση όλων των καρτών που είναι σύνδεσμοι.":
    "The motion of all cards that are links.",
  "Εικόνες":
    "Images",
  "Η κίνηση όλων των εικόνων των ενοτήτων.":
    "The motion of all images in the sections.",
  "Εικονίδια":
    "Icons",
  "Η κίνηση των εικονιδίων μέσα σε κουμπιά και κάρτες που πατιούνται.":
    "The motion of the icons inside buttons and cards that can be pressed.",
  "Δεν έχει δική του κίνηση: παίρνει όσα ορίζει ο ιστότοπος.":
    "It has no motion of its own: it takes what the site sets.",
  "Δεν έχει δική του κίνηση: ακολουθεί το επίπεδο κίνησης του ιστότοπου.":
    "It has no motion of its own: it follows the site's motion level.",
  "Κίνηση…":
    "Motion…",
  "Δική μου καμπύλη":
    "My own curve",
  "Σύρετε τις δύο λαβές ή επιλέξτε μία και πατήστε τα βέλη: 0,01 ανά βήμα, ή 0,1 με πατημένο το Shift.":
    "Drag the two handles, or pick one and press the arrow keys: 0.01 a step, or 0.1 with Shift held.",
  "Λαβή {number}: x {x}, y {y}":
    "Handle {number}: x {x}, y {y}",
  "Αναπαραγωγή ξανά":
    "Play again",
  "Είσοδος":
    "Entrance",
  "Ποντίκι και πληκτρολόγιο":
    "Mouse and keyboard",
  "Προσοχή και πάτημα":
    "Attention and press",
  "Με την κύλιση":
    "With scrolling",
  "Πώς εμφανίζεται το στοιχείο: όταν φορτώνει η σελίδα ή όταν ο επισκέπτης φτάνει σε αυτό κυλώντας.":
    "How the element appears: when the page loads, or when the visitor scrolls to it.",
  "Πώς αντιδρά όταν περνά από πάνω το ποντίκι ή όταν το επιλέγει το πληκτρολόγιο.":
    "How it reacts when the mouse passes over it or the keyboard selects it.",
  "Μια σύντομη κίνηση που τραβά το βλέμμα: μόλις φορτώσει η σελίδα, όταν φτάνει ο επισκέπτης, με το ποντίκι ή με πάτημα.":
    "A short movement that catches the eye: as soon as the page loads, when the visitor arrives, with the mouse or with a press.",
  "Κίνηση που ακολουθεί την κύλιση της σελίδας, όπου το υποστηρίζει ο περιηγητής του επισκέπτη.":
    "Motion that follows the page's scrolling, where the visitor's browser supports it.",
  "Σταδιακή εμφάνιση":
    "Fade in",
  "Ολίσθηση":
    "Slide",
  "Σμίκρυνση":
    "Zoom out",
  "Αναστροφή":
    "Flip",
  "Είσοδος με περιστροφή":
    "Rotate in",
  "Αστραπιαία είσοδος":
    "Light speed",
  "Ελατήριο":
    "Spring",
  "Μεγάλωμα":
    "Grow",
  "Μίκρεμα":
    "Shrink",
  "Περιστροφή":
    "Turn",
  "Λοξή κλίση":
    "Skew",
  "Γέμισμα χρώματος":
    "Color fill",
  "Υπογράμμιση":
    "Underline",
  "Καρδιοχτύπι":
    "Heartbeat",
  "Αναπήδηση":
    "Bounce",
  "Κούνημα":
    "Shake",
  "Αιώρηση":
    "Swing",
  "Ταλάντευση":
    "Wobble",
  "Ζελέ":
    "Jello",
  "Λάστιχο":
    "Rubber band",
  "Τα-ντα":
    "Ta-da",
  "Ξεπετάγεται":
    "Pop",
  "Επίπλευση":
    "Bob",
  "Αναλαμπή":
    "Flash",
  "Σβήνει-ανάβει με την κύλιση":
    "Fade with scrolling",
  "Παράλλαξη":
    "Parallax",
  "Παιχνιδιάρικο":
    "Playful",
  "Κίνδυνος αναλαμπής":
    "Flashing risk",
  "Παιχνιδιάρικο εφέ: σε ιστότοπο ιατρού προτιμήστε ήρεμα εφέ. Ο έλεγχος πριν από τη δημοσίευση θα το επισημάνει κι αυτός.":
    "Playful effect: on a doctor's site prefer calm effects. The publish check will point it out as well.",
  "Κίνδυνος αναλαμπής: το εφέ αναβοσβήνει. Μπορεί να ενοχλήσει επισκέπτες με ευαισθησία στο φως· κρατήστε το σπάνιο και αργό.":
    "Flashing risk: the effect flashes. It can bother visitors who are sensitive to light; keep it rare and slow.",
  "Προς τα πάνω":
    "Upwards",
  "Προς τα κάτω":
    "Downwards",
  "Προς τα αριστερά":
    "To the left",
  "Προς τα δεξιά":
    "To the right",
  "Προς τα πάνω αριστερά":
    "Up and to the left",
  "Προς τα πάνω δεξιά":
    "Up and to the right",
  "Προς τα κάτω αριστερά":
    "Down and to the left",
  "Προς τα κάτω δεξιά":
    "Down and to the right",
  "Χωρίς κατεύθυνση":
    "No direction",
  "Όταν φτάνει ο επισκέπτης":
    "When the visitor arrives",
  "Μόλις φορτώσει η σελίδα":
    "As soon as the page loads",
  "Με το ποντίκι":
    "With the mouse",
  "Με πάτημα":
    "With a press",
  "Μία φορά":
    "Once",
  "Κάθε φορά που ξαναφαίνεται":
    "Every time it comes back into view",
  "Και αντίστροφα όταν φεύγει":
    "And backwards when it leaves",
  "Κάτω στην οθόνη":
    "Low on the screen",
  "Στη μέση της οθόνης":
    "In the middle of the screen",
  "Κύριο χρώμα":
    "Primary color",
  "Το ίδιο το στοιχείο":
    "The element itself",
  "Το εικονίδιο μέσα του":
    "The icon inside it",
  "Η εικόνα μέσα του":
    "The image inside it",
  "Στροφή":
    "Turn",
  "Στροφή με μεγέθυνση":
    "Turn and grow",
  "Πλήρης στροφή":
    "Full turn",
  "Προς τα εμπρός":
    "Forwards",
  "Προς τα πίσω":
    "Backwards",
  "Σταδιακό χρώμα":
    "Fading color",
  "Σάρωση προς τα δεξιά":
    "Sweep to the right",
  "Σάρωση προς τα αριστερά":
    "Sweep to the left",
  "Σάρωση προς τα πάνω":
    "Sweep upwards",
  "Σάρωση προς τα κάτω":
    "Sweep downwards",
  "Από το κέντρο":
    "From the center",
  "Από το κέντρο, οριζόντια":
    "From the center, sideways",
  "Από το κέντρο, κάθετα":
    "From the center, vertically",
  "Κυκλικά":
    "Round",
  "Κάτω, από αριστερά":
    "Below, from the left",
  "Κάτω, από το κέντρο":
    "Below, from the center",
  "Κάτω, από δεξιά":
    "Below, from the right",
  "Πάνω, από αριστερά":
    "Above, from the left",
  "Πάνω, από το κέντρο":
    "Above, from the center",
  "Πάνω, από δεξιά":
    "Above, from the right",
  "Απλώνεται προς τα έξω":
    "Spreads outwards",
  "Μαζεύεται προς τα μέσα":
    "Draws inwards",
  "Εσωτερικό πλαίσιο":
    "Inner frame",
  "Μεγαλώνει":
    "Grows",
  "Μικραίνει":
    "Shrinks",
  "Προς τα έξω":
    "Outwards",
  "Προς τα μέσα":
    "Inwards",
  "Οριζόντια":
    "Sideways",
  "Κάθετα":
    "Vertically",
  "Με περιστροφή":
    "With a turn",
  "Γραμμική":
    "Linear",
  "Ομαλή":
    "Smooth",
  "Επιτάχυνση":
    "Ease in",
  "Επιβράδυνση":
    "Ease out",
  "Επιτάχυνση-επιβράδυνση":
    "Ease in and out",
  "Απαλή επιβράδυνση":
    "Gentle ease out",
  "Έντονη επιβράδυνση":
    "Strong ease out",
  "Πολύ έντονη επιβράδυνση":
    "Very strong ease out",
  "Με μικρή υπέρβαση":
    "With a slight overshoot",
  "Υπέρβαση και στις δύο άκρες":
    "Overshoot at both ends",
  "η εμφάνιση ήδη ξεθωριάζει το στοιχείο":
    "the entrance already fades the element in",
  "η ανύψωση και η παράλλαξη κινούν και οι δύο το ίδιο πράγμα":
    "a lift and a parallax both move the same thing",
  "η αναλαμπή και το ξεθώριασμα με την κύλιση αλλάζουν και οι δύο τη διαφάνεια":
    "a flash and a scroll fade both change the opacity",
  "η εικόνα ή το εικονίδιο δεν βρίσκεται μέσα σε κουμπί ή σε κουτί με σύνδεσμο, που θα την κινούσε":
    "the image or icon is not inside a button or a box with a link, which would move it",
  "το κουμπί ή το κουτί γύρω της κινεί ήδη τις εικόνες και τα εικονίδια μέσα του":
    "the button or box around it already moves the images and icons inside it",
  "ένα εικονίδιο με δική του κίνηση δεν παίρνει τις κινήσεις του ιστότοπου":
    "an icon with an animation of its own does not get the site's animations",
  "η κίνηση με το ποντίκι και το εφέ προσοχής με το ποντίκι θα χρειάζονταν διαφορετικό σκανδαλισμό":
    "the mouse movement and the attention effect on the mouse would need different triggers",
  "μια εικόνα ή ένα εικονίδιο δεν μπορεί να σχεδιάσει στρώμα πάνω της":
    "an image or an icon cannot draw a layer over itself",
  "το στοιχείο θα έπρεπε να κόψει αυτό το γέμισμα, και θα έκοβε το περίγραμμα εστίασης ενός κουμπιού ή συνδέσμου μέσα του":
    "the element would have to clip this fill, and would cut off the focus outline of a button or link inside it",
  "το στοιχείο σχεδιάζει ήδη δικό του στρώμα ή είναι τοποθετημένο με θέση":
    "the element already draws a layer of its own or is positioned",
  "το στοιχείο κόβει ό,τι βγαίνει έξω από αυτό":
    "the element clips whatever extends outside it",
  "Η εμφάνιση γίνεται μόλις φορτώσει η σελίδα, γι' αυτό η καθυστέρηση και η διάρκεια μειώθηκαν ώστε να χωρούν μαζί σε {limit} χιλιοστά του δευτερολέπτου.":
    "The entrance happens as soon as the page loads, so the delay and the duration were reduced to fit together within {limit} milliseconds.",
  "Αφαιρέθηκε η κίνηση «{group}»: δεν μπορεί να υπάρχει μαζί με την «{other}» στο ίδιο στοιχείο.":
    "The “{group}” motion was removed: it cannot share an element with “{other}”.",
  "Το «Συνεχώς» επιτρέπεται μόνο όταν η κίνηση ξεκινά με το ποντίκι, γι' αυτό αφαιρέθηκε.":
    "“Endlessly” is allowed only when the motion starts with the mouse, so it was removed.",
  "Η κίνηση πρέπει να παίζει τουλάχιστον σε μία συσκευή. Για να μην παίζει πουθενά, επιλέξτε «Καμία».":
    "The motion must play on at least one device. To have it play nowhere, choose “None”.",
  "Επικολλήθηκε. Δεν ταιριάζουν εδώ και δεν επικολλήθηκαν: {names}.":
    "Pasted. These do not fit here and were not pasted: {names}.",
  "Το «Ένα-ένα» και το διάστημα ανήκουν σε ενότητα, κουτί ή λίστα: αυτό το στοιχείο δεν έχει περιεχόμενα να εμφανίσει ένα-ένα.":
    "“One by one” and the gap belong to a section, a box or a list: this element has no contents to show one by one.",
  "Το διάστημα δεν έχει αποτέλεσμα χωρίς το «Ένα-ένα».":
    "The gap has no effect without “One by one”.",
  "Όταν η εμφάνιση γίνεται μόλις φορτώσει η σελίδα, τα περιεχόμενα εμφανίζονται όλα μαζί. Για ένα-ένα επιλέξτε «Όταν φτάνει ο επισκέπτης».":
    "When the entrance happens as soon as the page loads, the contents appear all together. For one by one, choose “When the visitor arrives”.",
  "Η εμφάνιση μόλις φορτώσει η σελίδα πρέπει να τελειώνει σε {limit} χιλιοστά του δευτερολέπτου, μαζί με την καθυστέρηση.":
    "An entrance as soon as the page loads should finish within {limit} milliseconds, the delay included.",
  "Ένας κύκλος αναλαμπής διαρκεί τουλάχιστον {min} χιλιοστά (το πολύ δύο αναλαμπές το δευτερόλεπτο)· ο ιστότοπος το διορθώνει μόνος του.":
    "A flash cycle lasts at least {min} milliseconds (at most two flashes a second); the site corrects it by itself.",
  "Μια κίνηση που ξεκινά μόνη της σταματά μέσα σε {max} χιλιοστά του δευτερολέπτου· ο ιστότοπος την κόβει.":
    "A motion that starts by itself stops within {max} milliseconds; the site cuts it short.",
  "Αυτά τα δύο εφέ δεν μπορούν να υπάρχουν μαζί στο ίδιο στοιχείο: κινούν το ίδιο πράγμα.":
    "These two effects cannot share an element: they move the same thing.",
  "Σε βίντεο YouTube ή Vimeo, σε χάρτη και σε λίστα που εμφανίζεται ως καρουζέλ, ακορντεόν, συλλογή ή καρτέλες, η κίνηση δεν εμφανίζεται.":
    "On a YouTube or Vimeo video, a map and a list shown as a carousel, accordion, gallery or tabs, the motion is not drawn.",
  "Η ενότητα έχει «Χωρίς κίνηση»: οι κινήσεις μέσα της δεν παίζουν.":
    "The section has “No motion”: the motion inside it does not play.",
  "Από τον ιστότοπο":
    "From the site",
  "Από τον ιστότοπο: «{effect}» δεν εμφανίζεται εδώ, γιατί {reason}.":
    "From the site: “{effect}” is not drawn here, because {reason}.",
  "Επαναφορά: {name}":
    "Restore: {name}",
  "Η τιμή {typed} μπαίνει ανά {step}· κρατήθηκε το {kept}.":
    "{typed} goes in steps of {step}; {kept} was kept.",
  "{unit}, από {min} έως {max}":
    "{unit}, from {min} to {max}",
  "{unit}, από {min} έως {max}, ανά {step}":
    "{unit}, from {min} to {max}, in steps of {step}",
  "από το επίπεδο":
    "from the level",
  "προεπιλογή του εφέ":
    "the effect's default",
  "Καμπύλη κίνησης":
    "Motion curve",
  "Όπως το εφέ":
    "As the effect",
  "Συνεχώς":
    "Endlessly",
  "Κίνηση ανά συσκευή":
    "Motion by device",
  "Διαλέξτε σε ποιες συσκευές παίζει η κίνηση (τουλάχιστον μία).":
    "Choose the devices where the motion plays (at least one).",
  "Μόνο σταδιακή εμφάνιση":
    "Only a fade-in",
  "Ενέργειες κίνησης":
    "Motion actions",
  "Επικόλληση":
    "Paste",
  "Επαναφορά στις ρυθμίσεις του ιστότοπου":
    "Reset to the site's settings",
  "Δεν υπάρχει κίνηση για αντιγραφή.":
    "There is no motion to copy.",
  "Η κίνηση αντιγράφηκε.":
    "The motion was copied.",
  "Δεν έχει αντιγραφεί κάποια κίνηση ακόμη.":
    "No motion has been copied yet.",
  "Η κίνηση επικολλήθηκε.":
    "The motion was pasted.",
  "Η κίνηση επανήλθε στις ρυθμίσεις του ιστότοπου.":
    "The motion went back to the site's settings.",
  "Κάθε κουμπί και κάθε σύνδεσμος-κουμπί μέσα στις ενότητες, και το κουμπί της σελίδας υπηρεσίας. Ό,τι ορίσετε εδώ αντικαθιστά την ανύψωση που δίνει το επίπεδο κίνησης.":
    "Every button and button-like link in the sections, and the button of the service page. What you set here replaces the lift the motion level gives.",
  "Οι κάρτες που είναι σύνδεσμοι ή περιέχουν σύνδεσμο, και οι κάρτες των κοινωνικών δικτύων. Δεν περιλαμβάνει τις κάρτες που έχουν δική τους σχεδιασμένη κίνηση.":
    "The cards that are links or hold a link, and the social network cards. It does not include the cards that have a motion designed for them.",
  "Κάθε εικόνα μέσα στις ενότητες, στη σελίδα υπηρεσίας και στο ιστολόγιο. Η κίνηση με την κύλιση αφορά μόνο τις εικόνες που φορτώνουν πιο κάτω στη σελίδα, όχι την εικόνα της κορυφής.":
    "Every image in the sections, on the service page and in the blog. The scroll-linked motion applies only to images that load further down the page, not to the image at the top.",
  "Τα εικονίδια μέσα σε κουμπί ή σε κάρτα με σύνδεσμο: κινούνται όταν το ποντίκι ή το πληκτρολόγιο πάει στο κουμπί ή στην κάρτα.":
    "The icons inside a button or a card with a link: they move when the mouse or the keyboard reaches the button or the card.",
  "Εδώ ορίζετε την κίνηση που παίρνουν όλα τα κουμπιά, οι κάρτες, οι εικόνες και τα εικονίδια του ιστότοπου. Ό,τι δεν ορίζετε εδώ ακολουθεί το επίπεδο κίνησης που επιλέξατε παραπάνω· μια κίνηση που δίνετε σε ένα στοιχείο μόνο του αντικαθιστά αυτήν γι' εκείνο το στοιχείο.":
    "Here you set the motion that all the buttons, cards, images and icons of the site get. What you do not set here follows the motion level chosen above; a motion you give to one element on its own replaces this one for that element.",
  "Δεν αφορά την κεφαλίδα, το μενού, το υποσέλιδο, τα στοιχεία επικοινωνίας και τα εργαλεία αναπαραγωγής (βίντεο, ήχος, μεγέθυνση φωτογραφιών).":
    "It does not apply to the header, the menu, the footer, the contact details or the players (video, audio, photo viewer).",
  "Κίνηση ενότητας…":
    "Section motion…",
  "Η εικόνα δεν έχει πλαίσιο· η μεγέθυνσή της ξεχειλίζει πάνω από τα διπλανά στοιχεία.":
    "The image has no frame; its enlargement spills over the neighboring elements.",
  "Κίνηση κουμπιών…":
    "Buttons motion…",
  "Κίνηση καρτών…":
    "Cards motion…",
  "Κίνηση εικόνων…":
    "Images motion…",
  "Κίνηση εικονιδίων…":
    "Icons motion…",
  "Πώς εμφανίζεται το στοιχείο, πώς αντιδρά στο ποντίκι και στο πληκτρολόγιο και ποια κίνηση τραβά το βλέμμα. Ο επισκέπτης που έχει ζητήσει λιγότερη κίνηση δεν τη βλέπει.":
    "How the element appears, how it reacts to the mouse and the keyboard, and which motion catches the eye. A visitor who asked for less motion does not see it.",
};
