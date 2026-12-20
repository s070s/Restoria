/**
 * English for the CV and top-section settings of DRK1112 (hidden CV groups, the blurred top-section photo): the
 * texts of `feat/drk1112-cv-hero`. Greek text → English text; see `ui-text/index.ts`. An entry whose Greek text is
 * not in the scanned source is stale (`npm run lint:editor-labels`).
 */
export const EN: Record<string, string> = {
  // The CV's «Κρυφές ομάδες» (`field-specs/practice.ts`)
  "Κρυφές ομάδες": "Hidden groups",
  "Ξένες γλώσσες": "Foreign languages",
  "Σημειώστε τα μέρη του βιογραφικού που δεν θέλετε να εμφανίζονται σε αυτή την ενότητα. Τα στοιχεία τους δεν διαγράφονται και δεν χάνονται: ξεσημειώστε ένα μέρος και εμφανίζεται ξανά. Αν δεν σημειωθεί κανένα, το βιογραφικό εμφανίζεται ολόκληρο.":
    "Tick the parts of the CV that you do not want this section to show. Their entries are not deleted or lost: untick a part and it shows again. If none is ticked, the whole CV shows.",
  // The top section's photo (`field-specs/people.ts`, `admin/hero-background-field.tsx`)
  "Οριζόντια θέση φωτογραφίας": "Horizontal position of the photo",
  "Ποιο μέρος της φωτογραφίας μένει ορατό όταν κόβεται στα πλάγια, κυρίως στο κινητό: το αριστερό, το μεσαίο ή το δεξιό. Μαζί με τη «Θέση φωτογραφίας» ορίζει το σημείο της φωτογραφίας που μένει πάντα στο κάδρο.":
    "Which part of the photo stays visible when it is cropped at the sides, mostly on a phone: the left, the middle or the right. Together with the “Photo position” it sets the point of the photo that always stays in view.",
  // Where the split hero's blurred photo shows (`field-specs/people.ts`, `backdropBehindText`, RS-SECTION-LOOK-2)
  "Θολό φόντο": "Blurred background",
  "Πίσω από όλο το κείμενο": "Behind all the text",
  "Σβήνει πριν το κείμενο": "Fades out before the text",
  "Πού φαίνεται η θολή φωτογραφία φόντου στη διάταξη «Με πορτρέτο». «Πίσω από όλο το κείμενο»: όπως ήταν. «Σβήνει πριν το κείμενο»: στο κινητό και στο tablet μένει πίσω από το όνομα, την ειδικότητα, το πορτρέτο και το κουμπί και σβήνει απαλά πριν τη σύντομη πρόταση· στον υπολογιστή μένει γύρω από το πορτρέτο και σβήνει προς τα κείμενα. Έτσι το κείμενο διαβάζεται πάνω στο καθαρό χρώμα της σελίδας.":
    "Where the blurred background photo shows in the “With portrait” layout. “Behind all the text”: as it was. “Fades out before the text”: on a phone and a tablet it stays behind the name, the specialty, the portrait and the button and fades out gently before the short sentence; on a computer it stays around the portrait and fades out toward the texts. The text is then read on the page's clean color.",
  // The split hero's portrait size (`field-specs/people.ts`)
  "Μέγεθος πορτρέτου": "Portrait size",
  "Στον υπολογιστή, η φωτογραφία του ιατρού γίνεται μεγαλύτερη δίπλα στα κείμενα. Για καθαρό αποτέλεσμα η φωτογραφία πρέπει να έχει πλάτος τουλάχιστον 880 px. Στο κινητό δεν αλλάζει τίποτα.":
    "On a computer, the doctor's photo becomes bigger next to the texts. For a sharp result the photo should be at least 880 px wide. Nothing changes on a phone.",
  // The split hero's portrait entrance (`field-specs/people.ts`, RS-ANIM-08)
  "Κίνηση πορτρέτου": "Portrait motion",
  "Μόνο το πορτρέτο του ιατρού (το πλαίσιο μαζί με τη φωτογραφία) μπαίνει με κίνηση, π.χ. ανεβαίνει από κάτω. Τα κείμενα και τα κουμπιά δεν αλλάζουν. Ισχύει μόνο στη διάταξη «Με πορτρέτο».":
    "Only the doctor's portrait (the frame together with the photo) enters with motion, e.g. rising from below. The texts and buttons do not change. It applies to the “With portrait” layout only.",
  "Αριστερά": "Left",
  "Δεξιά": "Right",
  "Θόλωμα φωτογραφίας": "Photo blur",
  "Καθόλου": "None",
  "Έντονο": "Strong",
  "Το θόλωμα δεν είναι διαθέσιμο σε αυτόν τον ιστότοπο.": "Blurring is not available for this site.",
  "Διαλέξτε πρώτα μια φωτογραφία.": "Pick a photo first.",
  "Φτιάχνει ένα θολό αντίγραφο της φωτογραφίας, ώστε το κείμενο να διαβάζεται πάνω της. Η αρχική φωτογραφία μένει στα «Πολυμέσα».":
    "Makes a blurred copy of the photo so that the text can be read over it. The original photo stays in “Media”.",
  "Φτιάχνεται το θολό αντίγραφο…": "Making the blurred copy…",
  "Το θολό αντίγραφο δεν φτιάχτηκε: {reason}": "The blurred copy could not be made: {reason}",
  // The editor's server: the blur request, and a new site made from a file that chose a blur
  "Αυτό το αρχείο δεν μπορεί να θολώσει: διαλέξτε μια φωτογραφία JPG, PNG ή WebP από τα «Πολυμέσα».":
    "This file cannot be blurred: pick a JPG, PNG or WebP photo from “Media”.",
  "Η φωτογραφία δεν βρέθηκε στα «Πολυμέσα» του ιστότοπου.": "The photo was not found in the site's “Media”.",
  "Η φωτογραφία δεν διαβάζεται, οπότε δεν μπορεί να θολώσει. Δοκιμάστε μια άλλη.": "The photo cannot be read, so it cannot be blurred. Try another.",
  "Λείπει η φωτογραφία ή η ένταση του θολώματος (απαλό ή έντονο).": "The photo or the strength of the blur (soft or strong) is missing.",
  "Το θολό αντίγραφο της φωτογραφίας εξωφύλλου δεν φτιάχτηκε· η φωτογραφία φαίνεται όπως είναι. Διαλέξτε ξανά το θόλωμα στον επεξεργαστή.":
    "The blurred copy of the cover photo could not be made; the photo is shown as it is. Choose the blur again in the editor.",
};
