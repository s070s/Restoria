/**
 * English for the client-account workflows of «Λογαριασμοί και κλειδιά…» (RS-AUTO): new client, Doctor visit,
 * handover, offboarding; one block per workflow file.
 */
export const EN: Readonly<Record<string, string>> = {
  // R/lib/deep-links.ts
  "Ρυθμίσεις αποθετηρίου στο GitHub": "Repository settings on GitHub",
  // R/lib/workflow-offboard.ts
  "Αποχώρηση πελάτη": "Client leaving",
  "Ο πελάτης παίρνει τον ιστότοπό του: μεταφορά του αποθετηρίου με τα χέρια σας, νέο κλειδί build στον λογαριασμό του και αφαίρεση των δικών σας δικαιωμάτων.":
    "The client takes his site: you transfer the repository by hand, a new build key is made in his account and your own access is removed.",
  "Σημείωση της ώρας έναρξης": "Note the start time",
  "Ο ιστότοπος του πελάτη": "The client's site",
  "Γράψτε το όνομα του ιστότοπου του πελάτη που φεύγει (το σύντομο όνομα που φαίνεται στη λίστα των ιστότοπων). Ο επεξεργαστής ελέγχει ότι υπάρχει και βρίσκει το αποθετήριό του.":
    "Type the name of the site of the client who is leaving (the short name shown in the list of sites). The editor checks that it exists and finds its repository.",
  "Σύντομο όνομα ιστότοπου": "Site short name",
  "Το αποθετήριο του ιστότοπου": "The site's repository",
  "Μεταφορά του αποθετηρίου στον γιατρό": "Transfer the repository to the Doctor",
  "Η μεταφορά δεν γίνεται από τον επεξεργαστή και δεν αναιρείται. Πατήστε «Άνοιγμα σελίδας», στο τέλος της σελίδας, στο «Danger Zone», πατήστε «Transfer ownership» και γράψτε το όνομα του λογαριασμού GitHub του γιατρού· ο γιατρός πρέπει μετά να δεχτεί τη μεταφορά από το email του. Μετά πατήστε «Έλεγχος».":
    "The editor does not do the transfer and it cannot be undone. Press “Open page”, at the end of the page, in the “Danger Zone”, press “Transfer ownership” and type the name of the Doctor's GitHub account; the Doctor must then accept the transfer from his email. Then press “Review”.",
  "Νέο κλειδί build στον λογαριασμό του γιατρού": "A new build key in the Doctor's account",
  "Ανοίξτε τον ιστότοπο στον επεξεργαστή και τρέξτε τη ροή «Κλειδί build του γιατρού», με τον γιατρό μπροστά στην οθόνη. Όταν τελειώσει, πατήστε «Έλεγχος»: ο επεξεργαστής ελέγχει ότι το αποθηκευμένο κλειδί του ιστότοπου είναι νεότερο από την έναρξη αυτής της ροής.":
    "Open the site in the editor and run the workflow “The Doctor's build key”, with the Doctor at the screen. When it is done, press “Review”: the editor checks that the site's stored key is newer than the start of this run.",
  "Αφαίρεσή σας από τον λογαριασμό Cloudflare του γιατρού": "Remove yourself from the Doctor's Cloudflare account",
  "Με τον γιατρό μπροστά στην οθόνη, πατήστε «Άνοιγμα σελίδας», διαλέξτε τον λογαριασμό του γιατρού, βρείτε τη δική σας γραμμή στα μέλη, πατήστε «⋯» και «Remove member». Μετά πατήστε «Έλεγχος».":
    "With the Doctor at the screen, press “Open page”, choose the Doctor's account, find your own row among the members, press “⋯” and “Remove member”. Then press “Review”.",
  "Αφαίρεσή σας από τους συνεργάτες του αποθετηρίου": "Remove yourself from the repository's collaborators",
  "Στη σελίδα του αποθετηρίου (το «Άνοιγμα σελίδας» του βήματος της μεταφοράς), στις ρυθμίσεις, ανοίξτε «Collaborators», βρείτε τον λογαριασμό της επιχείρησης και τους συνεργάτες σας και αφαιρέστε τους. Ο γιατρός, ως νέος ιδιοκτήτης, μπορεί να το κάνει και ο ίδιος. Μετά πατήστε «Έλεγχος».":
    "On the repository's page (the “Open page” of the transfer step), in the settings, open “Collaborators”, find the business's account and your colleagues and remove them. The Doctor, as the new owner, can do it himself. Then press “Review”.",
  // R/publish/workflow-offboard-impl.ts
  "Δεν βρέθηκε ιστότοπος με όνομα «{slug}» στον επεξεργαστή.": "No site named “{slug}” was found in the editor.",
  "Ο ιστότοπος «{slug}» δεν έχει αποθετήριο στο GitHub, οπότε δεν υπάρχει τι να μεταφερθεί.": "The site “{slug}” has no repository on GitHub, so there is nothing to transfer.",
  "Γράψτε πρώτα το όνομα του ιστότοπου.": "Type the name of the site first.",
  "Λείπει η ώρα έναρξης της ροής· ξεκινήστε τη ροή ξανά.": "The run's start time is missing; start the run again.",
  "Ο ιστότοπος «{slug}» δεν έχει ακόμη νέο κλειδί build: το αποθηκευμένο είναι παλιότερο από την έναρξη αυτής της ροής ή λείπει. Τρέξτε τη ροή «Κλειδί build του γιατρού» και ξαναδοκιμάστε.":
    "The site “{slug}” has no new build key yet: the stored one is older than the start of this run, or missing. Run the workflow “The Doctor's build key” and try again.",
  "Ο ιστότοπος «{slug}» έχει το αποθετήριο {owner}/{repo}.": "The site “{slug}” has the repository {owner}/{repo}.",
  "Ο ιστότοπος «{slug}» έχει νέο κλειδί build.": "The site “{slug}” has a new build key.",
  "Ο επεξεργαστής σημειώνει την ώρα έναρξης· δεν αλλάζει τίποτα αλλού.": "The editor notes the start time; nothing else changes.",
  "Η ώρα έναρξης σημειώθηκε.": "The start time was noted.",
  "Ο επεξεργαστής διαβάζει το αποθετήριο του ιστότοπου· δεν αλλάζει τίποτα.": "The editor reads the site's repository; nothing changes.",
};
