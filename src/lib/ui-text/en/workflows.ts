/**
 * English for «Λογαριασμοί και κλειδιά…» (RS-AUTO): the account workflows' shared model, list and run view.
 * Each workflow's own steps have their English in the same file, one block per workflow.
 */
export const EN = {
  // R/lib/workflow-catalogue.ts
  "Η ροή εργασιών «{id}» δεν υπάρχει.": "The workflow “{id}” does not exist.",
  // R/lib/deep-links.ts
  "Κλειδιά API του Cloudflare": "Cloudflare API keys",
  "Νέο κλειδί API του Cloudflare, συμπληρωμένο": "New Cloudflare API key, filled in",
  "Προώθηση email του Cloudflare": "Cloudflare email routing",
  "Επισκόπηση της διεύθυνσης στο Cloudflare": "Address overview in Cloudflare",
  "Turnstile του Cloudflare": "Cloudflare Turnstile",
  "Εγκεκριμένες εφαρμογές του GitHub": "Authorized GitHub apps",
  "Κλειδιά πρόσβασης του GitHub": "GitHub access tokens",
  "Δικαιώματα μελών του οργανισμού GitHub": "GitHub organization member privileges",
  "Εγκαταστάσεις εφαρμογών του οργανισμού GitHub": "GitHub organization app installations",
  "Κλειδιά API του Brevo": "Brevo API keys",
  "Αποστολείς του Brevo": "Brevo senders",
  "Αρχική σελίδα Google Search Console": "Google Search Console home",
  "Δοκιμή εμπλουτισμένων αποτελεσμάτων Google": "Google rich results test",
  "Έλεγχος κοινοποίησης στο Facebook": "Facebook sharing debugger",
  // R/api/workflows/link-check/route.ts
  "Ο σύνδεσμος που ζητήθηκε δεν είναι σωστός.": "The requested link is not valid.",
  // R/lib/reminders.ts
  "Ανανέωση του κλειδιού Cloudflare": "Renew the Cloudflare key",
  "Έχουν περάσει {days} ημέρες από την τελευταία αποθήκευση του κλειδιού Cloudflare. Φτιάξτε νέο κλειδί και αποθηκεύστε το στις «Ρυθμίσεις δημοσίευσης…».":
    "{days} days have passed since the Cloudflare key was last saved. Make a new key and save it in “Publish settings…”.",
  "Είσοδος στο Brevo για τον ιστότοπο «{slug}»": "Sign in to Brevo for the site “{slug}”",
  "Έχουν περάσει {months} μήνες από την τελευταία φορά που μπήκατε στο λογαριασμό Brevo του ιστότοπου «{slug}». Μπείτε μία φορά και πατήστε «Το έκανα», ώστε ο λογαριασμός να μη κλείσει λόγω αδράνειας.":
    "{months} months have passed since you last signed in to the Brevo account of the site “{slug}”. Sign in once and press “Done”, so the account is not closed for being idle.",
  // R/components/reminders-card.tsx
  "Υπενθυμίσεις": "Reminders",
  "Απόκρυψη μέχρι την επόμενη φορά": "Hide until next time",
  "Το έκανα": "Done",
  // R/publish/reminders-service.ts
  "Η υπενθύμιση δεν στάλθηκε σωστά.": "The reminder was not sent correctly.",
  "Αυτή η υπενθύμιση δεν είναι σε ισχύ.": "This reminder is not due.",
  // R/publish/site-keys.ts
  "Το κλειδί είναι κενό.": "The key is empty.",
  // R/publish/workflow-runner.ts
  "Αναμονή {seconds} δευτερόλεπτα…": "Waiting {seconds} seconds…",
  "Η υπηρεσία ζητά να περιμένετε {seconds} δευτερόλεπτα, περισσότερο από όσο περιμένει ο επεξεργαστής. Δοκιμάστε ξανά αργότερα.":
    "The service asks you to wait {seconds} seconds, longer than the editor waits. Try again later.",
  "Αυτή η ροή είναι παρκαρισμένη· βγάλτε την από το πάρκινγκ για να συνεχίσει.": "This workflow is parked; take it out of parking to continue.",
  "Για να γίνει η διαγραφή, πληκτρολογήστε τη λέξη «{word}».": "To go ahead with the deletion, type the word “{word}”.",
  // R/lib/workflow-model.ts: the word to type stays Greek in both languages (it is never passed through ui()); the entry only names it.
  "ΔΙΑΓΡΑΦΗ": "DELETE",
  // R/lib/workflow-run-model.ts
  "Επικολλήστε πρώτα την τιμή.": "Paste the value first.",
  "Η τιμή είναι πολύ μεγάλη· ελέγξτε ότι αντιγράψατε μόνο ό,τι χρειάζεται.": "The value is too long; check that you copied only what is needed.",
  "Η τιμή δεν έχει τη μορφή που περιμένει η υπηρεσία. Ελέγξτε ότι την αντιγράψατε ολόκληρη.":
    "The value is not in the shape the service gives. Check that you copied all of it.",
  "Το κλειδί δεν αποθηκεύτηκε. Κλείσιμο;": "The key was not saved. Close?",
  "Σίγουρα; Αν κλείσετε τώρα, το κλειδί που επικολλήσατε χάνεται και θα πρέπει να το επικολλήσετε ξανά.":
    "Are you sure? If you close now, the key you pasted is lost and you will have to paste it again.",
  "Επανάληψη βήματος": "Retry step",
  "Η σελίδα μπορεί να έχει μετακινηθεί. Μπορείτε να την ανοίξετε και παρ' όλα αυτά.": "The page may have moved. You can still open it.",
  // R/lib/workflows-list.ts
  "Επιχείρηση": "Business",
  "Δεν έχει τρέξει": "Not run yet",
  "Περιμένει εσάς": "Waiting for you",
  "Ολοκληρώθηκε": "Done",
  "Η επιχείρηση": "The business",
  "Πελάτης {name}": "Client {name}",
  "Ιστότοπος {name}": "Site {name}",
  // R/components/human-step-card.tsx
  "Η αντιγραφή δεν έγινε αυτόματα. Επιλέξτε την τιμή και αντιγράψτε τη με Ctrl+C.": "Copying did not work automatically. Select the value and copy it with Ctrl+C.",
  "Αντιγράφηκε.": "Copied.",
  "Αντιγραφή: {label}": "Copy: {label}",
  "Άνοιγμα σελίδας": "Open page",
  "Για αργότερα": "For later",
  "επόμενο": "next",
  "Η σελίδα θα ανοίξει όταν η ροή διαβάσει τα στοιχεία της.": "The page opens once the workflow has read its details.",
  "Μετάβαση στη σελίδα": "Go to the page",
  // R/lib/handover-workflows.ts
  "Ροές: {done}/{total}": "Workflows: {done}/{total}",
  // R/components/handover-dialog.tsx
  "Άνοιγμα ροής": "Open workflow",
  // R/components/workflows-dialog.tsx
  "Λογαριασμοί και κλειδιά…": "Accounts and keys…",
  "Λογαριασμοί και κλειδιά": "Accounts and keys",
  "Οι λογαριασμοί και τα κλειδιά των υπηρεσιών που χρησιμοποιεί ο επεξεργαστής. Κάθε ροή λέει τι γίνεται αυτόματα και τι κάνετε εσείς.":
    "The accounts and keys of the services the editor uses. Each workflow says what happens automatically and what you do yourself.",
  "Δεν υπάρχουν ακόμη ροές": "No workflows yet",
  "Δεν υπάρχουν ακόμη ροές εργασιών για λογαριασμούς και κλειδιά.": "There are no workflows for accounts and keys yet.",
  "Λογαριασμός: {name}": "Account: {name}",
  "Διαλέξτε…": "Choose…",
  "Αριθμός πελάτη: {name}": "Client number: {name}",
  "Αριθμός πελάτη": "Client number",
  "Άνοιγμα: {name}": "Open: {name}",
  "Πίσω στη λίστα": "Back to the list",
  // R/components/workflow-run.tsx
  "Σχέδιο": "Plan",
  "διαγράφει ή αντικαθιστά": "deletes or replaces",
  "Αυτή η ροή διαγράφει ή αντικαθιστά κάτι. Για να συνεχίσετε, πληκτρολογήστε τη λέξη «{word}».":
    "This workflow deletes or replaces something. To go on, type the word “{word}”.",
  "Πατήστε πρώτα «Έλεγχος».": "Press “Review” first.",
  // R/lib/workflow-roll-all.ts, R/publish/workflow-roll-all-impl.ts
  "Ανανέωση όλων των κλειδιών": "Renew all keys",
  "Το κλειδί Cloudflare του επεξεργαστή, η σύνδεση GitHub, τα κλειδιά build και τα κλειδιά Brevo, με τη σειρά, σε μία ροή που συνεχίζει από εκεί που σταμάτησε.":
    "The editor's Cloudflare key, the GitHub sign-in, the build keys and the Brevo keys, in order, in one workflow that goes on from where it stopped.",
  "Ώρα έναρξης της ανανέωσης": "When the renewal started",
  "Κλειδιά Brevo των ιστότοπων": "The sites' Brevo keys",
  "Ανοίξτε κάθε ιστότοπο που αναφέρει η γραμμή του βήματος και ολοκληρώστε εκεί την «Ανανέωση κλειδιού Brevo». Μετά πατήστε «Έλεγχος»: ο επεξεργαστής ελέγχει ότι κάθε ιστότοπος με κλειδί Brevo έχει κλειδί νεότερο από την αρχή αυτής της ανανέωσης.":
    "Open each site the step's line names and finish “Renew the Brevo key” there. Then press “Review”: the editor checks that every site with a Brevo key has a key newer than the start of this renewal.",
  "Ξεκίνησε: {when}.": "Started: {when}.",
  "Κανένας ιστότοπος δεν έχει κλειδί Brevo.": "No site has a Brevo key.",
  "Ιστότοποι με κλειδί Brevo: {sites}.": "Sites with a Brevo key: {sites}.",
  "Λείπει η ώρα έναρξης της ανανέωσης· ξεκινήστε τη ροή ξανά.": "The renewal's start time is missing; start the workflow again.",
  "Κάθε ιστότοπος με κλειδί Brevo έχει νέο κλειδί.": "Every site with a Brevo key has a new key.",
  "Μένουν: {sites}. Ανοίξτε τους και ολοκληρώστε την {workflow}.": "Still to do: {sites}. Open them and finish {workflow}.",
  // R/components/workflows-dialog.tsx (Doctor-visit mode, RS-AUTO-05-d)
  "Επίσκεψη γιατρού: {count} βήματα με τον γιατρό στην οθόνη": "Doctor visit: {count} steps with the Doctor at the screen",
  "Ό,τι χρειάζεται τον γιατρό, με τη σειρά, για να γίνει σε μία συνάντηση. Ό,τι ολοκληρώθηκε δεν εμφανίζεται.":
    "Everything that needs the Doctor, in order, to be done in one meeting. What is finished is not shown.",
  // R/lib/doctor-links-sheet.ts, R/components/workflows-dialog.tsx (the Doctor's link sheet, RS-AUTO-05-e)
  "Φύλλο συνδέσμων του γιατρού": "The Doctor's link sheet",
  "Μία σελίδα με τις σελίδες που χρησιμοποιεί ο γιατρός και τι κάνει η καθεμία, για να την εκτυπώσετε ή να τη δώσετε ως PDF.":
    "One page with the pages the Doctor uses and what each one does, to print or to give as a PDF.",
  "Εκτύπωση": "Print",
  "Οι σύνδεσμοί σας: {name}": "Your links: {name}",
  "Οι σελίδες που χρησιμοποιείτε για τον ιστότοπό σας και τι κάνει η καθεμία.": "The pages you use for your site and what each one does.",
  "Ο ιστότοπός σας": "Your site",
  "Η δημοσιευμένη σελίδα του ιατρείου σας, όπως τη βλέπουν οι ασθενείς.": "Your clinic's published page, as patients see it.",
  "Διαχείριση κειμένων και φωτογραφιών": "Texts and photos",
  "Εδώ αλλάζετε τα κείμενα και τις φωτογραφίες του ιστότοπού σας.": "Here you change your site's texts and photos.",
  "Ο λογαριασμός σας στο Cloudflare": "Your Cloudflare account",
  "Εκεί φιλοξενείται ο ιστότοπός σας· τον ανοίγετε όταν σας το ζητήσουμε.": "Your site is hosted there; you open it when we ask you to.",
  "Για νέο κλειδί κατασκευής του ιστότοπου, μαζί μας.": "For a new build key for the site, together with us.",
  "Ο λογαριασμός σας στο Brevo": "Your Brevo account",
  "Το newsletter του ιστότοπου· μπείτε μία φορά κάθε τέσσερις μήνες για να μείνει ενεργός.":
    "The site's newsletter; sign in once every four months to keep it active.",
  // R/lib/workflow-handover.ts, R/publish/workflow-handover-impl.ts, R/publish/workflow-compose-impl.ts (RS-AUTO-13-a)
  "Αν δεν έγινε ήδη, τρέξτε πρώτα τη ροή «Λογαριασμός Cloudflare του γιατρού» για τον πελάτη αυτού του ιστότοπου (ομάδα «Πελάτης»): ο γιατρός κάνει εγγραφή και σας προσκαλεί. Μετά πατήστε «Έλεγχος».":
    "If it is not done yet, first run the workflow “The Doctor's Cloudflare account” for this site's client (group “Client”): the Doctor signs up and invites you. Then press “Review”.",
  "Η παράδοση ενός ιστότοπου με τη σειρά της: λογαριασμός του γιατρού, κλειδί build, τομέας, newsletter, email, ρυθμίσεις για το κοινό, Google, καταχωρίσεις και ειδοποίηση, σε μία ροή που συνεχίζει από εκεί που σταμάτησε.":
    "A site's handover in its order: the Doctor's account, build key, domain, newsletter, email, settings for visitors, Google, listings and alert, in one workflow that goes on from where it stopped.",
  "Ιστότοπος από αλλού: μεταφορά στον λογαριασμό του γιατρού": "Site from elsewhere: move to the Doctor's account",
  "Μόνο για ιστότοπο που συνδέθηκε από φάκελο. 1) Στο GitHub, στο αποθετήριο: «Settings» → «General» → «Danger Zone» → «Transfer ownership», προς τον οργανισμό της επιχείρησης. 2) Στον λογαριασμό Cloudflare του γιατρού: «Compute (Workers & Pages)» → «Create» → «Import a repository», με το ίδιο όνομα. 3) Στο GitHub, στον οργανισμό: «Settings» → «GitHub Apps» → «Cloudflare Workers and Pages» → «Configure», προσθέστε το αποθετήριο και πατήστε «Save». Μετά πατήστε «Έλεγχος».":
    "Only for a site joined from a folder. 1) On GitHub, in the repository: “Settings” → “General” → “Danger Zone” → “Transfer ownership”, to the business organization. 2) In the Doctor's Cloudflare account: “Compute (Workers & Pages)” → “Create” → “Import a repository”, with the same name. 3) On GitHub, in the organization: “Settings” → “GitHub Apps” → “Cloudflare Workers and Pages” → “Configure”, add the repository and press “Save”. Then press “Review”.",
  "Στην κάρτα του ιστότοπου πατήστε ⋯ → «Σύνδεση τομέα…» και ολοκληρώστε τη. Αν λέει ότι υπάρχει email στον τομέα, αφήστε την να αντιγράψει τις εγγραφές του. Μετά πατήστε «Έλεγχος»: ο επεξεργαστής ελέγχει ότι ο τομέας είναι στο Cloudflare.":
    "On the site's card press ⋯ → “Connect domain…” and finish it. If it says the domain has email, let it copy its records. Then press “Review”: the editor checks that the domain is on Cloudflare.",
  "Ο λογαριασμός Cloudflare του γιατρού": "The Doctor's Cloudflare account",
  "Παράδοση ιστότοπου": "Site handover",
  "Ελέγχεται όταν έρθει η σειρά του: {reason}": "Checked when its turn comes: {reason}",
  "Ο ιστότοπος είναι ήδη στον λογαριασμό Cloudflare του γιατρού ({account}).": "The site is already in the doctor's Cloudflare account ({account}).",
  "Ο ιστότοπος φτιάχτηκε σε αυτόν τον επεξεργαστή· δεν χρειάζεται μεταφορά.":
    "The site was made in this editor; it needs no move.",
};
