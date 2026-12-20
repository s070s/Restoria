/**
 * English for the Brevo account workflows of «Λογαριασμοί και κλειδιά…» (RS-AUTO), one block per workflow file.
 */
export const EN: Readonly<Record<string, string>> = {
  // «Newsletter με Brevo» (RS-AUTO-10)
  "Newsletter με Brevo": "Newsletter with Brevo",
  "Ο λογαριασμός Brevo του γιατρού, ο τομέας, ο αποστολέας, η λίστα, το πρότυπο επιβεβαίωσης και το κλειδί, βήμα βήμα· ο επεξεργαστής ελέγχει ό,τι μπορεί.":
    "The Doctor's Brevo account, the domain, the sender, the list, the confirmation template and the key, step by step; the editor checks what it can.",
  "Τομέας και όνομα του ιστότοπου": "The site's domain and name",
  "Λογαριασμός Brevo του γιατρού": "The Doctor's Brevo account",
  "Ο γιατρός πατά «Άνοιγμα σελίδας», γράφεται με το δικό του email, επιβεβαιώνει το email και συμπληρώνει τα στοιχεία του ιατρείου (δωρεάν πλάνο). Μετά πατήστε «Έλεγχος».":
    "The Doctor presses “Open page”, signs up with his own email, confirms the email and fills in the clinic's details (free plan). Then press “Review”.",
  "Επαλήθευση του τομέα στο Brevo": "Verify the domain on Brevo",
  "Πατήστε «Άνοιγμα σελίδας», προσθέστε τον τομέα και πατήστε «Authenticate». Αν το Brevo προσφέρει αυτόματη σύνδεση με το Cloudflare, συνδεθείτε και εγκρίνετε· αλλιώς προσθέστε στο Cloudflare (DNS → Records) τις εγγραφές που δείχνει. Μετά πατήστε «Έλεγχος».":
    "Press “Open page”, add the domain and press “Authenticate”. If Brevo offers to connect to Cloudflare automatically, sign in and approve; otherwise add on Cloudflare (DNS → Records) the records it shows. Then press “Review”.",
  "Αποστολέας": "Sender",
  "Πατήστε «Άνοιγμα σελίδας», προσθέστε αποστολέα με τη διεύθυνση και το όνομα που αντιγράφετε εδώ, και πατήστε «Έλεγχος».":
    "Press “Open page”, add a sender with the address and the name you copy here, and press “Review”.",
  "Διεύθυνση αποστολέα": "Sender address",
  "Όνομα αποστολέα": "Sender name",
  "Λίστα επαφών": "Contact list",
  "Πατήστε «Άνοιγμα σελίδας», φτιάξτε μια λίστα με το όνομα που αντιγράφετε και επικολλήστε εδώ τον αριθμό της (ID).":
    "Press “Open page”, make a list with the name you copy and paste its number (ID) here.",
  "Αριθμός λίστας": "List number",
  "Πρότυπο επιβεβαίωσης": "Confirmation template",
  "Πατήστε «Άνοιγμα σελίδας», φτιάξτε νέο πρότυπο τύπου «Double opt-in» με το θέμα και το κείμενο που αντιγράφετε· το κουμπί επιβεβαίωσης έχει ως σύνδεσμο το {{ doubleoptin }}. Ενεργοποιήστε το και επικολλήστε εδώ τον αριθμό του (ID).":
    "Press “Open page”, make a new “Double opt-in” template with the subject and text you copy; the confirm button links to {{ doubleoptin }}. Activate it and paste its number (ID) here.",
  "Θέμα": "Subject",
  "Επιβεβαιώστε την εγγραφή σας στο newsletter: {siteName}": "Επιβεβαιώστε την εγγραφή σας στο newsletter: {siteName}",
  "Ευχαριστούμε για την εγγραφή σας στο newsletter. Πατήστε το κουμπί για να την επιβεβαιώσετε.":
    "Ευχαριστούμε για την εγγραφή σας στο newsletter. Πατήστε το κουμπί για να την επιβεβαιώσετε.",
  "Αριθμός προτύπου": "Template number",
  "Κλειδί API του Brevo": "Brevo API key",
  "Πατήστε «Άνοιγμα σελίδας», πατήστε «Generate a new API key», δώστε το όνομα που αντιγράφετε και επικολλήστε εδώ το κλειδί, που φαίνεται μία φορά. Ο επεξεργαστής το ελέγχει, το βάζει στον ιστότοπο και το κρατά κρυπτογραφημένο.":
    "Press “Open page”, press “Generate a new API key”, give it the name you copy and paste here the key, which is shown once. The editor checks it, puts it on the site and keeps it encrypted.",
  "Κατάσταση του λογαριασμού Brevo": "Brevo account state",
  "Λίστα και πρότυπο στον ιστότοπο": "List and template on the site",
  "Δοκιμαστική εγγραφή": "Test sign-up",
  "Δημοσιεύστε τον ιστότοπο, γραφτείτε στο newsletter του με ένα δικό σας email και πατήστε τον σύνδεσμο του μηνύματος επιβεβαίωσης. Μετά γράψτε εδώ αυτό το email και πατήστε «Έλεγχος».":
    "Publish the site, sign up to its newsletter with an email of your own and press the link in the confirmation message. Then type that email here and press “Review”.",
  "Email της δοκιμής": "Test email",
  "Τομέας: {domain}": "Domain: {domain}",
  "Δεν διαβάστηκε το DNS του τομέα· δοκιμάστε ξανά σε λίγο.": "The domain's DNS could not be read; try again in a moment.",
  "Ο κωδικός του Brevo δεν φαίνεται ακόμη στο DNS του {domain}. Αν μόλις τον προσθέσατε, περιμένετε λίγα λεπτά και ξαναδοκιμάστε.":
    "Brevo's code does not show in the DNS of {domain} yet. If you just added it, wait a few minutes and try again.",
  "Ο τομέας {domain} έχει τον κωδικό του Brevo.": "The domain {domain} has Brevo's code.",
  "Επικολλήστε πρώτα το κλειδί.": "Paste the key first.",
  "Το κλειδί αποθηκεύτηκε· η επόμενη «Δημοσίευση» ενεργοποιεί τον έλεγχο Turnstile της φόρμας.":
    "The key is saved; the next “Publish” switches on the form's Turnstile check.",
  "Δεν υπάρχει αποθηκευμένο κλειδί Brevo για τον ιστότοπο· ολοκληρώστε πρώτα το βήμα «Κλειδί API του Brevo».":
    "There is no saved Brevo key for the site; finish the step “Brevo API key” first.",
  "Το Brevo δεν δέχεται πια το αποθηκευμένο κλειδί. Φτιάξτε νέο με «Ανανέωση κλειδιού Brevo».":
    "Brevo no longer accepts the saved key. Make a new one with “Renew the Brevo key”.",
  "Το Brevo δεν απάντησε. Δοκιμάστε ξανά σε λίγο.": "Brevo did not answer. Try again in a moment.",
  "Λογαριασμός Brevo: {company} · πλάνο: {plan}.": "Brevo account: {company} · plan: {plan}.",
  "Λείπει ο αριθμός της λίστας ή του προτύπου· ξεκινήστε τη ροή ξανά.": "The list or template number is missing; start the workflow again.",
  "Ο ιστότοπος έχει ήδη τη λίστα {list} και το πρότυπο {template}.": "The site already has list {list} and template {template}.",
  "Αποθηκεύτηκαν η λίστα {list} και το πρότυπο {template}· η επόμενη «Δημοσίευση» τα βάζει στον δημοσιευμένο ιστότοπο.":
    "List {list} and template {template} are saved; the next “Publish” puts them on the published site.",
  "Η επαφή δεν έφτασε ακόμη στο Brevo. Ελέγξτε ότι πατήσατε τον σύνδεσμο του μηνύματος επιβεβαίωσης και ξαναδοκιμάστε.":
    "The contact has not reached Brevo yet. Check that you pressed the link in the confirmation message and try again.",
  "Η επαφή υπάρχει, αλλά όχι ακόμη στη λίστα {list}· πατήστε τον σύνδεσμο του μηνύματος επιβεβαίωσης και ξαναδοκιμάστε.":
    "The contact exists, but not in list {list} yet; press the link in the confirmation message and try again.",
  "Η δοκιμαστική εγγραφή έφτασε στη λίστα {list}. Το newsletter λειτουργεί.": "The test sign-up reached list {list}. The newsletter works.",
  "Εγγραφή στο Brevo": "Brevo sign-up",
  "Τομείς του Brevo": "Brevo domains",
  "Λίστες επαφών του Brevo": "Brevo contact lists",
  "Πρότυπα email του Brevo": "Brevo email templates",
  // R/lib/workflow-brevo-key-roll.ts
  "Ανανέωση κλειδιού Brevo": "Renew the Brevo key",
  "Νέο κλειδί Brevo για το newsletter του ιστότοπου: ελέγχεται, εγκαθίσταται στον ιστότοπο και μετά διαγράφεται το παλιό.":
    "A new Brevo key for the site's newsletter: it is checked, installed on the site, and then the old one is deleted.",
  "Νέο κλειδί στο Brevo": "New key in Brevo",
  "Μπείτε στο Brevo με τον λογαριασμό του γιατρού και πατήστε «Άνοιγμα σελίδας». Φτιάξτε νέο κλειδί API («Generate a new API key») και επικολλήστε εδώ το κλειδί που εμφανίζεται μία φορά. Μην διαγράψετε ακόμη το παλιό.":
    "Sign in to Brevo with the Doctor's account and press “Open page”. Make a new API key (“Generate a new API key”) and paste here the key that is shown once. Do not delete the old one yet.",
  "Αποθήκευση και εγκατάσταση": "Store and install",
  "Διαγραφή του παλιού κλειδιού στο Brevo": "Delete the old key in Brevo",
  "Στην ίδια σελίδα του Brevo («Άνοιγμα σελίδας») διαγράψτε το παλιό κλειδί, όχι το νέο. Μετά πατήστε «Έλεγχος»: ο επεξεργαστής ρωτά το Brevo αν το παλιό κλειδί απαντά ακόμη.":
    "On the same Brevo page (“Open page”) delete the old key, not the new one. Then press “Review”: the editor asks Brevo whether the old key still answers.",
  // R/publish/workflow-brevo-key-roll-impl.ts
  "Αυτό είναι το τωρινό κλειδί· φτιάξτε νέο στο Brevo.": "This is the current key; make a new one in Brevo.",
  "Το Brevo δέχεται το νέο κλειδί· δεν έχει αποθηκευτεί ακόμη.": "Brevo accepts the new key; it is not stored yet.",
  "Το νέο κλειδί δεν είναι πια στη μνήμη του επεξεργαστή· επικολλήστε το ξανά στο βήμα «Νέο κλειδί στο Brevo».":
    "The new key is no longer in the editor's memory; paste it again in the step “New key in Brevo”.",
  "Το νέο κλειδί εγκαταστάθηκε στον ιστότοπο.": "The new key was installed on the site.",
  "Πατήστε «Δημοσίευση» για να ισχύσει ο έλεγχος Turnstile της φόρμας.": "Press “Publish” so the form's Turnstile check takes effect.",
  "Το παλιό κλειδί δεν απαντά πια: το Brevo το αρνείται.": "The old key no longer answers: Brevo refuses it.",
  "Το παλιό κλειδί απαντά ακόμη· διαγράψτε το στη σελίδα «Κλειδιά API του Brevo» και πατήστε ξανά «Έλεγχος».":
    "The old key still answers; delete it on the page “Brevo API keys” and press “Review” again.",
  "Δεν υπάρχει αποθηκευμένο νέο κλειδί· επαναλάβετε τη ροή από την αρχή.": "There is no stored new key; repeat the workflow from the start.",
  "Το νέο κλειδί δεν γίνεται δεκτό από το Brevo· ίσως διαγράψατε το λάθος κλειδί. Φτιάξτε ξανά νέο κλειδί με τη ροή.":
    "Brevo does not accept the new key; you may have deleted the wrong key. Make a new key with the workflow again.",
  "Το νέο κλειδί λειτουργεί. Το παλιό κλειδί δεν ήταν γνωστό στον επεξεργαστή, οπότε δεν ελέγχθηκε ότι διαγράφηκε.":
    "The new key works. The old key was not known to the editor, so it was not checked that it was deleted.",
  "Ο ιστότοπος έχει ήδη κλειδί Brevo· θα αντικατασταθεί.": "The site already has a Brevo key; it will be replaced.",
  "Ο ιστότοπος δεν έχει ακόμη κλειδί Brevo.": "The site has no Brevo key yet.",
};
