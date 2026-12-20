/**
 * English for the go-public, Google and listings workflows of «Λογαριασμοί και κλειδιά…» (RS-AUTO), one block per
 * workflow file.
 */
export const EN: Readonly<Record<string, string>> = {
  // R/lib/deep-links.ts
  "Προσθήκη ιδιότητας στο Google Search Console": "Add a property in Google Search Console",
  "Χρήστες και δικαιώματα του Google Search Console": "Users and permissions in Google Search Console",
  // R/lib/workflow-google.ts
  "Google και έλεγχοι": "Google and checks",
  "Ο ιστότοπος στο Google Search Console, ένας χρήστης με περιορισμένα δικαιώματα και οι έλεγχοι του Google και του Facebook, με τη διεύθυνση του ιστότοπου έτοιμη.":
    "The site in Google Search Console, a user with restricted permission and the Google and Facebook checks, with the site's address ready.",
  "Διεύθυνση του ιστότοπου": "The site's address",
  "Προσθήκη στο Google Search Console": "Add to Google Search Console",
  "Πατήστε «Άνοιγμα σελίδας», συνδεθείτε στο Google με τον λογαριασμό του γιατρού ή του ιατρείου και πατήστε «Προσθήκη ιδιότητας». Διαλέξτε «Πρόθεμα διεύθυνσης URL», επικολλήστε τη διεύθυνση που αντιγράφετε εδώ και ολοκληρώστε την επαλήθευση. Μετά πατήστε «Έλεγχος».":
    "Press “Open page”, sign in to Google with the Doctor's or the office's account and press “Add property”. Choose “URL prefix”, paste the address you copy here and finish the verification. Then press “Review”.",
  "Χρήστης με περιορισμένα δικαιώματα": "User with restricted permission",
  "Πατήστε «Άνοιγμα σελίδας», διαλέξτε την ιδιότητα με τη διεύθυνση που αντιγράφετε εδώ, πατήστε «Προσθήκη χρήστη», γράψτε μόνοι σας το email του χρήστη και διαλέξτε το δικαίωμα «Περιορισμένος». Ο επεξεργαστής δεν αποθηκεύει κανένα email. Μετά πατήστε «Έλεγχος».":
    "Press “Open page”, choose the property with the address you copy here, press “Add user”, type the user's email yourself and choose the permission “Restricted”. The editor stores no email. Then press “Review”.",
  "Δοκιμή εμπλουτισμένων αποτελεσμάτων": "Rich results test",
  "Πατήστε «Άνοιγμα σελίδας», δοκιμάστε τη διεύθυνση του ιστότοπου και δείτε ότι δεν εμφανίζονται σφάλματα. Αν η σελίδα δεν έχει τη διεύθυνση ήδη μέσα, επικολλήστε αυτή που αντιγράφετε εδώ. Μετά πατήστε «Έλεγχος».":
    "Press “Open page”, test the site's address and check that no errors show. If the page does not have the address in it already, paste the one you copy here. Then press “Review”.",
  "Πατήστε «Άνοιγμα σελίδας», ελέγξτε τη διεύθυνση του ιστότοπου και δείτε ότι η εικόνα και ο τίτλος της κοινοποίησης είναι σωστά. Αν η σελίδα δεν έχει τη διεύθυνση ήδη μέσα, επικολλήστε αυτή που αντιγράφετε εδώ. Μετά πατήστε «Έλεγχος».":
    "Press “Open page”, check the site's address and see that the picture and the title of the shared post are right. If the page does not have the address in it already, paste the one you copy here. Then press “Review”.",
  // R/publish/workflow-google-impl.ts
  "Ο ιστότοπος δεν έχει ακόμη δημόσια διεύθυνση· δημοσιεύστε τον πρώτα.": "The site has no public address yet; publish it first.",
  "Διεύθυνση: {url}": "Address: {url}",
  // R/lib/workflow-listings.ts
  "Καταχωρίσεις του ιατρείου": "Office listings",
  "Το ιατρείο στο Google, στο Bing και στο Apple, με το όνομα, τη διεύθυνση, το τηλέφωνο και το ωράριο από τον ιστότοπο έτοιμα για αντιγραφή· κάθε καταχώριση που ολοκληρώνετε μένει τσεκαρισμένη.":
    "The office on Google, Bing and Apple, with the name, address, phone and hours from the site ready to copy; each listing you finish stays ticked.",
  "Όνομα ιατρείου": "Office name",
  "Διεύθυνση ιατρείου": "Office address",
  "Τηλέφωνο": "Phone",
  "Στοιχεία του ιατρείου από τον ιστότοπο": "The office details from the site",
  "Πατήστε «Άνοιγμα σελίδας», συνδεθείτε στο Google με τον λογαριασμό του γιατρού και προσθέστε το ιατρείο με τα στοιχεία που αντιγράφετε εδώ. Το Google ζητά επαλήθευση (καρτ-ποστάλ, τηλέφωνο ή βίντεο)· την κάνει ο γιατρός. Όταν ολοκληρωθεί, πατήστε «Έλεγχος».":
    "Press “Open page”, sign in to Google with the Doctor's account and add the office with the details you copy here. Google asks for verification (postcard, phone or video); the Doctor does it. When it is done, press “Review”.",
  "Πατήστε «Άνοιγμα σελίδας», συνδεθείτε και προσθέστε το ιατρείο με τα στοιχεία που αντιγράφετε εδώ· αν ήδη υπάρχει στο Google, το Bing προσφέρει εισαγωγή από εκεί. Μετά πατήστε «Έλεγχος».":
    "Press “Open page”, sign in and add the office with the details you copy here; if it is already on Google, Bing offers to import it from there. Then press “Review”.",
  "Πατήστε «Άνοιγμα σελίδας», συνδεθείτε με Apple ID και προσθέστε το ιατρείο με τα στοιχεία που αντιγράφετε εδώ. Μετά πατήστε «Έλεγχος».":
    "Press “Open page”, sign in with an Apple ID and add the office with the details you copy here. Then press “Review”.",
  // R/publish/workflow-listings-impl.ts
  "Κλειστά": "Closed",
};
