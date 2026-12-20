/**
 * English for the media page of DRK1112 (social links, the audio player, the audio fields of the quick-start file):
 * the texts of `feat/drk1112-media`. Greek text → English text; see `ui-text/index.ts`. An entry whose Greek text is
 * not in the scanned source is stale (`npm run lint:editor-labels`).
 */
export const EN: Record<string, string> = {
  // The «Αναπαραγωγή στη σελίδα» switch of the podcast and the audiobook.
  "Αναπαραγωγή στη σελίδα": "Play on the page",
  "Όταν είναι ενεργό, ο σύνδεσμος κάθε επεισοδίου από Spotify, Apple Podcasts ή SoundCloud γίνεται κάρτα που παίζει μέσα στη σελίδα. Ο επισκέπτης πατά αναπαραγωγή και μόνο τότε φορτώνει η πλατφόρμα· πριν από το κλικ δεν γίνεται καμία επικοινωνία με τρίτους. Ένας σύνδεσμος από άλλον ιστότοπο εμφανίζεται ως απλός σύνδεσμος. Όταν είναι ανενεργό, κάθε επεισόδιο έχει το κουμπί «Ακούστε».":
    "When on, each episode's link from Spotify, Apple Podcasts or SoundCloud becomes a card that plays on the page. The visitor presses play and only then does the platform load; before the click nothing is sent to any third party. A link to another site is shown as a plain link. When off, each episode has the “Listen” button.",
  "Όταν είναι ενεργό, κάθε σύνδεσμος από Spotify, Apple Podcasts ή SoundCloud γίνεται κάρτα που παίζει μέσα στη σελίδα, αντί για κουμπί. Ο επισκέπτης πατά αναπαραγωγή και μόνο τότε φορτώνει η πλατφόρμα· πριν από το κλικ δεν γίνεται καμία επικοινωνία με τρίτους. Ένας σύνδεσμος από άλλον ιστότοπο (π.χ. βιβλιοπωλείο) εμφανίζεται ως απλός σύνδεσμος. Όταν είναι ανενεργό, οι σύνδεσμοι είναι κουμπιά.":
    "When on, each link from Spotify, Apple Podcasts or SoundCloud becomes a card that plays on the page, instead of a button. The visitor presses play and only then does the platform load; before the click nothing is sent to any third party. A link to another site (a bookshop, say) is shown as a plain link. When off, the links are buttons.",

  // «Εικόνα από το YouTube» under a video row's address (RS-VIDEO-THUMB: `admin/youtube-thumb-button.tsx`, `lib/youtube-thumb.ts`).
  "Εικόνα από το YouTube": "Image from YouTube",
  "Η εικόνα από το YouTube δεν είναι διαθέσιμη σε αυτόν τον ιστότοπο.": "The image from YouTube is not available on this site.",
  "Φορτώνεται η εικόνα…": "Loading the image…",
  "Η εικόνα αποθηκεύτηκε στα Πολυμέσα και μπήκε ως εικόνα κάρτας.": "The image was saved in Media and set as the card image.",
  "Αντιγράφει την εικόνα του βίντεο στα Πολυμέσα του ιστότοπου και τη βάζει ως εικόνα κάρτας. Ο ιστότοπος δεν επικοινωνεί με το YouTube πριν από το κλικ.":
    "Copies the video's image into the site's Media and sets it as the card image. The site does not contact YouTube before the click.",
  "Αυτός δεν είναι σύνδεσμος βίντεο YouTube. Επικολλήστε τη διεύθυνση του βίντεο, π.χ. https://www.youtube.com/watch?v=…":
    "This is not a YouTube video link. Paste the video's address, e.g. https://www.youtube.com/watch?v=…",
  "Λείπει ο σύνδεσμος του βίντεο YouTube.": "The YouTube video link is missing.",
  "Δεν ήταν δυνατή η επικοινωνία με το YouTube. Ελέγξτε τη σύνδεσή σας στο διαδίκτυο και δοκιμάστε ξανά.":
    "Could not reach YouTube. Check your internet connection and try again.",
  "Το YouTube δεν έχει εικόνα για αυτό το βίντεο. Ελέγξτε τον σύνδεσμο ή διαλέξτε μια δική σας εικόνα.":
    "YouTube has no image for this video. Check the link or pick your own image.",
  "Το YouTube δεν έστειλε έγκυρη εικόνα. Δοκιμάστε ξανά ή διαλέξτε μια δική σας εικόνα.": "YouTube did not send a valid image. Try again or pick your own image.",
  "Η εικόνα του YouTube υπερβαίνει το όριο των 25 MB ανά αρχείο.": "The YouTube image is over the 25 MB per file limit.",

  // The «Κοινωνικά δίκτυα» section (`social-links`).
  "Κάρτες με τα προφίλ του ιατρείου στα κοινωνικά δίκτυα, από τις «Ρυθμίσεις ιστότοπου» → «Διαδίκτυο», και όποιον άλλο σύνδεσμο προσθέσετε εδώ.":
    "Cards with the office's social media profiles, from “Site settings” → “Online presence”, and any other link you add here.",
  "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Κοινωνικά δίκτυα» και «Ακολουθήστε μας». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.":
    "The short phrase, in capitals, above the title. If both the top line and the title are left empty, “Social media” and “Follow us” are shown (“Κοινωνικά δίκτυα” and “Ακολουθήστε μας” on the Greek page). If the title is empty, this becomes the title.",
  "Ο μεγάλος τίτλος της ενότητας, π.χ. «Ακολουθήστε μας». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.":
    "The section's large title, e.g. “Follow us”. If left empty, the top line is shown in its place.",
  "Άλλοι σύνδεσμοι": "Other links",
  "Επιπλέον κάρτες, με τη σειρά που εμφανίζονται, μετά τα προφίλ του ιστότοπου (π.χ. μια συγκεκριμένη σελίδα ή ανάρτηση). Τα προφίλ που έχετε συμπληρώσει στις «Ρυθμίσεις ιστότοπου», στο «Διαδίκτυο», εμφανίζονται πάντα πρώτα. Μια γραμμή χωρίς έγκυρο σύνδεσμο δεν εμφανίζεται· αν δεν υπάρχει κανένα προφίλ ούτε σύνδεσμος, δεν εμφανίζεται η ενότητα.":
    "Extra cards, in the order shown, after the site's profiles (for example one particular page or post). The profiles you filled in under “Site settings”, in “Online presence”, always come first. A row without a valid link is not shown; with no profile and no link, the section is not shown.",
  "Το όνομα στην κάρτα, π.χ. Facebook. Αν μείνει κενό, εμφανίζεται το όνομα του ιστότοπου του συνδέσμου.":
    "The name on the card, e.g. Facebook. If left empty, the name of the link's site is shown.",
  "Η διεύθυνση του προφίλ ή της ανάρτησης, π.χ. https://www.facebook.com/… . Ανοίγει σε νέα καρτέλα. Χωρίς έγκυρο σύνδεσμο η κάρτα δεν εμφανίζεται.":
    "The address of the profile or post, e.g. https://www.facebook.com/… . Opens in a new tab. Without a valid link the card is not shown.",
  "Ο σύνδεσμος πρέπει να είναι διεύθυνση ιστοσελίδας (να αρχίζει με https://)": "The link must be a web address (starting with https://)",
};
