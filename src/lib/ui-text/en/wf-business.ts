/**
 * English for the business-setup and new-PC workflows of «Λογαριασμοί και κλειδιά…» (RS-AUTO), one block per workflow file.
 */
export const EN: Readonly<Record<string, string>> = {
  // R/lib/deep-links.ts
  "Μέλη ενός λογαριασμού Cloudflare": "Members of a Cloudflare account",
  // R/lib/workflow-colleague.ts
  "Email του συνεργάτη": "The colleague's email",
  "Ρόλος": "Role",
  "Συνεργάτης: ένταξη": "Colleague: joining",
  "Όλα όσα χρειάζεται ένας νέος συνεργάτης σας: πρόσκληση στο GitHub, αντίγραφο του επεξεργαστή και πρόσκληση στον λογαριασμό Cloudflare του γιατρού.":
    "Everything a new colleague of yours needs: a GitHub invitation, a copy of the editor and an invitation to the Doctor's Cloudflare account.",
  "Συνεργάτης: αποχώρηση": "Colleague: leaving",
  "Όλα όσα κλείνουν όταν ένας συνεργάτης σας φεύγει: τα βήματα της ένταξης αντίστροφα, με την αφαίρεση από το GitHub στο τέλος.":
    "Everything that closes when a colleague of yours leaves: the joining steps in reverse, with the removal from GitHub last.",
  "Αντίγραφο του επεξεργαστή": "A copy of the editor",
  "Ο συνεργάτης χρειάζεται δικό του αντίγραφο του επεξεργαστή. Ο τεχνικός σας το ετοιμάζει ως αρχείο και εσείς του το στέλνετε· τα βήματα είναι στον οδηγό «The license and the colleague role» (OWNER-ACCOUNTS), στο σημείο «His copy». Δεν στέλνετε κλειδιά ή κωδικούς με το αντίγραφο. Όταν το στείλετε, πατήστε «Έλεγχος».":
    "The colleague needs his own copy of the editor. Your technician prepares it as a file and you send it to him; the steps are in the guide “The license and the colleague role” (OWNER-ACCOUNTS), at the point “His copy”. You send no keys or passwords with the copy. When you have sent it, press “Review”.",
  "Γράψτε το email που θα χρησιμοποιεί ο συνεργάτης στο Cloudflare. Στο επόμενο βήμα θα το αντιγράψετε στη φόρμα πρόσκλησης.":
    "Type the email the colleague will use on Cloudflare. In the next step you copy it into the invitation form.",
  "Γράψτε το email που είχε ο συνεργάτης στο Cloudflare. Στο επόμενο βήμα θα το αντιγράψετε για να βρείτε τη γραμμή του.":
    "Type the email the colleague had on Cloudflare. In the next step you copy it to find his row.",
  "Πρόσκληση στον λογαριασμό Cloudflare του γιατρού": "Invitation to the Doctor's Cloudflare account",
  "Ο γιατρός είναι μπροστά στην οθόνη. Πατήστε «Άνοιγμα σελίδας», διαλέξτε τον λογαριασμό του γιατρού, πατήστε «Invite» και δώστε το email και τον ρόλο που αντιγράφετε. Αν ο συνεργάτης δουλεύει σε περισσότερους γιατρούς, επαναλάβετε για τον λογαριασμό του καθενός. Μετά πατήστε «Έλεγχος».":
    "The Doctor is at the screen. Press “Open page”, choose the Doctor's account, press “Invite” and give the email and the role you copy. If the colleague works for several Doctors, repeat for each one's account. Then press “Review”.",
  "Το αντίγραφο του επεξεργαστή επιστρέφει": "The copy of the editor is given back",
  "Γράψτε στον συνεργάτη ότι η άδεια έληξε και ζητήστε του να σβήσει κάθε αντίγραφο του επεξεργαστή που έχει (το ζητά και η άδεια). Αν είχε φτιάξει ο ίδιος το κλειδί build ενός παλιού ιστότοπου, ακολουθήστε τον οδηγό «The license and the colleague role», «End a collaboration». Όταν το κάνετε, πατήστε «Έλεγχος».":
    "Write to the colleague that the license has ended and ask him to delete every copy of the editor he has (the license asks it too). If he made the build key of an older site himself, follow the guide “The license and the colleague role”, “End a collaboration”. When done, press “Review”.",
  "Αφαίρεση από τον λογαριασμό Cloudflare του γιατρού": "Removal from the Doctor's Cloudflare account",
  "Ο γιατρός είναι μπροστά στην οθόνη. Πατήστε «Άνοιγμα σελίδας», διαλέξτε τον λογαριασμό του γιατρού, βρείτε τη γραμμή του συνεργάτη (με το email που αντιγράφετε), πατήστε «⋯» και «Remove member». Αν ο συνεργάτης ήταν σε περισσότερους γιατρούς, επαναλάβετε για τον καθένα. Μετά πατήστε «Έλεγχος».":
    "The Doctor is at the screen. Press “Open page”, choose the Doctor's account, find the colleague's row (with the email you copy), press “⋯” and “Remove member”. If the colleague was with several Doctors, repeat for each one. Then press “Review”.",
  // R/lib/workflow-scheduled-tasks.ts
  "Προγραμματισμένες εργασίες": "Scheduled tasks",
  "Οι εργασίες των Windows που τρέχουν μόνες τους τον έλεγχο των ιστότοπων, το αντίγραφο της λίστας πελατών και τη λίστα ανανεώσεων: δημιουργούνται ή επισκευάζονται όπου χρειάζεται.":
    "The Windows tasks that run the sites check, the client-list backup and the renewals list by themselves: created or repaired where needed.",
  "Κατάσταση των εργασιών τώρα": "The tasks' state now",
  "Δημιουργία ή επισκευή των εργασιών": "Create or repair the tasks",
  "Έλεγχος ότι όλες είναι έτοιμες": "Check that all are ready",
  "Κατάργηση προγραμματισμένων εργασιών": "Remove scheduled tasks",
  "Σταματά και σβήνει τις προγραμματισμένες εργασίες των Windows του επεξεργαστή. Τα αρχεία και τα δεδομένα τους δεν σβήνονται.":
    "Stops and deletes the editor's scheduled Windows tasks. Their files and data are not deleted.",
  "Απενεργοποίηση των εργασιών": "Disable the tasks",
  "Αφαίρεση των εργασιών": "Remove the tasks",
  // R/publish/scheduled-tasks.ts
  "Τα Windows δεν εκτέλεσαν την εντολή για την προγραμματισμένη εργασία «{name}». Δεν άλλαξε τίποτα που να φαίνεται· ελέγξτε την εργασία στο Task Scheduler.":
    "Windows did not run the command for the scheduled task “{name}”. Nothing visible changed; check the task in Task Scheduler.",
  // R/publish/workflow-scheduled-tasks-impl.ts
  "δεν υπάρχει": "does not exist",
  "άλλη ενέργεια από την τεκμηριωμένη": "an action other than the documented one",
  "άγνωστη κατάσταση": "unknown state",
  "Όλες οι εργασίες είναι έτοιμες: {list}.": "All the tasks are ready: {list}.",
  "Δεν είναι έτοιμες: {list}.": "Not ready: {list}.",
  "Όλες οι εργασίες υπάρχουν και είναι έτοιμες: {list}.": "All the tasks exist and are ready: {list}.",
  "Θα δημιουργηθούν ή θα επισκευαστούν: {list}.": "Will be created or repaired: {list}.",
  "Δημιουργήθηκαν ή επισκευάστηκαν {count} εργασίες.": "{count} tasks were created or repaired.",
  "Καμία εργασία δεν χρειάζεται απενεργοποίηση.": "No task needs disabling.",
  "Θα απενεργοποιηθούν: {list}.": "Will be disabled: {list}.",
  "Απενεργοποιήθηκαν {count} εργασίες.": "{count} tasks were disabled.",
  "Δεν υπάρχει καμία εργασία να αφαιρεθεί.": "There is no task to remove.",
  "Θα αφαιρεθούν: {list}.": "Will be removed: {list}.",
  "Αφαιρέθηκαν {count} εργασίες.": "{count} tasks were removed.",
  // R/lib/workflow-offline.ts
  "Εργασίες εκτός υπολογιστή": "Work away from the computer",
  "Όσα γίνονται έξω από τον επεξεργαστή και τα σημειώνετε εδώ όταν γίνουν: κρυπτογράφηση του υπολογιστή, αντίγραφο στο USB, ο δικηγόρος και ο λογιστής.":
    "What happens outside the editor and you note here when it is done: the computer's encryption, the USB backup, the lawyer and the accountant.",
  "Τι λένε τα Windows για την κρυπτογράφηση": "What Windows says about the encryption",
  "Κρυπτογράφηση της συσκευής": "Device encryption",
  "Ανοίξτε τις «Ρυθμίσεις» των Windows → «Απόρρητο και ασφάλεια» → «Κρυπτογράφηση συσκευής» (ή «Device encryption») και βεβαιωθείτε ότι είναι ενεργή για τον δίσκο των Windows. Η ανάκτηση του κλειδιού της φυλάσσεται στον κωδικό διαχειριστή, όχι σε αυτόν τον υπολογιστή. Μετά πατήστε «Έλεγχος».":
    "Open Windows “Settings” → “Privacy & security” → “Device encryption” and make sure it is on for the Windows drive. Its recovery key is kept in the password manager, not on this computer. Then press “Review”.",
  "Μηνιαίο αντίγραφο στο USB": "Monthly backup to the USB drive",
  "Ακολουθήστε τον οδηγό «The Owner's PC backup» (το αρχείο OWNER-PC-BACKUP στον φάκελο docs/owner), ενότητα «Every month»: το USB είναι μέσα, τρέχει η εργασία και φαίνεται νέο αρχείο .7z στο USB. Όταν γίνει αυτόν τον μήνα, πατήστε «Έλεγχος».":
    "Follow the guide “The Owner's PC backup” (the file OWNER-PC-BACKUP in the docs/owner folder), section “Every month”: the USB drive is in, the task runs and a new .7z file appears on it. When it is done this month, press “Review”.",
  "Ο δικηγόρος": "The lawyer",
  "Έχουν σταλεί στον δικηγόρο τα κείμενα και οι ερωτήσεις του οδηγού «A19. Lawyer» (HUMAN-AND-HANDOVER-STEPS) και οι διορθώσεις του έχουν περάσει από τον επεξεργαστή; Όταν ναι, πατήστε «Έλεγχος».":
    "Have the texts and questions of the guide “A19. Lawyer” (HUMAN-AND-HANDOVER-STEPS) been sent to the lawyer, and have his corrections gone in through the editor? When yes, press “Review”.",
  "Ο λογιστής": "The accountant",
  "Έχει απαντήσει ο λογιστής στις ερωτήσεις του οδηγού «A20. Accountant» (HUMAN-AND-HANDOVER-STEPS) για το ΦΠΑ και την τιμολόγηση; Όταν ναι, πατήστε «Έλεγχος».":
    "Has the accountant answered the questions of the guide “A20. Accountant” (HUMAN-AND-HANDOVER-STEPS) about VAT and invoicing? When yes, press “Review”.",
  // R/publish/workflow-offline-impl.ts
  "Τα Windows λένε: η κρυπτογράφηση του δίσκου των Windows είναι ενεργή.": "Windows says: encryption of the Windows drive is on.",
  "Τα Windows λένε: η κρυπτογράφηση του δίσκου των Windows είναι ανενεργή.": "Windows says: encryption of the Windows drive is off.",
  "Τα Windows δεν δίνουν σαφή απάντηση: η κατάσταση είναι άγνωστη. Δείτε τη στις «Ρυθμίσεις» των Windows.":
    "Windows gives no clear answer: the state is unknown. Look at it in Windows “Settings”.",
  "Τα Windows λένε ότι η κρυπτογράφηση είναι ανενεργή. Ενεργοποιήστε την και πατήστε ξανά «Έλεγχος».": "Windows says encryption is off. Turn it on and press “Review” again.",
  "Σημειώθηκε ότι η κρυπτογράφηση της συσκευής είναι ενεργή.": "It was noted that device encryption is on.",
  // R/lib/workflow-business-setup.ts, R/lib/deep-links.ts (RS-AUTO-15-a)
  "Πρώτη ρύθμιση της επιχείρησης": "First business setup",
  "Οι λογαριασμοί της επιχείρησης με σύνδεση σε δύο βήματα, η σύνδεση του gh, το κλειδί Cloudflare του επεξεργαστή, ο οργανισμός GitHub και το email, μία φορά.":
    "The business accounts with two-step sign-in, the gh sign-in, the editor's Cloudflare key, the GitHub organization and the email, once.",
  "Νέος υπολογιστής": "New computer",
  "Σε νέο υπολογιστή: νέα σύνδεση του gh, νέο κλειδί Cloudflare του επεξεργαστή, διαγραφή των κλειδιών του παλιού και το email.":
    "On a new computer: a new gh sign-in, a new Cloudflare key for the editor, the old computer's keys deleted, and the email.",
  "Λογαριασμός Cloudflare της επιχείρησης": "The business Cloudflare account",
  "Πατήστε «Άνοιγμα σελίδας» και κάντε εγγραφή με το email της επιχείρησης (όχι το προσωπικό σας, όχι του γιατρού). Μετά ενεργοποιήστε τη σύνδεση σε δύο βήματα: «My Profile» → «Authentication». Κρατήστε τους κωδικούς ανάκτησης στον διαχειριστή κωδικών σας και πατήστε «Έλεγχος».":
    "Press “Open page” and sign up with the business email (not your personal one, not the Doctor's). Then turn on two-step sign-in: “My Profile” → “Authentication”. Keep the recovery codes in your password manager and press “Review”.",
  "Λογαριασμός GitHub της επιχείρησης": "The business GitHub account",
  "Πατήστε «Άνοιγμα σελίδας» και κάντε εγγραφή με το email της επιχείρησης. Μετά ενεργοποιήστε τη σύνδεση σε δύο βήματα: εικόνα προφίλ → «Settings» → «Password and authentication» → «Enable two-factor authentication». Κρατήστε τους κωδικούς ανάκτησης στον διαχειριστή κωδικών σας και πατήστε «Έλεγχος».":
    "Press “Open page” and sign up with the business email. Then turn on two-step sign-in: profile picture → “Settings” → “Password and authentication” → “Enable two-factor authentication”. Keep the recovery codes in your password manager and press “Review”.",
  "Κωδικός εφαρμογής για το email": "App password for the email",
  "Για να στέλνει ο επεξεργαστής email στους πελάτες, το γραμματοκιβώτιό σας θέλει κωδικό εφαρμογής. Ανοίξτε τη σελίδα του παρόχου σας (Google ή Microsoft), φτιάξτε κωδικό εφαρμογής και γράψτε τον στο «Πελάτες» → «Ρυθμίσεις email» → «Κωδικός», όχι εδώ. Μετά στείλτε ένα δοκιμαστικό email στον εαυτό σας και πατήστε «Έλεγχος».":
    "For the editor to send email to clients, your mailbox needs an app password. Open your provider's page (Google or Microsoft), make an app password and type it in “Clients” → “Email settings” → “Password”, not here. Then send a test email to yourself and press “Review”.",
  "Εγγραφή στο GitHub": "GitHub sign-up",
  "Κωδικοί εφαρμογών του Google": "Google app passwords",
  "Κωδικοί εφαρμογών της Microsoft": "Microsoft app passwords",
};
