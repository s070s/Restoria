/**
 * English for the motion setting of the Στυλ tab (DRK1112, `src/app/admin/motion-editor.tsx`): the title, the level
 * list with a sentence under each choice, and the per-section «Χωρίς κίνηση» of the outline (`outline.tsx`, with its two
 * announcements in `outline-dnd.ts`). Greek text → English text; see `ui-text/index.ts`.
 */
export const EN: Record<string, string> = {
  "Κίνηση": "Motion",
  "Πώς εμφανίζονται οι ενότητες καθώς κυλάει η σελίδα και πώς αντιδρούν τα κουμπιά και οι κάρτες. Ένας επισκέπτης που έχει ζητήσει λιγότερη κίνηση από τη συσκευή του δεν βλέπει καμία κίνηση, όποια επιλογή κι αν γίνει.":
    "How sections appear as the page scrolls and how buttons and cards react. A visitor who has asked their device for less motion sees none, whichever choice is made.",
  "Όπως πριν": "As before",
  "Ο ιστότοπος κρατά την κίνηση που έχει ήδη. Τίποτα δεν αλλάζει.": "The site keeps the motion it already has. Nothing changes.",
  "Καμία κίνηση": "No motion",
  "Τίποτα δεν κινείται: οι ενότητες φαίνονται αμέσως και τα κουμπιά δεν ανασηκώνονται.":
    "Nothing moves: sections show at once and buttons do not lift.",
  "Ήρεμη (προτεινόμενη)": "Calm (recommended)",
  "Οι ενότητες ανεβαίνουν και εμφανίζονται απαλά, μία μόνο φορά, καθώς κυλάει η σελίδα, με κίνηση που φαίνεται καθαρά αλλά μένει ήρεμη. Οι κάρτες και τα κουμπιά ανασηκώνονται και παίρνουν σκιά όταν περνάει από πάνω το ποντίκι. Η κορυφή της σελίδας καλωσορίζει με απαλό ξεθώριασμα, οι φωτογραφίες ξεθωριάζουν καθώς εμφανίζονται (όπου το υποστηρίζει ο περιηγητής), η σελίδα ανοίγει με ελαφρύ ξεθώριασμα, το μενού του κινητού ανοίγει ήρεμα και η μπάρα του μενού παίρνει ελαφριά σκιά όταν κυλήσει η σελίδα.":
    "Sections rise and appear gently, once, as the page scrolls, with a movement that is clearly visible but stays calm. Cards and buttons lift and gain a shadow when the pointer passes over them. The top of the page welcomes with a soft fade, photos fade in as they appear (where the browser supports it), the page opens with a light fade, the phone menu opens calmly, and the menu bar gets a light shadow once the page has scrolled.",
  "Ζωντανή": "Lively",
  "Όλα όσα κάνει η ήρεμη, αλλά πιο έντονα: οι ενότητες ανεβαίνουν από πιο μακριά και πιο αργά, οι κάρτες και τα κουμπιά ανασηκώνονται περισσότερο, και οι φωτογραφίες και η σελίδα ξεθωριάζουν πιο αργά και πιο φανερά.":
    "Everything Calm does, but stronger: sections rise from further away and more slowly, cards and buttons lift higher, and photos and the page fade in more slowly and more visibly.",
  "Για μία μόνο ενότητα χωρίς κίνηση: στις «Ενότητες», στο μενού ⋮⋮ της ενότητας, επιλέξτε «Χωρίς κίνηση».":
    "To keep just one section still: in “Sections”, open the section's ⋮⋮ menu and choose “No motion”.",
  // The field labels of `theme.motion` (editor-labels.el.ts)
  "Επίπεδο κίνησης": "Motion level",
  "Πόση κίνηση έχει ο ιστότοπος καθώς κυλάει η σελίδα. Χωρίς ρύθμιση, ο ιστότοπος κρατά την κίνηση που έχει ήδη.":
    "How much motion the site has as the page scrolls. Without a setting, the site keeps the motion it already has.",
  "Καμία κίνηση, ήρεμη ή ζωντανή. Όποιος έχει ζητήσει λιγότερη κίνηση από τη συσκευή του δεν βλέπει καμία, όποιο επίπεδο κι αν επιλεγεί.":
    "No motion, calm or lively. A visitor who has asked their device for less motion sees none, whichever level is chosen.",
  // The outline's row menu and its announcements
  "Χωρίς κίνηση": "No motion",
  "Η ενότητα μένει ακίνητη: δεν εμφανίζεται με κίνηση και δεν ανασηκώνεται, όποια κίνηση κι αν έχει ο ιστότοπος.":
    "The section stays still: it does not appear with motion and does not lift, whatever motion the site has.",
  "Η ενότητα «{name}» δεν έχει πια κίνηση.": "The section “{name}” no longer has motion.",
  "Η ενότητα «{name}» ακολουθεί ξανά την κίνηση του ιστότοπου.": "The section “{name}” follows the site's motion again.",
};
