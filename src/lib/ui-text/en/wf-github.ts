/**
 * English for the GitHub workflows of «Λογαριασμοί και κλειδιά…» (RS-AUTO): organization, members, sign-in, the
 * Cloudflare app; one block per workflow file.
 */
export const EN: Readonly<Record<string, string>> = {
  // R/publish/github-org.ts
  "Το GitHub δεν επέτρεψε την ανάγνωση ή την αλλαγή των ρυθμίσεων του οργανισμού «{org}». Ή το όνομα δεν είναι σωστό ή η σύνδεση αυτού του υπολογιστή στο GitHub δεν έχει την άδεια διαχειριστή οργανισμού· ζητήστε από τον τεχνικό σας να την προσθέσει.":
    "GitHub did not allow reading or changing the settings of the organization “{org}”. Either the name is wrong or this computer's GitHub sign-in lacks the organization admin permission; ask your technician to add it.",
  "Το όνομα «{name}» δεν είναι σωστό για οργανισμό ή αποθετήριο GitHub.": "The name “{name}” is not valid for a GitHub organization or repository.",
  "Το αποθετήριο «{repo}» είναι δημόσιο. Δεν άλλαξε τίποτα· κάντε το ιδιωτικό στο GitHub (Settings → Danger Zone) και δοκιμάστε ξανά.":
    "The repository “{repo}” is public. It was not changed; make it private on GitHub (Settings → Danger Zone) and try again.",
  "Το GitHub δεν δημιούργησε ιδιωτικό αποθετήριο «{repo}». Ελέγξτε το στο GitHub πριν συνεχίσετε.":
    "GitHub did not create the private repository “{repo}”. Check it on GitHub before going on.",
  // «Ανανέωση σύνδεσης GitHub» (RS-AUTO-04-a)
  "Ανανέωση σύνδεσης GitHub": "Renew GitHub sign-in",
  "Η παλιά σύνδεση του gh ανακαλείται στο GitHub και γίνεται νέα από το παράθυρο σύνδεσης· ο λογαριασμός των ρυθμίσεων γίνεται ο κύριος.":
    "The old gh sign-in is revoked on GitHub and a new one is made from the sign-in window; the settings' account becomes the default.",
  "Ανάκληση της παλιάς σύνδεσης": "Revoke the old sign-in",
  "Πατήστε «Άνοιγμα σελίδας», βρείτε το «GitHub CLI» στις εγκεκριμένες εφαρμογές, πατήστε «Revoke» και επιβεβαιώστε. Μετά πατήστε «Έλεγχος».":
    "Press “Open page”, find “GitHub CLI” among the authorized apps, press “Revoke” and confirm. Then press “Review”.",
  "Παλιά κλειδιά πρόσβασης": "Old access tokens",
  "Πατήστε «Άνοιγμα σελίδας» και διαγράψτε όσα κλειδιά πρόσβασης (Personal access tokens) δεν χρησιμοποιείτε πια. Αν δεν υπάρχει κανένα, πατήστε απλώς «Έλεγχος».":
    "Press “Open page” and delete the personal access tokens you no longer use. If there are none, just press “Review”.",
  "Άνοιγμα του παραθύρου σύνδεσης": "Open the sign-in window",
  "Νέα σύνδεση με το GitHub": "New GitHub sign-in",
  "Στο παράθυρο που άνοιξε πατήστε Enter, γράψτε στο GitHub τον κωδικό που δείχνει το παράθυρο, συνδεθείτε με τον λογαριασμό των ρυθμίσεων και πατήστε «Authorize». Μετά πατήστε «Έλεγχος».":
    "In the window that opened press Enter, type on GitHub the code the window shows, sign in with the settings' account and press “Authorize”. Then press “Review”.",
  "Ο λογαριασμός των ρυθμίσεων γίνεται ο κύριος": "The settings' account becomes the default",
  "Η παλιά σύνδεση του «{login}» λειτουργεί ακόμη· πατήστε «Revoke» στο «GitHub CLI» και ξαναδοκιμάστε.":
    "The old sign-in of “{login}” still works; press “Revoke” on “GitHub CLI” and try again.",
  "Η παλιά σύνδεση ανακλήθηκε.": "The old sign-in is revoked.",
  "Το παράθυρο σύνδεσης άνοιξε.": "The sign-in window is open.",
  "Το gh δεν είναι ακόμη συνδεδεμένο ως «{login}»· ολοκληρώστε τη σύνδεση στο παράθυρο και ξαναδοκιμάστε.":
    "gh is not signed in as “{login}” yet; finish the sign-in in the window and try again.",
  "Συνδεδεμένο ως «{login}».": "Signed in as “{login}”.",
  "Το gh δεν έκανε τον «{login}» κύριο λογαριασμό· ξεκινήστε τη ροή ξανά.": "gh did not make “{login}” the default account; start the workflow again.",
  "Κύριος λογαριασμός: «{login}».": "Default account: “{login}”.",
  // R/lib/workflow-github-org.ts
  "Φέρνει τις ρυθμίσεις μελών του οργανισμού GitHub στις σωστές, φτιάχνει το ιδιωτικό αποθετήριο για τα αντίγραφα και δείχνει όσα αλλάζουν μόνο με κλικ.":
    "Brings the member settings of the GitHub organization to the right ones, makes the private repository for the backups and shows what only a click can change.",
  "Οι ρυθμίσεις του οργανισμού τώρα": "The organization's settings now",
  "Αλλαγή των ρυθμίσεων που διαφέρουν": "Change the settings that differ",
  "Dependabot και ασφάλεια κώδικα": "Dependabot and code security",
  "Ιδιωτικό αποθετήριο για τα αντίγραφα": "Private repository for the backups",
  "Ρυθμίσεις που αλλάζουν μόνο με κλικ": "Settings that only a click changes",
  "Πατήστε «Άνοιγμα σελίδας» και στα «Member privileges» του οργανισμού αλλάξτε όσες ρυθμίσεις γράφει η γραμμή του βήματος. Μετά επιβεβαιώστε το βήμα εδώ· το GitHub ξαναδιαβάζεται και, αν κάτι διαφέρει ακόμη, το βήμα μένει ανοιχτό.":
    "Press “Open page” and in the organization's “Member privileges” change the settings the step's line lists. Then confirm the step here; GitHub is read again and, if anything still differs, the step stays open.",
  // R/publish/workflow-github-org-impl.ts
  "Το Dependabot και η ασφάλεια κώδικα του οργανισμού δεν ρυθμίζονται ακόμη από τον επεξεργαστή. Δείτε τα στο GitHub, στις ρυθμίσεις του οργανισμού, στο «Code security».":
    "Dependabot and the organization's code security are not set from the editor yet. See them on GitHub, in the organization's settings, under “Code security”.",
  "Βασικά δικαιώματα μελών": "Members' base permissions",
  "Δημιουργία αποθετηρίων από μέλη": "Repository creation by members",
  "Δημιουργία δημόσιων αποθετηρίων από μέλη": "Public repository creation by members",
  "Fork ιδιωτικών αποθετηρίων": "Forking of private repositories",
  "Διαγραφή ή μεταφορά αποθετηρίων από μέλη": "Deleting or transferring repositories by members",
  "Αλλαγή ορατότητας αποθετηρίων από μέλη": "Changing repository visibility by members",
  "Πρόσκληση εξωτερικών συνεργατών από διαχειριστές αποθετηρίων": "Inviting outside collaborators by repository administrators",
  "ναι": "yes",
  "όχι": "no",
  "{name} (τώρα: {current}, πρέπει: {wanted})": "{name} (now: {current}, should be: {wanted})",
  "Όλες οι ρυθμίσεις μελών του οργανισμού είναι σωστές.": "All the organization's member settings are right.",
  "Διαφέρουν {count} ρυθμίσεις: {list}.": "{count} settings differ: {list}.",
  "Δεν χρειάστηκε καμία αλλαγή.": "No change was needed.",
  "Άλλαξαν: {list}.": "Changed: {list}.",
  "Το GitHub δεν δέχτηκε: {list}.": "GitHub did not accept: {list}.",
  "Το ιδιωτικό αποθετήριο «{name}» δημιουργήθηκε.": "The private repository “{name}” was created.",
  "Το ιδιωτικό αποθετήριο «{name}» υπήρχε ήδη.": "The private repository “{name}” already existed.",
  "Οι ρυθμίσεις που αλλάζουν με κλικ είναι σωστές.": "The settings that change by click are right.",
  "Ακόμη διαφέρουν: {list}.": "Still different: {list}.",
  "Τίποτα δεν διαφέρει· δεν θα γραφτεί αλλαγή.": "Nothing differs; no change will be written.",
  "Θα αλλάξουν: {list}.": "Will change: {list}.",
  // R/lib/workflow-github-members.ts
  "Πρόσθεση συνεργάτη": "Add a colleague",
  "Προσκαλεί έναν συνεργάτη σας στον οργανισμό GitHub της επιχείρησης ως μέλος, με το όνομα χρήστη του στο GitHub.":
    "Invites a colleague of yours to the business's GitHub organization as a member, by his GitHub user name.",
  "Όνομα χρήστη του συνεργάτη στο GitHub": "The colleague's GitHub user name",
  "Γράψτε το όνομα χρήστη του συνεργάτη στο GitHub (το βλέπει στη διεύθυνση του προφίλ του, github.com/όνομα· όχι το email του). Ο επεξεργαστής ελέγχει ότι υπάρχει τέτοιος χρήστης.":
    "Type the colleague's GitHub user name (it is in the address of his profile, github.com/name; not his email). The editor checks that such a user exists.",
  "Όνομα χρήστη στο GitHub": "GitHub user name",
  "Πρόσκληση στον οργανισμό GitHub": "Invitation to the GitHub organization",
  "Αφαίρεση συνεργάτη": "Remove a colleague",
  "Βγάζει έναν συνεργάτη σας από τον οργανισμό GitHub της επιχείρησης (ή ακυρώνει την πρόσκλησή του). Ο ιδιοκτήτης του οργανισμού δεν αφαιρείται ποτέ.":
    "Takes a colleague of yours out of the business's GitHub organization (or cancels his invitation). The organization's owner is never removed.",
  "Γράψτε το όνομα χρήστη του συνεργάτη που φεύγει. Ο επεξεργαστής ελέγχει ότι είναι μέλος ή έχει πρόσκληση που περιμένει, και ότι δεν είναι ο ιδιοκτήτης του οργανισμού.":
    "Type the user name of the colleague who is leaving. The editor checks that he is a member or has an invitation waiting, and that he is not the organization's owner.",
  "Γράψτε ξανά το όνομα για επιβεβαίωση": "Type the name again to confirm",
  "Γράψτε ξανά το ίδιο όνομα χρήστη. Αν διαφέρει από το προηγούμενο, η αφαίρεση δεν γίνεται.":
    "Type the same user name again. If it differs from the one before, nothing is removed.",
  "Το όνομα χρήστη ξανά": "The user name again",
  "Αφαίρεση από τον οργανισμό GitHub": "Removal from the GitHub organization",
  // R/publish/github-members.ts
  "«{name}» δεν είναι σωστό όνομα χρήστη του GitHub.": "“{name}” is not a valid GitHub user name.",
  "Ο «{name}» είναι ο λογαριασμός του ίδιου του επεξεργαστή και ιδιοκτήτης του οργανισμού· δεν αφαιρείται ποτέ.":
    "“{name}” is the editor's own account and an owner of the organization; it is never removed.",
  "Ο «{name}» είναι ιδιοκτήτης του οργανισμού· δεν αφαιρείται από τον επεξεργαστή. Αν χρειάζεται, αλλάξτε τον ρόλο του στο GitHub.":
    "“{name}” is an owner of the organization; the editor does not remove him. If needed, change his role on GitHub.",
  // R/publish/workflow-github-members-impl.ts
  "Δεν υπάρχει χρήστης «{name}» στο GitHub. Ελέγξτε το όνομα (όχι το email) και δοκιμάστε ξανά.":
    "There is no user “{name}” on GitHub. Check the name (not the email) and try again.",
  "Γράψτε πρώτα το όνομα χρήστη του συνεργάτη.": "Type the colleague's user name first.",
  "Ο «{name}» δεν είναι μέλος του οργανισμού και δεν έχει πρόσκληση που περιμένει.": "“{name}” is not a member of the organization and has no invitation waiting.",
  "Το όνομα δεν είναι το ίδιο με το προηγούμενο· δεν έγινε τίποτα. Γράψτε ξανά ακριβώς το όνομα του συνεργάτη που φεύγει.":
    "The name is not the same as the one before; nothing was done. Type exactly the name of the colleague who is leaving.",
  "Ο χρήστης «{name}» υπάρχει στο GitHub.": "The user “{name}” exists on GitHub.",
  "Θα σταλεί πρόσκληση στον χρήστη που θα γράψετε.": "An invitation will be sent to the user you type.",
  "Ο «{name}» είναι ήδη μέλος του οργανισμού.": "“{name}” is already a member of the organization.",
  "Ο «{name}» έχει ήδη πρόσκληση που περιμένει.": "“{name}” already has an invitation waiting.",
  "Θα σταλεί πρόσκληση μέλους στον «{name}».": "A member invitation will be sent to “{name}”.",
  "Στάλθηκε πρόσκληση στον «{name}»· την αποδέχεται από το email του ή από το GitHub.": "An invitation was sent to “{name}”; he accepts it from his email or on GitHub.",
  "Ο «{name}» είναι μέλος του οργανισμού.": "“{name}” is a member of the organization.",
  "Ο «{name}» έχει πρόσκληση που περιμένει.": "“{name}” has an invitation waiting.",
  "Το όνομα επιβεβαιώθηκε.": "The name was confirmed.",
  "Θα αφαιρεθεί ο συνεργάτης που θα γράψετε, αφού γράψετε το όνομά του δεύτερη φορά.": "The colleague you type will be removed, after you type his name a second time.",
  "Θα ακυρωθεί η πρόσκληση του «{name}».": "The invitation of “{name}” will be cancelled.",
  "Θα αφαιρεθεί ο «{name}» από τον οργανισμό.": "“{name}” will be removed from the organization.",
  "Ο «{name}» αφαιρέθηκε από τον οργανισμό.": "“{name}” was removed from the organization.",
  "Η πρόσκληση του «{name}» ακυρώθηκε.": "The invitation of “{name}” was cancelled.",
};
