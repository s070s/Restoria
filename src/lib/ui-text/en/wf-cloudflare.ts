/**
 * English for the Cloudflare key workflows of «Λογαριασμοί και κλειδιά…» (RS-AUTO): control-plane key, build keys,
 * rolls; one block per workflow file.
 */
export const EN: Readonly<Record<string, string>> = {
  // R/lib/workflow-cp-roll.ts
  "Ανανέωση κλειδιού Cloudflare": "Renew the Cloudflare key",
  "Νέα τιμή για το κλειδί των «Ρυθμίσεων δημοσίευσης…», αποθηκευμένη και ελεγμένη αμέσως· η παλιά σταματά να λειτουργεί.":
    "A new value for the key of “Publish settings…”, saved and checked at once; the old one stops working.",
  "Έλεγχος του αποθηκευμένου κλειδιού": "Check the saved key",
  "Νέα τιμή του κλειδιού και αποθήκευση": "New key value, then save",
  "Απόδειξη ότι το νέο κλειδί λειτουργεί": "Prove the new key works",
  // R/publish/workflow-cp-roll-impl.ts
  "Το Cloudflare δεν έδωσε νέα τιμή στο κλειδί· το παλιό κλειδί λειτουργεί ακόμη. Φτιάξτε νέο κλειδί με τη ροή «Νέο κλειδί Cloudflare».":
    "Cloudflare did not give the key a new value; the old key still works. Make a new key with the workflow “New Cloudflare key”.",
  "Το Cloudflare έδωσε νέα τιμή, αλλά ο επεξεργαστής δεν μπόρεσε να την αποθηκεύσει, και η παλιά δεν λειτουργεί πια. Φτιάξτε νέο κλειδί με τη ροή «Νέο κλειδί Cloudflare».":
    "Cloudflare gave a new value, but the editor could not save it, and the old one no longer works. Make a new key with the workflow “New Cloudflare key”.",
  "Η νέα τιμή αποθηκεύτηκε.": "The new value was saved.",
  "Το κλειδί επαληθεύτηκε· λογαριασμοί: {count}. Τα δικαιώματά του δεν διαβάστηκαν.":
    "The key was verified; accounts: {count}. Its permissions could not be read.",
  "Το κλειδί επαληθεύτηκε· λογαριασμοί: {count}· δικαιώματα {granted} από {total}.":
    "The key was verified; accounts: {count}; permissions {granted} of {total}.",
  "Λείπουν: {missing}.": "Missing: {missing}.",
  "Κλειδί «{name}»": "Key “{name}”",
  "Το κλειδί επαληθεύτηκε.": "The key was verified.",
  "Η παλιά τιμή σταματά να λειτουργεί αμέσως.": "The old value stops working at once.",
  // R/lib/workflow-cp-new.ts
  "Νέο κλειδί Cloudflare": "New Cloudflare key",
  "Το κλειδί των «Ρυθμίσεων δημοσίευσης…» από τη φόρμα του Cloudflare, συμπληρωμένη ήδη· ελέγχεται και αποθηκεύεται αμέσως.":
    "The key of “Publish settings…” from Cloudflare's form, already filled in; it is checked and saved at once.",
  "Γράψτε τον οργανισμό GitHub όπου ζουν τα αποθετήρια των ιστότοπων.": "Type the GitHub organization where the sites' repositories live.",
  "Γράψτε τον λογαριασμό GitHub με τον οποίο είναι συνδεδεμένο το gh σε αυτόν τον υπολογιστή.":
    "Type the GitHub account gh is signed in with on this computer.",
  "Δημιουργία του κλειδιού στο Cloudflare": "Create the key in Cloudflare",
  "Μπείτε στο Cloudflare με τον λογαριασμό της επιχείρησης και πατήστε «Άνοιγμα σελίδας». Η φόρμα ανοίγει με το όνομα και όλα τα δικαιώματα επιλεγμένα· πατήστε «Continue to summary» και «Create Token», και επικολλήστε εδώ το κλειδί που εμφανίζεται μία φορά.":
    "Sign in to Cloudflare with the business account and press “Open page”. The form opens with the name and every permission chosen; press “Continue to summary” and “Create Token”, and paste here the key that is shown once.",
  "Όνομα κλειδιού": "Key name",
  "Έλεγχος σύνδεσης δύο βημάτων": "Check two-step sign-in",
  "Απόδειξη ότι το κλειδί λειτουργεί": "Prove the key works",
  // R/publish/workflow-cp-new-impl.ts
  "Η σύνδεση δύο βημάτων του λογαριασμού Cloudflare είναι ενεργή.": "Two-step sign-in of the Cloudflare account is on.",
  "Προσοχή: ο λογαριασμός Cloudflare δεν έχει σύνδεση δύο βημάτων. Ενεργοποιήστε την στο «My Profile → Authentication» του Cloudflare· το κλειδί λειτουργεί και χωρίς αυτήν.":
    "Warning: the Cloudflare account has no two-step sign-in. Turn it on in Cloudflare's “My Profile → Authentication”; the key works without it too.",
  "Η σύνδεση δύο βημάτων δεν διαβάστηκε· ελέγξτε την στο «My Profile → Authentication» του Cloudflare.":
    "Two-step sign-in could not be read; check it in Cloudflare's “My Profile → Authentication”.",
  "Επικολλήστε το κλειδί.": "Paste the key.",
  "Το κλειδί αποθηκεύτηκε.": "The key was saved.",
  "Προσθέστε με το χέρι: {permissions}.": "Add by hand: {permissions}.",
  // R/publish/memberships.ts
  "Η πρόσκληση δεν υπάρχει πια στο Cloudflare ή δεν περιμένει απάντηση. Ανανεώστε τη λίστα και δοκιμάστε ξανά.":
    "The invitation no longer exists in Cloudflare or is not waiting for an answer. Refresh the list and try again.",
  "Η πρόσκληση αφορά τον λογαριασμό «{found}» και όχι τον «{expected}» που επιβεβαιώσατε, οπότε δεν έγινε αποδεκτή. Ανανεώστε τη λίστα και επιβεβαιώστε ξανά.":
    "The invitation is for the account “{found}”, not the “{expected}” you confirmed, so it was not accepted. Refresh the list and confirm again.",
  "Το Cloudflare δεν επιβεβαίωσε ότι η πρόσκληση έγινε αποδεκτή. Ελέγξτε τη λίστα των λογαριασμών σας και δοκιμάστε ξανά.":
    "Cloudflare did not confirm that the invitation was accepted. Check the list of your accounts and try again.",
  // R/publish/build-alerts.ts
  "Cloudflare δεν δέχτηκε την ειδοποίηση για αποτυχημένη κατασκευή. Ρυθμίστε την στο Cloudflare, στις ρυθμίσεις Builds του Worker.":
    "Cloudflare did not accept the failed-build alert. Set it up in Cloudflare, in the Worker's Builds settings.",
  "Η διεύθυνση email «{email}» δεν είναι σωστή.": "The email address “{email}” is not valid.",
  // R/publish/zone-public-settings.ts
  "Cloudflare δεν δέχτηκε την αλλαγή των ρυθμίσεων bot (ίσως δεν την επιτρέπει το πλάνο του τομέα). Αλλάξτε την στο Cloudflare, στην ενότητα Security → Bots.":
    "Cloudflare did not accept the change to the bot settings (the domain's plan may not allow it). Change it in Cloudflare, under Security → Bots.",
  // R/lib/workflow-cp-widen.ts
  "Το κλειδί των «Ρυθμίσεων δημοσίευσης…» φτάνει σε όλους τους λογαριασμούς και όλες τις διευθύνσεις, με όλα τα δικαιώματα που χρειάζεται ο επεξεργαστής· η τιμή του δεν αλλάζει.":
    "The key of “Publish settings…” reaches every account and every address, with every permission the editor needs; its value does not change.",
  "Διεύρυνση του κλειδιού": "Widen the key",
  // R/publish/workflow-cp-widen-impl.ts
  "Το κλειδί φτάνει ήδη σε όλους τους λογαριασμούς και όλες τις διευθύνσεις, με όλα τα δικαιώματα.":
    "The key already reaches every account and every address, with every permission.",
  "Το Cloudflare δεν λέει πού ισχύει ένα από τα δικαιώματα του κλειδιού, οπότε ο επεξεργαστής δεν το αλλάζει. Ανοίξτε τα «Κλειδιά API του Cloudflare», πατήστε «Edit» στο κλειδί και επιλέξτε «All accounts» και «All zones».":
    "Cloudflare does not say where one of the key's permissions applies, so the editor does not change it. Open “Cloudflare API keys”, press “Edit” on the key and choose “All accounts” and “All zones”.",
  "Όλοι οι λογαριασμοί και όλες οι διευθύνσεις.": "Every account and every address.",
  "Προστίθενται: {permissions}.": "Added: {permissions}.",
  "Με το χέρι στη σελίδα του κλειδιού: {permissions}.": "By hand on the key's page: {permissions}.",
  // R/lib/workflow-cp-cleanup.ts
  "Καθαρισμός παλιών κλειδιών Cloudflare": "Clean up old Cloudflare keys",
  "Τα άλλα κλειδιά API του λογαριασμού Cloudflare της επιχείρησης, με αριθμό· όσα διαλέξετε διαγράφονται. Το κλειδί του επεξεργαστή δεν εμφανίζεται ποτέ.":
    "The other API keys of the business Cloudflare account, numbered; the ones you choose are deleted. The editor's own key is never shown.",
  "Λίστα των άλλων κλειδιών": "List the other keys",
  "Ποια κλειδιά θα διαγραφούν": "Which keys to delete",
  "Διαβάστε τη λίστα στη γραμμή του προηγούμενου βήματος και γράψτε τους αριθμούς των κλειδιών που δεν χρειάζεστε, χωρισμένους με κόμμα (π.χ. 1, 3). Γράψτε 0 αν δεν θέλετε να διαγραφεί τίποτα.":
    "Read the list in the previous step's line and type the numbers of the keys you do not need, separated by commas (e.g. 1, 3). Type 0 if you do not want anything deleted.",
  "Αριθμοί κλειδιών": "Key numbers",
  "Διαγραφή των κλειδιών που διαλέξατε": "Delete the keys you chose",
  "Έλεγχος ότι διαγράφηκαν": "Check they are gone",
  // R/publish/workflow-cp-cleanup-impl.ts
  "Δεν υπάρχουν άλλα κλειδιά για διαγραφή.": "There are no other keys to delete.",
  "Δεν εμφανίζονται {count} κλειδιά build των ιστότοπων.": "{count} build keys of the sites are not shown.",
  "Οι αριθμοί δεν αντιστοιχούν στη λίστα· ξεκινήστε τη ροή ξανά.": "The numbers do not match the list; start the workflow again.",
  "Το κλειδί του επεξεργαστή δεν διαγράφεται.": "The editor's own key is not deleted.",
  "Το κλειδί «{name}» άλλαξε από την ώρα της λίστας· ξεκινήστε τη ροή ξανά.": "The key “{name}” changed since the list was made; start the workflow again.",
  "Διαγράφηκαν: {names}.": "Deleted: {names}.",
  "Κανένα από τα διαγραμμένα κλειδιά δεν υπάρχει πια.": "None of the deleted keys exists any more.",
  "Υπάρχουν ακόμη: {names}.": "Still there: {names}.",
  "Γράψτε μόνο αριθμούς της λίστας.": "Type only numbers from the list.",
  // R/publish/workflow-site.ts
  "Αυτή η ροή εργασιών δουλεύει πάνω σε έναν ιστότοπο· ανοίξτε την από τον ιστότοπο.": "This workflow works on one site; open it from the site.",
  "Ο ιστότοπος δεν έχει ακόμη δικό του τομέα. Συνδέστε πρώτα τον τομέα με τη «Σύνδεση τομέα…».":
    "The site has no domain of its own yet. Connect the domain first with “Connect domain…”.",
  "Ο τομέας «{domain}» δεν υπάρχει ως ζώνη στον λογαριασμό Cloudflare του ιστότοπου. Συνδέστε πρώτα τον τομέα με τη «Σύνδεση τομέα…».":
    "The domain “{domain}” is not a zone in the site's Cloudflare account. Connect the domain first with “Connect domain…”.",
  // R/lib/workflow-build-alert.ts
  "Ειδοποίηση για αποτυχημένη δημοσίευση": "Alert for a failed publish",
  "Ρυθμίζει το Cloudflare να στέλνει email στην επιχείρηση όταν αποτύχει η κατασκευή του ιστότοπου· αν δεν γίνεται αυτόματα, λέει ποια σελίδα να ανοίξετε.":
    "Sets Cloudflare to email the business when the site's build fails; if that cannot be done automatically, it says which page to open.",
  "Ειδοποίηση στο Cloudflare": "Alert in Cloudflare",
  "Έλεγχος της ειδοποίησης": "Check the alert",
  // R/publish/workflow-build-alert-impl.ts
  "Το Cloudflare δεν προσφέρει ειδοποίηση για αποτυχημένη κατασκευή, οπότε δεν χρειάζεται τίποτα: κάθε κατασκευή ξεκινά από δημοσίευση του επεξεργαστή, που δείχνει την αποτυχία της στην «Κατάσταση δημοσίευσης…».":
    "Cloudflare offers no failed-build alert, so nothing is needed: every build starts from a publish in the editor, which shows its failure in “Publish status…”.",
  "Το email του λογαριασμού Cloudflare δεν είναι γνωστό· αποθηκεύστε πρώτα το κλειδί στις «Ρυθμίσεις δημοσίευσης…».":
    "The Cloudflare account's email is not known; save the key in “Publish settings…” first.",
  "Ανοίξτε τη σελίδα «Notifications» του Cloudflare και φτιάξτε την ειδοποίηση με το χέρι: {link}":
    "Open Cloudflare's “Notifications” page and make the alert by hand: {link}",
  "Η ειδοποίηση «{name}» δημιουργήθηκε.": "The alert “{name}” was created.",
  "Η ειδοποίηση «{name}» υπήρχε ήδη.": "The alert “{name}” already existed.",
  "Η ειδοποίηση «{name}» είναι ενεργή.": "The alert “{name}” is on.",
  "Η ειδοποίηση «{name}» υπάρχει αλλά είναι κλειστή· ανοίξτε την στη σελίδα Notifications του Cloudflare.":
    "The alert “{name}” exists but is off; open it on Cloudflare's Notifications page.",
  // R/lib/workflow-zone-public.ts
  "Ρυθμίσεις του τομέα για το κοινό": "Domain settings for visitors",
  "Φέρνει τον τομέα του ιστότοπου στο Cloudflare στις σωστές ρυθμίσεις για το κοινό (πάντα HTTPS, χωρίς πρόσθετο έλεγχο bot) και αλλάζει μόνο ό,τι διαφέρει.":
    "Brings the site's domain in Cloudflare to the right settings for visitors (always HTTPS, no extra bot check) and changes only what differs.",
  "Οι ρυθμίσεις του τομέα τώρα": "The domain's settings now",
  "Αλλαγή των ρυθμίσεων που διαφέρουν": "Change the settings that differ",
  // R/publish/workflow-zone-public-impl.ts
  "άγνωστο": "unknown",
  "ενεργό": "on",
  "κλειστό": "off",
  "Προστασία από AI bots: {value}": "AI bots protection: {value}",
  "Οι ρυθμίσεις ήταν ήδη σωστές.": "The settings were already right.",
  "{name}: έγινε {value}.": "{name}: now {value}.",
  "{name}: δεν άλλαξε. {reason}": "{name}: not changed. {reason}",
  "Το Crawler Hints δεν αλλάζει από τον επεξεργαστή. Ανοίξτε την επισκόπηση του τομέα στο Cloudflare, στην ενότητα Caching → Configuration, και δείτε αν είναι ενεργό: {link}":
    "Crawler Hints cannot be changed by the editor. Open the domain's overview in Cloudflare, under Caching → Configuration, and see whether it is on: {link}",
  "Θα αλλάξουν: {names}.": "Will change: {names}.",
  // R/lib/deep-links.ts
  "Ειδοποιήσεις του Cloudflare": "Cloudflare notifications",
  "Εγγραφή στο Cloudflare": "Sign up at Cloudflare",
  // R/lib/workflow-client-cf-account.ts
  "Λογαριασμός Cloudflare του γιατρού": "The Doctor's Cloudflare account",
  "Ο γιατρός φτιάχνει λογαριασμό στο Cloudflare και προσκαλεί τον λογαριασμό της επιχείρησης· ο επεξεργαστής δέχεται την πρόσκληση και διαβάζει τα στοιχεία του λογαριασμού.":
    "The Doctor makes a Cloudflare account and invites the business account; the editor accepts the invitation and reads the account's details.",
  "Εγγραφή του γιατρού στο Cloudflare": "The Doctor signs up at Cloudflare",
  "Ο γιατρός πατά «Άνοιγμα σελίδας», γράφει το email και τον κωδικό του στη φόρμα εγγραφής του Cloudflare και επιβεβαιώνει το email του από το μήνυμα που θα λάβει.":
    "The Doctor presses “Open page”, types his email and password into Cloudflare's sign-up form and confirms his email from the message he receives.",
  "Πρόσκληση του λογαριασμού της επιχείρησης": "Invite the business account",
  "Ο γιατρός, μέσα στον λογαριασμό του στο Cloudflare, ανοίγει «Manage Account → Members» και πατά «Invite». Γράφει το email της επιχείρησης (φαίνεται στη γραμμή αυτού του βήματος), επιλέγει τον ρόλο που αντιγράφετε από κάτω και στέλνει την πρόσκληση.":
    "In his Cloudflare account the Doctor opens “Manage Account → Members” and presses “Invite”. He types the business email (shown in this step's line), chooses the role you copy below and sends the invitation.",
  "Ρόλος": "Role",
  "Όνομα του λογαριασμού": "Account name",
  "Γράψτε το όνομα του λογαριασμού ακριβώς όπως το βλέπει ο γιατρός στο Cloudflare (πάνω αριστερά, στη λίστα λογαριασμών).":
    "Type the account's name exactly as the Doctor sees it in Cloudflare (top left, in the list of accounts).",
  "Αποδοχή της πρόσκλησης": "Accept the invitation",
  "Στοιχεία του λογαριασμού": "The account's details",
  // R/publish/workflow-client-cf-account-impl.ts
  "Το email του λογαριασμού της επιχείρησης δεν είναι γνωστό· αποθηκεύστε πρώτα το κλειδί στις «Ρυθμίσεις δημοσίευσης…».":
    "The business account's email is not known; save the key in “Publish settings…” first.",
  "Δεν βρέθηκε πρόσκληση με όνομα «{name}». Περιμένουν πρόσκληση οι λογαριασμοί: {pending}. Ελέγξτε το όνομα.":
    "No invitation named “{name}” was found. Invitations are waiting from: {pending}. Check the name.",
  "Δεν βρέθηκε πρόσκληση με όνομα «{name}» και καμία πρόσκληση δεν περιμένει. Ελέγξτε ότι ο γιατρός την έστειλε στο σωστό email.":
    "No invitation named “{name}” was found and none is waiting. Check that the Doctor sent it to the right email.",
  "Γράψτε πρώτα το όνομα του λογαριασμού.": "Type the account name first.",
  "Γράψτε το όνομα του λογαριασμού.": "Type the account name.",
  "Ο λογαριασμός «{name}» είναι ήδη δεκτός.": "The account “{name}” is already accepted.",
  "Βρέθηκε η πρόσκληση για τον λογαριασμό «{name}».": "The invitation for the account “{name}” was found.",
  "Ο λογαριασμός «{name}» ήταν ήδη δεκτός.": "The account “{name}” was already accepted.",
  "Η πρόσκληση για τον λογαριασμό «{name}» έγινε δεκτή.": "The invitation for the account “{name}” was accepted.",
  "Δεν υπάρχει λογαριασμός για να διαβαστεί.": "There is no account to read.",
  "δεν έχει ακόμη υποτομέα workers.dev": "has no workers.dev subdomain yet",
  "υποτομέας workers.dev: {subdomain}": "workers.dev subdomain: {subdomain}",
  "Λογαριασμός «{name}», {subdomain}.": "Account “{name}”, {subdomain}.",
  "Το email της επιχείρησης: {email}": "The business email: {email}",
  // R/lib/workflow-site-build-key.ts
  "Κλειδί build του γιατρού": "The Doctor's build key",
  "Το κλειδί με το οποίο κατασκευάζεται ο ιστότοπος, από τον λογαριασμό Cloudflare του γιατρού· αποθηκεύεται στον επεξεργαστή και συνδέεται με το build.":
    "The key the site is built with, from the Doctor's Cloudflare account; it is stored in the editor and connected to the build.",
  "Υπάρχει αποθηκευμένο κλειδί;": "Is there a stored key?",
  "Δημιουργία του κλειδιού στον λογαριασμό του γιατρού": "Make the key in the Doctor's account",
  "Ο γιατρός συνδέεται στο Cloudflare με τον δικό του λογαριασμό (τον κωδικό και τον κωδικό δύο βημάτων τους πληκτρολογεί ο ίδιος). Πατήστε «Άνοιγμα σελίδας»: η φόρμα ανοίγει με το όνομα και όλα τα δικαιώματα επιλεγμένα· πατήστε «Continue to summary» και «Create Token», και επικολλήστε εδώ το κλειδί που εμφανίζεται μία φορά.":
    "The Doctor signs in to Cloudflare with his own account (he types the password and the two-step code himself). Press “Open page”: the form opens with the name and every permission already chosen; press “Continue to summary” and “Create Token”, and paste here the key that is shown once.",
  "Κλειδί build": "Build key",
  "Αποθήκευση και σύνδεση με το build": "Store and connect to the build",
  // R/publish/workflow-site-build-key-impl.ts
  "Αυτή η ροή εργασιών δουλεύει σε έναν ιστότοπο.": "This workflow works on one site.",
  "Αυτός ο ιστότοπος κατασκευάζεται σε αυτόν τον υπολογιστή, οπότε δεν έχει κλειδί build.": "This site is built on this computer, so it has no build key.",
  "Το αποθηκευμένο κλειδί γίνεται δεκτό από το Cloudflare.": "Cloudflare accepts the stored key.",
  "Το αποθηκευμένο κλειδί δεν γίνεται δεκτό: {reason}": "Cloudflare does not accept the stored key: {reason}",
  "Δεν υπάρχει αποθηκευμένο κλειδί.": "There is no stored key.",
  "Δεν χρειάζεται: υπάρχει αποθηκευμένο κλειδί που λειτουργεί.": "Not needed: there is a stored key that works.",
  "Το κλειδί ελέγχθηκε και αποθηκεύτηκε.": "The key was checked and stored.",
  "Δεν υπάρχει αποθηκευμένο κλειδί· κάντε πρώτα το βήμα της δημιουργίας του κλειδιού.": "There is no stored key; do the step that makes the key first.",
  "Το κλειδί αποθηκεύτηκε και συνδέθηκε με το build του ιστότοπου.": "The key was stored and connected to the site's build.",
  // R/publish/provision-steps.ts
  "{name} (κλειδί του ιατρού, αποθηκευμένο στον επεξεργαστή)": "{name} (the Doctor's key, stored in the editor)",
  // R/lib/workflow-build-keys-roll.ts
  "Ανανέωση κλειδιών build": "Renew the build keys",
  "Νέο κλειδί build για κάθε ιστότοπο, από τον λογαριασμό Cloudflare του γιατρού του· οι ιστότοποι αλλάζουν κλειδί έναν έναν και μετά διαγράφονται τα παλιά.":
    "A new build key for every site, from its Doctor's Cloudflare account; the sites switch key one by one and then the old ones are deleted.",
  "Λίστα ιστότοπων": "List the sites",
  "Νέο κλειδί για τον επόμενο ιστότοπο": "New key for the next site",
  "Η γραμμή του βήματος λέει για ποιον ιστότοπο είναι το επόμενο κλειδί. Ο γιατρός αυτού του ιστότοπου συνδέεται στο Cloudflare με τον δικό του λογαριασμό (τον κωδικό και τον κωδικό δύο βημάτων τους πληκτρολογεί ο ίδιος). Πατήστε «Άνοιγμα σελίδας» (η φόρμα ανοίγει με όλα τα δικαιώματα επιλεγμένα), πατήστε «Continue to summary» και «Create Token», και επικολλήστε εδώ το κλειδί που εμφανίζεται μία φορά. Το βήμα μένει ανοιχτό μέχρι να έχουν όλοι οι ιστότοποι νέο κλειδί.":
    "The step's line says which site the next key is for. That site's Doctor signs in to Cloudflare with his own account (he types the password and the two-step code himself). Press “Open page” (the form opens with every permission chosen), press “Continue to summary” and “Create Token”, and paste here the key that is shown once. The step stays open until every site has a new key.",
  "Αλλαγή του κλειδιού build ανά ιστότοπο": "Switch the build key, site by site",
  "Διαγραφή των παλιών κλειδιών build": "Delete the old build keys",
  "Οι ιστότοποι κατασκευάζονται πια με τα νέα κλειδιά. Για κάθε ιστότοπο της λίστας ο γιατρός συνδέεται στο Cloudflare με τον δικό του λογαριασμό, ανοίγει τη σελίδα «Κλειδιά API του Cloudflare» (πατήστε «Άνοιγμα σελίδας») και διαγράφει το παλιό κλειδί build, αυτό που δεν είναι το νέο. Το κλειδί του επεξεργαστή δεν διαγράφεται ποτέ. Πατήστε «Έλεγχος» όταν τελειώσετε.":
    "The sites are now built with the new keys. For each site in the list the Doctor signs in to Cloudflare with his own account, opens the page “Cloudflare API keys” (press “Open page”) and deletes the old build key, the one that is not the new one. The editor's own key is never deleted. Press “Review” when you are done.",
  // R/publish/workflow-build-keys-roll-impl.ts
  "Δεν υπάρχουν ιστότοποι που κατασκευάζονται στο Cloudflare.": "No site is built on Cloudflare.",
  "Όλοι οι ιστότοποι έχουν νέο κλειδί.": "Every site has a new key.",
  "Επικολλήστε το κλειδί για τον {site}.": "Paste the key for {site}.",
  "Ιστότοπος {site}: {reason}": "Site {site}: {reason}",
  "Αυτό είναι το τωρινό κλειδί του {site}· φτιάξτε νέο.": "This is the current key of {site}; make a new one.",
  "Αποθηκεύτηκε για {site}· {allHaveKeys}": "Stored for {site}; {allHaveKeys}",
  "Αποθηκεύτηκε για {site}· επικολλήστε το κλειδί για τον {next}.": "Stored for {site}; paste the key for {next}.",
  "Ο ιστότοπος {site} δεν άλλαξε κλειδί build: {reason}": "The site {site} did not switch its build key: {reason}",
  "Ο ιστότοπος {site} δεν έχει νέο κλειδί· επαναλάβετε το βήμα των νέων κλειδιών.": "The site {site} has no new key; repeat the step of the new keys.",
  "Άλλαξε το κλειδί build: {sites}.": "Build key switched: {sites}.",
  "Επόμενος ιστότοπος: {next}. Μετά: {rest}.": "Next site: {next}. Then: {rest}.",
  "Επόμενος ιστότοπος: {next}.": "Next site: {next}.",
  "Θα αλλάξει κλειδί: {sites}.": "Will switch key: {sites}.",
  "Ιστότοποι: {sites}.": "Sites: {sites}.",
  // R/lib/deep-links.ts
  "Workers και Pages του Cloudflare": "Cloudflare Workers and Pages",
  // R/lib/workflow-test-site-remove.ts
  "Αφαίρεση δοκιμαστικού ιστότοπου": "Remove a test site",
  "Ό,τι άφησε ένας δοκιμαστικός ιστότοπος: ο τομέας, το κλειδί, ο Worker, το αποθετήριο GitHub και ο φάκελος στον επεξεργαστή, που πηγαίνει στον κάδο. Δεν δέχεται ιστότοπο που δεν είναι δοκιμαστικός.":
    "What a test site left behind: the domain, the key, the Worker, the GitHub repository and the folder in the editor, which goes to the trash. It does not accept a site that is not a test site.",
  "Τι υπάρχει για τον δοκιμαστικό ιστότοπο": "What the test site has",
  "Αποσύνδεση του τομέα από τον Worker": "Detach the domain from the Worker",
  "Διαγραφή του κλειδιού deploy του ιστότοπου": "Delete the site's deploy key",
  "Διαγραφή του Worker και της σύνδεσης build": "Delete the Worker and its build connection",
  "Διαγραφή του αποθετηρίου GitHub": "Delete the GitHub repository",
  "Πατήστε «Άνοιγμα σελίδας», κατεβείτε στην «Danger Zone» και πατήστε «Delete this repository». Το GitHub ζητά να γράψετε το όνομα του αποθετηρίου και τον κωδικό σας· τα πληκτρολογείτε εσείς. Μετά πατήστε «Έλεγχος».":
    "Press “Open page”, scroll down to the “Danger Zone” and press “Delete this repository”. GitHub asks you to type the repository's name and your password; you type them yourself. Then press “Review”.",
  "Αποθετήριο": "Repository",
  "Μεταφορά του φακέλου του ιστότοπου στον κάδο": "Move the site's folder to the trash",
  // R/publish/remove-test-site.ts
  "Ο ιστότοπος δεν είναι δοκιμαστικός (η τελευταία του δημοσίευση δεν ήταν «Δοκιμαστική δημοσίευση»), οπότε δεν αφαιρείται από εδώ. Δεν διαγράφηκε τίποτα.":
    "The site is not a test site (its last publish was not a “Test publish”), so it is not removed from here. Nothing was deleted.",
  // R/publish/workflow-test-site-remove-impl.ts
  "Worker: {worker} · αποθετήριο: {repo} · κλειδί deploy: {key}": "Worker: {worker} · repository: {repo} · deploy key: {key}",
  "Δεν υπάρχει τομέας συνδεδεμένος με τον Worker.": "No domain is connected to the Worker.",
  "Θα αποσυνδεθεί: {names}.": "Will be detached: {names}.",
  "Δεν υπήρχε τομέας συνδεδεμένος με τον Worker.": "No domain was connected to the Worker.",
  "Αποσυνδέθηκε: {names}.": "Detached: {names}.",
  "Κανένα κλειδί του ιστότοπου δεν διαγράφεται από εδώ· ένα κλειδί του γιατρού μένει στον λογαριασμό του.":
    "No key of the site is deleted from here; a key of the Doctor stays in their account.",
  "Θα διαγραφεί το κλειδί «{name}».": "The key “{name}” will be deleted.",
  "Διαγράφηκε το κλειδί «{name}».": "The key “{name}” was deleted.",
  "Δεν υπήρχε κλειδί του ιστότοπου για διαγραφή.": "There was no key of the site to delete.",
  "Ο Worker δεν υπάρχει πια.": "The Worker no longer exists.",
  "Ο ιστότοπος «{name}» στο Cloudflare διαγράφεται, μαζί με τη σύνδεση build.": "The site “{name}” on Cloudflare is deleted, with its build connection.",
  "Ο ιστότοπος «{name}» διαγράφηκε από το Cloudflare, μαζί με τη σύνδεση build.": "The site “{name}” was deleted from Cloudflare, with its build connection.",
  "Το αποθετήριο δεν υπάρχει πια στο GitHub.": "The repository no longer exists on GitHub.",
  "Το αποθετήριο «{repo}» διαγράφεται στο GitHub.": "The repository “{repo}” is deleted on GitHub.",
  "Το αποθετήριο υπάρχει ακόμη στο GitHub. Διαγράψτε το και ξαναπατήστε «Έλεγχος».": "The repository still exists on GitHub. Delete it and press “Review” again.",
  "Το αποθετήριο δεν υπάρχει πια.": "The repository no longer exists.",
  "Ο φάκελος «{slug}» πηγαίνει στον κάδο του επεξεργαστή· δεν σβήνεται.": "The folder “{slug}” goes to the editor's trash; it is not erased.",
  "Ο φάκελος πήγε στον κάδο ως «{entry}».": "The folder went to the trash as “{entry}”.",
  // R/lib/workflow-leftovers.ts
  "Υπολείμματα δοκιμαστικού λογαριασμού": "Test account leftovers",
  "Παλιά κλειδιά deploy, Workers και κλειδιά build ενός λογαριασμού Cloudflare που κανένας ιστότοπος του επεξεργαστή δεν χρησιμοποιεί· όσα διαλέξετε αφαιρούνται, όσα χρησιμοποιεί ιστότοπος δεν εμφανίζονται ποτέ.":
    "Old deploy keys, Workers and build keys of a Cloudflare account that no site of the editor uses; the ones you choose are removed, the ones a site uses are never shown.",
  "Ο λογαριασμός Cloudflare": "The Cloudflare account",
  "Πατήστε «Άνοιγμα σελίδας», ανοίξτε τον λογαριασμό και αντιγράψτε από τη διεύθυνση της σελίδας το αναγνωριστικό του (32 ψηφία και γράμματα a-f). Επικολλήστε το εδώ.":
    "Press “Open page”, open the account and copy its ID (32 digits and letters a-f) from the page's address. Paste it here.",
  "Αναγνωριστικό λογαριασμού": "Account ID",
  "Λίστα των υπολειμμάτων": "List of the leftovers",
  "Ποια υπολείμματα θα αφαιρεθούν": "Which leftovers will be removed",
  "Διαβάστε τη λίστα στη γραμμή του προηγούμενου βήματος και γράψτε τους αριθμούς όσων δεν χρειάζεστε, χωρισμένους με κόμμα (π.χ. 1, 3). Γράψτε 0 αν δεν θέλετε να αφαιρεθεί τίποτα.":
    "Read the list in the previous step's line and type the numbers of those you do not need, separated by commas (e.g. 1, 3). Type 0 if you do not want anything removed.",
  "Αριθμοί υπολειμμάτων": "Leftover numbers",
  "Έλεγχος ότι αφαιρέθηκαν": "Check that they were removed",
  // R/publish/leftovers.ts
  "Το κλειδί του επεξεργαστή δεν φτάνει στον λογαριασμό Cloudflare με αυτό το αναγνωριστικό. Ελέγξτε το αναγνωριστικό.":
    "The editor's key does not reach the Cloudflare account with this ID. Check the ID.",
  "Το κλειδί «{name}» άλλαξε ή το χρησιμοποιεί πια ιστότοπος· ξεκινήστε τη ροή ξανά.": "The key “{name}” changed or a site now uses it; start the workflow again.",
  // R/publish/workflow-leftovers-impl.ts
  "Γράψτε πρώτα το αναγνωριστικό του λογαριασμού.": "Type the account ID first.",
  "κλειδί API": "API key",
  "κλειδί build": "build key",
  "Ο λογαριασμός του ιστότοπου «{slug}»: {account}.": "The account of the site “{slug}”: {account}.",
  "Ο λογαριασμός βρέθηκε.": "The account was found.",
  "Δεν υπάρχουν υπολείμματα.": "There are no leftovers.",
  "Δεν διαγράφηκε κανένα κλειδί από τον επεξεργαστή.": "The editor deleted no key.",
  "Τίποτα από όσα διαλέξατε δεν υπάρχει πια.": "None of what you chose exists any more.",
  "Θα διαβαστεί αφού γράψετε τον λογαριασμό.": "It will be read once you type the account.",
  "Δεν διαλέξατε τίποτα.": "You chose nothing.",
  "Επιβεβαίωση διαγραφής": "Confirm the deletion",
  "Θα αφαιρεθούν: {items}": "Will be removed: {items}",
  "Γράψτε τη λέξη «{word}».": "Type the word “{word}”.",
  "Η διαγραφή επιβεβαιώθηκε.": "The deletion is confirmed.",
  "Η γραμμή αυτού του βήματος δείχνει όσα διαλέξατε· ο επεξεργαστής τα διαγράφει μόλις επιβεβαιώσετε. Για να προχωρήσει, πληκτρολογήστε τη λέξη ΔΙΑΓΡΑΦΗ.":
    "This step's line shows what you chose; the editor deletes it as soon as you confirm. To go on, type the word ΔΙΑΓΡΑΦΗ.",
  "Διαγραφή όσων διαλέξατε": "Delete what you chose",
  "Δεν διαγράφηκε τίποτα.": "Nothing was deleted.",
  "Ο επεξεργαστής δεν διαβάζει τα KV και τις εφαρμογές Zero Trust Access του λογαριασμού· αν τα χρησιμοποίησε η παλιά δοκιμή, δείτε τα στο Cloudflare.":
    "The editor does not read the account's KV namespaces and Zero Trust Access applications; if the old test used them, look at them in Cloudflare.",
  "Το «{name}» άλλαξε ή το χρησιμοποιεί πια ιστότοπος· ξεκινήστε τη ροή ξανά.": "“{name}” changed or a site now uses it; start the workflow again.",
};
