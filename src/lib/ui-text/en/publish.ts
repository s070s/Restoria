/**
 * English for the dashboard's libraries: `src/app/(control-plane)/restoria/{lib,publish,provisioning,intake,api}/**`
 * (copy files such as `publish-copy.ts`, `dashboard-copy.ts`, and the messages the server sends to the screen).
 * Greek text → English text; see `ui-text/index.ts` and `plans/39-later-tasks/UI-TEXT-SWEEP.md`.
 */
export const EN: Record<string, string> = {
  // lib/editor-settings.ts (RS-EDITOR-EN)
  "Η γλώσσα επεξεργαστή δεν στάλθηκε σωστά· διαλέξτε ξανά Ελληνικά ή English.": "The editor language was not sent correctly. Choose Greek or English again.",

  // site-publish.ts (plan 39 task 5, data safety)
  "Οι αλλαγές στάλθηκαν στο GitHub και ο ιστότοπος θα ενημερωθεί κανονικά, αλλά η καταγραφή τους σε αυτόν τον υπολογιστή απέτυχε. Επιλέξτε ξανά «Δημοσίευση» για να ολοκληρωθεί η καταγραφή.":
    "The changes were sent to GitHub and the site will update as usual, but recording them on this computer failed. Choose “Publish” again to finish the record.",
  // [name]/route.ts
  "Το αρχείο δεν υπάρχει ακόμη· πατήστε «Δείγμα ιστότοπου».": "The file is not there yet. Press “Site sample”.",

  // tasks/route.ts
  "Η εργασία δεν στάλθηκε σωστά· φορτώστε ξανά τη σελίδα.": "The task was not sent correctly. Reload the page.",

  // lib/sites.ts, dashboard-copy.ts
  "Το όνομα φακέλου δεν μπορεί να ξεκινά με demo- ή template-.":
    "The folder name cannot start with demo- or template-.",

  // lib/client-preset.ts
  "(αρχείο)": "(file)",

  // publish/checks.ts
  "Το περιεχόμενο του ιστότοπου δεν περνά τον έλεγχο εγκυρότητας στο πεδίο «{path}». Διορθώστε το πεδίο στον επεξεργαστή και δοκιμάστε ξανά.":
    "The site's content fails the validity check in the field “{path}”. Fix the field in the editor and try again.",
  "Το περιεχόμενο έχει πεδία που αυτή η έκδοση της μηχανής δεν γνωρίζει και θα χάνονταν στη δημοσίευση. Αναβαθμίστε τη μηχανή ή αφαιρέστε τα πεδία πριν δημοσιεύσετε.":
    "The content has fields this version of the engine does not know, and they would be lost on publishing. Upgrade the engine or remove the fields before publishing.",
  "1 ζευγάρι χρωμάτων στο «Στυλ» δεν διαβάζεται εύκολα. Διορθώστε το· η δημοσίευση συνεχίζει.":
    "1 color pair in “Style” is not easy to read. Fix it; publishing goes ahead.",
  "{count} ζευγάρια χρωμάτων στο «Στυλ» δεν διαβάζονται εύκολα. Διορθώστε τα· η δημοσίευση συνεχίζει.":
    "{count} color pairs in “Style” are not easy to read. Fix them; publishing goes ahead.",
  "Στυλ → Χρώματα": "Style → Colors",
  "Η κατασκευή του ιστότοπου δεν μπορεί να φορτώσει μια γραμματοσειρά. Διορθώστε τη στο «Στυλ» → «Γραμματοσειρές».":
    "The site build cannot load a font. Fix it in “Style” → “Fonts”.",
  "Η «{family}» χρειάζεται νεότερη μηχανή. Επιλέξτε πρώτα «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου.":
    "“{family}” needs a newer engine. First choose “Upgrade engine…” from the site's menu.",
  "Μια εικόνα σε ενότητα «Σύνθεση» ή σε υπηρεσία έχει «Ελεύθερη» ή «Χωρίς φόντο» φωτογραφία, αλλά η μηχανή του ιστότοπου είναι παλαιότερη και η κατασκευή θα αποτύχει. Επιλέξτε πρώτα «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου.":
    "An image in a “Composition” section or in a service is set to “Free” or “No background”, but the site's engine is older and the build will fail. First choose “Upgrade engine…” from the site's menu.",
  "Κάποιες φωτογραφίες έχουν «Ελεύθερη (χωρίς πλαίσιο)» ή «Χωρίς φόντο», αλλά η μηχανή του ιστότοπου είναι παλαιότερη και τις δείχνει με πλαίσιο. Επιλέξτε «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου· η δημοσίευση συνεχίζει.":
    "Some photos are set to “Free (no frame)” or “No background”, but the site's engine is older and shows them framed. Choose “Upgrade engine…” from the site's menu; publishing goes ahead.",
  "Το πορτρέτο του ιατρού έχει «Κίνηση πορτρέτου», αλλά η μηχανή του ιστότοπου είναι παλαιότερη και δεν την εμφανίζει. Επιλέξτε «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου· η δημοσίευση συνεχίζει.":
    "The doctor's portrait has “Portrait motion”, but the site's engine is older and does not show it. Choose “Upgrade engine…” from the site's menu; publishing goes ahead.",
  "Το «Με πορτρέτο» του ιατρού έχει «Φωτογραφία φόντου», αλλά η μηχανή του ιστότοπου είναι παλαιότερη και δεν την εμφανίζει. Επιλέξτε «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου· η δημοσίευση συνεχίζει.":
    "The doctor's “With portrait” layout has a “Background photo”, but the site's engine is older and does not show it. Choose “Upgrade engine…” from the site's menu; publishing goes ahead.",
  "Το «Με πορτρέτο» του ιατρού έχει ως «Φωτογραφία φόντου» τη φωτογραφία του παραδείγματος. Αλλάξτε την ή αφαιρέστε την στο «Φωτογραφία φόντου» της κεντρικής εικόνας· η δημοσίευση συνεχίζει.":
    "The doctor's “With portrait” layout uses the example's stock photo as its “Background photo”. Change or remove it in the “Background photo” of the hero; publishing goes ahead.",
  "Το «Στυλ» μεγεθύνει τις εικόνες όταν περνά το ποντίκι, αλλά κάποιες φωτογραφίες έχουν «Ελεύθερη (χωρίς πλαίσιο)»: χωρίς πλαίσιο, η μεγέθυνση ξεχειλίζει πάνω από τα διπλανά στοιχεία. Αφαιρέστε τη μεγέθυνση ή επιλέξτε «Με πλαίσιο»· η δημοσίευση συνεχίζει.":
    "“Style” zooms images on hover, but some photos are set to “Free (no frame)”: with no frame, the zoom spills over the neighboring elements. Remove the zoom or choose “Framed”; publishing goes ahead.",
  "Ο ιστότοπος έχει «Κίνηση» (σε ενότητες, στοιχεία ή στο «Στυλ»), αλλά η μηχανή του είναι παλαιότερη και η κατασκευή θα αποτύχει. Επιλέξτε πρώτα «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου.":
    "The site has “Motion” (on sections, elements or in “Style”), but its engine is older and the build will fail. First choose “Upgrade engine…” from the site's menu.",
  "Αυτή η «Αναλαμπή» αναβοσβήνει πιο γρήγορα από δύο φορές το δευτερόλεπτο· ο ιστότοπος την κρατά στο ελάχιστο των 500 ms. Αυξήστε τη διάρκεια· η δημοσίευση συνεχίζει.":
    "This “Flash” blinks faster than twice a second; the site keeps it at the 500 ms minimum. Raise the duration; the publish goes ahead.",
  "Αυτή η αυτόματη κίνηση διαρκεί πάνω από 5 δευτερόλεπτα· ο ιστότοπος τη σταματά στα 5. Μειώστε τις επαναλήψεις ή τη διάρκεια· η δημοσίευση συνεχίζει.":
    "This automatic motion lasts more than 5 seconds; the site stops it at 5. Lower the repeats or the duration; the publish goes ahead.",
  "Σε ιστότοπο ιατρού, αυτή η κίνηση είναι έντονη (παιχνιδιάρικη ή με αναλαμπές). Προτιμήστε ήρεμα εφέ· η δημοσίευση συνεχίζει.":
    "On a doctor's site this motion is strong (playful or flashing). Prefer calm effects; the publish goes ahead.",
  "Αυτές οι σελίδες έχουν πολλές κινήσεις μαζί και ο ιστότοπος φορτώνει και δείχνει πιο βαριά. Αφαιρέστε μερικές· η δημοσίευση συνεχίζει.":
    "These pages have many motions at once, which makes the site load and feel heavier. Remove some; the publish goes ahead.",
  "Η πρώτη ενότητα αυτής της σελίδας έχει είσοδο «Μόλις φορτώσει η σελίδα» και το κύριο περιεχόμενο εμφανίζεται αργότερα. Επιλέξτε «Όταν φτάνει ο επισκέπτης» ή αφαιρέστε την είσοδο· η δημοσίευση συνεχίζει.":
    "The first section of this page has an “As soon as the page loads” entrance, so its main content appears later. Choose “When the visitor arrives” or remove the entrance; the publish goes ahead.",
  "{count} αυτόματες κινήσεις (έως {max})": "{count} automatic motions (up to {max})",
  "{count} εφέ «Παράλλαξη» (έως {max})": "{count} “Parallax” effects (up to {max})",
  "{count} στοιχεία με είσοδο (έως {max})": "{count} elements with an entrance (up to {max})",
  "Στυλ → Κίνηση": "Style → Motion",
  "Παράλλαξη σε κάθε εικόνα του ιστότοπου": "Parallax on every image of the site",
  "Οι γραμματοσειρές έχουν παρατηρήσεις (η δημοσίευση συνεχίζει):": "The fonts have notes (publishing continues):",
  "Ανεβάστε τα αρχεία ή αφαιρέστε τις αναφορές τους πριν δημοσιεύσετε.":
    "Upload the files or remove their references before publishing.",
  "Βρέθηκε 1 προσωρινό κείμενο του προτύπου («Γράψτε εδώ…»). Γράψτε το δικό σας κείμενο ή διαγράψτε το πριν δημοσιεύσετε.":
    "Found 1 placeholder text from the template (“Γράψτε εδώ…”). Write your own text or delete it before publishing.",
  "Βρέθηκαν {count} προσωρινά κείμενα του προτύπου («Γράψτε εδώ…»). Γράψτε το δικό σας κείμενο ή διαγράψτε το πριν δημοσιεύσετε.":
    "Found {count} placeholder texts from the template (“Γράψτε εδώ…”). Write your own text or delete them before publishing.",
  "Το περιεχόμενο έχει ακόμη την προσωρινή τιμή {placeholder}. Αντικαταστήστε την με την πραγματική τιμή πριν δημοσιεύσετε.":
    "The content still has the placeholder value {placeholder}. Replace it with the real value before publishing.",
  "Η ρύθμιση του ιστότοπου για το Cloudflare (wrangler.jsonc) έχει ακόμη την προσωρινή τιμή {placeholder}. Ολοκληρώστε πρώτα τα βήματα της «Πρώτης δημοσίευσης…», ώστε να συμπληρωθεί.":
    "The site's Cloudflare settings (wrangler.jsonc) still have the placeholder value {placeholder}. Finish the steps of “First publish…” first so it gets filled in.",
  "Ο ιστότοπος έχει ακόμη στοιχεία του ιατρού του παραδείγματος (όνομα, τηλέφωνο, email, διεύθυνση, σύνδεσμοι, βαθμολογία, κριτικές ή υπηρεσίες). Αντικαταστήστε τα με τα στοιχεία του πελάτη ή αφαιρέστε τα πριν δημοσιεύσετε.":
    "The site still has details of the example doctor (name, phone, email, address, links, rating, reviews or services). Replace them with the client's details or remove them before publishing.",
  "Ο ιστότοπος κρατά ακόμη κείμενα ή στοιχεία του παραδείγματος που δεν έδωσε ο πελάτης (π.χ. ειδικότητα, υπηρεσίες, βιογραφικό, φωτογραφίες). Αντικαταστήστε τα ή αφαιρέστε τα πριν δημοσιεύσετε.":
    "The site still holds texts or details of the example that the client did not give (e.g. specialty, services, biography, photos). Replace them or remove them before publishing.",
  // missing-copy.ts (RS-UX-FIX-04)
  "Τι λείπει πριν τη δημοσίευση": "What is missing before publishing",
  "Τι λείπει πριν τη δημοσίευση…": "What is missing before publishing…",
  "Τι λείπει πριν τη δημοσίευση: {count}": "What is missing before publishing: {count}",
  "Μια κριτική φεύγει από τον ιστότοπο με «Αφαίρεση» στην κάρτα «Βαθμολογία» των «Ρυθμίσεων ιστότοπου».":
    "A review leaves the site with “Remove” in the “Rating” card of “Site settings”.",
  "Η «Αρχική» δεν έχει καμία ορατή ενότητα, οπότε ο ιστότοπος δεν μπορεί να κατασκευαστεί. Προσθέστε μια ενότητα (π.χ. «Κεντρική εικόνα») ή εμφανίστε μια κρυφή και ενεργοποιήστε τη σελίδα.":
    "“Home” has no visible section, so the site cannot be built. Add a section (e.g. “Main image”) or show a hidden one and turn the page on.",
  "Κριτικές → «{author}», αρ. {number}": "Reviews → “{author}”, no. {number}",
  "Κριτικές → αρ. {number}": "Reviews → no. {number}",
  "Το κινητό τηλέφωνο (WhatsApp / Viber) είναι ο δοκιμαστικός αριθμός του προτύπου. Γράψτε τον πραγματικό αριθμό ή αφήστε το πεδίο κενό.":
    "The mobile phone (WhatsApp / Viber) is the template's test number. Write the real number or leave the field empty.",
  "Ο ιστότοπος δεν έχει εικόνα κοινοποίησης, οπότε ένας σύνδεσμος που μοιράζεται σε μηνύματα ή σε μέσα κοινωνικής δικτύωσης εμφανίζεται μόνο με κείμενο. Επιλέξτε την «Εικόνα κοινοποίησης» στις ρυθμίσεις της αρχικής σελίδας.":
    "The site has no share image, so a link shared in messages or on social media shows text only. Choose the “Share image” in the home page's settings.",
  "Ο ιστότοπος επιτρέπει την εμφάνιση στις μηχανές αναζήτησης, αλλά έχει ακόμη 1 δείγμα περιεχομένου του προτύπου (για παράδειγμα κριτικές ή προσφορές). Αντικαταστήστε ή διαγράψτε τα δείγματα, αλλιώς η κατασκευή του ιστότοπου θα αποτύχει.":
    "The site is allowed in search engines, but it still has 1 sample of template content (for example reviews or offers). Replace or delete the samples, or the site build will fail.",
  "Ο ιστότοπος επιτρέπει την εμφάνιση στις μηχανές αναζήτησης, αλλά έχει ακόμη {count} δείγματα περιεχομένου του προτύπου (για παράδειγμα κριτικές ή προσφορές). Αντικαταστήστε ή διαγράψτε τα δείγματα, αλλιώς η κατασκευή του ιστότοπου θα αποτύχει.":
    "The site is allowed in search engines, but it still has {count} samples of template content (for example reviews or offers). Replace or delete the samples, or the site build will fail.",
  "1 σελίδα δεν έχει δικό της τίτλο για τις μηχανές αναζήτησης στα Ελληνικά· ο ιστότοπος γράφει έναν από το όνομα, την ειδικότητα και την πόλη. Για καλύτερο αποτέλεσμα συμπληρώστε τον «Τίτλο στο Google (Ελληνικά)» στις ρυθμίσεις της σελίδας.":
    "1 page has no title of its own for search engines in Greek; the site writes one from the name, specialty and city. For a better result fill in “Title in Google (Greek)” in the page's settings.",
  "{count} σελίδες δεν έχουν δικό τους τίτλο για τις μηχανές αναζήτησης στα Ελληνικά· ο ιστότοπος γράφει έναν από το όνομα, την ειδικότητα και την πόλη. Για καλύτερο αποτέλεσμα συμπληρώστε τον «Τίτλο στο Google (Ελληνικά)» στις ρυθμίσεις κάθε σελίδας.":
    "{count} pages have no title of their own for search engines in Greek; the site writes one from the name, specialty and city. For a better result fill in “Title in Google (Greek)” in each page's settings.",
  "1 σελίδα δεν έχει δική της περιγραφή για τις μηχανές αναζήτησης στα Ελληνικά· ο ιστότοπος γράφει μία από το όνομα, την ειδικότητα και την πόλη. Για καλύτερο αποτέλεσμα συμπληρώστε την «Περιγραφή στο Google» (ΕΛ) στις ρυθμίσεις της σελίδας.":
    "1 page has no description of its own for search engines in Greek; the site writes one from the name, specialty and city. For a better result fill in “Description in Google” (EL) in the page's settings.",
  "{count} σελίδες δεν έχουν δική τους περιγραφή για τις μηχανές αναζήτησης στα Ελληνικά· ο ιστότοπος γράφει μία από το όνομα, την ειδικότητα και την πόλη. Για καλύτερο αποτέλεσμα συμπληρώστε την «Περιγραφή στο Google» (ΕΛ) στις ρυθμίσεις κάθε σελίδας.":
    "{count} pages have no description of their own for search engines in Greek; the site writes one from the name, specialty and city. For a better result fill in “Description in Google” (EL) in each page's settings.",
  "Ο ιστότοπος επιτρέπει την εμφάνιση στις μηχανές αναζήτησης, αλλά δεν έχει ακόμη δικό του τομέα. Οι μηχανές αναζήτησης θα καταγράψουν τη διεύθυνση workers.dev· συνδέστε πρώτα τομέα με «Σύνδεση τομέα…» ή ενεργοποιήστε το «Εκτός μηχανών αναζήτησης».":
    "The site is allowed in search engines, but it has no domain of its own yet. Search engines would record the workers.dev address. Connect a domain first with “Connect domain…” or turn on “Hidden from search engines”.",
  // checks.ts: a site with its own domain that is still hidden from search engines (plan 40 A21)
  "Ο ιστότοπος έχει δικό του τομέα αλλά είναι ακόμη κρυφός από τις μηχανές αναζήτησης (είναι ενεργό το «Εκτός μηχανών αναζήτησης»), όπως κάθε νέος ιστότοπος. Αν έχει ανοίξει επίσημα, απενεργοποιήστε το· αλλιώς δεν θα εμφανίζεται στο Google.":
    "The site has its own domain but is still hidden from search engines (“Hidden from search engines” is on), like every new site. If it has officially opened, turn it off; otherwise it will not appear on Google.",
  // checks.ts: a connected domain the pages would not name (SEO-06)
  "Ο ιστότοπος έχει συνδεδεμένο τομέα ({domain}), αλλά οι σελίδες του θα δηλώσουν ως διεύθυνσή τους το «{host}»: το Google θα το θεωρήσει κύρια διεύθυνση. Αλλάξτε το «Τομέας» στον τομέα {domain} και δημοσιεύστε ξανά, πριν ανοίξετε τον ιστότοπο στις μηχανές αναζήτησης.":
    "The site has a connected domain ({domain}), but its pages will name “{host}” as their address: Google will take that as the main address. Change “Domain” to {domain} and publish again, before you open the site to search engines.",
  // checks.ts: redirects the host drops (plan 40 A22)
  "1 ανακατεύθυνση δεν θα λειτουργήσει στον δημοσιευμένο ιστότοπο· ο διακομιστής την αγνοεί. Δείτε τη λίστα στις «Ρυθμίσεις ιστότοπου» → «Για προχωρημένους».":
    "1 redirect will not work on the published site. The server ignores it. See the list under “Site settings” → “Advanced”.",
  "{count} ανακατευθύνσεις δεν θα λειτουργήσουν στον δημοσιευμένο ιστότοπο· ο διακομιστής τις αγνοεί. Δείτε τη λίστα στις «Ρυθμίσεις ιστότοπου» → «Για προχωρημένους».":
    "{count} redirects will not work on the published site. The server ignores them. See the list under “Site settings” → “Advanced”.",
  "Ανακατεύθυνση {number}: {reason}": "Redirect {number}: {reason}",
  "1 υπηρεσία δεν έχει φωτογραφία, οπότε η σελίδα της δείχνει μόνο ένα εικονίδιο.":
    "1 service has no photo, so its page shows only an icon.",
  "{count} υπηρεσίες δεν έχουν φωτογραφία, οπότε οι σελίδες τους δείχνουν μόνο ένα εικονίδιο.":
    "{count} services have no photo, so their pages show only an icon.",
  "1 υπηρεσία δεν έχει δικό της κείμενο, οπότε η σελίδα της δείχνει μόνο τη σύντομη περιγραφή.":
    "1 service has no text of its own, so its page shows only the short description.",
  "{count} υπηρεσίες δεν έχουν δικό τους κείμενο, οπότε οι σελίδες τους δείχνουν μόνο τη σύντομη περιγραφή.":
    "{count} services have no text of their own, so their pages show only the short description.",
  "1 υπηρεσία έχει λιγότερες από {minimum} λέξεις, οπότε η σελίδα της λέει λίγα στους επισκέπτες και στις μηχανές αναζήτησης. Προσθέστε κείμενο, ενότητες ή ερωτήσεις.":
    "1 service has fewer than {minimum} words, so its page tells visitors and search engines little. Add text, sections or questions.",
  "{count} υπηρεσίες έχουν λιγότερες από {minimum} λέξεις, οπότε οι σελίδες τους λένε λίγα στους επισκέπτες και στις μηχανές αναζήτησης. Προσθέστε κείμενο, ενότητες ή ερωτήσεις.":
    "{count} services have fewer than {minimum} words, so their pages tell visitors and search engines little. Add text, sections or questions.",
  "Αυτοί οι τίτλοι για τις μηχανές αναζήτησης ξεπερνούν τους {max} χαρακτήρες μαζί με το όνομα του ιστότοπου, οπότε το αποτέλεσμα αναζήτησης θα τους κόψει. Συντομεύστε τους:":
    "These search titles are longer than {max} characters with the site name added, so a search result will cut them. Shorten them:",
  "Αυτά τα βίντεο δεν έχουν υπότιτλους σε όλες τις γλώσσες του ιστότοπου. Αν έχουν ομιλία, όσοι δεν ακούν ή βλέπουν χωρίς ήχο δεν θα την παρακολουθήσουν. Προσθέστε αρχείο υποτίτλων (.vtt) στο πεδίο «Υπότιτλοι»:":
    "These videos have no captions in every language of the site. If they have speech, visitors who cannot hear it or watch without sound will miss it. Add a captions file (.vtt) in the “Subtitles” field:",
  "Το «Κείμενο υποσέλιδου» είναι κενό, οπότε το υποσέλιδο δεν δείχνει σύντομη φράση.":
    "“Footer text” is empty, so the footer shows no short phrase.",
  "Ο ιστότοπος δεν δίνει στον ασθενή τρόπο να επικοινωνήσει με το ιατρείο: συμπληρώστε τηλέφωνο, email ή διεύθυνση.":
    "The site gives a patient no way to reach the office: fill in a phone, email or address.",
  "Η σελίδα «δεν βρέθηκε» δεν έχει δικό της κείμενο, οπότε δείχνει το γενικό κείμενο της μηχανής.":
    "The “not found” page has no text of its own, so it shows the engine's general text.",
  "1 σελίδα δεν έχει όνομα στο μενού, οπότε ο σύνδεσμός της δεν εμφανίζεται.":
    "1 page has no menu name, so its link is not shown.",
  "{count} σελίδες δεν έχουν όνομα στο μενού, οπότε οι σύνδεσμοί τους δεν εμφανίζονται.":
    "{count} pages have no menu name, so their links are not shown.",
  "Ο ιστότοπος κατασκευάζεται με παλαιότερη μηχανή από αυτήν του επεξεργαστή (1 αλλαγή πίσω).":
    "The site is built with an older engine than the editor's (1 change behind).",
  "Ο ιστότοπος κατασκευάζεται με παλαιότερη μηχανή από αυτήν του επεξεργαστή ({count} αλλαγές πίσω).":
    "The site is built with an older engine than the editor's ({count} changes behind).",
  "Αν χρησιμοποιήσατε νέες ενότητες ή πεδία, επιλέξτε πρώτα «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου· αλλιώς η κατασκευή μπορεί να αποτύχει ή να λείπει περιεχόμενο από τον δημοσιευμένο ιστότοπο.":
    "If you used new sections or fields, first choose “Upgrade engine…” from the site's menu. Otherwise the build may fail or content may be missing from the published site.",
  "Η δοκιμαστική δημοσίευση γίνεται μόνο για ιστότοπο κρυφό από τις μηχανές αναζήτησης. Ενεργοποιήστε το «Εκτός μηχανών αναζήτησης» στις ρυθμίσεις του ιστότοπου ή κάντε κανονική δημοσίευση.":
    "A test publish is only allowed for a site hidden from search engines. Turn on “Hidden from search engines” in the site's settings, or make a normal publish.",

  // publish/backup-queue.ts
  "Οι αλλαγές θα σταλούν στο αντίγραφο ασφαλείας στο GitHub σε λίγα λεπτά.":
    "Your changes will be sent to the GitHub backup in a few minutes.",
  "Το αντίγραφο ασφαλείας στέλνεται τώρα στο GitHub.": "The backup is being sent to GitHub now.",

  // publish/backup-restore.ts
  "1 ιστότοπος υπάρχει ήδη σε αυτόν τον υπολογιστή και μένει όπως είναι. Για παλαιότερη μορφή του, ανοίξτε τον και διαλέξτε «Ιστορικό εκδόσεων…».":
    "1 site is already on this computer and stays as it is. For an older version of it, open it and choose “Version history…”.",
  "{count} ιστότοποι υπάρχουν ήδη σε αυτόν τον υπολογιστή και μένουν όπως είναι. Για παλαιότερη μορφή ενός, ανοίξτε τον και διαλέξτε «Ιστορικό εκδόσεων…».":
    "{count} sites are already on this computer and stay as they are. For an older version of one, open it and choose “Version history…”.",
  "Δεν βρέθηκε αντίγραφο ασφαλείας στο GitHub για κανέναν ιστότοπο του οργανισμού ή του λογαριασμού σας.":
    "No backup was found on GitHub for any site of your organization or account.",
  "Το αντίγραφο ασφαλείας αυτού του ιστότοπου στο GitHub δεν ανοίγει ως ιστότοπος, οπότε δεν ήρθε σε αυτόν τον υπολογιστή. Τα υπόλοιπα συνεχίζουν κανονικά.":
    "This site's backup on GitHub does not open as a site, so it did not come to this computer. The others continue as normal.",
  "Ένας ιστότοπος με αυτό το όνομα φακέλου δημιουργήθηκε στο μεταξύ σε αυτόν τον υπολογιστή· μένει όπως είναι.":
    "A site with this folder name was created on this computer in the meantime; it stays as it is.",
  "Αυτό το αποθετήριο δεν έχει αντίγραφο ασφαλείας, οπότε δεν υπάρχει κάτι να ληφθεί.":
    "This repository has no backup, so there is nothing to get.",
  "Θα ληφθεί από το αντίγραφο ασφαλείας στο {repo}.": "Will be fetched from the backup in {repo}.",
  "Ιστότοπος «{slug}»": "Site “{slug}”",

  // publish/backup.ts
  "Δεν υπάρχει πρόσβαση στο GitHub αυτή τη στιγμή. Οι αλλαγές είναι ασφαλείς σε αυτόν τον υπολογιστή και το αντίγραφο ασφαλείας θα σταλεί αυτόματα μόλις επανέλθει η πρόσβαση στο GitHub.":
    "GitHub cannot be reached right now. Your changes are safe on this computer, and the backup will be sent automatically as soon as GitHub can be reached again.",
  "Το GitHub δεν δέχτηκε το αντίγραφο ασφαλείας. Ζητήστε από τον τεχνικό σας να συνδέσει ξανά τον λογαριασμό της επιχείρησης και το αντίγραφο θα σταλεί ξανά αυτόματα.":
    "GitHub did not accept the backup. Ask your technician to sign in again with the business account and the backup will be sent again automatically.",
  "Το αντίγραφο ασφαλείας στο GitHub δεν έχει ρυθμιστεί ακόμα. Συμπληρώστε τις «Ρυθμίσεις δημοσίευσης…» και το αντίγραφο θα σταλεί αυτόματα.":
    "The GitHub backup is not set up yet. Fill in “Publish settings…” and the backup will be sent automatically.",
  "Ο ιστότοπος δημοσιεύεται ή αναβαθμίζεται αυτή τη στιγμή. Το αντίγραφο ασφαλείας θα σταλεί αυτόματα μόλις τελειώσει.":
    "The site is being published or upgraded right now. The backup will be sent automatically when it finishes.",
  "Το αντίγραφο ασφαλείας στο GitHub δεν στάλθηκε. Θα ξαναδοκιμάσει αυτόματα σε λίγα λεπτά· οι λεπτομέρειες είναι στο «Αρχείο ενεργειών…».":
    "The backup was not sent to GitHub. It will try again automatically in a few minutes; the details are in the “Activity log…”.",
  "Αυτός ο ιστότοπος είναι συνδεδεμένος με δικό του αποθετήριο, οπότε δεν χρειάζεται αντίγραφο ασφαλείας από εδώ.":
    "This site is linked to its own repository, so it needs no backup from here.",
  "Η κατασκευή του ιστότοπου στο Cloudflare ξεκινά και για κάθε αντίγραφο ασφαλείας, οπότε κάθε αντίγραφο θα άφηνε εκεί μια αποτυχημένη κατασκευή. Το αντίγραφο δεν στάλθηκε. Στον πίνακα του Cloudflare (Workers → ο Worker του ιστότοπου → Settings → Build → Branch control) απενεργοποιήστε την επιλογή «non-production branch builds»· το αντίγραφο θα σταλεί ξανά αυτόματα.":
    "The site's Cloudflare build also starts for every backup, so every backup would leave a failed build there. The backup was not sent. In the Cloudflare dashboard (Workers → the site's Worker → Settings → Build → Branch control) turn off the option “non-production branch builds”; the backup will then be sent again automatically.",
  "Ένας άλλος υπολογιστής έστειλε στο GitHub νεότερο αντίγραφο ασφαλείας αυτού του ιστότοπου, με αλλαγές που δεν υπάρχουν εδώ, οπότε το αντίγραφο από αυτόν τον υπολογιστή δεν στάλθηκε, για να μην το καλύψει. Για να συνεχίσετε με τις αλλαγές του άλλου υπολογιστή, μετακινήστε τον ιστότοπο στον «Κάδο» (οι αλλαγές αυτού του υπολογιστή μένουν εκεί) και επιλέξτε «Επαναφορά από GitHub…».":
    "Another computer sent a newer backup of this site to GitHub, with changes that are not here, so this computer's backup was not sent, so as not to overwrite it. To continue with the other computer's changes, move the site to the “Trash” (this computer's changes stay there) and choose “Restore from GitHub…”.",

  // publish/builds.ts
  "Ένα αναγνωριστικό του Cloudflare ή του GitHub δεν έχει τη σωστή μορφή, οπότε δεν στάλθηκε τίποτα. Ελέγξτε τα στοιχεία δημοσίευσης του ιστότοπου.":
    "An identifier from Cloudflare or GitHub is not in the right format, so nothing was sent. Check the site's publish details.",

  // publish/field-places.ts
  "Υπηρεσία {number} «{name}»": "Service {number} “{name}”",
  "Κοινή ενότητα «{id}»": "Shared section “{id}”",
  "{place}, αρ. {number}": "{place}, no. {number}",
  " και ": " and ",

  // publish/github-login.ts
  "Ο υπολογιστής είναι συνδεδεμένος στο GitHub ως «{actual}», όχι ως «{expected}». Ζητήστε από τον τεχνικό σας να συνδεθεί ξανά ως «{expected}» και δοκιμάστε ξανά.":
    "This computer is signed in to GitHub as “{actual}”, not as “{expected}”. Ask your technician to sign in again as “{expected}” and try again.",

  // publish/http.ts
  "Το Cloudflare δεν δέχτηκε το κλειδί του επεξεργαστή. Ελέγξτε το κλειδί Cloudflare στις «Ρυθμίσεις δημοσίευσης…» και αποθηκεύστε το ξανά.":
    "Cloudflare did not accept the editor's key. Check the Cloudflare key in “Publish settings…” and save it again.",
  "Το κλειδί Cloudflare του επεξεργαστή δεν έχει την άδεια «{permission}» που χρειάζεται αυτό το βήμα ή δεν καλύπτει τον λογαριασμό Cloudflare αυτού του ιστότοπου.":
    "The editor's Cloudflare key does not have the permission “{permission}” that this step needs, or it does not cover this site's Cloudflare account.",
  "Το κλειδί Cloudflare του επεξεργαστή δεν έχει την άδεια που χρειάζεται αυτό το βήμα ή δεν καλύπτει τον λογαριασμό Cloudflare αυτού του ιστότοπου.":
    "The editor's Cloudflare key does not have the permission this step needs, or it does not cover this site's Cloudflare account.",
  "Προσθέστε την άδεια ή τον λογαριασμό στο κλειδί στο Cloudflare (My Profile → API Tokens) και δοκιμάστε ξανά· δεν χρειάζεται να το αποθηκεύσετε ξανά στον επεξεργαστή.":
    "Add the permission or the account to the key in Cloudflare (My Profile → API Tokens) and try again. You do not need to save it again in the editor.",
  "Το κλειδί Cloudflare του επεξεργαστή δεν μπορεί να φτιάξει το κλειδί κατασκευής του ιστότοπου: χρειάζεται τις άδειες χρήστη «API Tokens: Edit» και «User Details: Read». Στο Cloudflare ανοίξτε My Profile → API Tokens → restoria-control-plane → Edit, προσθέστε «User» → «API Tokens» → «Edit» και «User» → «User Details» → «Read», πατήστε Continue → Update και δοκιμάστε ξανά· δεν χρειάζεται να το αποθηκεύσετε ξανά στον επεξεργαστή.":
    "The editor's Cloudflare key cannot create the site's build key: it needs the user permissions “API Tokens: Edit” and “User Details: Read”. In Cloudflare open My Profile → API Tokens → restoria-control-plane → Edit, add “User” → “API Tokens” → “Edit” and “User” → “User Details” → “Read”, press Continue → Update and try again. You do not need to save it again in the editor.",
  "Το Cloudflare": "Cloudflare",
  "Το GitHub": "GitHub",
  "Δεν άλλαξε τίποτα· δοκιμάστε ξανά σε λίγο.": "Nothing was changed. Try again in a moment.",
  "Τα βήματα που ολοκληρώθηκαν κρατιούνται· δοκιμάστε ξανά σε λίγο και η ενέργεια θα συνεχίσει από εκεί που σταμάτησε.":
    "The steps that finished are kept. Try again in a moment and the action will continue where it stopped.",
  "{provider} απάντησε με σφάλμα ή δεν απάντησε. {next}":
    "{provider} answered with an error or did not answer. {next}",
  "{provider} αρνήθηκε το αίτημα, οπότε μια νέα προσπάθεια δεν θα βοηθήσει. Ο λόγος φαίνεται στις λεπτομέρειες του σφάλματος, και το «Αρχείο ενεργειών…» δείχνει σε ποιο βήμα σταμάτησε.":
    "{provider} refused the request, so trying again will not help. The reason is in the error details, and the “Activity log…” shows which step it stopped at.",

  // publish/operation-base.ts
  "Ο τοπικός επεξεργαστής δεν δέχτηκε το αίτημα, επειδή λείπουν ή δεν είναι σωστά κάποια στοιχεία του.":
    "The local editor did not accept the request, because some of its details are missing or wrong.",
  "Ο τοπικός επεξεργαστής δεν μπόρεσε να ολοκληρώσει το βήμα. Τα βήματα που ολοκληρώθηκαν κρατιούνται· δοκιμάστε ξανά και η ενέργεια θα συνεχίσει από εκεί που σταμάτησε.":
    "The local editor could not finish the step. The steps that finished are kept. Try again and the action will continue where it stopped.",

  // publish/plan.ts
  "Αυτή η ενέργεια αλλάζει ή αφαιρεί κάτι οριστικά. Για να την επιβεβαιώσετε, γράψτε ακριβώς το όνομα φακέλου του ιστότοπου: {slug}.":
    "This action changes or removes something for good. To confirm it, type exactly the site's folder name: {slug}.",

  // publish/post-deploy-report.ts
  "Η σελίδα {page} δεν απάντησε.": "The page {page} did not answer.",
  "Η σελίδα {page} δεν έχει τίτλο σελίδας.": "The page {page} has no page title.",
  "Η σελίδα {page} δεν έχει περιγραφή για τις μηχανές αναζήτησης.":
    "The page {page} has no description for search engines.",
  "Η σελίδα {page} δεν έχει ακριβώς έναν κύριο τίτλο (h1).":
    "The page {page} does not have exactly one main heading (h1).",
  "Η σελίδα {page} δείχνει άλλη κανονική διεύθυνση (canonical) από τη δική της.":
    "The page {page} points to a different canonical address than its own.",
  "Η σελίδα {page} δεν δηλώνει όλες τις γλώσσες της (hreflang).":
    "The page {page} does not declare all its languages (hreflang).",
  "Η σελίδα {page} δεν υπάρχει στο sitemap.xml.": "The page {page} is not in sitemap.xml.",
  "Η σελίδα {page} δεν έχει έγκυρα δομημένα δεδομένα (JSON-LD).":
    "The page {page} has no valid structured data (JSON-LD).",
  "Η σελίδα {page} δεν έχει εικονίδιο που φορτώνει.": "The page {page} has no icon that loads.",
  "Η σελίδα {page} δεν ακολουθεί τη ρύθμιση «Εκτός μηχανών αναζήτησης».":
    "The page {page} does not follow the “Hidden from search engines” setting.",
  "Το περιεχόμενο έχει ακόμη τον δοκιμαστικό αριθμό κινητού, ενώ ο ιστότοπος εμφανίζεται στις μηχανές αναζήτησης.":
    "The content still has the template's test mobile number, while the site is visible to search engines.",
  "Η σελίδα {page} δεν έχει δική της περιγραφή για τις μηχανές αναζήτησης· δείχνει μια γενική.":
    "The page {page} has no description of its own for search engines. It shows a generic one.",
  "Η σελίδα {page} φορτώνει τα στατιστικά Cloudflare πριν ο επισκέπτης πατήσει «Αποδοχή». Στο Cloudflare, στο Web Analytics του ιστότοπου, κλείστε την αυτόματη εγκατάσταση.":
    "The page {page} loads Cloudflare's statistics before the visitor clicks “Accept”. In Cloudflare, in the site's Web Analytics, turn off automatic setup.",
  "Ο έλεγχος για το Google μετά τη δημοσίευση πέρασε σε όλες τις {pages} σελίδες του δημοσιευμένου ιστότοπου.":
    "The Google check after the publish passed on all {pages} pages of the published site.",
  "…και {count} ακόμη ευρήματα.": "…and {count} more findings.",

  // publish/provision-colleagues.ts
  "Πρόσκληση συνεργατών": "Invite colleagues",
  "Το Cloudflare στέλνει σε κάθε συνεργάτη ένα email με την πρόσκληση· ο λογαριασμός του ιατρού του εμφανίζεται όταν την αποδεχτεί.":
    "Cloudflare sends each colleague an email with the invitation; the doctor's account appears when they accept it.",
  "Δεν υπάρχουν συνεργάτες στις «Ρυθμίσεις δημοσίευσης…».": "There are no colleagues in “Publish settings…”.",
  "Ανοίξτε τις «Ρυθμίσεις δημοσίευσης…», προσθέστε τους συνεργάτες στους «Συνεργάτες» με «Προσθήκη» και πατήστε «Αποθήκευση». Μετά πατήστε «Έλεγχος ξανά».":
    "Open “Publish settings…”, add the colleagues under “Colleagues” with “Add” and press “Save”. Then press “Check again”.",
  "Όλοι οι συνεργάτες είναι ήδη μέλη του λογαριασμού ή έχουν ήδη πρόσκληση.":
    "All colleagues are already members of the account or already have an invitation.",
  "Το κλειδί Cloudflare αυτού του υπολογιστή δεν έχει την άδεια «Account Settings: Edit», που χρειάζεται η πρόσκληση συνεργατών, ή δεν καλύπτει τον λογαριασμό αυτού του ιστότοπου. Στο Cloudflare ανοίξτε My Profile → API Tokens → το κλειδί σας → Edit, προσθέστε «Account» → «Account Settings» → «Edit» (και τον λογαριασμό στα Account Resources), πατήστε Continue → Update και δοκιμάστε ξανά· δεν χρειάζεται να το αποθηκεύσετε ξανά στον επεξεργαστή.":
    "This computer's Cloudflare key does not have the permission “Account Settings: Edit” that inviting colleagues needs, or it does not cover this site's account. In Cloudflare open My Profile → API Tokens → your key → Edit, add “Account” → “Account Settings” → “Edit” (and the account under Account Resources), press Continue → Update and try again. You do not need to save it again in the editor.",
  "Αυτός ο ιστότοπος συνδέθηκε όπως ήταν, με τον δικό του λογαριασμό Cloudflare, οπότε η Restoria δεν προσκαλεί συνεργάτες σε αυτόν. Αν χρειάζεται, προσκαλέστε τους από το Cloudflare (Manage Account → Members).":
    "This site was attached as it was, with its own Cloudflare account, so Restoria does not invite colleagues to it. If needed, invite them from Cloudflare (Manage Account → Members).",
  "Πρόσκληση {join} με ρόλο «{colleagueRoleName}» (δημοσιεύουν με τον δικό τους λογαριασμό).":
    "Invite {join} with the role “{colleagueRoleName}” (they publish with their own account).",
  "Ο ρόλος «{colleagueRoleName}» δεν βρέθηκε στον λογαριασμό Cloudflare του ιστότοπου. Ανοίξτε τον σύνδεσμο (Manage Account → Members → Invite), γράψτε {join}, διαλέξτε τον ρόλο «{colleagueRoleName}» και στείλτε την πρόσκληση. Μετά πατήστε «Έλεγχος ξανά».":
    "The role “{colleagueRoleName}” was not found in the site's Cloudflare account. Open the link (Manage Account → Members → Invite), type {join}, choose the role “{colleagueRoleName}” and send the invitation. Then press “Check again”.",

  // publish/provision-resend.ts
  "Οι τελευταίες αλλαγές του ιστότοπου στέλνονται στο GitHub.": "The site's latest changes are being sent to GitHub.",
  "Η τρέχουσα μηχανή Restoria ({sha7}) και οι τελευταίες αλλαγές του ιστότοπου στέλνονται στο GitHub.":
    "The current Restoria engine ({sha7}) and the site's latest changes are being sent to GitHub.",

  // publish/provision-steps.ts
  "Ένα προηγούμενο βήμα δεν είχε ολοκληρωθεί, οπότε η ενέργεια σταμάτησε. Τα βήματα που ολοκληρώθηκαν κρατιούνται· πατήστε ξανά την ίδια εντολή και θα συνεχίσει από εκεί που σταμάτησε.":
    "An earlier step was not finished, so the action stopped. The steps that finished are kept; press the same command again and it will continue where it stopped.",
  "Ο επεξεργαστής δεν βρίσκει τον λογαριασμό Cloudflare {accountId}. Δημιουργήστε τον λογαριασμό Cloudflare του ιστότοπου (εγγραφή και επιβεβαίωση email) και προσθέστε τον επαγγελματικό σας χρήστη ως Super Administrator. Αν το κλειδί του επεξεργαστή δεν έχει «All accounts»: {keyWideningSteps} Μετά επιλέξτε τον λογαριασμό στον «Λογαριασμό Cloudflare» και πατήστε ξανά «Πρώτη δημοσίευση…».":
    "The editor cannot find the Cloudflare account {accountId}. Create the site's Cloudflare account (sign up and confirm the email) and add your business user as Super Administrator. If the editor's key does not have “All accounts”: {keyWideningSteps} Then choose the account under “Cloudflare account” and press “First publish…” again.",
  "Ο οργανισμός GitHub «{org}» δεν βρέθηκε ή ο λογαριασμός GitHub αυτού του υπολογιστή δεν είναι μέλος του. Ελέγξτε το όνομα στις «Ρυθμίσεις δημοσίευσης…».":
    "The GitHub organization “{org}” was not found, or this computer's GitHub account is not a member of it. Check the name in “Publish settings…”.",
  "Έλεγχοι πριν από τη δημοσίευση": "Checks before publishing",
  "Λογαριασμός Cloudflare {accountId}: δεν βρέθηκε.": "Cloudflare account {accountId}: not found.",
  "GitHub: {login} · οργανισμός {githubOrg} · λογαριασμός Cloudflare «{accountName}».":
    "GitHub: {login} · organization {githubOrg} · Cloudflare account “{accountName}”.",
  "Διεύθυνση workers.dev του λογαριασμού": "The account's workers.dev address",
  "{slug}.workers.dev (ή {slug}-site.workers.dev, αν το πρώτο είναι πιασμένο)":
    "{slug}.workers.dev (or {slug}-site.workers.dev, if the first one is taken)",
  "Κλειδί κατασκευής του ιστότοπου": "The site's build key",
  // doctor-build-key.ts, publish-copy.ts (plan 66: the doctor's own build key)
  "Αυτό δεν μοιάζει με κλειδί του Cloudflare. Αντιγράψτε ολόκληρο το κλειδί με το κουμπί «Copy» της σελίδας που το έδειξε.":
    "This does not look like a Cloudflare key. Copy the whole key with the “Copy” button of the page that showed it.",
  "Το Cloudflare δεν δέχεται αυτό το κλειδί (λάθος, διαγραμμένο ή ληγμένο). Ο ιατρός συνδέεται ξανά και φτιάχνετε νέο κλειδί.":
    "Cloudflare does not accept this key (wrong, deleted or expired). The doctor signs in again and you make a new key.",
  "Το κλειδί δεν φτάνει στον λογαριασμό Cloudflare του ιστότοπου ή δεν έχει την άδεια «Account Settings: Read». Φτιάξτε το ξανά με τις άδειες της οδηγίας και, στο «Account Resources», τον λογαριασμό του ιατρού.":
    "The key does not reach the site's Cloudflare account or lacks the permission “Account Settings: Read”. Make it again with the permissions of the instructions and, under “Account Resources”, the doctor's account.",
  "Το κλειδί δεν έχει την άδεια «Workers Scripts: Edit» για τον λογαριασμό του ιστότοπου. Φτιάξτε το ξανά με τις άδειες της οδηγίας.":
    "The key lacks the permission “Workers Scripts: Edit” for the site's account. Make it again with the permissions of the instructions.",
  "Χρειάζεται το κλειδί κατασκευής του ιατρού. Ο ιατρός συνδέεται στο Cloudflare και ανοίγετε τη σελίδα του βήματος: όλα τα δικαιώματα είναι ήδη επιλεγμένα. Πατήστε «Continue to summary» και «Create Token», επικολλήστε το κλειδί στο «Κλειδί κατασκευής του ιατρού» και πατήστε «Έλεγχος κλειδιού». Αν το φτιάχνει μόνος του: «Εκτύπωση οδηγίας κλειδιού κατασκευής…».":
    "The doctor's build key is needed. The doctor signs in to Cloudflare and you open the step's page: every permission is already chosen. Press “Continue to summary” and “Create Token”, paste the key into “The doctor's build key” and press “Check key”. If the doctor makes it on their own: “Print the build-key guide…”.",
  "{name} (κλειδί του ιατρού)":
    "{name} (the doctor's key)",
  "Κλειδί κατασκευής του ιατρού":
    "The doctor's build key",
  "Μόνο όταν το βήμα «Κλειδί κατασκευής του ιστότοπου» το ζητά, ή για να αντικαταστήσετε ένα κλειδί που δεν δουλεύει. Δεν αποθηκεύεται πουθενά· πηγαίνει κατευθείαν στο Cloudflare.":
    "Only when the step “The site's build key” asks for it, or to replace a key that does not work. It is stored nowhere; it goes straight to Cloudflare.",
  "Έλεγχος κλειδιού":
    "Check key",
  "Ιδιωτικό αποθετήριο GitHub": "Private GitHub repository",
  "{repo} → {fullName}: το όνομα ενημερώνεται (ιδιωτικό)": "{repo} → {fullName}: the name is updated (private)",
  "{name} (ιδιωτικό)": "{name} (private)",
  "{fullName} (ιδιωτικό)": "{fullName} (private)",
  "Το Cloudflare δεν έχει ακόμη πρόσβαση στο αποθετήριο {slug}. Ανοίξτε τη σελίδα του βήματος (οι ρυθμίσεις της εφαρμογής Cloudflare Workers and Pages στον οργανισμό {githubOrg}), στο «Select repositories» διαλέξτε το {slug} και πατήστε Save. Μετά πατήστε ξανά «Πρώτη δημοσίευση…».":
    "Cloudflare cannot reach the repository {slug} yet. Open the step's page (the settings of the Cloudflare Workers and Pages app in the organization {githubOrg}), pick {slug} under “Select repositories” and press Save. Then press “First publish…” again.",
  "κατασκευή και δημοσίευση σε κάθε αποστολή στο GitHub": "build and publish on every send to GitHub",
  "οι ρυθμίσεις κατασκευής θα επανέλθουν σε αυτές της Restoria": "the build settings will go back to Restoria's",
  "η διεύθυνση του ιστότοπου θα δοθεί στην κατασκευή": "the site's address will be given to the build",
  "η κατασκευή θα πάρει το νέο κλειδί κατασκευής": "the build will get the new build key",
  "Αυτόματη κατασκευή στο Cloudflare": "Automatic build in Cloudflare",
  "Σύνδεση του {fullName} με το Cloudflare": "Connect {fullName} to Cloudflare",
  "Πρώτο ανέβασμα του ιστότοπου στο GitHub": "First upload of the site to GitHub",
  "Η μηχανή Restoria με το περιεχόμενο και τις εικόνες του ιστότοπου, στο GitHub.":
    "The Restoria engine with the site's content and images, on GitHub.",
  "Πρώτη κατασκευή στο Cloudflare· η «Κατάσταση δημοσίευσης…» δείχνει πότε ο ιστότοπος είναι δημοσιευμένος.":
    "First build in Cloudflare; “Publish status…” shows when the site is published.",
  "Ο ιστότοπος είναι κρυφός από το κοινό, οπότε δεν κατασκευάζεται ούτε ελέγχεται τώρα· θα κατασκευαστεί με την «Επανεμφάνιση στο κοινό…» και τη «Δημοσίευση».":
    "The site is hidden from the public, so it is not built or checked now; it will be built with “Show to the public again…” and “Publish”.",
  "Η κατασκευή στο Cloudflare απέτυχε.": "The build in Cloudflare failed.",
  "Η κατασκευή στο Cloudflare διακόπηκε πριν τελειώσει.": "The build in Cloudflare stopped before it finished.",
  "Το κλειδί κατασκευής δεν γίνεται δεκτό από το Cloudflare. Ο ιατρός συνδέεται στο Cloudflare στη δική σας οθόνη, φτιάχνετε νέο κλειδί και το επικολλάτε στην «Επισκευή δημοσίευσης…».":
    "Cloudflare does not accept the build key. The doctor signs in to Cloudflare on your screen, you make a new key and paste it into “Repair publishing…”.",
  "Αυτή η έκδοση δεν δημοσιεύτηκε.": "This version was not published.",
  "Δεν χρειάζεται: ο ιστότοπος κατασκευάζεται σε αυτόν τον υπολογιστή.": "Not needed: the site is built on this computer.",
  "Η τοπική κατασκευή δεν ταιριάζει με τη δημοσιευμένη έκδοση του ιστότοπου: δεν ανέβηκε τίποτα. Δοκιμάστε ξανά.":
    "The local build does not match the published version of the site: nothing was uploaded. Try again.",
  "Ο λόγος φαίνεται στη σελίδα της κατασκευής στο Cloudflare.": "The reason is on the build page in Cloudflare.",
  "Διορθώστε τον και πατήστε ξανά την ίδια εντολή· θα ξεκινήσει νέα κατασκευή.":
    "Fix it and press the same command again; a new build will start.",
  "Το Cloudflare γράφει: «{reason}».": "Cloudflare says: “{reason}”.",
  "Κατασκευή και έλεγχος δημοσίευσης": "Build and publish check",
  "Κατασκευάζεται… Η κατασκευή συνεχίζεται στο Cloudflare (συνήθως 4–5 λεπτά)· η «Κατάσταση δημοσίευσης…» δείχνει πότε τελειώνει ({url}).":
    "Building… The build continues in Cloudflare (usually 4–5 minutes); “Publish status…” shows when it ends ({url}).",
  "Τα στοιχεία δημοσίευσης (χωρίς κανένα κλειδί) στο site.json του ιστότοπου.":
    "The publish details (with no key) in the site's site.json.",
  "Αποθήκευση στοιχείων δημοσίευσης": "Save publish details",

  // publish/provision.ts
  "Η πρώτη κατασκευή στο Cloudflare διαρκεί συνήθως 4–5 λεπτά. Δεν χρειάζεται να την περιμένετε εδώ: μόλις ξεκινήσει, την παρακολουθεί η «Κατάσταση δημοσίευσης…» και μπορείτε να συνεχίσετε τη δουλειά σας.":
    "The first build in Cloudflare usually takes 4–5 minutes. You need not wait for it here: once it starts, “Publish status…” follows it and you can carry on with your work.",
  "Οι έλεγχοι πέρασαν: με μία επιβεβαίωση ο ιστότοπος στήνεται και δημοσιεύεται κανονικά, με τα στοιχεία του πελάτη. Πρώτα κατασκευάζεται στο Cloudflare· αν η κατασκευή αποτύχει, τίποτα δεν δημοσιεύεται και βλέπετε τον λόγο.":
    "The checks passed: with one confirmation the site is set up and published normally, with the client's details. It is built in Cloudflare first; if the build fails, nothing is published and you see the reason.",
  "Η ενέργεια σταμάτησε σε ένα βήμα που χρειάζεται εσάς. Κάντε ό,τι γράφει το βήμα και πατήστε ξανά την ίδια εντολή· θα συνεχίσει από εκεί που σταμάτησε.":
    "The action stopped at a step that needs you. Do what the step says and press the same command again; it will continue where it stopped.",
  "Επιλέξτε τον λογαριασμό Cloudflare του ιστότοπου: το αναγνωριστικό του έχει 32 χαρακτήρες (αριθμούς και γράμματα a έως f).":
    "Choose the site's Cloudflare account: its identifier has 32 characters (digits and letters a to f).",
  "Ο έλεγχος των βημάτων προσπάθησε να εκτελέσει εντολή που αλλάζει κάτι. Πρόκειται για σφάλμα του επεξεργαστή· τίποτα δεν άλλαξε.":
    "The step check tried to run a command that changes something. This is an editor bug; nothing was changed.",
  "Αυτός ο ιστότοπος συνδέθηκε όπως ήταν, με τον δικό του Worker και την κατασκευή του στο Cloudflare, οπότε δεν ρυθμίζεται από εδώ. Η «Δημοσίευση» λειτουργεί κανονικά.":
    "This site was attached as it was, with its own Worker and its build in Cloudflare, so it is not set up from here. “Publish” works as normal.",
  "Ο ιστότοπος είναι ήδη συνδεδεμένος με άλλον λογαριασμό Cloudflare ({accountId}). Επιλέξτε αυτόν τον λογαριασμό· η μεταφορά σε άλλον λογαριασμό δεν γίνεται από εδώ.":
    "The site is already linked to another Cloudflare account ({accountId}). Choose that account; moving to another account is not done from here.",

  // publish/provision.ts
  "Ο ιστότοπος είναι συνδεδεμένος με ξεχωριστό αποθετήριο και δεν δημοσιεύεται από τον επεξεργαστή.":
    "The site is linked to a separate repository and is not published by the editor.",
  "Θα ελεγχθεί όταν ολοκληρωθεί το προηγούμενο βήμα που χρειάζεται εσάς.":
    "It will be checked when the previous step that needs you is done.",

  // publish/publish-checkout.ts
  "Ο ιστότοπος στο GitHub άλλαξε από τη στιγμή που ετοιμάστηκε η δημοσίευση (στάλθηκαν άλλες αλλαγές στο μεταξύ). Τίποτα δεν στάλθηκε. Επιλέξτε ξανά «Δημοσίευση» για να δείτε τα ενημερωμένα βήματα.":
    "The site on GitHub changed since the publish was prepared (other changes were sent in the meantime). Nothing was sent. Choose “Publish” again to see the updated steps.",
  "Αν το αποθετήριο έχει προστασία αποστολών (GitHub → Settings → Branches), επιτρέψτε τις αποστολές του λογαριασμού των «Ρυθμίσεων δημοσίευσης…» ή αφαιρέστε την προστασία, και δοκιμάστε ξανά.":
    "If the repository has push protection (GitHub → Settings → Branches), allow pushes from the account in “Publish settings…”, or remove the protection, and try again.",
  "Ο τοπικός φάκελος δημοσίευσης του ιστότοπου δεν ενημερώθηκε, επειδή μια εντολή git απέτυχε. Δοκιμάστε ξανά· αν επαναληφθεί, δείτε το «Αρχείο ενεργειών…».":
    "The site's local publish folder was not updated, because a git command failed. Try again; if it repeats, look at the “Activity log…”.",
  "Ο φάκελος δημοσίευσης του ιστότοπου υπάρχει αλλά δεν είναι αποθετήριο git, οπότε η δημοσίευση σταμάτησε πριν αλλάξει οτιδήποτε. Μετακινήστε τον φάκελο του ιστότοπου από το data\\repos και δοκιμάστε ξανά.":
    "The site's publish folder exists but is not a git repository, so the publish stopped before changing anything. Move the site's folder out of data\\repos and try again.",
  "Η διαδρομή βρίσκεται έξω από τον φάκελο των αποθετηρίων· η ενέργεια σταμάτησε.":
    "The path is outside the repositories folder; the action stopped.",

  // publish/secrets.ts
  "Το αρχείο ρυθμίσεων δημοσίευσης αυτού του υπολογιστή δεν διαβάζεται. Ανοίξτε τις «Ρυθμίσεις δημοσίευσης…» και αποθηκεύστε τις ξανά.":
    "This computer's publish settings file cannot be read. Open “Publish settings…” and save them again.",
  "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: χρειάζονται το κλειδί Cloudflare, ο οργανισμός GitHub και ο λογαριασμός GitHub, γραμμένα σωστά.":
    "The publish settings were not saved: they need the Cloudflare key, the GitHub organization and the GitHub account, written correctly.",
  "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: το κλειδί Cloudflare λείπει ή δεν είναι σωστό. Αντιγράψτε το ξανά ολόκληρο από το Cloudflare.":
    "The publish settings were not saved: the Cloudflare key is missing or wrong. Copy it again in full from Cloudflare.",
  "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: ο οργανισμός GitHub λείπει ή δεν είναι σωστός. Γράψτε το όνομά του με λατινικά γράμματα, αριθμούς και παύλες.":
    "The publish settings were not saved: the GitHub organization is missing or wrong. Write its name with Latin letters, numbers and hyphens.",
  "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: ο λογαριασμός GitHub λείπει ή δεν είναι σωστός. Γράψτε το όνομά του με λατινικά γράμματα, αριθμούς και παύλες.":
    "The publish settings were not saved: the GitHub account is missing or wrong. Write its name with Latin letters, numbers and hyphens.",
  "Το πρόγραμμα σύνδεσης με το GitHub δεν βρέθηκε σε αυτόν τον υπολογιστή. Ζητήστε από τον τεχνικό σας να το εγκαταστήσει και να συνδεθεί· μετά κλείστε τον επεξεργαστή και ανοίξτε τον ξανά από το εικονίδιο «Restoria».":
    "The GitHub sign-in program was not found on this computer. Ask your technician to install it and sign in; then close the editor and open it again from the “Restoria” icon.",
  "Το πρόγραμμα σύνδεσης με το GitHub σε αυτόν τον υπολογιστή είναι παλιό. Ζητήστε από τον τεχνικό σας να το ενημερώσει· μετά κλείστε τον επεξεργαστή και ανοίξτε τον ξανά από το εικονίδιο «Restoria».":
    "The GitHub sign-in program on this computer is out of date. Ask your technician to update it; then close the editor and open it again from the “Restoria” icon.",
  "Ο υπολογιστής δεν είναι συνδεδεμένος στο GitHub ως «{login}». Ζητήστε από τον τεχνικό σας να συνδέσει αυτόν τον λογαριασμό και δοκιμάστε ξανά.":
    "This computer is not signed in to GitHub as “{login}”. Ask your technician to sign in with that account and try again.",

  // publish/secrets-protection.ts (plan 45, B-04)
  "Οι ρυθμίσεις δεν αποθηκεύτηκαν: η κρυπτογράφηση του αρχείου ρυθμίσεων απέτυχε. Κλείστε και ξεκινήστε ξανά τον επεξεργαστή και δοκιμάστε πάλι.":
    "The settings were not saved: encrypting the settings file failed. Close and start the editor again, then try again.",

  // publish/settings-check.ts
  "Οι ρυθμίσεις δημοσίευσης δεν αποθηκεύτηκαν: επικολλήστε το κλειδί Cloudflare (API token), γιατί δεν υπάρχει αποθηκευμένο.":
    "The publish settings were not saved: paste the Cloudflare key (API token), because none is saved.",
  "Το Cloudflare δεν δέχτηκε το νέο κλειδί, οπότε δεν αποθηκεύτηκε και το προηγούμενο κλειδί μένει σε χρήση. Αντιγράψτε το νέο κλειδί ξανά ολόκληρο από το Cloudflare, επικολλήστε το και πατήστε «Αποθήκευση».":
    "Cloudflare did not accept the new key, so it was not saved and the previous key stays in use. Copy the new key again in full from Cloudflare, paste it and press “Save”.",
  "Το Cloudflare δεν απάντησε, οπότε το νέο κλειδί δεν αποθηκεύτηκε και το προηγούμενο μένει σε χρήση. Επικολλήστε το νέο κλειδί ξανά και πατήστε «Αποθήκευση» σε λίγα λεπτά.":
    "Cloudflare did not answer, so the new key was not saved and the previous one stays in use. Paste the new key again and press “Save” in a few minutes.",
  "Το Cloudflare δεν δέχεται πια το αποθηκευμένο κλειδί. Δημιουργήστε νέο κλειδί στο Cloudflare, επικολλήστε το στο πεδίο «Κλειδί Cloudflare» και πατήστε «Αποθήκευση».":
    "Cloudflare no longer accepts the saved key. Create a new key in Cloudflare, paste it into the “Cloudflare key” field and press “Save”.",
  "Το Cloudflare δεν απάντησε, οπότε οι ρυθμίσεις δεν αποθηκεύτηκαν. Πατήστε ξανά «Αποθήκευση» σε λίγα λεπτά.":
    "Cloudflare did not answer, so the settings were not saved. Press “Save” again in a few minutes.",

  // publish/site-attach.ts
  "Ο φάκελος δεν είναι αποθετήριο git με απομακρυσμένο αποθετήριο «origin», οπότε δεν μπορεί να συνδεθεί για δημοσίευση.":
    "The folder is not a git repository with a remote repository “origin”, so it cannot be attached for publishing.",
  "Το απομακρυσμένο αποθετήριο «origin» του φακέλου δεν είναι στο GitHub (github.com), οπότε η Restoria δεν μπορεί να δημοσιεύει σε αυτό.":
    "The folder's remote repository “origin” is not on GitHub (github.com), so Restoria cannot publish to it.",
  "Δεν βρέθηκε η διεύθυνση του ιστότοπου: συμπληρώστε τον τομέα του (Ρυθμίσεις ιστότοπου → Τομέας) στο αρχείο περιεχομένου του φακέλου, ή το όνομα του Worker στο wrangler.jsonc, και δοκιμάστε ξανά.":
    "The site's address was not found: fill in its domain (Site settings → Domain) in the folder's content file, or the Worker name in wrangler.jsonc, and try again.",
  "Το αποθετήριο στο GitHub δεν έχει αρχείο περιεχομένου (content/content.json), οπότε ο ιστότοπος δεν μπορεί να συνδεθεί.":
    "The repository on GitHub has no content file (content/content.json), so the site cannot be attached.",
  "Το περιεχόμενο του φακέλου δεν είναι ίδιο με αυτό που είναι δημοσιευμένο (στο GitHub). Ζητήστε από τον τεχνικό σας να ενημερώσει πρώτα τον φάκελο από το GitHub ή να στείλει τις αλλαγές του, και δοκιμάστε ξανά· έτσι η πρώτη δημοσίευση δεν θα αναιρέσει καμία αλλαγή.":
    "The folder's content is not the same as what is published (on GitHub). Ask your technician to update the folder from GitHub first, or to send its changes, and try again; this way the first publish will not undo any change.",
  "Το αποθετήριο {repo} ανήκει στον λογαριασμό GitHub «{owner}». Η Restoria δημοσιεύει μόνο σε αποθετήρια του οργανισμού «{githubOrg}» ή του λογαριασμού «{expectedGithubLogin}» των «Ρυθμίσεων δημοσίευσης…». Μεταφέρετε το αποθετήριο σε έναν από αυτούς ή διορθώστε τις ρυθμίσεις, και δοκιμάστε ξανά.":
    "The repository {repo} belongs to the GitHub account “{owner}”. Restoria publishes only to repositories of the organization “{githubOrg}” or the account “{expectedGithubLogin}” in “Publish settings…”. Move the repository to one of them or fix the settings, and try again.",

  // publish/site-domain.ts
  "Γράψτε τον τομέα του ιστότοπου χωρίς https:// και χωρίς www, π.χ. dr-onoma.gr.":
    "Write the site's domain without https:// and without www, e.g. dr-name.gr.",
  "Ο τομέας περιμένει το DNS: στον καταχωρητή όπου αγοράστηκε ορίστε τους nameservers του Cloudflare που γράφει το βήμα. Η αλλαγή φτάνει σε λίγα λεπτά έως 48 ώρες· μετά επιλέξτε ξανά «Σύνδεση τομέα…» και θα συνεχίσει από εκεί.":
    "The domain is waiting for DNS: at the registrar where it was bought, set the Cloudflare nameservers that the step shows. The change takes from a few minutes to 48 hours; then choose “Connect domain…” again and it will continue from there.",
  "Ο τομέας είναι ενεργός και συνδεδεμένος με τον ιστότοπο. Το πιστοποιητικό HTTPS μπορεί να χρειαστεί έως 15 λεπτά· η νέα κατασκευή (συνήθως 2–3 λεπτά) βάζει τον τομέα στις διευθύνσεις του ιστότοπου.":
    "The domain is active and connected to the site. The HTTPS certificate may take up to 15 minutes; the new build (usually 2–3 minutes) puts the domain in the site's addresses.",
  "Το Cloudflare δεν δέχεται αυτόν τον τομέα για τον λογαριασμό του ιστότοπου (π.χ. ανήκει ήδη σε άλλον λογαριασμό Cloudflare ή δεν έχει αγοραστεί). Ελέγξτε το όνομα και τον λογαριασμό στο Cloudflare (Domains) και δοκιμάστε ξανά.":
    "Cloudflare does not accept this domain for the site's account (for example it already belongs to another Cloudflare account, or it was not bought). Check the name and the account in Cloudflare (Domains) and try again.",
  "Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.":
    "This will be done when the domain is active in Cloudflare.",
  "Θα γίνει όταν συνδεθεί το www.": "This will be done when www is connected.",
  "Οι nameservers φαίνονται στο Cloudflare: Domains → ο τομέας → DNS.":
    "The nameservers are in Cloudflare: Domains → the domain → DNS.",
  "Διευθύνσεις του τομέα (DNS)": "The domain's addresses (DNS)",
  "{domain}: DNS σε αναμονή": "{domain}: DNS waiting",
  "{domain}: ο τομέας δεν είναι ενεργός στο Cloudflare{reason}.": "{domain}: the domain is not active on Cloudflare{reason}.",
  " (μεταφέρθηκε σε άλλον λογαριασμό)": " (moved to another account)",
  " (απενεργοποιήθηκε)": " (deactivated)",
  "Σύνδεση τομέα": "Connect domain",
  "Διευθύνσεις ιστότοπου": "Site addresses",
  "Νέα κατασκευή": "Build again",
  "Συνήθως 2–3 λεπτά στο Cloudflare.": "Usually 2–3 minutes in Cloudflare.",
  "Διεύθυνση του τομέα (εγγραφή DNS)": "Domain address (DNS record)",
  "Σύνδεση www": "Connect www",
  "Ανακατεύθυνση www": "www redirect",
  "Ο «Τομέας» άλλαξε από {old} σε {new}.": "“Domain” changed from {old} to {new}.",
  "Ο τομέας συνδέθηκε, αλλά δεν γράφτηκε στο πεδίο «Τομέας» των «Ρυθμίσεων ιστότοπου» → «Ταυτότητα»: γράψτε τον εκεί εσείς.":
    "The domain is connected, but it was not written into the “Domain” field in “Site settings” → “Identity”: write it there yourself.",
  "Το www.{domain} έχει ήδη εγγραφή DNS στο Cloudflare (π.χ. του παλιού παρόχου), οπότε δεν μπορεί να συνδεθεί με τον ιστότοπο. Στο Cloudflare ανοίξτε DNS → Records, διαγράψτε τις εγγραφές A, AAAA ή CNAME με όνομα www και επιλέξτε ξανά «Σύνδεση τομέα…».":
    "www.{domain} already has a DNS record in Cloudflare (for example the old provider's), so it cannot be connected to the site. In Cloudflare open DNS → Records, delete the A, AAAA or CNAME records named www and choose “Connect domain…” again.",
  // publish/site-repo.ts (plan 42)
  "Οι ειδοποιήσεις ασφαλείας του GitHub δεν ενεργοποιήθηκαν για το νέο αποθετήριο. Ενεργοποιήστε τις στο GitHub: το αποθετήριο → Settings → Advanced Security → «Dependabot alerts» → Enable.":
    "GitHub's security alerts were not switched on for the new repository. Switch them on in GitHub: the repository → Settings → Advanced Security → “Dependabot alerts” → Enable.",
  "Υπάρχει email σε αυτόν τον τομέα. Οι εγγραφές MX, TXT και CNAME που βρέθηκαν («Διεύθυνση του τομέα (εγγραφή DNS)») αντιγράφονται στο Cloudflare πριν αλλάξουν οι nameservers. Τα κλειδιά DKIM (…._domainkey) δεν φαίνονται απ' έξω: ζητήστε τα από τον πάροχο του email και προσθέστε τα στο Cloudflare (DNS → Records) πριν αλλάξετε τους nameservers.":
    "This domain has email. The MX, TXT and CNAME records found (“Domain address (DNS record)”) are copied to Cloudflare before the nameservers change. DKIM keys (…._domainkey) cannot be seen from outside: ask the email provider for them and add them in Cloudflare (DNS → Records) before you change the nameservers.",
  "Δεν διαβάστηκαν όλες οι δημόσιες εγγραφές DNS του τομέα. Πριν αλλάξετε τους nameservers, συγκρίνετε στο Cloudflare (DNS → Records) τις εγγραφές MX, TXT και CNAME με αυτές του σημερινού παρόχου.":
    "Not all of the domain's public DNS records could be read. Before you change the nameservers, compare the MX, TXT and CNAME records in Cloudflare (DNS → Records) with those of the current provider.",
  "Τομέας Cloudflare": "Cloudflare domain",
  "{domain}: ενεργό": "{domain}: active",
  "Ο τομέας θα προστεθεί στον λογαριασμό Cloudflare του ιστότοπου· μετά θα δείτε αν το DNS είναι ενεργό.":
    "The domain will be added to the site's Cloudflare account; then you will see whether DNS is active.",

  // publish/site-offline.ts
  "Ο ιστότοπος δεν θα είναι διαθέσιμος στους επισκέπτες. Ο Worker, οι εκδόσεις του και το αποθετήριο δεν διαγράφονται· με «Επανεμφάνιση στο κοινό…» ο ιστότοπος γίνεται ξανά διαθέσιμος. Η οριστική διαγραφή γίνεται μόνο από εσάς στο Cloudflare.":
    "The site will not be available to visitors. The Worker, its versions and the repository are not deleted; with “Show to the public again…” the site becomes available again. Permanent deletion is done only by you in Cloudflare.",
  "Αν το περιεχόμενο άλλαξε όσο ο ιστότοπος ήταν κρυφός από το κοινό, επιλέξτε «Δημοσίευση» για να ενημερωθεί και ο δημοσιευμένος ιστότοπος.":
    "If the content changed while the site was hidden from the public, choose “Publish” so the published site is updated too.",
  "Μια κατασκευή του ιστότοπου τρέχει αυτή τη στιγμή στο Cloudflare και, όταν τελειώσει, θα έκανε τον ιστότοπο ξανά διαθέσιμο. Τίποτα δεν άλλαξε· επιλέξτε ξανά «Απόκρυψη από το κοινό…» σε λίγα λεπτά, όταν τελειώσει.":
    "A build of the site is running in Cloudflare right now and, when it finishes, it would make the site available again. Nothing was changed; choose “Hide from the public…” again in a few minutes, when it finishes.",
  "Η «Απόκρυψη από το κοινό…» δεν θα κρατούσε σε αυτόν τον ιστότοπο: η κατασκευή του στο Cloudflare δημοσιεύει κάθε νέα αποστολή στο GitHub χωρίς να ελέγχει τη μεταβλητή {offlineVariable}, οπότε ο ιστότοπος θα γινόταν ξανά διαθέσιμος. Τίποτα δεν άλλαξε. Στον πίνακα του Cloudflare (Workers → ο Worker του ιστότοπου → Settings → Build → Deploy command) βάλτε την εντολή {deployCommand} και επιλέξτε ξανά «Απόκρυψη από το κοινό…».":
    "“Hide from the public…” would not hold on this site: its Cloudflare build publishes every new push to GitHub without checking the variable {offlineVariable}, so the site would become available again. Nothing was changed. In the Cloudflare dashboard (Workers → the site's Worker → Settings → Build → Deploy command) enter the command {deployCommand} and choose “Hide from the public…” again.",
  "Διαλέξτε αν ο ιστότοπος θα κρυφτεί από το κοινό ή θα εμφανιστεί ξανά στο κοινό.":
    "Choose whether the site is hidden from the public or shown to the public again.",
  "Παύση κατασκευών": "Pause builds",
  "Επανέναρξη κατασκευών": "Resume builds",
  "Κλείσιμο της προσωρινής διεύθυνσης (workers.dev)": "Close the temporary address (workers.dev)",
  "Αποσύνδεση τομέα": "Disconnect domain",
  "Σήμανση ως κρυφού από το κοινό": "Mark as hidden from the public",
  "Ο τομέας {hostname} δεν βρέθηκε στον λογαριασμό Cloudflare του ιστότοπου, οπότε δεν συνδέθηκε ξανά. Προσθέστε τον στον λογαριασμό και συνδέστε τον με «Σύνδεση τομέα…».":
    "The domain {hostname} was not found in the site's Cloudflare account, so it was not reconnected. Add it to the account and connect it with “Connect domain…”.",
  "Άνοιγμα της προσωρινής διεύθυνσης (workers.dev)": "Open the temporary address (workers.dev)",
  "Σήμανση ως δημοσιευμένου": "Mark as published",

  // publish/site-publish.ts
  "Δοκιμαστική δημοσίευση: τα στοιχεία του πελάτη (π.χ. του ιατρού του παραδείγματος) εμφανίζονται ως προειδοποιήσεις και δεν εμποδίζουν τη δημοσίευση. Ο ιστότοπος μένει κρυφός από τις μηχανές αναζήτησης.":
    "Test publish: the client's details (e.g. the example doctor's) show as warnings and do not stop the publish. The site stays hidden from search engines.",
  "Καμία αλλαγή για δημοσίευση: ο δημοσιευμένος ιστότοπος έχει ήδη αυτό το περιεχόμενο. Αν θέλετε να κατασκευαστεί ξανά, επιλέξτε «Νέα κατασκευή».":
    "No changes to publish: the published site already has this content. If you want it built again, choose “Build again”.",
  "Ο δημοσιευμένος ιστότοπος δείχνει μια παλαιότερη έκδοση από την «Επαναφορά έκδοσης…». Με τη «Δημοσίευση» κατασκευάζεται ξανά η τελευταία δημοσίευση· συνήθως 2–3 λεπτά αργότερα ο ιστότοπος δείχνει πάλι τη νεότερη έκδοση.":
    "The published site shows an older version, from “Restore version…”. With “Publish” the latest publish is built again; usually 2–3 minutes later the site shows the newest version again.",
  "Η κατασκευή στο Cloudflare ξεκινά μόνη της μετά την αποστολή και διαρκεί συνήθως 2–3 λεπτά. Η «Κατάσταση δημοσίευσης…» δείχνει πότε ο ιστότοπος είναι δημοσιευμένος.":
    "The build in Cloudflare starts by itself after the push and usually takes 2–3 minutes. “Publish status…” shows when the site is published.",
  "Αυτή η δημοσίευση ανοίγει τον ιστότοπο στο Google (το «Εκτός μηχανών αναζήτησης» είναι ανενεργό).":
    "This publish opens the site to Google (“Hidden from search engines” is off).",
  "Η αποστολή στο GitHub είναι η δημοσίευση: με τη «Δημοσίευση» η υπάρχουσα κατασκευή Cloudflare του ιστότοπου τη δημοσιεύει· κρατά συνήθως 2–3 λεπτά.":
    "The push to GitHub is the publish: with “Publish” the site's existing Cloudflare build publishes it; that usually takes 2–3 minutes.",
  "Η «Νέα κατασκευή» χρειάζεται πρόσβαση στον λογαριασμό Cloudflare του ιστότοπου, την οποία το κλειδί των «Ρυθμίσεων δημοσίευσης…» δεν έχει. Ξεκινήστε την από τον πίνακα του Cloudflare (Workers → ο Worker του ιστότοπου → Builds).":
    "“Build again” needs access to the site's Cloudflare account, which the key in “Publish settings…” does not have. Start it from the Cloudflare dashboard (Workers → the site's Worker → Builds).",
  "Με τη «Λήψη αλλαγών» το έγγραφο σε αυτόν τον υπολογιστή αντικαθίσταται από το περιεχόμενο του δημοσιευμένου ιστότοπου. Η τωρινή τοπική έκδοση κρατιέται στο «Ιστορικό», απ' όπου μπορείτε να την επαναφέρετε.":
    "With “Get changes” the document on this computer is replaced by the published site's content. The current local version is kept in “History”, where you can restore it.",
  "Οι αλλαγές του δημοσιευμένου ιστότοπου είναι τώρα και σε αυτόν τον υπολογιστή. Η προηγούμενη τοπική έκδοση κρατήθηκε στο «Ιστορικό», απ' όπου μπορείτε να την επαναφέρετε.":
    "The published site's changes are now on this computer too. The previous local version was kept in “History”, where you can restore it.",
  "Ο ιστότοπος άλλαξε στο GitHub μετά την τελευταία δημοσίευση ή λήψη από αυτόν τον υπολογιστή: τον δημοσίευσε κάποιος άλλος, π.χ. ένας συνεργάτης από τον δικό του υπολογιστή. Τίποτα δεν στάλθηκε, για να μη χαθούν οι αλλαγές του. Πατήστε «Λήψη αλλαγών» για να έρθει εδώ η δική του έκδοση (η τωρινή τοπική κρατιέται στο «Ιστορικό»), κάντε ξανά τις δικές σας αλλαγές αν χρειάζεται και δημοσιεύστε.":
    "The site changed on GitHub after the last publish or download from this computer: someone else published it, e.g. a colleague from their own computer. Nothing was sent, so their changes are not lost. Press “Get changes” to bring their version here (the current local one is kept in “History”), redo your own changes if needed and publish.",
  "Το αποθετήριο του ιστότοπου στο GitHub δεν έχει αρχείο περιεχομένου (content/content.json), οπότε δεν υπάρχει κάτι να ληφθεί.":
    "The site's repository on GitHub has no content file (content/content.json), so there is nothing to get.",
  "1 αρχείο αλλάζει": "1 file changes",
  "{count} αρχεία αλλάζουν": "{count} files change",
  "{files} (αναθεώρηση {revision}).": "{files} (revision {revision}).",
  "Η υπάρχουσα κατασκευή του ιστότοπου ξεκινά μόνη της μετά την αποστολή.":
    "The site's existing build starts by itself after the push.",
  "Ξεκινά μόνη της μετά την αποστολή.": "It starts by itself after the push.",
  "Περιεχόμενο": "Content",
  "Αποστολή των αλλαγών στο GitHub": "Send the changes to GitHub",
  "Στο αποθετήριο του ιστότοπου ({repo}).": "To the site's repository ({repo}).",
  "Κατασκευή Cloudflare": "Cloudflare build",
  "Χωρίς αλλαγές περιεχομένου.": "No content changes.",
  "Ο δημοσιευμένος ιστότοπος δείχνει παλαιότερη έκδοση· κατασκευάζεται ξανά η τελευταία δημοσίευση.":
    "The published site shows an older version; the latest publish is built again.",
  "Καμία αλλαγή για δημοσίευση.": "No changes to publish.",
  "Λήψη περιεχομένου": "Get content",
  "Κράτημα έκδοσης": "Keep version",
  " 1 εικόνα που άλλαξε στο GitHub αντικαθιστά την τοπική, η οποία κρατιέται στον φάκελο .history του ιστότοπου.":
    " 1 image that changed on GitHub replaces the local one, which is kept in the site's .history folder.",
  " {count} εικόνες που άλλαξαν στο GitHub αντικαθιστούν τις τοπικές, οι οποίες κρατιούνται στον φάκελο .history του ιστότοπου.":
    " {count} images that changed on GitHub replace the local ones, which are kept in the site's .history folder.",
  "Η έκδοση {slice} του δημοσιευμένου ιστότοπου γίνεται το έγγραφο αυτού του υπολογιστή, μαζί με τις νέες εικόνες του.{replacedFilesDetail}":
    "The published site's version {slice} becomes this computer's document, with its new images.{replacedFilesDetail}",
  "Η τωρινή τοπική έκδοση μπορεί να επανέλθει από το «Ιστορικό».":
    "The current local version can be restored from “History”.",
  "Αναθεώρηση {revision}.{importedMediaDetail}": "Revision {revision}.{importedMediaDetail}",
  " 1 νέο αρχείο εικόνας από τον ιστότοπο.": " 1 new image file from the site.",
  " {count} νέα αρχεία εικόνων από τον ιστότοπο.": " {count} new image files from the site.",

  // publish/site-repo.ts
  "Το αποθετήριο GitHub αυτού του ιστότοπου υπάρχει ήδη, αλλά είναι δημόσιο. Ο επεξεργαστής δεν δημοσιεύει ούτε στέλνει αντίγραφα ασφαλείας σε δημόσιο αποθετήριο. Κάντε το ιδιωτικό στο GitHub (Settings → General → Danger Zone → Change visibility) και δοκιμάστε ξανά.":
    "The site's GitHub repository already exists, but it is public. The editor does not publish or send backups to a public repository. Make it private on GitHub (Settings → General → Danger Zone → Change visibility) and try again.",
  "Το αποθετήριο {repo} δεν βρέθηκε στο GitHub με τον λογαριασμό που είναι ενεργός σε αυτόν τον υπολογιστή, οπότε δεν στάλθηκε τίποτα σε αυτό. Ελέγξτε ότι υπάρχει και ότι ο λογαριασμός έχει πρόσβαση σε αυτό, και δοκιμάστε ξανά.":
    "The repository {repo} was not found on GitHub with the account that is active on this computer, so nothing was sent to it. Check that it exists and that the account has access to it, and try again.",
  "Το αποθετήριο GitHub {repo} ανήκει σε άλλον ιστότοπο με το ίδιο όνομα φακέλου, για παράδειγμα σε έναν ιστότοπο που διαγράφηκε από αυτόν τον υπολογιστή αλλά είναι ακόμη δημοσιευμένος. Ο επεξεργαστής δεν στέλνει τίποτα σε αυτό. Αν πρόκειται για νέο ιστότοπο, δημιουργήστε τον με άλλο όνομα φακέλου· αν είναι ο ίδιος ιστότοπος, φέρτε τον με «Επαναφορά από GitHub…».":
    "The GitHub repository {repo} belongs to another site with the same folder name, for example a site that was deleted from this computer but is still published. The editor sends nothing to it. If this is a new site, create it with a different folder name; if it is the same site, bring it here with “Restore from GitHub…”.",

  // publish/site-rollback.ts
  "Το περιεχόμενο σε αυτόν τον υπολογιστή δεν αλλάζει. Ο δημοσιευμένος ιστότοπος θα δείχνει την παλαιότερη έκδοση μέχρι την επόμενη «Δημοσίευση». Η παλαιότερη έκδοση επανέρχεται όπως ήταν, μαζί με τη ρύθμιση «Εκτός μηχανών αναζήτησης» που είχε τότε.":
    "The content on this computer does not change. The published site will show the older version until the next “Publish”. The older version comes back as it was, with the “Hidden from search engines” setting it had then.",
  "Μια κατασκευή του ιστότοπου τρέχει αυτή τη στιγμή στο Cloudflare και, όταν τελειώσει, θα αντικαθιστούσε την έκδοση που θα επιλέγατε. Τίποτα δεν άλλαξε· επιλέξτε ξανά «Επαναφορά έκδοσης…» σε λίγα λεπτά, όταν τελειώσει.":
    "A build of the site is running in Cloudflare right now and, when it finishes, it would replace the version you would choose. Nothing was changed; choose “Restore version…” again in a few minutes, when it finishes.",
  "Η έκδοση που επιλέξατε δεν υπάρχει πια στο Cloudflare. Ανοίξτε ξανά την «Επαναφορά έκδοσης…» και διαλέξτε από τη λίστα.":
    "The version you chose no longer exists in Cloudflare. Open “Restore version…” again and choose from the list.",
  "Έκδοση {number}": "Version {number}",
  "Έκδοση": "Version",
  "της {date}": "of {date}",
  "Επαναφορά έκδοσης": "Restore version",

  // publish/site-status.ts
  "Η τελευταία κατασκευή του ιστότοπου στο Cloudflare απέτυχε, οπότε ο δημοσιευμένος ιστότοπος δείχνει ακόμη την προηγούμενη έκδοση. Ο λόγος φαίνεται στα αρχεία κατασκευής του Worker στο Cloudflare· διορθώστε τον και πατήστε «Νέα κατασκευή».":
    "The site's latest build in Cloudflare failed, so the published site still shows the previous version. The reason is in the Worker's build logs in Cloudflare; fix it and press “Build again”.",
  "Η τελευταία κατασκευή του ιστότοπου στο Cloudflare διακόπηκε πριν τελειώσει, οπότε ο δημοσιευμένος ιστότοπος δείχνει ακόμη την προηγούμενη έκδοση. Πατήστε «Νέα κατασκευή» για να ξεκινήσει πάλι, με την ίδια δημοσίευση.":
    "The site's latest build in Cloudflare stopped before it finished, so the published site still shows the previous version. Press “Build again” to start it once more, with the same publish.",
  "Ο ιστότοπος σημειώνεται «Κρυφός από το κοινό», αλλά είναι ακόμη προσβάσιμος: η διεύθυνση workers.dev ή ένας τομέας του απαντά ξανά, πιθανόν από μια κατασκευή που τελείωσε αργότερα. Επιλέξτε ξανά «Απόκρυψη από το κοινό…» από το μενού ⋯ του ιστότοπου για να κλείσει.":
    "The site is marked “Hidden from the public”, but it is still reachable: its workers.dev address or a domain answers again, probably from a build that finished later. Choose “Hide from the public…” again from the site's ⋯ menu to close it.",
  "Ο δημοσιευμένος ιστότοπος δείχνει την έκδοση {slice}, όχι την τελευταία δημοσίευση από εδώ ({publishedSlice}). Αν στο αποθετήριο στάλθηκε στο μεταξύ άλλη αλλαγή, αυτό είναι αναμενόμενο και διορθώνεται με την επόμενη «Δημοσίευση»· αλλιώς η κατασκευή στο Cloudflare απέτυχε — ο λόγος φαίνεται στις κατασκευές (Builds) του Worker στον πίνακα του Cloudflare.":
    "The published site shows version {slice}, not the latest publish from here ({publishedSlice}). If another change was pushed to the repository in the meantime, this is expected and the next “Publish” fixes it; otherwise the build in Cloudflare failed — the reason is in the Worker's builds (Builds) in the Cloudflare dashboard.",
  "Ο δημοσιευμένος ιστότοπος δεν απάντησε με την έκδοσή του (/build-info.json), οπότε δεν είναι γνωστό αν δείχνει την τελευταία δημοσίευση. Ελέγξτε ότι ανοίγει και δοκιμάστε ξανά σε λίγο.":
    "The published site did not answer with its version (/build-info.json), so it is not known whether it shows the latest publish. Check that it opens and try again in a moment.",

  "Ο έλεγχος των σελίδων μετά τη δημοσίευση θα γίνει μετά την επόμενη «Δημοσίευση», γιατί υπάρχουν αλλαγές που δεν έχουν δημοσιευτεί ακόμη.":
    "The check of the pages after publishing will run after the next “Publish”, because there are changes that are not published yet.",

  // publish/store-fonts.ts
  "Γραμματοσειρές που αποθηκεύονται τώρα στον ιστότοπο: {families}. Η κατασκευή του δεν θα τις ζητά από το Google.":
    "Fonts stored in the site now: {families}. Its build will no longer ask Google for them.",
  "Γραμματοσειρές που δεν αποθηκεύτηκαν στον ιστότοπο (δεν κατέβηκαν από το Google): {families}. Η κατασκευή θα τις κατεβάσει η ίδια, όπως πριν· η επόμενη δημοσίευση ή αναβάθμιση θα δοκιμάσει ξανά.":
    "Fonts not stored in the site (they did not download from Google): {families}. The build will download them itself, as before; the next publish or upgrade tries again.",

  // publish/test-images.ts
  "υπηρεσία «{name}»": "service “{name}”",
  "Δοκιμαστικές εικόνες σε 1 θέση: {list}.": "Test images in 1 place: {list}.",
  "Δοκιμαστικές εικόνες σε {count} θέσεις: {list}.": "Test images in {count} places: {list}.",

  // publish/types.ts
  "υπάρχει ήδη": "already exists",
  "θα δημιουργηθεί": "will be created",
  "χρειάζεται εσάς": "needs you",
  "σε εξέλιξη": "in progress",
  "έγινε": "done",
  "απέτυχε": "failed",
  "παραλείφθηκε": "skipped",
  "έχει ήδη γίνει": "already done",
  "θα γίνει": "will be done",
  "Μόνο στον υπολογιστή": "Only on this computer",
  "Κατασκευάζεται…": "Building…",
  "Αποτυχία δημοσίευσης": "Publish failed",
  "Κρυφός από το κοινό": "Hidden from the public",
  "Μη δημοσιευμένες αλλαγές": "Unpublished changes",
  "Δημοσιευμένη παλαιότερη έκδοση": "Older version published",

  // publish/engine-ci.ts
  "Δεν ήταν δυνατό να διαβαστεί ο αυτόματος έλεγχος (CI) της μηχανής στο GitHub. Τίποτα δεν άλλαξε. Ελέγξτε την πρόσβαση στο internet και τον λογαριασμό GitHub και δοκιμάστε ξανά.":
    "The engine's automatic check (CI) on GitHub could not be read. Nothing was changed. Check the internet access and GitHub account and try again.",
  "Η μηχανή δεν είναι συνδεδεμένη με αποθετήριο GitHub, οπότε δεν φαίνεται αν πέρασε τον αυτόματο έλεγχο (CI). Τίποτα δεν άλλαξε.":
    "The engine is not linked to a GitHub repository, so it cannot be seen whether it passed the automatic check (CI). Nothing was changed.",
  "Ο αυτόματος έλεγχος (CI) της μηχανής {sha7} στο GitHub τρέχει ακόμη. Τίποτα δεν άλλαξε. Δοκιμάστε ξανά όταν τελειώσει (περίπου 6 λεπτά).":
    "The automatic check (CI) of engine {sha7} on GitHub is still running. Nothing was changed. Try again when it finishes (about 6 minutes).",
  "Ο αυτόματος έλεγχος (CI) της μηχανής {sha7} στο GitHub απέτυχε, οπότε η αναβάθμιση δεν γίνεται. Τίποτα δεν άλλαξε. Διορθώστε τη μηχανή και δοκιμάστε ξανά.":
    "The automatic check (CI) of engine {sha7} on GitHub failed, so the upgrade does not run. Nothing was changed. Fix the engine and try again.",
  "Η μηχανή {sha7} δεν έχει περάσει ακόμη τον αυτόματο έλεγχο (CI) στο GitHub, οπότε η αναβάθμιση δεν γίνεται. Τίποτα δεν άλλαξε. Δοκιμάστε ξανά όταν περάσει.":
    "Engine {sha7} has not passed the automatic check (CI) on GitHub yet, so the upgrade does not run. Nothing was changed. Try again once it passes.",

  // publish/upgrade.ts
  "Κάθε αναβάθμιση κατασκευάζεται πρώτα σε αυτόν τον υπολογιστή (λίγα λεπτά· αν αποτύχει, δεν στέλνεται τίποτα) και μετά ξεκινά νέα κατασκευή του ιστότοπου στο Cloudflare: συνήθως 2–3 λεπτά κατασκευής ανά ιστότοπο.":
    "Every upgrade is first built on this computer (a few minutes; if that fails, nothing is sent) and then starts a new build of the site in Cloudflare: usually 2–3 minutes of building per site.",
  // publish/site-build.ts
  "Η νέα έκδοση δεν μπορεί να κατασκευαστεί σε αυτόν τον υπολογιστή, γιατί λείπουν αρχεία της μηχανής. Τίποτα δεν στάλθηκε. Ζητήστε από τον τεχνικό σας να επαναφέρει την εγκατάσταση της Restoria και δοκιμάστε ξανά.":
    "The new version cannot be built on this computer because some engine files are missing. Nothing was sent. Ask your technician to restore the Restoria installation and try again.",
  "Η νέα έκδοση δεν μπορεί να κατασκευαστεί σε αυτόν τον υπολογιστή, γιατί λείπει ένα πρόγραμμα που χρειάζεται η κατασκευή. Τίποτα δεν στάλθηκε. Κλείστε τον επεξεργαστή, ανοίξτε τον ξανά από το εικονίδιο «Restoria» και δοκιμάστε ξανά· αν επαναληφθεί, ζητήστε από τον τεχνικό σας να το φτιάξει.":
    "The new version cannot be built on this computer because a program the build needs is missing. Nothing was sent. Close the editor, open it again from the “Restoria” icon and try again; if it happens again, ask your technician to fix it.",
  "Η νέα έκδοση του ιστότοπου δεν κατασκευάστηκε σε αυτόν τον υπολογιστή, οπότε δεν στάλθηκε τίποτα και ο δημοσιευμένος ιστότοπος δεν άλλαξε. Διορθώστε τη μηχανή ή το περιεχόμενο και δοκιμάστε ξανά. Οι τελευταίες γραμμές της κατασκευής:":
    "The site's new version did not build on this computer, so nothing was sent and the published site did not change. Fix the engine or the content and try again. The build's last lines:",
  "Η αναβάθμιση σταμάτησε επειδή μια εντολή git απέτυχε σε αυτόν τον υπολογιστή. Ο δημοσιευμένος ιστότοπος δεν άλλαξε. Δείτε το «Αρχείο ενεργειών…» και δοκιμάστε ξανά.":
    "The upgrade stopped because a git command failed on this computer. The published site was not changed. Look at the “Activity log…” and try again.",
  "Το GitHub δεν έδωσε το αποθετήριο του ιστότοπου. Ο δημοσιευμένος ιστότοπος δεν άλλαξε. Ελέγξτε την πρόσβαση στο internet και δοκιμάστε ξανά.":
    "GitHub did not return the site's repository. The published site was not changed. Check the internet access and try again.",
  "Δεν ήταν δυνατό να ελεγχθεί η μηχανή με το GitHub. Τίποτα δεν άλλαξε. Ελέγξτε την πρόσβαση στο internet και δοκιμάστε ξανά.":
    "The engine could not be checked with GitHub. Nothing was changed. Check the internet access and try again.",
  "Το αποθετήριο του ιστότοπου στο GitHub είναι ακόμη άδειο. Ολοκληρώστε πρώτα την «Πρώτη δημοσίευση…».":
    "The site's repository on GitHub is still empty. Finish “First publish…” first.",
  "Οι ρυθμίσεις Cloudflare του ιστότοπου (wrangler.jsonc) δεν μπόρεσαν να δημιουργηθούν από τη νέα μηχανή. Η αναβάθμιση σταμάτησε πριν αλλάξει οτιδήποτε στον δημοσιευμένο ιστότοπο.":
    "The site's Cloudflare settings (wrangler.jsonc) could not be created from the new engine. The upgrade stopped before changing anything on the published site.",
  "Οι ρυθμίσεις Cloudflare του ιστότοπου (wrangler.jsonc) δεν διαβάζονται, οπότε δεν είναι γνωστό τι θα άλλαζε η αναβάθμιση. Σταμάτησε πριν αλλάξει οτιδήποτε στον δημοσιευμένο ιστότοπο.":
    "The site's Cloudflare settings (wrangler.jsonc) cannot be read, so it is not known what the upgrade would change. It stopped before changing anything on the published site.",
  "… και {more} ακόμη αλλαγές στο wrangler.jsonc.": "… and {more} more changes in wrangler.jsonc.",
  "wrangler.jsonc {path}: προστίθεται — {value}": "wrangler.jsonc {path}: added — {value}",
  "wrangler.jsonc {path}: αφαιρείται — ο επεξεργαστής /admin καταργήθηκε":
    "wrangler.jsonc {path}: removed — the /admin editor was retired",
  "Το wrangler.jsonc του ιστότοπου έχει ρυθμίσεις που δεν έχει η νέα μηχανή ({named}). Η αναβάθμιση θα τις έσβηνε από τον δημοσιευμένο ιστότοπο, οπότε σταμάτησε πριν αλλάξει οτιδήποτε. Η αναβάθμιση αυτού του ιστότοπου γίνεται με το χέρι από τον προγραμματιστή, ώστε να κρατηθούν.":
    "The site's wrangler.jsonc has settings that the new engine does not have ({named}). The upgrade would erase them from the published site, so it stopped before changing anything. This site's upgrade is done by hand by the developer, so they are kept.",
  "Το περιεχόμενο του ιστότοπου δεν ταιριάζει με τη νέα έκδοση της μηχανής (πεδίο: {field}). Η αναβάθμιση σταμάτησε πριν αλλάξει οτιδήποτε στον δημοσιευμένο ιστότοπο. Διορθώστε το περιεχόμενο και δοκιμάστε ξανά.":
    "The site's content does not match the new engine version (field: {field}). The upgrade stopped before changing anything on the published site. Fix the content and try again.",
  "Δεν είναι γνωστό πόσες αλλαγές πίσω είναι η μηχανή του ιστότοπου.":
    "It is not known how many changes behind the site's engine is.",
  "Η μηχανή του ιστότοπου είναι 1 αλλαγή πίσω.": "The site's engine is 1 change behind.",
  "Η μηχανή του ιστότοπου είναι {behind} αλλαγές πίσω.": "The site's engine is {behind} changes behind.",
  "Έλεγχος μηχανής": "Engine check",
  "Η μηχανή Restoria {sha7} είναι ίδια με αυτή στο GitHub.": "The Restoria engine {sha7} is the same as the one on GitHub.",
  "Ο ιστότοπος έχει ήδη την έκδοση {sha7} της μηχανής. Δεν χρειάζεται αναβάθμιση.":
    "The site already has engine version {sha7}. No upgrade is needed.",
  "Αρχεία μηχανής": "Engine files",
  "Καταχώριση «{upgradeCommitPrefix}{sha7}» στο {repo}.": "Commit “{upgradeCommitPrefix}{sha7}” in {repo}.",
  "Στάλθηκε η καταχώριση {short}· η κατασκευή ξεκίνησε.": "The commit {short} was sent; the build has started.",

  // publish/publish-checkout.ts — the form recipient
  "Το wrangler.jsonc του ιστότοπου δεν έχει τη σύνδεση αποστολής φόρμας (FORM_EMAIL), οπότε ο παραλήπτης της φόρμας δεν μπορεί να γραφτεί και η δημοσίευση δεν έγινε. Αφαιρέστε το «Παραλήπτης φόρμας» ή προσθέστε τη σύνδεση send_email στο αρχείο.":
    "The site's wrangler.jsonc has no form sending binding (FORM_EMAIL), so the form recipient cannot be written and nothing was published. Remove “Form recipient” or add the send_email binding to the file.",
  "Ο παραλήπτης της φόρμας γίνεται {address}.": "The form recipient becomes {address}.",
  "Ο παραλήπτης της φόρμας δεν μπόρεσε να γραφτεί στις ρυθμίσεις του ιστότοπου (δεν είναι έγκυρη διεύθυνση email), οπότε η δημοσίευση δεν έγινε. Διορθώστε το «Παραλήπτης φόρμας» στις «Ρυθμίσεις ιστότοπου» → «Φόρμες» → «Φόρμα επικοινωνίας».":
    "The form recipient could not be written into the site's settings (it is not a valid email address), so nothing was published. Correct “Form recipient” in “Site settings” → “Forms” → “Contact form”.",
  // publish/working-copy.ts
  "Το αρχείο ρυθμίσεων wrangler.jsonc της μηχανής δεν έχει τη μορφή που περιμένει ο επεξεργαστής, οπότε ο ιστότοπος δεν ετοιμάστηκε. Ελέγξτε ότι ο φάκελος Restoria είναι ενημερωμένος.":
    "The engine's wrangler.jsonc settings file is not in the format the editor expects, so the site was not prepared. Check that the Restoria folder is up to date.",
  "Ο επεξεργαστής προσπάθησε να εκτελέσει πρόγραμμα που δεν επιτρέπεται στη δημοσίευση. Πρόκειται για σφάλμα του επεξεργαστή· τίποτα δεν εκτελέστηκε.":
    "The editor tried to run a program that publishing does not allow. This is an editor bug; nothing was run.",

  // lib/brevo-key-copy.ts
  "Κλειδί Brevo": "Brevo key",
  "Αποθηκεύεται…": "Saving…",
  "Το κλειδί με το οποίο ο ιστότοπος προσθέτει τους νέους συνδρομητές του newsletter στον λογαριασμό Brevo του πελάτη. Αποθηκεύεται μόνο στον Worker του ιστότοπου στο Cloudflare, όχι σε αυτόν τον υπολογιστή, και δεν εμφανίζεται ποτέ ξανά. Μαζί προστίθεται ο έλεγχος Turnstile, που κρατά τα bots έξω από τη φόρμα. Για φόρμα επικοινωνίας χωρίς newsletter: «Μόνο έλεγχος Turnstile», χωρίς κλειδί.":
    "The key the site uses to add new newsletter subscribers to the client's Brevo account. It is stored only in the site's Worker in Cloudflare, not on this computer, and is never shown again. The Turnstile check, which keeps bots out of the form, is added with it. For a contact form without a newsletter: “Turnstile check only”, with no key.",
  "Στο Brevo: όνομα λογαριασμού (πάνω δεξιά) → SMTP & API → API Keys → Generate a new API key. Αρχίζει με xkeysib-. Επικολλήστε το ολόκληρο.":
    "In Brevo: account name (top right) → SMTP & API → API Keys → Generate a new API key. It starts with xkeysib-. Paste all of it.",
  "Ο ιστότοπος έχει ήδη κλειδί Brevo. Επικολλήστε νέο μόνο για να το αντικαταστήσετε.":
    "The site already has a Brevo key. Paste a new one only to replace it.",
  "Ο ιστότοπος έχει κλειδί Brevo αλλά όχι έλεγχο Turnstile κατά των bots. Επικολλήστε ξανά το κλειδί για να προστεθεί.":
    "The site has a Brevo key but no Turnstile check against bots. Paste the key again to add it.",
  "Το κλειδί και ο έλεγχος Turnstile αποθηκεύτηκαν στον ιστότοπο. Ισχύουν αμέσως, χωρίς νέα δημοσίευση· κάντε μία δοκιμαστική εγγραφή με δικό σας email.":
    "The key and the Turnstile check were saved on the site. They work at once, with no new publish; make a test sign-up with your own email.",
  "Το κλειδί και ο έλεγχος Turnstile αποθηκεύτηκαν. Πατήστε «Δημοσίευση» για να εμφανιστεί ο έλεγχος στη φόρμα· μετά κάντε μία δοκιμαστική εγγραφή με δικό σας email.":
    "The key and the Turnstile check were saved. Choose “Publish” so the form shows the check; then make a test sign-up with your own email.",
  "Πρώτα συνδέστε έναν τομέα: «Σύνδεση τομέα…». Ο έλεγχος Turnstile κατά των bots δένεται με αυτόν. Το κλειδί Brevo δεν αποθηκεύτηκε.":
    "Connect a domain first: “Connect domain…”. The Turnstile check against bots is tied to it. The Brevo key was not saved.",

  // publish/turnstile-widget.ts and publish/checks.ts (plan 45, B-09)
  "Το Cloudflare δεν έδωσε το μυστικό κλειδί του ελέγχου Turnstile, οπότε το κλειδί Brevo δεν αποθηκεύτηκε. Δοκιμάστε ξανά σε λίγο.":
    "Cloudflare did not give the Turnstile check's secret key, so the Brevo key was not saved. Try again in a while.",
  "Η φόρμα newsletter δεν έχει έλεγχο Turnstile κατά των bots, οπότε bots θα μπορούσαν να στέλνουν email επιβεβαίωσης από τον λογαριασμό Brevo του πελάτη. Στην αρχική σελίδα της Restoria ανοίξτε το μενού ⋯ του ιστότοπου → «Κλειδί Brevo…», επικολλήστε το κλειδί και δημοσιεύστε ξανά.":
    "The newsletter form has no Turnstile check against bots, so bots could send confirmation emails from the client's Brevo account. On Restoria's home page open the site's ⋯ menu → “Brevo key…”, paste the key and publish again.",
  "Η «Αποστολή φορμών» είναι ενεργή, αλλά ο ιστότοπος δεν έχει ακόμη έλεγχο κατά των spam· η φόρμα επικοινωνίας εμφανίζεται ανενεργή και δεν στέλνει μηνύματα. Στην αρχική σελίδα της Restoria ανοίξτε το μενού ⋯ του ιστότοπου → «Κλειδί Brevo…» → «Μόνο έλεγχος Turnstile» (δεν χρειάζεται κλειδί Brevo) και δημοσιεύστε ξανά.":
    "“Send forms” is on, but the site has no spam check yet; the contact form shows as inactive and sends no messages. On the Restoria home page open the site's ⋯ menu → “Brevo key…” → “Turnstile check only” (no Brevo key needed) and publish again.",
  "Ο ιστότοπος έχει φόρμα ή newsletter, αλλά δεν έχει επιβεβαιωθεί ότι το Turnstile είναι έτοιμο: το widget πρέπει να έχει ως hostnames {hosts} και ο Worker του πελάτη το μυστικό TURNSTILE_SECRET_KEY. Χωρίς αυτά οι εγγραφές και τα μηνύματα δεν ελέγχονται κατά των bots ή το widget δείχνει σφάλμα 110200. Ακολουθήστε το βήμα «Έλεγχος κατά των spam (Turnstile)» στον «Οδηγό παράδοσης…» και επιβεβαιώστε το εκεί· η δημοσίευση δεν εμποδίζεται.":
    "The site has a form or a newsletter, but it is not confirmed that Turnstile is ready: the widget must list the hostnames {hosts} and the client's Worker must hold the secret TURNSTILE_SECRET_KEY. Without them sign-ups and messages are not checked against bots, or the widget shows error 110200. Follow the “Spam check (Turnstile)” step in the “Handover guide…” and confirm it there; publishing is not blocked.",
  "Ο ιστότοπος έχει φόρμα ή newsletter και το Turnstile είχε επιβεβαιωθεί, αλλά η διεύθυνση {hosts} δεν ήταν τότε στα hostnames του widget. Προσθέστε την στο widget (Cloudflare → Application security → Turnstile → το widget → Hostname Management) και επιβεβαιώστε ξανά το βήμα «Έλεγχος κατά των spam (Turnstile)» στον «Οδηγό παράδοσης…»· η δημοσίευση δεν εμποδίζεται.":
    "The site has a form or a newsletter and Turnstile was confirmed, but the address {hosts} was not among the widget's hostnames then. Add it to the widget (Cloudflare → Application security → Turnstile → the widget → Hostname Management) and confirm the “Spam check (Turnstile)” step in the “Handover guide…” again; publishing is not blocked.",
  "Ο ιστότοπος έχει φόρμα ή newsletter και το Turnstile είχε επιβεβαιωθεί, αλλά οι διευθύνσεις {hosts} δεν ήταν τότε στα hostnames του widget. Προσθέστε τις στο widget (Cloudflare → Application security → Turnstile → το widget → Hostname Management) και επιβεβαιώστε ξανά το βήμα «Έλεγχος κατά των spam (Turnstile)» στον «Οδηγό παράδοσης…»· η δημοσίευση δεν εμποδίζεται.":
    "The site has a form or a newsletter and Turnstile was confirmed, but the addresses {hosts} were not among the widget's hostnames then. Add them to the widget (Cloudflare → Application security → Turnstile → the widget → Hostname Management) and confirm the “Spam check (Turnstile)” step in the “Handover guide…” again; publishing is not blocked.",
  // «Μόνο έλεγχος Turnstile» (RS-TURNSTILE-NO-BREVO)
  "Μόνο έλεγχος Turnstile": "Turnstile check only",
  "Δημιουργείται…": "Creating…",
  "Για ιστότοπο με φόρμα επικοινωνίας και χωρίς newsletter: δημιουργεί τον έλεγχο Turnstile κατά των bots στο Cloudflare του πελάτη (ή βρίσκει τον υπάρχοντα) χωρίς κλειδί Brevo.":
    "For a site with a contact form and no newsletter: creates the Turnstile check against bots in the client's Cloudflare account (or finds the existing one), with no Brevo key.",
  "Ο ιστότοπος έχει έλεγχο Turnstile κατά των bots, αλλά όχι κλειδί Brevo, οπότε η εγγραφή στο newsletter δεν λειτουργεί.":
    "The site has a Turnstile check against bots but no Brevo key, so newsletter sign-up does not work.",
  "Ο έλεγχος Turnstile ήταν ήδη αποθηκευμένος στον ιστότοπο. Αν δεν έχετε δημοσιεύσει από τότε, πατήστε «Δημοσίευση».":
    "The Turnstile check was already saved on the site. If you have not published since, choose “Publish”.",
  "Το κλειδί Brevo και το «Μόνο έλεγχος Turnstile» είναι δύο ξεχωριστές ενέργειες· στείλτε μόνο το ένα. Δεν έγινε καμία αλλαγή.":
    "The Brevo key and “Turnstile check only” are two separate actions; send only one. Nothing was changed.",
  "Ο ιστότοπος δεν έχει ακόμη κλειδί Brevo, οπότε η εγγραφή στο newsletter δεν λειτουργεί. Δεν έχει ούτε έλεγχο Turnstile.":
    "The site has no Brevo key yet, so newsletter sign-up does not work. It has no Turnstile check either.",
  "Ο έλεγχος Turnstile αποθηκεύτηκε. Πατήστε «Δημοσίευση» για να εμφανιστεί στη φόρμα επικοινωνίας· μετά κάντε μία δοκιμαστική αποστολή με δικό σας email.":
    "The Turnstile check was saved. Choose “Publish” so the contact form shows it; then make a test send with your own email.",
  "Πρώτα συνδέστε έναν τομέα: «Σύνδεση τομέα…». Ο έλεγχος Turnstile κατά των bots δένεται με αυτόν. Ο έλεγχος δεν δημιουργήθηκε.":
    "Connect a domain first: “Connect domain…”. The Turnstile check against bots is tied to it. The check was not created.",
  "Το Cloudflare δεν έδωσε το μυστικό κλειδί του ελέγχου Turnstile, οπότε ο έλεγχος δεν αποθηκεύτηκε. Δοκιμάστε ξανά σε λίγο.":
    "Cloudflare did not give the Turnstile check's secret key, so the check was not saved. Try again in a while.",
  "Επικολλήστε πρώτα το κλειδί Brevo.": "Paste the Brevo key first.",
  "Αυτό δεν μοιάζει με κλειδί Brevo: ένα κλειδί αρχίζει με xkeysib- και δεν έχει κενά. Αντιγράψτε το ξανά από το Brevo (SMTP & API → API Keys).":
    "This does not look like a Brevo key: a key starts with xkeysib- and has no spaces. Copy it again from Brevo (SMTP & API → API Keys).",

  // lib/bulk-upgrade.ts
  "«{name}»: δεν ελέγχθηκε ακόμη.": "“{name}”: not checked yet.",
  "«{name}»: αναβαθμίστηκε· κατασκευάζεται στο Cloudflare…": "“{name}”: upgraded; building in Cloudflare…",
  "«{name}»: αναβαθμίστηκε και είναι δημοσιευμένος.": "“{name}”: upgraded and published.",
  "«{name}»: η νέα έκδοση δεν δημοσιεύτηκε. {message}": "“{name}”: the new version was not published. {message}",
  "Μικρή παύση πριν από τον επόμενο ιστότοπο…": "A short pause before the next site…",
  "Το GitHub ζήτησε να περιμένουμε (όριο αιτημάτων). Η αναβάθμιση συνεχίζει μόνη της σε περίπου {minutes} λεπτά…":
    "GitHub asked us to wait (request limit). The upgrade goes on by itself in about {minutes} minutes…",
  "Το GitHub ζήτησε να περιμένουμε (όριο αιτημάτων). Η αναβάθμιση συνεχίζει μόνη της σε λιγότερο από ένα λεπτό…":
    "GitHub asked us to wait (request limit). The upgrade goes on by itself in less than a minute…",
  "Η πρώτη ομάδα ({count} ιστότοποι) κατασκευάζεται στο Cloudflare· οι υπόλοιποι αναβαθμίζονται μόλις δημοσιευτεί…":
    "The first group ({count} sites) is building in Cloudflare; the others are upgraded once it is published…",
  "Αναμονή: {count} ιστότοποι κατασκευάζονται στο Cloudflare…": "Waiting: {count} sites are building in Cloudflare…",
  "Η αναβάθμιση ολοκληρώθηκε.": "The upgrade is finished.",
  "Ο έλεγχος ολοκληρώθηκε· τίποτα δεν άλλαξε ακόμη.": "The check is finished; nothing has changed yet.",
  "Η αναβάθμιση σταμάτησε. Με τη «Συνέχεια» προχωρά από εκεί που έμεινε.":
    "The upgrade stopped. “Continue” goes on from where it left off.",
  "Η αναβάθμιση σταματά μετά τον τρέχοντα ιστότοπο…": "The upgrade stops after the current site…",
  "Ελέγχθηκαν {checked} από {total}.": "Checked {checked} of {total}.",
  "Δημοσιευμένοι: {live} · Κατασκευάζονται: {building} · Σε αναμονή: {ready} · Απέτυχαν: {failed}":
    "Published: {live} · Building: {building} · Waiting: {ready} · Failed: {failed}",

  // publish/upgrade-queue.ts
  "Η αναβάθμιση σταμάτησε μόνη της: η νέα έκδοση ενός ιστότοπου δεν δημοσιεύτηκε (δείτε τη γραμμή του παρακάτω). Οι επόμενοι ιστότοποι δεν άλλαξαν. Διορθώστε την αιτία και πατήστε «Συνέχεια».":
    "The upgrade stopped by itself: the new version of a site was not published (see its line below). The next sites did not change. Fix the cause and press “Continue”.",
  "Ο δημοσιευμένος ιστότοπος δεν δείχνει τη νέα έκδοση, αν και πέρασε ο χρόνος μιας κατασκευής. Ανοίξτε την «Κατάσταση δημοσίευσης…» του ιστότοπου.":
    "The published site does not show the new version, although a build's time has passed. Open the site's “Publish status…”.",
  "Η μηχανή Restoria άλλαξε μετά τον έλεγχο, οπότε τα σχέδια των ιστότοπων δεν ισχύουν πια. Πατήστε «Νέος έλεγχος».":
    "The Restoria engine changed after the check, so the sites' plans no longer hold. Press “New check”.",
  "Η αναβάθμιση σταμάτησε επειδή έκλεισε ο επεξεργαστής. Πατήστε «Συνέχεια» για να προχωρήσει από εκεί που έμεινε.":
    "The upgrade stopped because the editor closed. Press “Continue” to go on from where it left off.",
  "Η αναβάθμιση σταμάτησε μόνη της: η νέα έκδοση ενός ιστότοπου δεν κατασκευάστηκε σε αυτόν τον υπολογιστή (δείτε τη γραμμή του παρακάτω) και δεν στάλθηκε. Διορθώστε την αιτία και πατήστε «Συνέχεια».":
    "The upgrade stopped by itself: the new version of a site did not build on this computer (see its line below) and was not sent. Fix the cause and press “Continue”.",
  "Η αναβάθμιση σταμάτησε μόνη της: ένας ιστότοπος του δείγματος δεν μπόρεσε να ελεγχθεί (δείτε τη γραμμή του παρακάτω) και δεν στέλνεται τίποτα άλλο. Διορθώστε την αιτία και πατήστε «Συνέχεια».":
    "The upgrade stopped by itself: a sample site could not be checked (see its line below) and nothing more is sent. Fix the cause and press “Continue”.",
  "Η αναβάθμιση σταμάτησε μόνη της: κανένας ιστότοπος του δείγματος δεν ελέγχθηκε και δημοσιεύτηκε, οπότε οι υπόλοιποι δεν στέλνονται. Διορθώστε την αιτία και πατήστε «Νέος έλεγχος».":
    "The upgrade stopped by itself: no sample site was checked and published, so the others are not sent. Fix the cause and press “New check”.",
  "Η «Αναβάθμιση όλων…» ήδη προχωρά. Πατήστε πρώτα «Διακοπή».":
    "“Upgrade all…” is already running. Press “Stop” first.",
  "Ο έλεγχος των ιστότοπων δεν έχει τελειώσει· ανοίξτε ξανά την «Αναβάθμιση όλων…».":
    "The check of the sites is not finished; open “Upgrade all…” again.",
  "Ο τοπικός επεξεργαστής δεν δέχτηκε το αίτημα της αναβάθμισης. Φορτώστε ξανά τη σελίδα.":
    "The local editor did not accept the upgrade request. Reload the page.",

  // lib/client-form.ts
  "Δευ–Παρ 09:00–17:00": "Mon–Fri 09:00–17:00",
  "Δευ–Παρ 09:00–14:00 & 17:00–21:00": "Mon–Fri 09:00–14:00 & 17:00–21:00",
  "Δευ–Παρ 09:00–14:00": "Mon–Fri 09:00–14:00",
  "Δευ, Τετ, Παρ 09:00–14:00 · Τρι, Πεμ 17:00–21:00": "Mon, Wed, Fri 09:00–14:00; Tue, Thu 17:00–21:00",
  "Αποθηκεύεται όπως το γράψατε.": "It is saved as you wrote it.",
  "Το ΑΦΜ έχει {vatDigits} ψηφία. {keptAsTyped}": "The Tax ID (ΑΦΜ) has {vatDigits} digits. {keptAsTyped}",
  "Το ΑΦΜ δεν φαίνεται σωστό (το τελευταίο ψηφίο δεν ταιριάζει). {keptAsTyped}":
    "The Tax ID (ΑΦΜ) does not look right (the last digit does not match). {keptAsTyped}",
  "Ο αριθμός ΓΕΜΗ έχει συνήθως 12 ψηφία (μόνο αριθμοί). {keptAsTyped}":
    "The GEMI number (ΓΕΜΗ) usually has 12 digits (numbers only). {keptAsTyped}",
  "Γράψτε το όνομα του ιατρού, π.χ. Δρ. Ελένη Ιωαννίδου.": "Write the doctor's name, e.g. Dr. Eleni Ioannidou.",
  "Διαλέξτε την ειδικότητα.": "Choose the specialty.",
  "Γράψτε την ειδικότητα στα ελληνικά.": "Write the specialty in Greek.",

  // lib/client-mail.ts
  "Το αίτημα email δεν στάλθηκε σωστά· φορτώστε ξανά τη σελίδα.":
    "The email request was not sent correctly; reload the page.",
  "Ο πελάτης δεν έχει email: γράψτε το στα στοιχεία του και πατήστε «Αποθήκευση».":
    "The client has no email: write it in their details and press “Save”.",
  "Το μήνυμα άνοιξε στο πρόγραμμα email σας· ελέγξτε το και πατήστε εκεί «Αποστολή».":
    "The message opened in your email program; check it and press “Send” there.",
  "Το μήνυμα στάλθηκε.": "The message was sent.",

  // lib/client-preset.ts
  "πρέπει να είναι ομάδα πεδίων σε άγκιστρα { }.": "must be a group of fields in braces { }.",
  "άγνωστο πεδίο· ελέγξτε την ορθογραφία του.": "unknown field; check its spelling.",
  "πρέπει να είναι κείμενο σε εισαγωγικά.": "must be text in quotes.",
  "είναι πολύ μεγάλο (έως {maxLength} χαρακτήρες).": "is too long (up to {maxLength} characters).",
  "λείπει το ελληνικό κείμενο.": "the Greek text is missing.",
  "πρέπει να είναι πλήρης διεύθυνση, π.χ. https://www.doctoranytime.gr/… .":
    "must be a full address, e.g. https://www.doctoranytime.gr/… .",
  "έως {maxLanguages} γλώσσες.": "up to {maxLanguages} languages.",
  "πρέπει να είναι λίστα, π.χ. [\"Ελληνικά\", \"English\"].": "must be a list, e.g. [\"Ελληνικά\", \"English\"].",
  "πρέπει να είναι μία από τις τιμές του schema.org, π.χ. \"Urologic\" ({count} τιμές).":
    "must be one of the schema.org values, e.g. \"Urologic\" ({count} values).",
  "λείπει η οδός και ο αριθμός.": "the street and number are missing.",
  "λείπει η πόλη.": "the city is missing.",
  "πρέπει να είναι {\"lat\": 37.97, \"lng\": 23.72} (αριθμοί από τους χάρτες Google).":
    "must be {\"lat\": 37.97, \"lng\": 23.72} (numbers from Google Maps).",
  "δεν είναι κινητό τηλέφωνο, π.χ. 69XXXXXXXX ή +30 69X XXX XXXX.":
    "is not a mobile number, e.g. 69XXXXXXXX or +30 69X XXX XXXX.",
  "η διεύθυνση email δεν είναι σωστή, π.χ. info@iatreio.gr.":
    "the email address is not right, e.g. info@iatreio.gr.",
  "πρέπει να είναι ώρες όπως \"09:00-13:00\".": "must be hours like \"09:00-13:00\".",
  "πρέπει να είναι λίστα, π.χ. [\"09:00-13:00\", \"17:00-20:00\"], ή [] για κλειστά.":
    "must be a list, e.g. [\"09:00-13:00\", \"17:00-20:00\"], or [] for closed.",
  "λείπουν τα στοιχεία της υπηρεσίας.": "the service details are missing.",
  "πρέπει να είναι λατινικά πεζά με παύλες, π.χ. \"kystoskopisi\".":
    "must be Latin lower-case letters with hyphens, e.g. \"kystoskopisi\".",
  "η διεύθυνση «{slug}» υπάρχει δύο φορές.": "the address “{slug}” appears twice.",
  "λείπει το όνομα της υπηρεσίας.": "the service name is missing.",
  "πρέπει να είναι λεπτά, ακέραιος αριθμός (π.χ. 30).": "must be minutes, a whole number (e.g. 30).",
  "πρέπει να είναι λίστα υπηρεσιών σε αγκύλες [ ].": "must be a list of services in brackets [ ].",
  "έως {maxServices} υπηρεσίες.": "up to {maxServices} services.",
  "το Account ID έχει 32 χαρακτήρες, ψηφία και γράμματα a έως f.":
    "the Account ID has 32 characters, digits and letters a to f.",
  "πρέπει να είναι τομέας όπως iatreio-papadopoulou.gr, χωρίς https:// και χωρίς / .":
    "must be a domain like iatreio-papadopoulou.gr, without https:// and without a trailing / .",
  "πρέπει να είναι όνομα αρχείου φωτογραφίας (.jpg, .png, .webp), π.χ. \"portrait.jpg\".":
    "must be a photo file name (.jpg, .png, .webp), e.g. \"portrait.jpg\".",
  "δεν μπορεί να είναι φάκελος δικτύου (\\\\υπολογιστής\\…)· αντιγράψτε τις φωτογραφίες σε φάκελο αυτού του υπολογιστή, π.χ. C:\\Πελάτες\\dr-papadopoulou\\photos.":
    "cannot be a network folder (\\\\computer\\…); copy the photos to a folder on this computer, e.g. C:\\Πελάτες\\dr-papadopoulou\\photos.",
  "πρέπει να είναι πλήρης διαδρομή φακέλου, π.χ. C:\\Πελάτες\\dr-papadopoulou\\photos.":
    "must be a full folder path, e.g. C:\\Πελάτες\\dr-papadopoulou\\photos.",
  "δεν είναι αρχείο πελάτη (πρέπει να ξεκινά με { ).": "is not a client file (it must start with { ).",
  "πρέπει να είναι {presetVersion}.": "must be {presetVersion}.",
  "πρέπει να είναι \"doctor\" (ο επεξεργαστής φτιάχνει ιστότοπους ιατρείων).":
    "must be \"doctor\" (the editor makes sites for doctors' offices).",
  "Το αρχείο είναι πολύ μεγάλο για αρχείο πελάτη (έως {maximum} KB).":
    "The file is too big for a client file (up to {maximum} KB).",
  "Το αρχείο είναι κενό.": "The file is empty.",
  "Το αρχείο δεν είναι έγκυρο JSON· ελέγξτε κόμματα, εισαγωγικά και άγκιστρα (π.χ. με το example-doctor.json).":
    "The file is not valid JSON; check commas, quotes and braces (e.g. against example-doctor.json).",
  "Όνομα ιατρείου": "Office name",
  "Όνομα για τις μηχανές αναζήτησης": "Name for search engines",
  "Λογότυπο και εικονίδια": "Logo and icons",
  "Νομικά στοιχεία (ΑΦΜ, ΓΕΜΗ)": "Legal details (ΑΦΜ, ΓΕΜΗ)",
  "Όνομα ιατρού": "Doctor's name",
  "Ειδικότητα": "Specialty",
  "Αριθμός μητρώου": "Registration no.",
  "Γλώσσες": "Languages",
  "Υπηρεσίες": "Services",
  "Σύντομο βιογραφικό": "Short biography",
  "Πορτρέτο ιατρού": "Doctor's portrait",
  "Σπουδές και τίτλοι": "Studies and titles",
  "Τομείς εξειδίκευσης": "Areas of expertise",
  "Βιογραφικό": "CV",
  "Ασφαλιστικά ταμεία": "Insurance funds",
  "Τηλέφωνο": "Phone",
  "Κινητό (WhatsApp/Viber)": "Mobile (WhatsApp/Viber)",
  "Email ιατρείου": "Office email",
  "Αναλυτικό βιογραφικό": "Full CV",
  "δεν είναι τηλέφωνο: μόνο αριθμοί, κενά και + ( ) -, π.χ. 2310 000000.": "is not a phone number: only digits, spaces and + ( ) -, e.g. 2310 000000.",
  "Ο ταχυδρομικός κώδικας γράφεται με 5 ψηφία, 3 και 2, π.χ. 546 21. {keptAsTyped}": "The postal code is 5 digits, written 3 and 2, e.g. 546 21. {keptAsTyped}",
  "Διεύθυνση": "Address",
  "Σημείο στον χάρτη": "Map point",
  "Ωράριο": "Opening hours",
  "Σύνδεσμοι (DoctorAnytime, Google, κοινωνικά δίκτυα)": "Links (DoctorAnytime, Google, social media)",
  "Κριτικές": "Reviews",
  "Κείμενα σελίδων, περιγραφές για το Google και νομικές σελίδες": "Page texts, Google descriptions and legal pages",
  "Φωτογραφίες του παραδείγματος": "The example's photos",
  "Ο φάκελος φωτογραφιών του αρχείου δεν βρέθηκε, οπότε δεν αντιγράφηκε καμία φωτογραφία.":
    "The client file's photos folder was not found, so no photos were copied.",
  " {photosSkipped} αρχεία παραλείφθηκαν (μόνο .jpg, .png, .webp έως 25 MB, έως 50 φωτογραφίες).":
    " {photosSkipped} files were skipped (only .jpg, .png, .webp up to 25 MB, up to 50 photos).",

  // lib/client-rules.ts
  "Email πελάτη": "Client email",
  "Υποψήφιος": "Prospect",
  "Επαφή": "Contact",
  "Προσφορά": "Offer",
  "Πελάτης": "Client",
  "Παραδόθηκε": "Handed over",
  "Χαμένος": "Lost",
  "Όνομα": "Name",
  "Κατάσταση": "Status",
  "Πόλη": "City",
  "Σημειώσεις": "Notes",
  "Ιστότοπος": "Site",
  "Το ονοματεπώνυμο του ιατρού, π.χ. Δρ. Ελένη Ιωαννίδου.": "The doctor's full name, e.g. Dr. Eleni Ioannidou.",
  "Πού βρίσκεται η συνεργασία: από υποψήφιος ως πελάτης και παράδοση (ή χαμένος).":
    "Where the cooperation stands: from prospect to client and handover (or lost).",
  "Χρειάζεται για το «Δείγμα ιστότοπου».": "Needed for the “Site sample”.",
  "Η πόλη του ιατρείου.": "The office's city.",
  "Η διεύθυνση όπου στέλνετε το δείγμα.": "The address where you send the sample.",
  "Το τηλέφωνο του ιατρείου.": "The office's phone.",
  "Ό,τι θέλετε να θυμάστε: πότε μιλήσατε, τι ζήτησε, τι του προτείνατε.":
    "Whatever you want to remember: when you spoke, what they asked, what you suggested.",
  "Ο ιστότοπός του από «Οι ιστότοποί μου», όταν υπάρχει.": "Their site from “My sites”, when there is one.",
  "Λογαριασμός Cloudflare": "Cloudflare account",
  "Στοιχεία ιστότοπου": "Site details",
  "Πρώτη δημοσίευση": "First publish",
  "Έλεγχος δημοσιευμένου ιστότοπου": "Published site check",
  // The stored titles of the client checklist (shown as the two names around them, `taskDisplayTitle`).
  "Έλεγχος online": "Published site check",
  "Στοιχεία επιχείρησης": "Legal details",
  "Τομέας": "Domain",
  "Νομικές σελίδες": "Legal pages",
  "Εμφάνιση Google": "Google visibility",
  "Παράδοση οδηγού": "Guide handover",
  "Έλεγχος κατά των spam (Turnstile)": "Spam check (Turnstile)",
  "Άνοιγμα στις «Ρυθμίσεις ιστότοπου»": "Open in “Site settings”",
  "η διεύθυνση workers.dev και ο τομέας του ιστότοπου": "the site's workers.dev address and its domain",
  "Υποχρεωτικό πριν την παράδοση, γιατί ο ιστότοπος έχει φόρμα ή newsletter. Στον λογαριασμό Cloudflare του ιατρού: 1. Application security → Turnstile → το widget του ιστότοπου (το φτιάχνει το «Κλειδί Brevo…», με το κλειδί ή με «Μόνο έλεγχος Turnstile»· αλλιώς «Add widget manually») → Settings → Hostname Management: να υπάρχουν τα {hosts}, και Save. 2. Workers & Pages → ο Worker του ιστότοπου → Settings → Variables and Secrets: να υπάρχει το TURNSTILE_SECRET_KEY (το βάζει το «Κλειδί Brevo…», με το κλειδί ή με «Μόνο έλεγχος Turnstile»· αλλιώς Add → Type: Secret → Variable name TURNSTILE_SECRET_KEY → Value: το Secret key του widget, από Turnstile → το widget → Settings → Secret key → Deploy). 3. Πατήστε «Επιβεβαίωση Turnstile» εδώ: ο επεξεργαστής δεν διαβάζει μυστικά ούτε ρωτά το Cloudflare, οπότε το επιβεβαιώνετε εσείς. Αν αργότερα αλλάξει ο τομέας, επιβεβαιώστε ξανά.":
    "Required before handover, because the site has a form or a newsletter. In the doctor's Cloudflare account: 1. Application security → Turnstile → the site's widget (“Brevo key…” makes it, with the key or with “Turnstile check only”; otherwise “Add widget manually”) → Settings → Hostname Management: it must list {hosts}; Save. 2. Workers & Pages → the site's Worker → Settings → Variables and Secrets: TURNSTILE_SECRET_KEY must be there (“Brevo key…” adds it, with the key or with “Turnstile check only”; otherwise Add → Type: Secret → Variable name TURNSTILE_SECRET_KEY → Value: the widget's Secret key, from Turnstile → the widget → Settings → Secret key → Deploy). 3. Choose “Confirm Turnstile” here: the editor reads no secrets and does not ask Cloudflare, so you confirm it yourself. If the domain changes later, confirm again.",
  "Επιβεβαίωση Turnstile": "Confirm Turnstile",
  "Ο ιστότοπος δεν έχει ακόμη διεύθυνση (δεν δημοσιεύτηκε και δεν έχει τομέα), οπότε δεν υπάρχει τι να επιβεβαιωθεί για το Turnstile.":
    "The site has no address yet (it is not published and has no domain), so there is nothing to confirm for Turnstile.",
  "Email τομέα": "Domain email",
  "Συμφωνητικό": "Agreement",
  "Γράψτε το όνομα του ιατρού (έως {maximum} χαρακτήρες).": "Write the doctor's name (up to {maximum} characters).",
  "Διαλέξτε μια κατάσταση από τη λίστα.": "Choose a status from the list.",
  "Διαλέξτε μια ειδικότητα από τη λίστα.": "Choose a specialty from the list.",
  "Η πόλη χωράει έως {maximum} χαρακτήρες.": "The city can hold up to {maximum} characters.",
  "Η διεύθυνση email δεν είναι σωστά γραμμένη (π.χ. onoma@gmail.com).":
    "The email address is not written correctly (e.g. onoma@gmail.com).",
  "Το τηλέφωνο έχει μόνο ψηφία, κενά, παύλες και ένα + στην αρχή.":
    "The phone has only digits, spaces, hyphens and a + at the start.",
  "Οι σημειώσεις χωράνε έως {maximum} χαρακτήρες.": "The notes can hold up to {maximum} characters.",
  "Διαλέξτε έναν ιστότοπο από τη λίστα.": "Choose a site from the list.",
  "Γράψτε την εργασία (έως {maximum} χαρακτήρες).": "Write the task (up to {maximum} characters).",
  "Η ημερομηνία δεν είναι σωστή· διαλέξτε την από το ημερολόγιο.":
    "The date is not right; choose it from the calendar.",

  // lib/clients-copy.ts
  "Πελάτες": "Clients",
  "Υποψήφιοι και πελάτες, με τις εργασίες, τα δείγματα και τα email τους.":
    "Prospects and clients, with their tasks, samples and emails.",
  "Πίσω στους ιστότοπούς μου": "Back to my sites",
  "Μόνο μια καρτέλα επαφής· τον ιστότοπο τον φτιάχνει η «Δημιουργία ιστότοπου».":
    "Only a contact record. The site is made with “Create site”.",
  "Ανοίγει τον «Νέος πελάτης…» με τα στοιχεία του· ο νέος ιστότοπος γίνεται ο «Ιστότοπος» του.":
    "Opens “New client…” with their details. The new site becomes their “Site”.",
  "Αναζήτηση": "Search",
  "Όνομα, πόλη, email, τηλέφωνο ή σημειώσεις.": "Name, city, email, phone or notes.",
  "Όλοι": "All",
  "Δεν υπάρχει ακόμη καμία καρτέλα πελάτη.": "No client records yet.",
  "Κανένας πελάτης δεν ταιριάζει με την αναζήτηση.": "No client matches the search.",
  "Κανένας πελάτης δεν έχει αυτή την κατάσταση.": "No client has this status.",
  "Διαλέξτε έναν πελάτη από τη λίστα, ή πατήστε «Νέα καρτέλα πελάτη».":
    "Choose a client from the list, or press “New client record”.",
  "Νέα καρτέλα πελάτη": "New client record",
  "— Καμία ακόμη —": "— None yet —",
  "— Κανένας ακόμη —": "— None yet —",
  "Διαβάζεται από τον ιστότοπό του· αλλάξτε το στον επεξεργαστή.": "Read from their site; change it in the editor.",
  "αυτόματα, από τον ιστότοπο": "automatic, from the site",
  "Αποθηκεύτηκε.": "Saved.",
  "Διαγράφεται…": "Deleting…",
  "Να διαγραφεί ο πελάτης «{name}»; Διαγράφονται και οι εργασίες του, το ιστορικό email και τα αρχεία του δείγματος. Ο ιστότοπός του δεν αλλάζει.":
    "Delete the client “{name}”? Their tasks, email history and sample files are deleted too. Their site does not change.",
  "Το δείγμα αυτού του πελάτη φτιάχνεται τώρα· διαγράψτε τον όταν τελειώσει.":
    "This client's sample is being made now; delete the client when it is done.",
  "Εκκαθάριση…": "Clean up…",
  "Διαγράφει υποψήφιους χωρίς ιστότοπο που δεν είχαν καμία ενέργεια για πάνω από {days} ημέρες· πρώτα δείχνει ποιους.":
    "Deletes prospects without a site who had no activity for more than {days} days; it first shows who.",
  "Το πρόγραμμα συλλογής δημόσιων στοιχείων ιατρών κρατά δικά του στοιχεία: ζητήστε από τον τεχνικό σας να τα διαγράψει και εκεί.":
    "The program that collects doctors' public details keeps its own copy: ask your technician to delete it there too.",
  "Στον φάκελο του restoria-ingest.": "In the restoria-ingest folder.",
  "Δεν υπάρχει κανείς για εκκαθάριση: κανένας «Υποψήφιος», «Επαφή» ή «Χαμένος» χωρίς ιστότοπο δεν έμεινε χωρίς ενέργεια πάνω από {days} ημέρες.":
    "There is nobody to clean up: no “Prospect”, “Contact” or “Lost” client without a site has gone more than {days} days without activity.",
  "Αυτός ο πελάτης δεν είχε καμία ενέργεια για πάνω από {days} ημέρες.": "This client had no activity for more than {days} days.",
  "Αυτοί οι {count} πελάτες δεν είχαν καμία ενέργεια για πάνω από {days} ημέρες.":
    "These {count} clients had no activity for more than {days} days.",
  "Η «Διαγραφή» διαγράφει τα στοιχεία, τις εργασίες, το ιστορικό email, τα αρχεία και τους ιστότοπους-δείγματα, και δεν αναιρείται.":
    "“Delete” deletes their details, tasks, email history, files and sample sites, and cannot be undone.",
  "τελευταία ενέργεια {date}": "last activity {date}",
  "Διαγράφηκε 1 πελάτης.": "1 client was deleted.",
  "Διαγράφηκαν {deleted} πελάτες.": "{deleted} clients were deleted.",
  "{skipped} έμειναν, γιατί άλλαξαν στο μεταξύ ή φτιάχνεται το δείγμα τους.":
    "{skipped} stayed, because they changed meanwhile or their sample is being made.",
  "Ο ιστότοπος-δείγμα «{slug}» έχει δημοσιευτεί, οπότε έμεινε· διαγράψτε τον από «Οι ιστότοποί μου» αν δεν χρειάζεται.":
    "The sample site “{slug}” has been published, so it stayed; delete it from “My sites” if it is not needed.",
  "Δεν στάλθηκε ποιοι πελάτες να διαγραφούν. Ανοίξτε ξανά την «Εκκαθάριση…».":
    "The clients to delete were not sent. Open “Clean up…” again.",
  "Τα αρχεία του δεν διαγράφηκαν όλα: {message}": "Not all of their files were deleted: {message}",
  "Εργασίες": "Tasks",
  "Τα βήματα παράδοσης που ελέγχει ο ιστότοπος του πελάτη φαίνονται μόνα τους· τα άλλα τα σημειώνετε εσείς. Προσθέστε και δικές σας, με ημερομηνία αν θέλετε. Οι εργασίες αποθηκεύονται αμέσως.":
    "The handover steps their site checks show by themselves; you tick the others. Add your own too, with a date if you like. Tasks are saved at once.",
  "Εργασία": "Task",
  "Ημερομηνία": "Date",
  "Προαιρετική: ως πότε πρέπει να γίνει.": "Optional: by when it must be done.",
  "Προσθήκη": "Add",
  "Αφαίρεση": "Remove",
  "Δείγμα ιστότοπου": "Site sample",
  "Νέο δείγμα": "New sample",
  "Ίδια παραλλαγή εμφάνισης": "Same look variant",
  "Φτιάχνει έναν ιστότοπο-πρόχειρο από το παράδειγμα ιατρού με τα στοιχεία του πελάτη και τυχαία εμφάνιση, και βγάζει δύο εικόνες (υπολογιστής, κινητό) και ένα αρχείο HTML που ανοίγει χωρίς internet. Ένα νέο δείγμα στέλνει το προηγούμενο στον Κάδο. Διαρκεί περίπου 10–20 δευτερόλεπτα.":
    "Makes a draft site from the doctor example with the client's details and a random look, and takes two images (computer, phone) and an HTML file that opens without internet. A new sample sends the previous one to the trash. It takes about 10–20 seconds.",
  "Φτιάχνεται το δείγμα· μην κλείσετε τον επεξεργαστή…": "The sample is being made; do not close the editor…",
  "Το δείγμα είναι έτοιμο.": "The sample is ready.",
  "Άνοιγμα": "Open",
  "Παραλλαγή εμφάνισης #{seed} · ": "Look variant #{seed} · ",
  "{look}Όνομα φακέλου: {slug}": "{look}Folder name: {slug}",
  "Πελάτες: {total}.": "Clients: {total}.",
  "Εμφανίζονται {shown} από {total}.": "Showing {shown} of {total}.",
  "έως {written} · έληξε": "by {written} · overdue",
  "έως {written}": "by {written}",
  "Υπενθύμιση": "Reminder",
  "Μήνυμα": "Message",
  "Το κείμενο που θα σταλεί· στο τέλος λέει πάντα πώς απαντά κανείς «Όχι».":
    "The text that will be sent; at the end it always says how to answer “No”.",
  "Άνοιγμα email": "Open email",
  "Αντιγραφή κειμένου": "Copy text",
  "Το κείμενο αντιγράφηκε· επικολλήστε το σε νέο μήνυμα.": "The text was copied; paste it into a new message.",
  "Αποστολή": "Send",
  "Αποστέλλεται…": "Sending…",
  "Γράψτε πρώτα το email του πελάτη στα στοιχεία του και πατήστε «Αποθήκευση».":
    "First write the client's email in their details and press “Save”.",
  "Ιστορικό email": "Email history",
  "Δεν έχει φύγει ακόμη κανένα email προς αυτόν τον πελάτη.": "No email has been sent to this client yet.",
  "Ρυθμίσεις email": "Email settings",
  "Ο λογαριασμός email σας, για την «Αποστολή» από τη Restoria. Για το «Άνοιγμα email» δεν χρειάζεται τίποτα εδώ.":
    "Your email account, for “Send” from Restoria. For “Open email” nothing is needed here.",
  "Ο κωδικός εφαρμογής είναι αποθηκευμένος.": "The app password is saved.",
  "Δεν έχει αποθηκευτεί κωδικός εφαρμογής.": "No app password is saved.",
  "Δείτε το μήνυμα": "See the message",
  "Να σταλεί τώρα το μήνυμα «{subject}» στο {recipient}; Το κείμενο φαίνεται στο «Δείτε το μήνυμα». Φεύγει από τον λογαριασμό σας και δεν παίρνεται πίσω.":
    "Send the message “{subject}” to {recipient} now? Its text is under “See the message”. It leaves from your account and cannot be taken back.",
  "Πρόχειρο": "Draft",
  "Δεν άνοιξε": "Did not open",
  "Το μήνυμα αποθηκεύτηκε ως αρχείο .eml στις λήψεις σας· ανοίξτε το με το πρόγραμμα email σας.":
    "The message was saved as an .eml file in your downloads; open it with your mail program.",
  "Στάλθηκε": "Sent",
  "Δεν στάλθηκε": "Not sent",
  "Διαλέξτε τον ιστότοπο του πελάτη στο πεδίο «Ιστότοπος» και πατήστε «Αποθήκευση».":
    "Choose the client's site in the “Site” field and press “Save”.",
  "Ο ιστότοπος που διαλέξατε δεν υπάρχει πια στο «Οι ιστότοποί μου».":
    "The site you chose is no longer in “My sites”.",
  "Αυτός ο ιστότοπος είναι μόνο για ανάγνωση εδώ, οπότε δεν δημοσιεύεται από αυτόν τον υπολογιστή.":
    "This site is read-only here, so it is not published from this computer.",
  "Δεν έχει δημοσιευτεί ακόμη· «Πρώτη δημοσίευση…» τον ανεβάζει στον λογαριασμό του.":
    "It is not published yet; “First publish…” puts it in the client's account.",
  "Επαναφορά": "Restore",
  "Λογαριασμός": "Account",
  "Τελευταία δημοσίευση": "Last publish",

  // lib/clients.ts
  "Αυτό το βήμα το ελέγχει ο ιστότοπος του πελάτη· δεν σημειώνεται με το χέρι.":
    "This step is checked by the client's site; it is not ticked by hand.",
  "Ο πελάτης δεν βρέθηκε· ίσως άλλαξε από άλλη καρτέλα. Φορτώστε ξανά τη σελίδα.":
    "The client was not found; maybe it changed from another tab. Reload the page.",
  "Η εργασία δεν βρέθηκε· φορτώστε ξανά τη σελίδα.": "The task was not found; reload the page.",
  "Τα στοιχεία του πελάτη δεν στάλθηκαν σωστά. Φορτώστε ξανά τη σελίδα και δοκιμάστε πάλι.":
    "The client's details were not sent correctly. Reload the page and try again.",
  "Τα βήματα παράδοσης μένουν στη λίστα· αν δεν χρειάζονται, σημειώστε τα ως έγινε.":
    "The handover steps stay in the list; if they are not needed, mark them as done.",
  "Η λίστα δέχεται έως {maximum} πελάτες.": "The list takes up to {maximum} clients.",

  // lib/colleague-rules.ts
  "Το ονοματεπώνυμο του συνεργάτη.": "The colleague's full name.",
  "Η διεύθυνση με την οποία μπαίνει στο Cloudflare: εκεί έρχεται η πρόσκληση για κάθε λογαριασμό ιατρού.":
    "The address they use to sign in to Cloudflare: the invitation for each doctor's account goes there.",
  "Το όνομα του λογαριασμού του στο GitHub, μέλος του οργανισμού των ιστότοπων.":
    "Their GitHub account name, a member of the sites' organization.",
  "Γράψτε το όνομα του συνεργάτη (έως {maximum} χαρακτήρες).":
    "Write the colleague's name (up to {maximum} characters).",
  "Αυτή η διεύθυνση email υπάρχει ήδη σε άλλη γραμμή της λίστας.":
    "This email address is already on another row of the list.",
  "Γράψτε το όνομα του λογαριασμού GitHub με λατινικά γράμματα, αριθμούς και παύλες (π.χ. maria-p).":
    "Write the GitHub account name with Latin letters, numbers and hyphens (e.g. maria-p).",
  "Η λίστα δέχεται έως {maximum} συνεργάτες.": "The list takes up to {maximum} colleagues.",
  "Γραμμή {value}: {message}": "Row {value}: {message}",

  // lib/colleagues.ts
  "Η λίστα συνεργατών δεν στάλθηκε σωστά. Ανοίξτε ξανά τις «Ρυθμίσεις δημοσίευσης…» και δοκιμάστε πάλι.":
    "The colleagues list was not sent correctly. Open “Publish settings…” again and try again.",

  // lib/dashboard-copy.ts
  "© 2026 George Sotiropoulos — Restoria. Με επιφύλαξη παντός δικαιώματος.":
    "© 2026 George Sotiropoulos — Restoria. All rights reserved.",
  "Ιατρείο": "Office",
  "Από το παράδειγμα ιατρείου": "From the office example",
  "Από έτοιμο πρότυπο": "From a ready template",
  "Κενός ιστότοπος": "Blank site",
  "Διπλότυπο του «{name}»": "Duplicate of “{name}”",
  "Φάκελος μόνο για ανάγνωση": "Read-only folder",
  "Από αρχείο πελάτη": "From a client file",
  "Από φόρμα στοιχείων": "From an intake form",
  "Από τα στοιχεία του πελάτη": "From the client's details",
  "Από αρχείο γρήγορης έναρξης": "From a quickstart file",
  "Από αρχείο πελάτη (JSON)": "From a client file (JSON)",
  "Υπάρχων ιστότοπος, συνδεδεμένος για επεξεργασία": "Existing site, attached for editing",
  "στις {date}": "on {date}",
  "Τελευταία αποθήκευση: {when}": "Last saved: {when}",
  "Μεταφέρθηκε στον κάδο {whenText}": "Moved to the trash {whenText}",
  "Επεξεργασία εδώ…": "Edit here…",
  "Μεταφορά στον κάδο…": "Move to trash…",
  "Δώστε ένα όνομα ιστότοπου από 1 έως {maxNameLength} χαρακτήρες, σε μία γραμμή.":
    "Give a site name of 1 to {maxNameLength} characters, on one line.",
  "Υπάρχει ήδη ιστότοπος με αυτό το όνομα φακέλου.": "A site with this folder name already exists.",
  "Το αρχείο δεν έγινε δεκτό. Διορθώστε τα προβλήματα που αναφέρονται και δοκιμάστε ξανά.":
    "The file was not accepted. Fix the problems listed and try again.",
  " (διπλότυπο)": " (duplicate)",
  "Παράδειγμα ιατρείου (πλήρες, με δείγματα κειμένων)": "Office example (complete, with sample texts)",
  "Έτοιμο πρότυπο (βασικές σελίδες, κείμενα προς συμπλήρωση)": "Ready template (basic pages, texts to fill in)",
  "Κενός ιστότοπος (αρχική και νομικές σελίδες)": "Blank site (home and legal pages)",
  "Διπλότυπο υπάρχοντος ιστότοπου": "Duplicate of an existing site",
  // UXF-29: «Διαγραφή…» is a plain question; the permanent deletions ask a typed name or word; the rename says where the public name is.
  "Μεταφορά στον κάδο": "Move to trash",
  "Ο ιστότοπος «{name}» θα φύγει από τη λίστα ιστότοπων και θα μεταφερθεί στον κάδο. Μπορείτε να τον επαναφέρετε από τον κάδο.":
    "The site “{name}” will leave the list of sites and be moved to the trash. You can restore it from the trash.",
  "Για επιβεβαίωση γράψτε το όνομά του ή το όνομα φακέλου «{slug}»:": "To confirm, type its name or its folder name “{slug}”:",
  "Για επιβεβαίωση γράψτε τη λέξη «{word}»:": "To confirm, type the word “{word}”:",
  "ΑΔΕΙΑΣΜΑ": "EMPTY",
  "Λέξη επιβεβαίωσης": "Confirmation word",
  "Δοκιμάστε «{folder}».": "Try “{folder}”.",
  "Περισσότερες επιλογές": "More options",
  "Αλλάζει μόνο το όνομα στη λίστα. Το όνομα που βλέπουν οι επισκέπτες: Ρυθμίσεις ιστότοπου → Ταυτότητα → Όνομα ιατρείου. Το όνομα φακέλου «{slug}» μένει ίδιο.":
    "Changes only the name in the list. The name visitors see: Site settings → Identity → Office name. The folder name “{slug}” stays the same.",
  "Στον κάδο πηγαίνει μόνο η σύνδεση· ο ίδιος ο φάκελος του αποθετηρίου δεν αγγίζεται ποτέ.":
    "Only the link goes to the trash; the repository's own folder is never touched.",
  "Διαδρομή φακέλου του αποθετηρίου (π.χ. C:\\…\\dr-papadopoulou). Ο φάκελος ανοίγει μόνο για ανάγνωση· δεν γράφεται ποτέ τίποτα σε αυτόν.":
    "Path of the repository folder (e.g. C:\\…\\dr-papadopoulou). The folder opens read-only; nothing is ever written to it.",
  "Ο ιστότοπος «{name}» μεταφέρθηκε στον κάδο.": "The site “{name}” was moved to the trash.",
  "Ο ιστότοπος «{name}» επανήλθε από τον κάδο.": "The site “{name}” was restored from the trash.",
  "Ο ιστότοπος είχε ρυθμιστεί για δημοσίευση. Με άλλο όνομα φακέλου δεν θα συνδέεται πια με τον δημοσιευμένο ιστότοπο και το αποθετήριό του στο GitHub, που θα συνεχίσουν να λειτουργούν. Για να μείνει συνδεδεμένος, πατήστε «Άκυρο», μεταφέρετε στον κάδο τον ιστότοπο με όνομα φακέλου «{slug}» και επαναφέρετε ξανά αυτόν.":
    "The site had been set up for publishing. With another folder name it will no longer be linked to the published site and its GitHub repository, which keep working. To keep it linked, press “Cancel”, move the site with the folder name “{slug}” to the trash and restore that one again.",
  "Κάδος ({count})": "Trash ({count})",
  "Οριστική διαγραφή": "Delete forever",
  "Άδειασμα κάδου": "Empty trash",
  "Η οριστική διαγραφή γίνεται μόνο σε αυτόν τον υπολογιστή· το αντίγραφο στο GitHub και ο δημοσιευμένος ιστότοπος στο Cloudflare παραμένουν.":
    "Deleting forever removes it from this computer only; the GitHub copy and the published site on Cloudflare stay up.",
  "Αυτό δεν αναιρείται.": "This cannot be undone.",
  "Ένας δημοσιευμένος ιστότοπος, το αντίγραφό του στο GitHub και το Cloudflare Worker του δεν αγγίζονται· διαγράφεται μόνο από αυτόν τον υπολογιστή.":
    "A published site, its GitHub copy and its Cloudflare Worker are not touched; it is deleted from this computer only.",
  "Διαγράφεται μόνο η σύνδεση· ο φάκελος του αποθετηρίου δεν αγγίζεται ποτέ.": "Only the link is deleted; the repository's folder is never touched.",
  "Διαγράφεται μόνο από αυτόν τον υπολογιστή. Ο δημοσιευμένος ιστότοπος και το αντίγραφο στο GitHub παραμένουν.":
    "Deleted from this computer only. The published site and the GitHub copy stay up.",
  "Διαγράφεται μόνο από αυτόν τον υπολογιστή.": "Deleted from this computer only.",
  "Ο ιστότοπος «{name}» θα διαγραφεί οριστικά από αυτόν τον υπολογιστή.": "The site “{name}” will be deleted forever from this computer.",
  "Όλοι οι ιστότοποι του κάδου ({count}) θα διαγραφούν οριστικά από αυτόν τον υπολογιστή.":
    "All sites in the trash ({count}) will be deleted forever from this computer.",
  "Για τους συνδεδεμένους φακέλους διαγράφεται μόνο η σύνδεση· οι φάκελοι των αποθετηρίων δεν αγγίζονται ποτέ.":
    "For linked folders only the link is deleted; the repository folders are never touched.",
  "Ναι": "Yes",
  "Όχι": "No",
  "Διαγράφηκε οριστικά: {name}": "Deleted forever: {name}",
  "Ο κάδος άδειασε.": "The trash was emptied.",
  "Δεν διαγράφηκαν: {names}.": "Not deleted: {names}.",
  "Μπήκαν στον κάδο μετά την ερώτηση και έμειναν εκεί: {names}.": "These were put in the trash after the question and stayed there: {names}.",

  // lib/deploy-settings.ts
  "Το κλειδί Cloudflare των «Ρυθμίσεων δημοσίευσης…» δεν έχει πρόσβαση στον λογαριασμό Cloudflare αυτού του ιστότοπου, οπότε η «Επαναφορά έκδοσης…», η «Απόκρυψη από το κοινό…», η «Αναβάθμιση μηχανής…», το «Κλειδί Brevo…» και η «Σύνδεση τομέα…» δεν είναι διαθέσιμα. Η «Δημοσίευση» και η «Κατάσταση δημοσίευσης…» λειτουργούν κανονικά. Αν δώσετε πρόσβαση στο κλειδί, επιλέξτε «Κατάσταση δημοσίευσης…» για νέο έλεγχο.":
    "This computer's Cloudflare key in “Publish settings…” has no access to this site's Cloudflare account, so “Restore version…”, “Hide from the public…”, “Upgrade engine…”, “Brevo key…” and “Connect domain…” are not available. “Publish” and “Publish status…” work as normal. If you give the key access, choose “Publish status…” to check again.",
  // handover-facts.ts (plan 56): the pack of an attached site the key cannot reach.
  "Το «Πακέτο παράδοσης» γράφει τον λογαριασμό Cloudflare του ιστότοπου, που το κλειδί των «Ρυθμίσεων δημοσίευσης…» δεν βλέπει. Δώστε πρόσβαση στο κλειδί και επιλέξτε «Κατάσταση δημοσίευσης…» για νέο έλεγχο.":
    "The “Handover pack” names the site's Cloudflare account, which the key in “Publish settings…” cannot see. Give the key access and choose “Publish status…” to check again.",
  // deploy-settings.ts (plan 56): what an attached site cannot do.
  "Η «Αναβάθμιση μηχανής…» χρειάζεται το όνομα του Worker να είναι ίδιο με το όνομα του αποθετηρίου GitHub του ιστότοπου, οπότε δεν είναι διαθέσιμη γι' αυτόν τον ιστότοπο.":
    "“Upgrade engine…” needs the Worker's name to be the same as the site's GitHub repository name, so it is not available for this site.",

  // lib/handover-facts.ts
  "Ο ιστότοπος είναι συνδεδεμένος με ξεχωριστό αποθετήριο· ο οδηγός παράδοσης αφορά ιστότοπους που δημοσιεύει ο επεξεργαστής.":
    "The site is linked to a separate repository; the handover guide is for sites that the editor publishes.",

  // lib/handover.ts
  "αυτόματα": "automatic",
  "Κάνετε τα βήματα στον λογαριασμό του ιατρού σε ιδιωτικό παράθυρο του προγράμματος περιήγησης και ελέγξτε πρώτα πάνω αριστερά ότι το όνομα του λογαριασμού είναι το δικό του.":
    "Do the steps in the doctor's account in a private browser window, and first check at the top left that the account name is theirs.",
  "Μήνυμα για τον ιατρό: λογαριασμός Cloudflare": "Message for the doctor: Cloudflare account",
  "Το Account ID {accountId} είναι ήδη γνωστό.": "The Account ID {accountId} is already known.",
  "1. Ο ιατρός: κάνει την εγγραφή στο Cloudflare, σας προσκαλεί ως «Super Administrator» (πλήρης πρόσβαση) και σας στέλνει το «Account ID» (ο κωδικός του λογαριασμού). Στείλτε του το μήνυμα παρακάτω («Αντιγραφή»).":
    "1. The doctor: signs up at Cloudflare, invites you as “Super Administrator” (full access) and sends you the “Account ID” (the account's code). Send them the message below (“Copy”).",
  "2. Εσείς: δέχεστε την πρόσκληση από το γραμματοκιβώτιό σας και γράφετε το Account ID στην «Πρώτη δημοσίευση…» → «Λογαριασμός Cloudflare». {privateWindow}":
    "2. You: accept the invitation from your mailbox and write the Account ID in “First publish…” → “Cloudflare account”. {privateWindow}",
  "3. Εσείς, μία φορά για όλους τους ιστότοπους: αν το κλειδί σας δεν έχει «All accounts», οι «Ρυθμίσεις δημοσίευσης…» δείχνουν πώς να το αλλάξετε. Το κλειδί χρειάζεται επίσης τις άδειες χρήστη «API Tokens: Edit», «User Details: Read» και «Memberships: Edit» (το κλειδί κατασκευής κάθε ιστότοπου το φτιάχνει ο ίδιος ο ιατρός με τη δική του σύνδεση).":
    "3. You, once for all sites: if your key does not have “All accounts”, “Publish settings…” shows how to change it. The key also needs the user permissions “API Tokens: Edit”, “User Details: Read” and “Memberships: Edit” (each site's build key is made by the doctor under their own login).",
  " (Πιο γρήγορα: «Νέος ιστότοπος…» → «Νέος πελάτης…».)": " (Faster: “New site…” → “New client…”.)",
  "Συμπληρώστε στον επεξεργαστή ό,τι κρατά ακόμη το παράδειγμα και βάλτε τις φωτογραφίες στις ενότητες. Το «Τι λείπει πριν τη δημοσίευση» (κουμπί παρακάτω ή Ctrl K) το δείχνει, με «Μετάβαση» σε κάθε γραμμή. Μια κανονική «Δημοσίευση» σταματά όσο μένουν τα στοιχεία του ιατρού του παραδείγματος και, σε ιστότοπο από αρχείο πελάτη, τα κείμενά του· η «Δοκιμαστική δημοσίευση» τα δείχνει μόνο ως προειδοποιήσεις.{start}":
    "Fill in the editor whatever the example still holds and put the photos in the sections. “What is missing before publishing” (the button below, or Ctrl K) shows it, with “Go to” on every row. A normal “Publish” stops while the example doctor's details remain and, on a site made from a client file, the example's texts; “Test publish” shows them only as warnings.{start}",
  "Αν ανοίξετε τον ιστότοπο αμέσως μετά από μια δημοσίευση, ανανεώστε τη σελίδα σε περίπου 1 λεπτό: το Cloudflare μπορεί για λίγο να δείχνει το προηγούμενο αντίγραφο.":
    "If you open the site right after a publish, refresh the page in about 1 minute: Cloudflare may show the previous copy for a short while.",
  "Η «Κατάσταση δημοσίευσης…» ελέγχει ότι η διεύθυνση δείχνει την τελευταία έκδοση{where}. {refreshAfterPublish}":
    "“Publish status…” checks that the address shows the latest version{where}. {refreshAfterPublish}",
  "Μήνυμα για τον ιατρό: αγορά τομέα": "Message for the doctor: buying the domain",
  "Μήνυμα για τον ιατρό: nameservers": "Message for the doctor: nameservers",
  " Για τομέα .gr (ή άλλου καταχωρητή): μετά τη «Σύνδεση τομέα…» στείλτε το μήνυμα «nameservers», αφού βάλετε στις αγκύλες τους δύο nameservers που δείχνει το βήμα «Διευθύνσεις του τομέα (DNS)».":
    " For a .gr domain (or another registrar's): after “Connect domain…” send the “nameservers” message, once you have put in the brackets the two nameservers the “The domain's addresses (DNS)” step shows.",
  "Τομέας ({domain})": "Domain ({domain})",
  "Επωνυμία, ΑΦΜ, ΔΟΥ και έδρα στο υποσέλιδο. Ο ιατρός τα δίνει· εσείς τα γράφετε στον επεξεργαστή, «Ρυθμίσεις ιστότοπου» → «Ταυτότητα» → «Νομικά στοιχεία» («Εμφάνιση νομικών στοιχείων»), και πατάτε «Δημοσίευση». Η έδρα γράφεται μόνο όταν διαφέρει από τη διεύθυνση του ιατρείου· κενή, δεν εμφανίζεται στο υποσέλιδο.":
    "Legal name, Tax ID (ΑΦΜ), tax office (ΔΟΥ) and registered address in the footer. The doctor gives them; you type them in the editor, “Site settings” → “Identity” → “Legal details” (“Show legal details”), and press “Publish”. Type the registered address only when it differs from the office address; left empty, it is not shown in the footer.",
  " Λείπουν: {fields}.": " Missing: {fields}.",
  "Επωνυμία": "Legal name",
  "Απόρρητο, όροι και cookies ελεγμένα από δικηγόρο. Στείλτε τις σελίδες στον δικηγόρο του ιατρού· οι διορθώσεις μπαίνουν στον επεξεργαστή. Χρειάζεται πριν ανοίξει ο ιστότοπος στο Google.":
    "Privacy, terms and cookies checked by a lawyer. Send the pages to the doctor's lawyer; the corrections go into the editor. Needed before the site opens to Google.",
  "Μετά τον τομέα, τα νομικά στοιχεία και τον δικηγόρο (ο «Τομέας» να είναι ήδη ο τομέας· δημοσιεύστε και δείτε ότι το canonical και το sitemap τον δείχνουν): στον επεξεργαστή, «Ρυθμίσεις ιστότοπου» → «Ταυτότητα», απενεργοποιήστε το «Εκτός μηχανών αναζήτησης» και πατήστε «Δημοσίευση». Μετά ανοίξτε την «Κατάσταση δημοσίευσης…»: ο έλεγχος για το Google μετά τη δημοσίευση δείχνει αν όλες οι σελίδες είναι έτοιμες για το Google. Ή πατήστε «Δημοσίευση στο Google…»: ελέγχει ότι ο τομέας, τα νομικά στοιχεία και οι νομικές σελίδες είναι έτοιμα, απενεργοποιεί το «Εκτός μηχανών αναζήτησης» και ανοίγει την κανονική «Δημοσίευση», με τα βήματα του Search Console στο τέλος.":
    "After the domain, the legal details and the lawyer (“Domain” must already be the domain: publish and check that the canonical address and the sitemap name it): in the editor, “Site settings” → “Identity”, turn off “Hidden from search engines” and press “Publish”. Then open “Publish status…”: the Google check after the publish shows whether every page is ready for Google. Or press “Publish to Google…”: it checks that the domain, the legal details and the legal pages are ready, turns off “Hidden from search engines” and opens the normal “Publish”, with the Search Console steps at the end.",
  "Κατάλογοι": "Listings",
  "Στη συνάντηση παράδοσης καθοδηγείτε τον ιατρό να στήσει ο ίδιος το Google Business Profile με τον λογαριασμό Google του, και το συνδέετε μαζί με τον ιστότοπο (ο σύνδεσμος του ιστότοπου μπαίνει στο προφίλ). Ίδιο όνομα, διεύθυνση και τηλέφωνο παντού, και στο DoctorAnytime, στον Χρυσό Οδηγό και στο Vrisko: αντιγράψτε τα από το πλαίσιο παρακάτω. Δεν ελέγχεται από εδώ.":
    "At the handover meeting you guide the doctor to set up their own Google Business Profile with their Google account, and you connect it to the site together (the site's link goes into the profile). The same name, address and phone everywhere, and in DoctorAnytime, Xrysos Odigos (the Greek Golden Pages) and vrisko: copy them from the box below. Not checked from here.",
  "Προεπισκόπηση συνδέσμου": "Link preview",
  "Facebook Sharing Debugger → Scrape Again, μία αποστολή του συνδέσμου στο WhatsApp, και ένα πάτημα WhatsApp/Viber από το δικό σας κινητό (ποτέ δοκιμή προς τον ιατρό). Ο επεξεργαστής διαβάζει μόνος του την αρχική σελίδα και την εικόνα 1200×630· τα κουμπιά WhatsApp/Viber δεν ελέγχονται από εδώ.":
    "Facebook Sharing Debugger → Scrape Again, one send of the link in WhatsApp, and one WhatsApp/Viber tap from your own phone (never a test to the doctor). The editor reads the home page and the 1200×630 image by itself; the WhatsApp/Viber buttons are not checked from here.",
  // RS-ONBOARD-06: the listing kit of «Κατάλογοι» and the link-preview check of «Προεπισκόπηση συνδέσμου» (lib/listing-kit.ts, publish/link-preview-check.ts)
  "Ώρες λειτουργίας": "Opening hours",
  "Στοιχεία ιατρείου για τους καταλόγους": "Office details for the listings",
  " Λείπουν στο περιεχόμενο του ιστότοπου: {fields}.": " Missing from the site's content: {fields}.",
  "Έλεγχος προεπισκόπησης": "Check the preview",
  "Η αρχική σελίδα διαβάστηκε, αλλά η εικόνα προεπισκόπησης όχι (χωρίς απάντηση)· ξαναπατήστε «Έλεγχος προεπισκόπησης».":
    "The home page was read, but the preview image was not (no answer); press “Check the preview” again.",
  "Η διεύθυνση της εικόνας προεπισκόπησης (og:image) δεν είναι έγκυρη.":
    "The address of the preview image (og:image) is not valid.",
  "Η εικόνα προεπισκόπησης (og:image) δεν βρέθηκε στον ιστότοπο (απάντηση {status}).":
    "The preview image (og:image) was not found on the site (answer {status}).",
  "Το αρχείο του og:image δεν διαβάζεται ως εικόνα (PNG, JPEG, WebP ή GIF).":
    "The og:image file cannot be read as an image (PNG, JPEG, WebP or GIF).",
  "Η εικόνα προεπισκόπησης είναι {width}×{height}· χρειάζεται {wantedWidth}×{wantedHeight}, με λόγο πλευρών 1,91:1.":
    "The preview image is {width}×{height}; it needs {wantedWidth}×{wantedHeight}, with an aspect ratio of 1.91:1.",
  "Η προεπισκόπηση συνδέσμου είναι σωστή: τίτλος, περιγραφή και εικόνα {width}×{height}.":
    "The link preview is right: title, description and a {width}×{height} image.",
  "Η εικόνα προεπισκόπησης (og:image) δείχνει άλλη διεύθυνση ({host}), όχι τον ιστότοπο.": "The preview image (og:image) points to another address ({host}), not to the site.",
  "Η κεφαλίδα της εικόνας προεπισκόπησης δεν βρέθηκε στα πρώτα byte του αρχείου, οπότε το μέγεθός της δεν διαβάστηκε· ελέγξτε το με το χέρι.":
    "The header of the preview image was not found in the first bytes of the file, so its size could not be read; check it by hand.",
  "Στην αρχική σελίδα λείπουν: {tags}.":
    "The home page is missing: {tags}.",
  "Ο ιστότοπος δεν απάντησε, οπότε η προεπισκόπηση συνδέσμου δεν διαβάστηκε.":
    "The site did not answer, so the link preview could not be read.",
  // components/handover-dialog.tsx, lib/handover-facts.ts: «Πακέτο παράδοσης» (todo p06-11)
  "Φτιάχνεται…": "Making…",
  "Ο ιστότοπος δεν έχει δημοσιευτεί ακόμη· το «Πακέτο παράδοσης» φτιάχνεται μετά την πρώτη δημοσίευση.":
    "The site has not been published yet; the “Handover pack” is made after the first publish.",
  "Προαιρετικό, μόνο αν το θέλει ο ιατρός. Μετά τον τομέα: Email Routing (info@τομέας προς το email του), Email Sending για τον τομέα και ο τομέας πιστοποιημένος στο Brevo (αποστολέας info@τομέας). Brevo: λογαριασμός του ιατρού, στον επεξεργαστή «Ρυθμίσεις ιστότοπου» → «Φόρμες» → «Newsletter» → «Λίστα παραληπτών ενημερωτικού» και «Πρότυπο email», μετά στην κάρτα ⋯ → «Κλειδί Brevo…», αφού ο «Τομέας» είναι ο τομέας (προσθέτει και τον έλεγχο Turnstile κατά των bots)· μετά δημοσιεύστε μία φορά. Στο Cloudflare (Workers & Pages → Settings → Variables and Secrets) ελέγξτε ότι υπάρχουν τα TURNSTILE_SECRET_KEY και BREVO_API_KEY. Δοκιμάστε μία εγγραφή με τη δική σας διεύθυνση. Αλλιώς, με τη συναίνεσή του, κλείστε τη στήλη newsletter στο «Κεφαλίδα & υποσέλιδο» (τότε δεν υπάρχει λογαριασμός Brevo ούτε βήμα). Χωρίς λίστα και πρότυπο η «Δημοσίευση» δείχνει προειδοποίηση και η εγγραφή στο newsletter δεν λειτουργεί.":
    "Optional, only if the doctor wants it. After the domain: Email Routing (info@domain to their inbox), Email Sending for the domain and the domain authenticated in Brevo (sender info@domain). Brevo: the doctor's own account; in the editor “Site settings” → “Forms” → “Newsletter” → “Newsletter list” and “Email template”, then on the card ⋯ → “Brevo key…”, once the “Domain” is the domain (it also adds the Turnstile check against bots); then publish once. In Cloudflare (Workers & Pages → Settings → Variables and Secrets) check that TURNSTILE_SECRET_KEY and BREVO_API_KEY are listed. Test one sign-up with your own address. Otherwise, with their consent, switch the newsletter column off in “Header & footer” (then there is no Brevo account or step). Without a list and a template, “Publish” shows a warning and the newsletter sign-up does not work.",
  "Κλείσιμο: υπογεγραμμένο συμφωνητικό πελάτη (πρόχειρο στο plans/42-page-builder, ελεγμένο από δικηγόρο) και έκδοση του τιμολογίου. Δεν ελέγχεται από εδώ.":
    "Closing: the client agreement signed (draft in plans/42-page-builder, read by a lawyer) and the invoice issued. Not checked from here.",
  "Αυτόματα: {automatic} · Με το χέρι: {needsYou}.": "Automatic: {automatic} · By hand: {needsYou}.",
  "Περίπου {minutes} λεπτά για τα δικά σας βήματα.": "About {minutes} minutes for your steps.",
  "Το πακέτο άνοιξε για εκτύπωση. Δεν άλλαξε τίποτα στους «Πελάτες»· η παράδοση σημειώνεται με το «Σήμανση ως παραδομένο».":
    "The pack opened for printing. Nothing changed in “Clients”; the handover is marked with “Mark as handed over”.",
  "Η εκτύπωση δεν άνοιξε. Δοκιμάστε ξανά· αν πάλι δεν ανοίξει, ανανεώστε τη σελίδα.":
    "Printing did not open. Try again; if it still does not open, reload the page.",
  "{step}: βήματα αναλυτικά": "{step}: detailed steps",
  // UXF-21: the one short sentence each handover step opens with; the vendor's detail follows behind «Βήματα αναλυτικά».
  "Ο ιατρός ανοίγει λογαριασμό Cloudflare και σας προσκαλεί· εσείς δέχεστε την πρόσκληση.":
    "The doctor opens a Cloudflare account and invites you; you accept the invitation.",
  "Ο ιατρός αγοράζει τον τομέα στο όνομά του· εσείς του στέλνετε το μήνυμα.":
    "The doctor buys the domain in their own name; you send them the message.",
  "Η «Πρώτη δημοσίευση…» δημοσιεύει τον ιστότοπο στον λογαριασμό του ιατρού (συνήθως 4–5 λεπτά).":
    "“First publish…” publishes the site in the doctor's account (usually 4–5 minutes).",
  "Όταν είναι έτοιμα ο τομέας και οι νομικές σελίδες, ανοίξτε τον ιστότοπο στις μηχανές αναζήτησης.":
    "Once the domain and the legal pages are ready, open the site to search engines.",
  "Αν ο ιατρός έχει ήδη email σε αυτόν τον τομέα, κρατήστε το πριν αλλάξουν οι nameservers.":
    "If the doctor already has email on this domain, keep it working before the nameservers change.",
  "Γράψτε στους «Πελάτες» με ποιο email μπαίνει ο ιατρός σε κάθε λογαριασμό.":
    "In “Clients”, write the email the doctor signs in with for each account.",
  "Στη συνάντηση παράδοσης ο ιατρός στήνει μαζί σας το Google Business Profile.":
    "At the handover meeting the doctor sets up the Google Business Profile with you.",
  "Ο επεξεργαστής ελέγχει ότι η διεύθυνση του ιστότοπου δείχνει την τελευταία έκδοση.":
    "The editor checks that the site address shows the latest version.",
  "Ο επεξεργαστής κλείνει τη διεύθυνση workers.dev, ώστε ο ιστότοπος να απαντά μόνο στον τομέα.":
    "The editor closes the workers.dev address so the site answers only on the domain.",
  "Συνδέστε τον ιστότοπο με το Google Search Console.": "Connect the site to Google Search Console.",
  "Μία ανάγνωση ελέγχει αυτόματα ό,τι γίνεται πριν την παράδοση.": "One read checks automatically what it can before the handover.",
  "Ελέγξτε πώς φαίνεται ο σύνδεσμος του ιστότοπου όταν τον στέλνετε.": "Check how the site link looks when you send it.",
  "Κλείστε με υπογεγραμμένο συμφωνητικό και τιμολόγιο.": "Close with a signed agreement and the invoice.",
  "Γράψτε το email ή το τηλέφωνό σας στη γραμμή υποστήριξης πριν το δώσετε.":
    "Write your email or phone on the support line before you give it.",

  // lib/key-widening.ts
  "Κλειδί για όλους τους πελάτες": "Key for all clients",
  "Μία φορά για όλους τους πελάτες: στο Cloudflare με τον δικό σας χρήστη → εικονίδιο προσώπου (πάνω δεξιά) → My Profile → API Tokens → restoria-control-plane → ⋯ → Edit → Account Resources → Include → All accounts (και στο Zone Resources: All zones) → Continue to summary → Update token. Η τιμή του κλειδιού δεν αλλάζει· μετά πατήστε «Αποθήκευση» στις «Ρυθμίσεις δημοσίευσης…». Το «All accounts» εμφανίζεται μόνο όταν ο χρήστης σας ανήκει σε δύο ή περισσότερους λογαριασμούς: αν λείπει, δεχτείτε πρώτα την πρόσκληση Super Administrator του πελάτη. Αν το Cloudflare δεν αφήνει την αλλαγή, φτιάξτε νέο κλειδί με τα ίδια δικαιώματα και «All accounts» και επικολλήστε το στις ρυθμίσεις.":
    "Once for all clients: in Cloudflare with your own user → face icon (top right) → My Profile → API Tokens → restoria-control-plane → ⋯ → Edit → Account Resources → Include → All accounts (and in Zone Resources: All zones) → Continue to summary → Update token. The key's value does not change; then press “Save” in “Publish settings…”. “All accounts” appears only when your user belongs to two or more accounts: if it is missing, first accept the client's Super Administrator invitation. If Cloudflare does not allow the change, create a new key with the same permissions and “All accounts” and paste it in the settings.",
  "Το κλειδί Cloudflare φτάνει μόνο σε συγκεκριμένους λογαριασμούς, οπότε για κάθε νέο πελάτη θα έπρεπε να το αλλάζετε.":
    "The Cloudflare key reaches only certain accounts, so you would have to change it for every new client.",
  "Το κλειδί Cloudflare δεν φτάνει ακόμη στον λογαριασμό αυτού του πελάτη.":
    "The Cloudflare key does not reach this client's account yet.",

  // lib/mail-send-copy.ts
  "Η αποστολή email χρειάζεται μια ρύθμιση από τον τεχνικό σας.": "Sending email needs a setting from your technician.",

  // lib/mail-send.ts
  "Η αποστολή χρειάζεται τις «Ρυθμίσεις email» (διακομιστής, θύρα, email) και τον κωδικό εφαρμογής.":
    "Sending needs “Email settings” (server, port, email) and the app password.",
  "Το μήνυμα δεν στάλθηκε. Ελέγξτε τις «Ρυθμίσεις email» και τον κωδικό εφαρμογής, και ότι υπάρχει σύνδεση στο internet.":
    "The message was not sent. Check “Email settings” and the app password, and that you are connected to the internet.",

  // lib/mail-settings-rules.ts
  "Γράψτε τη διεύθυνση του διακομιστή αλληλογραφίας, π.χ. smtp.gmail.com.":
    "Write the address of the mail server, e.g. smtp.gmail.com.",
  "Η θύρα είναι αριθμός, συνήθως 465 ή 587.": "The port is a number, usually 465 or 587.",
  "Γράψτε τη διεύθυνση email του λογαριασμού σας (π.χ. onoma@gmail.com).":
    "Write your account's email address (e.g. onoma@gmail.com).",
  "Το όνομα αποστολέα χωράει έως {maximum} χαρακτήρες.": "The sender name can hold up to {maximum} characters.",
  "Ο κωδικός εφαρμογής δεν φαίνεται σωστός· αντιγράψτε τον ξανά από τον λογαριασμό σας.":
    "The app password does not look right; copy it again from your account.",
  "Διεύθυνση διακομιστή αλληλογραφίας": "Mail server address",
  "Θύρα": "Port",
  "Κωδικός": "Password",
  "Συμπληρώνεται μόνη της όταν διαλέξετε πάροχο. Αλλάξτε την μόνο αν σας την έδωσε ο τεχνικός σας.":
    "Filled in when you pick a provider. Change it only if your technician gave it to you.",
  "Συνήθως 465 ή 587. Συμπληρώνεται μόνη της όταν διαλέξετε πάροχο.": "Usually 465 or 587. Filled in when you pick a provider.",
  "Η διεύθυνση του λογαριασμού σας· από αυτήν φεύγουν τα μηνύματα.":
    "Your account's address; the messages are sent from it.",
  "Όνομα χρήστη SMTP": "SMTP login",
  "Μόνο αν ο πάροχός σας δίνει ξεχωριστό όνομα χρήστη (π.χ. το Brevo)· αλλιώς αφήστε το κενό και χρησιμοποιείται το email σας.":
    "Only if your provider gives a separate login (e.g. Brevo); otherwise leave it empty and your email is used.",
  "Το όνομα χρήστη SMTP δεν φαίνεται σωστό· αφήστε το κενό ή αντιγράψτε το ξανά από τον πάροχό σας.":
    "The SMTP login does not look right; leave it empty or copy it again from your provider.",
  "Στο Brevo: SMTP & API → SMTP. Εκεί φαίνονται το «Όνομα χρήστη SMTP» (τελειώνει σε @smtp-brevo.com), που το γράφετε στο «Για προχωρημένους», και το κλειδί SMTP, που είναι ο κωδικός.":
    "In Brevo: SMTP & API → SMTP. There you see the “SMTP login” (it ends in @smtp-brevo.com), which you write under “Advanced”, and the SMTP key, which is the password.",
  "Το όνομα που βλέπει ο παραλήπτης, π.χ. Γιώργος Σωτηρόπουλος.":
    "The name the recipient sees, e.g. George Sotiropoulos.",
  "Κωδικός εφαρμογής (app password) από τις ρυθμίσεις ασφαλείας του λογαριασμού σας, όχι ο κανονικός κωδικός. Αποθηκεύεται μόνο στο αρχείο κλειδιών αυτού του υπολογιστή· αφήστε το κενό για να μείνει ο αποθηκευμένος.":
    "App password from your account's security settings, not your normal password. It is stored only in this computer's key file; leave it empty to keep the stored one.",

  // lib/mail-settings.ts
  "Οι ρυθμίσεις email δεν στάλθηκαν σωστά· ανοίξτε τις ξανά και δοκιμάστε πάλι.":
    "The email settings were not sent correctly; open them again and try again.",

  // lib/prospect-sample.ts
  "Ιστότοπος (HTML)": "Site (HTML)",
  "Για το δείγμα χρειάζεται η ειδικότητα: διαλέξτε την στα στοιχεία του πελάτη και πατήστε «Αποθήκευση».":
    "The sample needs the specialty: choose it in the client's details and press “Save”.",
  "Το δείγμα αυτού του πελάτη έχει δημοσιευτεί, οπότε δεν αντικαθίσταται. Συνεχίστε στον ιστότοπό του από «Οι ιστότοποί μου».":
    "This client's sample has been published, so it is not replaced. Continue on their site from “My sites”.",
  "Το όνομα φακέλου του δείγματος το έχει ήδη άλλος ιστότοπος. Αλλάξτε λίγο το όνομα του πελάτη και δοκιμάστε ξανά.":
    "The sample's folder name is already used by another site. Change the client's name a little and try again.",
  "Το δείγμα αυτού του πελάτη φτιάχνεται ήδη· περιμένετε να τελειώσει.":
    "This client's sample is already being made; wait for it to finish.",
  "Ο ιστότοπος-δείγμα φτιάχτηκε, αλλά δεν βρέθηκε Google Chrome ή Microsoft Edge σε αυτόν τον υπολογιστή, οπότε δεν βγήκαν εικόνες ούτε αρχείο HTML. Εγκαταστήστε τον Google Chrome ή τον Microsoft Edge και πατήστε ξανά «Δείγμα ιστότοπου».":
    "The sample site was made, but no Google Chrome or Microsoft Edge was found on this computer, so there are no images or HTML file. Install Google Chrome or Microsoft Edge and press “Site sample” again.",
  "Ο ιστότοπος-δείγμα φτιάχτηκε, αλλά το πρόγραμμα περιήγησης δεν έβγαλε όλα τα αρχεία:":
    "The sample site was made, but the browser did not produce all the files:",
  "Τα στοιχεία του πελάτη δεν φτάνουν για δείγμα: {message}":
    "The client's details are not enough for a sample: {message}",

  // lib/publish-copy.ts
  "Ο ελεύθερος χώρος του δίσκου είναι μόνο {free} GB, κάτω από το όριο των {limit} GB· ελευθερώστε χώρο, αλλιώς οι δημοσιεύσεις και τα αντίγραφα ασφαλείας μπορεί να αποτύχουν.":
    "Only {free} GB of disk space is free, under the limit of {limit} GB. Free some space, or publishing and backups may fail.",
  "Πρώτη δημοσίευση…": "First publish…",
  "Ρυθμίσεις δημοσίευσης…": "Publish settings…",
  "Αναβάθμιση όλων…": "Upgrade all…",
  "Επαναφορά από GitHub…": "Restore from GitHub…",
  "Λήψη αλλαγών": "Get changes",
  "Βήμα-βήμα": "Step by step",
  "Μετάβαση": "Go to",
  "Πεδία προς διόρθωση. Το «Μετάβαση» ανοίγει τον επεξεργαστή στο πεδίο· μετά τη διόρθωση πατήστε ξανά το ίδιο κουμπί στην κάρτα του ιστότοπου.":
    "Fields to fix. “Go to” opens the editor at the field; after fixing it press the same button on the site's card again.",
  "Πεδία με προειδοποίηση. Το «Μετάβαση» ανοίγει τον επεξεργαστή στο πεδίο· η δημοσίευση μπορεί να συνεχιστεί και χωρίς διόρθωση.":
    "Fields with a warning. “Go to” opens the editor at the field; the publish can go on without fixing it.",
  "Δοκιμαστική δημοσίευση": "Test publish",
  "Δοκιμαστική δημοσίευση…": "Test publish…",
  "Πεδία προς διόρθωση. Το «Μετάβαση» ανοίγει το πεδίο εδώ· μετά τη διόρθωση πατήστε ξανά «Δημοσίευση».":
    "Fields to correct. “Go to” opens the field here; after the fix press “Publish” again.",
  "Κάθε δημοσίευση, και η δοκιμαστική, χρειάζεται πρώτα τις ρυθμίσεις δημοσίευσης αυτού του υπολογιστή (μία φορά).":
    "Every publish, a test one too, first needs this computer's publish settings (once).",
  "Για να δοκιμάσετε τη δημοσίευση πριν συμπληρωθούν αυτά: «Δοκιμαστική δημοσίευση…». Τα στοιχεία του πελάτη φαίνονται τότε ως προειδοποιήσεις και ο ιστότοπος ανοίγει σε όποιον έχει τη διεύθυνσή του, αλλά δεν εμφανίζεται στο Google.":
    "To try publishing before these are filled in: “Test publish…”. The client's details then show as warnings, and anyone with the site's address can open it, but Google does not list it.",
  "{count} από αυτά σταματούν και τη δοκιμαστική δημοσίευση. Ξεκινήστε από αυτά.": "{count} of these also stop a test publish. Start with them.",
  "Ο ιστότοπος είναι ανοιχτός στο Google, οπότε δεν γίνεται δοκιμαστική δημοσίευση· συμπληρώστε τα παραπάνω για την κανονική.":
    "The site is open to Google, so a test publish is not possible; fill in the above for the normal one.",
  "Μετάβαση στο πρώτο": "Go to the first one",
  "Για δοκιμές: τα στοιχεία του παραδείγματος δεν εμποδίζουν τη δημοσίευση· ο ιστότοπος ανοίγει σε όποιον έχει τη διεύθυνσή του, αλλά δεν εμφανίζεται στο Google.":
    "For trying out: the example's details do not stop the publish; anyone with the site's address can open it, but Google does not list it.",
  "Δοκιμαστική": "Test",
  // lib/publish-copy.ts: the status of an older version that is hidden while the local setting is not (AUD-07-d-001)
  "Η έκδοση που δείχνει τώρα ο ιστότοπος είναι κρυφή από τις μηχανές αναζήτησης, ενώ η ρύθμιση σε αυτόν τον υπολογιστή δεν είναι. Η επόμενη «Δημοσίευση» φέρνει ξανά τη δική σας ρύθμιση.":
    "The version the site shows now is hidden from search engines, while the setting on this computer is not. The next “Publish” brings your setting back.",
  "Δοκιμαστική: η τελευταία δημοσίευση έγινε χωρίς έλεγχο των στοιχείων του πελάτη και ο ιστότοπος είναι κρυφός από τις μηχανές αναζήτησης.":
    "Test: the last publish was made without checking the client's details, and the site is hidden from search engines.",
  "Κατάσταση δημοσίευσης…": "Publish status…",
  "Επαναφορά έκδοσης…": "Restore version…",
  "Απόκρυψη από το κοινό…": "Hide from the public…",
  "Επανεμφάνιση στο κοινό…": "Show to the public again…",
  "Αναβάθμιση μηχανής…": "Upgrade engine…",
  "Πρόσκληση συνεργατών…": "Invite colleagues…",
  "Επισκευή δημοσίευσης…": "Repair publishing…",
  "Σύνδεση τομέα…": "Connect domain…",
  "Επιστροφή": "Back",
  "Επιστροφή στην «Πρώτη δημοσίευση»": "Back to “First publish”",
  "Επιστροφή στη «Δημοσίευση»": "Back to “Publish”",
  "Κλειδί Brevo…": "Brevo key…",
  "Προβολή δημοσιευμένου ιστότοπου": "View published site",
  "Προβολή αποθετηρίου στο GitHub": "View repository on GitHub",
  "Αρχείο ενεργειών…": "Activity log…",
  "Οδηγός παράδοσης…": "Handover guide…",
  "Ο ιστότοπος αντιγράφεται σε αυτόν τον υπολογιστή και γίνεται επεξεργάσιμος στη Restoria· ο φάκελος από τον οποίο ανοίχτηκε δεν αλλάζει ποτέ. Από εκεί και πέρα η «Δημοσίευση» αποθηκεύει τις αλλαγές στο αποθετήριο GitHub του ιστότοπου και η υπάρχουσα κατασκευή του στο Cloudflare τον δημοσιεύει· κρατά συνήθως 2–3 λεπτά. Πριν από κάθε δημοσίευση βλέπετε τι θα σταλεί και το επιβεβαιώνετε.":
    "The site is copied to this computer and becomes editable in Restoria; the folder it was opened from is never changed. From then on “Publish” saves the changes to the site's GitHub repository and its existing Cloudflare build publishes it; that usually takes 2–3 minutes. Before each publish you see what will be sent and confirm it.",
  "Χρειάζονται αποθηκευμένες «Ρυθμίσεις δημοσίευσης…», ο υπολογιστής συνδεδεμένος στο GitHub με τον λογαριασμό τους, και ο φάκελος ενημερωμένος με το GitHub (αν δεν είναι, ζητήστε το από τον τεχνικό σας).":
    "It needs saved “Publish settings…”, this computer signed in to GitHub with their account, and the folder up to date with GitHub (if it is not, ask your technician).",
  "Σύνδεση": "Connect",
  "Ο ιστότοπος συνδέθηκε με το αποθετήριο {repo} και είναι πλέον επεξεργάσιμος.":
    "The site was connected to the repository {repo} and is now editable.",
  "Χωρίς αντίγραφο ασφαλείας": "No backup",
  "Αντίγραφο ασφαλείας: {elapsedPhrase}": "Backup: {elapsedPhrase}",
  // UXF-24: said once in «Χρειάζονται προσοχή», with the count
  "Χωρίς αντίγραφο ασφαλείας: {count} ιστότοποι ({sites}).": "No backup: {count} sites ({sites}).",
  "{names} και {count} ακόμη": "{names} and {count} more",
  // UXF-24 review: each tray box is named after its site; «Έλεγχος τώρα» says what it found
  "Δραστηριότητα: {name}": "Activity: {name}",
  "Κατάσταση του «{name}»: {state}": "State of “{name}”: {state}",
  // UXF-42: the published state has one name in the badge, the chip and the provision lines (B1-29, B5-04)
  "Δημοσιευμένος": "Published",
  // UXF-24: a «Δημοσιευμένος» that only the last publish says, and the check that reads the real state
  "Δημοσιευμένος (δεν έχει ελεγχθεί)": "Published (not checked)",
  "Δημοσιευμένος (από την τελευταία δημοσίευση)": "Published (from the last publish)",
  "Αυτή η κατάσταση προέρχεται από την τελευταία δημοσίευση από αυτόν τον υπολογιστή· δεν έχει ρωτηθεί το Cloudflare τώρα.":
    "This state comes from the last publish from this computer; Cloudflare has not been asked now.",
  "Πατήστε «Έλεγχος τώρα».": "Press “Check now”.",
  "{action}: κατάσταση του «{name}»": "{action}: state of “{name}”",
  "{name}: ελέγχεται η δημοσίευση…": "{name}: checking the publish…",
  "Αντίγραφο ασφαλείας (GitHub)": "Backup (GitHub)",
  // UXF-42 review (R-182): the menu item opens the status dialog, so it ends in «…»; the dialog's title keeps the bare words.
  "Αντίγραφο ασφαλείας (GitHub)…": "Backup (GitHub)…",
  "Η δημοσίευση δεν ξεκίνησε": "The publish did not start",
  "Οι τελευταίες αλλαγές δεν αποθηκεύτηκαν, ή είναι ανοιχτή μια παλαιότερη έκδοση μόνο για προβολή, οπότε η δημοσίευση δεν ξεκίνησε: θα έστελνε την προηγούμενη αποθηκευμένη έκδοση. Αποθηκεύστε τις αλλαγές (ή κλείστε την προβολή) και επιλέξτε ξανά «Δημοσίευση».":
    "The latest changes were not saved, or an older read-only version is open, so the publish did not start: it would have sent the previous saved version. Save the changes (or close the view) and choose “Publish” again.",
  "Οι ρυθμίσεις δημοσίευσης δεν διαβάστηκαν αυτή τη στιγμή: τα Windows άργησαν να απαντήσουν. Δοκιμάστε ξανά σε λίγο.":
    "The publishing settings could not be read just now: Windows was slow to answer. Try again in a moment.",
  "Δεν έχουν αποθηκευτεί ακόμη ρυθμίσεις δημοσίευσης σε αυτόν τον υπολογιστή.":
    "No publish settings are saved on this computer yet.",
  "Αποθηκεύτηκε · δεν έχει ελεγχθεί ακόμη": "Saved · not checked yet",
  " · λογαριασμοί: {accountCount}": " · accounts: {accountCount}",
  "Αποθηκεύτηκε · ελέγχθηκε {formatHistoryDate}{accounts}": "Saved · checked {formatHistoryDate}{accounts}",
  "Κλειδί Cloudflare: {settingsStatusLine}": "Cloudflare key: {settingsStatusLine}",
  "Συνεργάτες": "Colleagues",
  "Όσοι φτιάχνουν και δημοσιεύουν ιστότοπους με το δικό τους αντίγραφο του επεξεργαστή, τον δικό τους λογαριασμό GitHub και το δικό τους κλειδί Cloudflare. Η Restoria τους προσκαλεί ως Administrator στον λογαριασμό Cloudflare κάθε ιατρού, στην «Πρώτη δημοσίευση…» και με «Πρόσκληση συνεργατών…». Η λίστα μένει μόνο σε αυτόν τον υπολογιστή.":
    "People who make and publish sites with their own copy of the editor, their own GitHub account and their own Cloudflare key. Restoria invites them as Administrator to each doctor's Cloudflare account, at “First publish…” and with “Invite colleagues…”. The list stays only on this computer.",
  "Κάθε συνεργάτης των «Ρυθμίσεων δημοσίευσης…» που δεν είναι ακόμη μέλος του λογαριασμού Cloudflare του ιατρού παίρνει πρόσκληση ως Administrator. Πρώτα θα δείτε ποιοι· τίποτα δεν στέλνεται πριν επιβεβαιώσετε.":
    "Each colleague in “Publish settings…” who is not yet a member of the doctor's Cloudflare account gets an invitation as Administrator. You first see who; nothing is sent before you confirm.",
  "Το νέο κλειδί Cloudflare δεν αποθηκεύτηκε. Επικολλήστε το ξανά στο πεδίο «Κλειδί Cloudflare» πριν πατήσετε «Αποθήκευση», ή κλείστε το παράθυρο για να μείνει το προηγούμενο.":
    "The new Cloudflare key was not saved. Paste it again in the “Cloudflare key” field before pressing “Save”, or close the window to keep the previous one.",
  "Επικολλήστε το κλειδί Cloudflare (API token) που δημιουργήσατε.":
    "Paste the Cloudflare key (API token) you created.",
  "Γράψτε το όνομα του οργανισμού GitHub όπου θα μπαίνουν τα αποθετήρια των ιστότοπων.":
    "Write the name of the GitHub organization where the sites' repositories will go.",
  "Γράψτε το όνομα του λογαριασμού GitHub με τον οποίο δημοσιεύει ο επεξεργαστής.":
    "Write the name of the GitHub account the editor publishes with.",
  "Διαλέξτε τον λογαριασμό Cloudflare του ιστότοπου.": "Choose the site's Cloudflare account.",
  "Διαλέξτε λογαριασμό…": "Choose an account…",
  "Το αναγνωριστικό λογαριασμού (Account ID) δεν είναι σωστό: έχει 32 χαρακτήρες, μόνο ψηφία και γράμματα a έως f. Αντιγράψτε το ξανά ολόκληρο από το Cloudflare.":
    "The account identifier (Account ID) is not right: it has 32 characters, only digits and letters a to f. Copy it again in full from Cloudflare.",
  "Όλα είναι ήδη στη θέση τους· δεν υπάρχει κάτι να γίνει.":
    "Everything is already in place; there is nothing to do.",
  "Πρώτα χρειάζεται να κάνετε εσείς τα βήματα που σημειώνονται. Μετά πατήστε «Έλεγχος ξανά».":
    "First you need to do the steps that are marked. Then press “Check again”.",
  "θα γίνει 1 βήμα": "1 step will be done",
  "θα γίνουν {pending} βήματα": "{pending} steps will be done",
  "Με την «{executeLabel}» {steps}. Τίποτα δεν έχει αλλάξει ακόμη.":
    "With “{executeLabel}” {steps}. Nothing has changed yet.",
  "Με τη «{executeLabel}» {steps}. Τίποτα δεν έχει αλλάξει ακόμη.":
    "With “{executeLabel}” {steps}. Nothing has changed yet.",
  "Η ενέργεια έγινε· η κατασκευή συνεχίζεται στο Cloudflare και ο δημοσιευμένος ιστότοπος ενημερώνεται σε λίγα λεπτά.":
    "The action was done; the build continues in Cloudflare and the published site updates in a few minutes.",
  "Η ενέργεια τελείωσε, αλλά κάποια βήματα απέτυχαν· δείτε ποια παρακάτω.":
    "The action finished, but some steps failed; see which ones below.",
  "Η ενέργεια σταμάτησε σε ένα βήμα που χρειάζεται εσάς· δείτε το παρακάτω.":
    "The action stopped at a step that needs you; see it below.",
  "Ολοκληρώθηκε.": "Done.",
  "Για επιβεβαίωση γράψτε το όνομα φακέλου «{slug}»:": "To confirm, type the folder name “{slug}”:",
  "Δημοσιευμένη έκδοση: {live}.": "Published version: {live}.",
  "Ο ιστότοπος είναι κρυφός από το κοινό, οπότε δεν ελέγχθηκε ποια έκδοση δείχνει.":
    "The site is hidden from the public, so it was not checked which version it shows.",
  "Ο ιστότοπος δεν έχει δημοσιευτεί ακόμη.": "The site is not published yet.",
  "Ο δημοσιευμένος ιστότοπος δεν απάντησε με την έκδοσή του.": "The published site did not answer with its version.",
  "Διεύθυνση: {url}": "Address: {url}",
  "Τελευταία δημοσίευση από εδώ: {published}.": "Last publish from here: {published}.",
  "Τοπική αναθεώρηση {revision}· δεν έχει δημοσιευτεί ακόμη.": "Local revision {revision}; not published yet.",
  "Τοπική αναθεώρηση {revision}· δημοσιευμένη αναθεώρηση {publishedRevision}.":
    "Local revision {revision}; published revision {publishedRevision}.",
  "Η κατασκευή συνεχίζεται· η κατάσταση ανανεώνεται μόνη της κάθε 10 δευτερόλεπτα.":
    "The build continues; the status refreshes by itself every 10 seconds.",
  "Ελέγχθηκε {checkedAt}": "Checked {checkedAt}",
  "Ελέγχθηκε {checkedAt}.": "Checked {checkedAt}.",
  "1 ιστότοπος": "1 site",
  "{count} ιστότοποι": "{count} sites",
  "Θα αναβαθμιστούν {sites}, ένας κάθε φορά με μικρή παύση ανάμεσα. Πρώτα οι {firstWave}· οι υπόλοιποι συνεχίζουν μόνο αφού αυτοί δημοσιευτούν.":
    "{sites} will be upgraded, one at a time with a short pause between them. The first {firstWave} go first; the others go on only once those are published.",
  "Θα αναβαθμιστούν {sites}, ένας κάθε φορά με μικρή παύση ανάμεσα.": "{sites} will be upgraded, one at a time with a short pause between them.",
  "Αν η νέα έκδοση ενός ιστότοπου δεν δημοσιευτεί, η αναβάθμιση σταματά μόνη της. Κάθε ιστότοπος χρειάζεται συνήθως 2–3 λεπτά κατασκευής στο Cloudflare.":
    "If the new version of a site is not published, the upgrade stops by itself. Each site usually needs 2–3 minutes of building in Cloudflare.",
  "Κάθε ιστότοπος ελέγχεται πρώτα και βλέπετε τι θα αλλάξει στον καθένα· τίποτα δεν αλλάζει πριν πατήσετε «Αναβάθμιση». Συνεχίζει και με κλειστό το παράθυρο· αν κλείσει ο επεξεργαστής, η «Συνέχεια» προχωρά από εκεί που έμεινε.":
    "Each site is checked first and you see what will change on each; nothing changes before you press “Upgrade”. It goes on with the window closed too; if the editor closes, “Continue” goes on from where it left off.",
  "«{name}»: χρειάζεται πρώτα κάτι από εσάς· αναβαθμίστε τον από το δικό του μενού.":
    "“{name}”: something is needed from you first; upgrade it from its own menu.",
  "«{name}»: είναι ήδη ενημερωμένος.": "“{name}”: it is already up to date.",
  "«{name}»: χρειάζεται επιβεβαίωση· αναβαθμίστε τον από το δικό του μενού.":
    "“{name}”: it needs confirmation; upgrade it from its own menu.",
  "«{name}»: θα αναβαθμιστεί. {upgradeSummary}": "“{name}”: it will be upgraded. {upgradeSummary}",
  "«{name}»: απέτυχε. {message}": "“{name}”: it failed. {message}",
  "Ο ιστότοπος παραμένει δημοσιευμένος· διαγράφεται μόνο το αντίγραφο σε αυτόν τον υπολογιστή.":
    "The site stays published; only the copy on this computer is deleted.",
  "Για να κλείσει και ο δημοσιευμένος ιστότοπος, επιλέξτε πρώτα «{name}» από το μενού ⋯ του ιστότοπου.":
    "To hide the published site from the public too, first choose “{name}” from the site's ⋯ menu.",
  "Ο ιστότοπος μένει στο Cloudflare, κρυφός από το κοινό όπως είναι τώρα· διαγράφεται μόνο το αντίγραφο σε αυτόν τον υπολογιστή.":
    "The site stays on Cloudflare, hidden from the public as it is now; only the copy on this computer is deleted.",
  "Ο τομέας του ιατρού μπαίνει στον λογαριασμό Cloudflare του ιστότοπου και συνδέεται με τον ιστότοπο. Πρώτα θα δείτε τι θα γίνει· τίποτα δεν αλλάζει πριν επιβεβαιώσετε.":
    "The doctor's domain goes into the site's Cloudflare account and is connected to the site. You first see what will happen; nothing changes before you confirm.",
  "Ο τομέας που αγόρασε ο ιατρός, χωρίς https:// και www, π.χ. dr-onoma.gr. Δεν χρειάζεται να τον ξαναγράψετε στις επόμενες φορές.":
    "The domain the doctor bought, without https:// and www, e.g. dr-onoma.gr. You will not need to type it again.",

  // lib/rating-scan.ts
  "Η ανάγνωση από το Google χρειάζεται τον Google Chrome, που δεν βρέθηκε σε αυτόν τον υπολογιστή. Εγκαταστήστε τον και πατήστε ξανά «Ανάγνωση αριθμών», ή γράψτε τη βαθμολογία και τον αριθμό κριτικών με το χέρι.":
    "Reading from Google needs Google Chrome, which was not found on this computer. Install it and press “Read figures” again, or type the rating and the number of reviews by hand.",
  "Λείπει ένα πρόγραμμα του επεξεργαστή για την ανάγνωση από το Google. Γράψτε τη βαθμολογία και τον αριθμό κριτικών με το χέρι και ζητήστε από τον τεχνικό σας να το εγκαταστήσει.":
    "A program the editor needs for reading from Google is missing. Type the rating and the number of reviews by hand, and ask your technician to install it.",
  "Δεν έχει οριστεί σύνδεσμος DoctorAnytime στην ομάδα «Διαδίκτυο».":
    "No DoctorAnytime link is set in the “Online presence” group.",
  "Το DoctorAnytime απάντησε με σφάλμα {status}· δοκιμάστε ξανά αργότερα.":
    "DoctorAnytime answered with error {status}; try again later.",
  "Η σελίδα του DoctorAnytime δεν έδειξε βαθμολογία· ελέγξτε ότι ο σύνδεσμος οδηγεί στο προφίλ του ιατρού.":
    "The DoctorAnytime page showed no rating; check that the link leads to the doctor's profile.",
  "Το DoctorAnytime δεν απάντησε μέσα σε 10 δευτερόλεπτα· δοκιμάστε ξανά.":
    "DoctorAnytime did not answer within 10 seconds; try again.",
  "Δεν ήταν δυνατή η πρόσβαση στο DoctorAnytime· ελέγξτε την πρόσβαση στο internet.":
    "DoctorAnytime could not be reached; check the internet access.",
  "Δεν έχει οριστεί σύνδεσμος Google Maps στην ομάδα «Διαδίκτυο».":
    "No Google Maps link is set in the “Online presence” group.",
  "Η σελίδα του Google Maps δεν έδειξε αριθμό κριτικών· δοκιμάστε ξανά σε λίγο και ελέγξτε ότι ο σύνδεσμος οδηγεί στο ίδιο το ιατρείο.":
    "The Google Maps page showed no number of reviews; try again in a moment and check that the link leads to the business itself.",
  "Το Google Maps δεν απάντησε μέσα σε 20 δευτερόλεπτα· δοκιμάστε ξανά.":
    "Google Maps did not answer within 20 seconds; try again.",
  "Ο Chrome δεν μπόρεσε να ανοίξει τη σελίδα του Google Maps· δοκιμάστε ξανά.":
    "Chrome could not open the Google Maps page; try again.",

  // lib/route-guards.ts
  "Η ενέργεια δημοσίευσης σταμάτησε από ένα απρόσμενο σφάλμα του επεξεργαστή, όχι από πρόβλημα του δίσκου. Ό,τι έγινε ως εκεί φαίνεται στο «Αρχείο ενεργειών…» του ιστότοπου (μενού ⋯ της κάρτας)· δοκιμάστε ξανά, και αν επαναληφθεί, οι λεπτομέρειες είναι στο παράθυρο όπου τρέχει ο επεξεργαστής.":
    "The publish action stopped because of an unexpected editor error, not a disk problem. What was done up to then is shown in the site's “Activity log…” (the card's ⋯ menu); try again, and if it repeats, the details are in the window where the editor runs.",

  // lib/site-filter.ts
  "Μόνο για ανάγνωση": "Read-only",
  "Περισσότεροι ιστότοποι": "More sites",
  "Εμφανίζονται οι πρώτοι {drawn} από {matching} ιστότοπους.": "Showing the first {drawn} of {matching} sites.",
  "Εμφανίζεται 1 από {total} ιστότοπους.": "Showing 1 of {total} sites.",
  "Εμφανίζονται {shown} από {total} ιστότοπους.": "Showing {shown} of {total} sites.",

  // lib/site-requests.ts
  "Δώστε ένα όνομα φακέλου.": "Give a folder name.",
  "Ο επεξεργαστής φτιάχνει ιστότοπους ιατρείων. Διαλέξτε είδος: ιατρείο.":
    "The editor makes sites for doctors' offices. Choose the type: Office.",
  "Το αρχείο πελάτη έχει λάθη. {message}": "The client file has errors. {message}",
  "Διαλέξτε από πού θα ξεκινήσει ο νέος ιστότοπος.": "Choose where the new site starts from.",
  "Το παράδειγμα που ζητήθηκε δεν υπάρχει σε αυτή την εγκατάσταση του επεξεργαστή.":
    "The example you asked for does not exist in this installation of the editor.",
  "Δώστε τη διαδρομή του φακέλου του αποθετηρίου.": "Enter the path of the repository folder.",
  "Η παραλλαγή εμφάνισης πρέπει να είναι ακέραιος αριθμός από {seedMin} έως {seedMax}.":
    "The look variant must be a whole number from {seedMin} to {seedMax}.",
  "Το αίτημα δημιουργίας ιστότοπου δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά.": "The request to create a site is not valid. Reload the page and try again.",
  "Το αίτημα μετονομασίας δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά.": "The request to rename is not valid. Reload the page and try again.",
  "Το αίτημα επαναφοράς δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά.": "The request to restore is not valid. Reload the page and try again.",
  "Δεν στάλθηκε κανένα αρχείο για ανέβασμα.": "No file was sent to upload.",
  "Ο λόγος αποθήκευσης δεν είναι έγκυρος. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά.": "The reason for saving is not valid. Reload the page and try again.",
  "Λείπει η έκδοση του ιστότοπου από το αίτημα αποθήκευσης· φορτώστε ξανά τη σελίδα.":
    "The site's version is missing from the save request; reload the page.",
  "Το στοιχείο του κάδου δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά.": "The trash item is not valid. Reload the page and try again.",
  "Το αίτημα αδειάσματος του κάδου δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά.": "The request to empty the trash is not valid. Reload the page and try again.",

  // lib/sites.ts
  "Αυτόματη αποθήκευση": "Autosave",
  "Επαναφορά παλαιότερης έκδοσης": "Restore older version",
  "Πριν από την επαναφορά": "Before the restore",
  // Also «Πελάτες»'s button (`CREATE_SITE_LABEL`): one English for both, in the history's action style.
  "Δημιουργία ιστότοπου": "Create site",
  "Ο ιστότοπος δεν βρέθηκε.": "The site was not found.",
  "Ο φάκελος του ιστότοπου χρησιμοποιείται από άλλο πρόγραμμα (π.χ. την Εξερεύνηση αρχείων). Κλείστε το και δοκιμάστε ξανά.":
    "The site's folder is in use by another program (e.g. File Explorer). Close it and try again.",
  "Τα στοιχεία δημοσίευσης στο αρχείο site.json του ιστότοπου είναι κατεστραμμένα. Ανοίξτε ξανά τις ρυθμίσεις δημοσίευσης του ιστότοπου ή επαναφέρετε παλαιότερη έκδοση.":
    "The publish details in the site's site.json file are damaged. Open the site's publish settings again or restore an older version.",
  "Το αρχείο στοιχείων του ιστότοπου (site.json) είναι κατεστραμμένο, οπότε ο ιστότοπος δεν ανοίγει. Μπορείτε να τον μεταφέρετε στον κάδο.":
    "The site's details file (site.json) is damaged, so the site does not open. You can move it to the trash.",
  "Ο φάκελος δεν έχει αρχείο στοιχείων ιστότοπου (site.json), οπότε δεν ανοίγει ως ιστότοπος. Μπορείτε να τον μεταφέρετε στον κάδο.":
    "The folder has no site details file (site.json), so it does not open as a site. You can move it to the trash.",
  "Η έκδοση που ζητήθηκε δεν υπάρχει.": "The version you asked for does not exist.",
  "Τα στοιχεία δημοσίευσης του ιστότοπου δεν είναι έγκυρα, οπότε δεν αποθηκεύτηκαν.":
    "The site's publish details are not valid, so they were not saved.",
  "Ο φάκελος του ιστότοπου ανήκει πλέον σε άλλον ιστότοπο (διαγράφηκε και δημιουργήθηκε ξανά με το ίδιο όνομα), οπότε τα στοιχεία δημοσίευσης δεν γράφτηκαν σε αυτόν.":
    "The site's folder now belongs to another site (it was deleted and created again with the same name), so the publish details were not written to it.",
  "Αυτό το όνομα φακέλου δεν επιτρέπεται στα Windows· διαλέξτε άλλο.":
    "This folder name is not allowed on Windows; choose another.",
  "Δώστε ένα όνομα ιστότοπου από 1 έως {maxDisplayNameLength} χαρακτήρες, σε μία γραμμή.":
    "Give a site name of 1 to {maxDisplayNameLength} characters, on one line.",
  "Ο ιστότοπος αποθηκεύεται αυτή τη στιγμή από άλλο παράθυρο του επεξεργαστή (άλλη θύρα). Δοκιμάστε ξανά σε λίγο.":
    "The site is being saved right now from another editor window (another port). Try again in a moment.",
  "Ο συνδεδεμένος φάκελος δεν βρέθηκε ή δεν έχει αρχείο περιεχομένου (content/content.json).":
    "The linked folder was not found or has no content file (content/content.json).",
  "Ο συνδεδεμένος φάκελος δεν βρέθηκε: {path}.": "The linked folder was not found: {path}.",
  "Ο ιστότοπος δεν έχει αρχείο περιεχομένου (content/content.json).":
    "The site has no content file (content/content.json).",
  "Το αρχείο περιεχομένου (content/content.json) είναι κατεστραμμένο.":
    "The content file (content/content.json) is damaged.",
  "Αυτή η έκδοση δεν διαβάζεται από την τρέχουσα έκδοση του επεξεργαστή: {field}.":
    "This version cannot be read by the current version of the editor: {field}.",
  "Αυτή η έκδοση δεν διαβάζεται από την τρέχουσα έκδοση του επεξεργαστή.":
    "This version cannot be read by the current version of the editor.",
  "Δώστε την πλήρη διαδρομή του φακέλου (π.χ. C:\\…\\dr-papadopoulou).":
    "Give the full path of the folder (e.g. C:\\…\\dr-papadopoulou).",
  "Ο φάκελος δεν μπορεί να είναι φάκελος δικτύου (\\\\υπολογιστής\\…)· αντιγράψτε τον σε φάκελο αυτού του υπολογιστή.":
    "The folder cannot be a network folder (\\\\computer\\…); copy it to a folder on this computer.",
  "Ο φάκελος δεν βρέθηκε.": "The folder was not found.",
  "Ο φάκελος αυτός ανήκει στον χώρο των ιστότοπων· ανοίξτε τον από τη λίστα «Οι ιστότοποί μου».":
    "This folder belongs to the sites' space; open it from the “My sites” list.",
  "Ο ιστότοπος δεν είναι φάκελος μόνο για ανάγνωση, οπότε δεν χρειάζεται σύνδεση· είναι ήδη επεξεργάσιμος.":
    "The site is not a read-only folder, so it needs no connection; it is already editable.",
  "Το περιεχόμενο έχει πεδία που αυτή η έκδοση του επεξεργαστή δεν γνωρίζει και θα χάνονταν: {join}.":
    "The content has fields that this version of the editor does not know and that would be lost: {join}.",
  "Υπάρχει ήδη αρχείο με το όνομα {slice}. Μετονομάστε το αρχείο και δοκιμάστε ξανά.":
    "A file named {slice} already exists. Rename the file and try again.",
  "Ο ιστότοπος δεν βρέθηκε στον κάδο.": "The site was not found in the trash.",
  "Ο φάκελος του κάδου περιέχει συντομεύσεις προς άλλους φακέλους, οπότε δεν διαγράφεται από εδώ· έτσι δεν αγγίζεται ποτέ τίποτα έξω από τον κάδο.":
    "The trash folder contains shortcuts to other folders, so it is not deleted from here; that way nothing outside the trash is ever touched.",
  "Υπάρχει ήδη ιστότοπος με το όνομα φακέλου «{slug}». Επαναφέρετέ τον με άλλο όνομα φακέλου.":
    "A site with the folder name “{slug}” already exists. Restore it with another folder name.",
  "Τα χρώματα αυτών των στοιχείων «Σύνθεσης» δεν διαβάζονται καλά με τα τωρινά χρώματα του ιστότοπου. Διορθώστε το στοιχείο με το σημάδι «Σφάλμα» πριν δημοσιεύσετε.":
    "The colors of these “Composition” parts do not read well with the site's colors now. Fix the part marked “Error” before you publish.",
  "Αυτές οι ενότητες «Σύνθεση» δεν θα εμφανιστούν στον ιστότοπο μέχρι να διορθωθεί το στοιχείο με το σημάδι «Σφάλμα»:":
    "These “Composition” sections will not show on the site until the part marked “Error” is fixed:",
  // Plan 62 H3: key permissions, «Σύνδεση τομέα…» HTTPS, workers.dev and Google verification.
  "Επικολλήστε τον κωδικό επαλήθευσης όπως τον δίνει το Google Search Console (google-site-verification=…), ή αφήστε το πεδίο κενό.":
    "Paste the verification code as Google Search Console gives it (google-site-verification=…), or leave the field empty.",
  "Άλλος τομέας ή κωδικός Google…": "Another domain or Google code…",
  "Αφήστε το κενό για τον τομέα του ιστότοπου, ή γράψτε άλλον χωρίς https:// και www, π.χ. dr-onoma.gr.":
    "Leave it empty for the site's own domain, or write another without https:// and www, e.g. dr-onoma.gr.",
  "Κωδικός Google": "Google code",
  "Προαιρετικό. Google Search Console → Προσθήκη ιδιότητας → «Τομέας» → αντιγράψτε την εγγραφή TXT (google-site-verification=…) και επικολλήστε την εδώ· μπαίνει στο DNS του τομέα.":
    "Optional. Google Search Console → Add property → “Domain” → copy the TXT record (google-site-verification=…) and paste it here; it goes into the domain's DNS.",
  "Ο κωδικός επαλήθευσης Google φαίνεται ήδη στο δημόσιο DNS: πατήστε «Verify» στο Google Search Console και μετά στείλτε το sitemap.xml (Sitemaps).":
    "The Google verification code already shows in public DNS: press “Verify” in Google Search Console, then submit sitemap.xml (Sitemaps).",
  "Ο κωδικός επαλήθευσης Google μπήκε στο Cloudflare αλλά δεν φαίνεται ακόμη στο δημόσιο DNS (λίγα λεπτά, ή μέχρι να ενεργοποιηθεί ο τομέας). Μετά πατήστε «Verify» στο Google Search Console· η επαλήθευση μπορεί να αργήσει έως μία ημέρα.":
    "The Google verification code is in Cloudflare but does not show in public DNS yet (a few minutes, or until the domain is active). Then press “Verify” in Google Search Console; verification can take up to a day.",
  "Ή ενεργοποιήστε το με το χέρι: Cloudflare → ο τομέας → SSL/TLS → Edge Certificates → «Always Use HTTPS» on.":
    "Or switch it on by hand: Cloudflare → the domain → SSL/TLS → Edge Certificates → “Always Use HTTPS” on.",
  "Πάντα HTTPS": "Always HTTPS",
  "Ιστότοπος «{worker}»: workers.dev και προεπισκοπήσεις": "Site “{worker}”: workers.dev and previews",
  "Ρύθμιση wrangler": "wrangler setting",
  "wrangler.jsonc: workers_dev και preview_urls κλειστά σε κάθε δημοσίευση":
    "wrangler.jsonc: workers_dev and preview_urls off at every publish",
  "Επαλήθευση Google": "Google verification",
  "Το Cloudflare δέχτηκε το κλειδί, αλλά του λείπει η άδεια «{permission}», οπότε οι ρυθμίσεις δεν αποθηκεύτηκαν.":
    "Cloudflare accepted the key, but it lacks the permission “{permission}”, so the settings were not saved.",
  "Το Cloudflare δέχτηκε το κλειδί, αλλά του λείπει μια άδεια, οπότε οι ρυθμίσεις δεν αποθηκεύτηκαν.":
    "Cloudflare accepted the key, but it lacks a permission, so the settings were not saved.",
  "Στο Cloudflare: My Profile → API Tokens → restoria-control-plane → ⋯ → Edit → προσθέστε την → Continue to summary → Update token.":
    "In Cloudflare: My Profile → API Tokens → restoria-control-plane → ⋯ → Edit → add it → Continue to summary → Update token.",
  "Μετά επικολλήστε ξανά το κλειδί και πατήστε «Αποθήκευση».": "Then paste the key again and press “Save”.",
  "Μετά πατήστε ξανά «Αποθήκευση».": "Then press “Save” again.",
  "Ο τομέας είναι ενεργός στο Cloudflare και θα συνδεθεί με τον ιστότοπο με τη «Σύνδεση»: μαζί ανοίγει το «Always Use HTTPS» και κλείνει η διεύθυνση workers.dev, ώστε ο ιστότοπος να απαντά μόνο στον τομέα.":
    "The domain is active in Cloudflare and will be connected to the site with “Connect”: “Always Use HTTPS” is switched on and the workers.dev address off with it, so the site answers at the domain only.",
  "Μένει κλειστή: ο ιστότοπος απαντά στον τομέα {domain}.": "Stays closed: the site answers at the domain {domain}.",
  "Το αρχείο ρυθμίσεων wrangler.jsonc του ιστότοπου δεν έχει τη μορφή που περιμένει ο επεξεργαστής, οπότε η διεύθυνση workers.dev δεν κλείστηκε μόνιμα. Κλείστε την στο Cloudflare (Workers & Pages → ο Worker → Domains → Worker URL: Production και Preview off) και ελέγξτε το αρχείο στο αποθετήριο του ιστότοπου.":
    "The site's wrangler.jsonc settings file is not in the shape the editor expects, so the workers.dev address was not switched off for good. Switch it off in Cloudflare (Workers & Pages → the Worker → Domains → Worker URL: Production and Preview off) and check the file in the site's repository.",
  // Plan 62 H1: a build Cloudflare never started, «Νέα κατασκευή» and the run's progress
  "Το Cloudflare δεν ξεκίνησε κατασκευή για την τελευταία δημοσίευση, οπότε ο δημοσιευμένος ιστότοπος δείχνει ακόμη την προηγούμενη έκδοση. Πατήστε «Νέα κατασκευή» για να ξεκινήσει τώρα, με την ίδια δημοσίευση.":
    "Cloudflare did not start a build for the latest publish, so the published site still shows the previous version. Press “Build again” to start it now, with the same publish.",
  "Η τελευταία δημοσίευση δεν κατασκευάστηκε ή δεν ανέβηκε στο Cloudflare από αυτόν τον υπολογιστή, οπότε ο δημοσιευμένος ιστότοπος δείχνει ακόμη την προηγούμενη έκδοση. Πατήστε «Νέα κατασκευή» για να κατασκευαστεί και να ανέβει ξανά, με την ίδια δημοσίευση.":
    "The latest publish was not built or not uploaded to Cloudflare from this computer, so the published site still shows the previous version. Press “Build again” to build and upload it again, with the same publish.",
  "Μια κατασκευή του ιστότοπου τρέχει ήδη στο Cloudflare, οπότε δεν ξεκίνησε δεύτερη. Η «Κατάσταση δημοσίευσης…» δείχνει πότε τελειώνει.":
    "A build of the site is already running in Cloudflare, so no second one was started. “Publish status…” shows when it ends.",
  "Η κατασκευή ξεκίνησε ξανά στο Cloudflare, με την ίδια δημοσίευση, και διαρκεί συνήθως 4–5 λεπτά.":
    "The build started again in Cloudflare, with the same publish, and usually takes 4–5 minutes.",
  "Η δημοσίευση κατασκευάστηκε ξανά σε αυτόν τον υπολογιστή και ανέβηκε στο Cloudflare.":
    "The publish was built again on this computer and uploaded to Cloudflare.",
  "Έκδοση {slice}.":
    "Version {slice}.",
  "συνήθως 2–3 λεπτά": "usually 2–3 minutes",
  "συνήθως 4–5 λεπτά":
    "usually 4–5 minutes",
  "Κατασκευάζεται… ({usual})":
    "Building… ({usual})",
  "Κατασκευάζεται… {clock} ({usual})":
    "Building… {clock} ({usual})",
  "συνήθως 1–3 λεπτά":
    "usually 1–3 minutes",
  "συνήθως λιγότερο από 1 λεπτό":
    "usually less than 1 minute",
  "συνήθως 2–4 λεπτά":
    "usually 2–4 minutes",
  "οι σελίδες συγκρίνονται πρώτα, κάτι που μπορεί να κρατήσει πάνω από 20 λεπτά":
    "the pages are compared first, which can take over 20 minutes",
  "Βήμα {number} από {total} · {title}":
    "Step {number} of {total} · {title}",
  "Πέρασαν {clock} ({usual})":
    "{clock} so far ({usual})",
  "Πέρασαν {clock}":
    "{clock} so far",
  // plan 62 Phase 3: «Λογαριασμοί», the grouped «Οδηγός παράδοσης…»
  "Καταχωρητής": "Registrar",
  "φιλοξενία του ιστότοπου και του τομέα": "hosting of the site and the domain",
  "Search Console και Google Business Profile": "Search Console and Google Business Profile",
  "αγορά και ανανέωση του τομέα": "buying and renewing the domain",
  "Στοιχεία εισόδου": "Sign-in",
  "Ανάκτηση": "Recovery",
  "Το email ή το όνομα χρήστη· για τον καταχωρητή και το όνομά του, π.χ. papaki.gr · info@iatreio.gr. Ποτέ κωδικός.":
    "The email or user name; for the registrar also its name, e.g. papaki.gr · info@iatreio.gr. Never a password.",
  "Πού φυλάσσονται η εφαρμογή 2FA και οι κωδικοί ανάκτησης, π.χ. κινητό ιατρού · χαρτί στο ιατρείο. Ποτέ οι ίδιοι οι κωδικοί.":
    "Where the 2FA app and the recovery codes are kept, e.g. doctor's phone · paper at the office. Never the codes themselves.",
  "{account} · {part}: έως {maximum} χαρακτήρες.": "{account} · {part}: up to {maximum} characters.",
  "Για το «Πακέτο παράδοσης»: με ποιο email ή όνομα μπαίνει σε κάθε λογαριασμό και πού φυλάσσει την 2FA και τους κωδικούς ανάκτησης. Ποτέ κωδικοί.":
    "For the “Handover pack”: the email or name used for each account and where the 2FA and recovery codes are kept. Never passwords.",
  "Τώρα": "Now",
  "Μετά τον τομέα": "After the domain",
  "Στους «Πελάτες», στον πελάτη του ιστότοπου, γράψτε στους «Λογαριασμοί» (Cloudflare, Google, Brevo, καταχωρητής) με ποιο email ή όνομα μπαίνει ο ιατρός και πού φυλάσσει την 2FA και τους κωδικούς ανάκτησης. Ποτέ κωδικούς: το «Πακέτο παράδοσης» δεν γράφει ποτέ κωδικό· τον ξέρει μόνο ο ιατρός.":
    "In “Clients”, on the site's client, write under “Accounts” (Cloudflare, Google, Brevo, registrar) the email or name the doctor signs in with and where they keep the 2FA and recovery codes. Never passwords: the “Handover pack” never writes a password; only the doctor knows it.",
  "«Πρώτη δημοσίευση…» εδώ, με τον λογαριασμό του πελάτη: καταχωρεί το κλειδί κατασκευής του ιατρού (το φτιάχνετε μαζί του και το επικολλάτε εσείς), δημιουργεί το ιδιωτικό αποθετήριο και τον Worker με την αυτόματη κατασκευή και τον κατασκευάζει (συνήθως 4–5 λεπτά). Όσο κατασκευάζεται, η «Κατάσταση δημοσίευσης…» δείχνει την πρόοδο και εσείς συνεχίζετε με τα επόμενα βήματα. Αν το Cloudflare ζητήσει μία φορά σύνδεση με το GitHub, η κάρτα «χρειάζεται εσάς» δείχνει το κουμπί.":
    "“First publish…” here, with the client's account: it registers the doctor's build key (you make it with them and paste it), creates the private repository and the Worker with automatic builds, and builds it (usually 4–5 minutes). While it builds, “Publish status…” shows the progress and you carry on with the next steps. If Cloudflare asks once to connect to GitHub, the “needs you” card shows the button.",
  "Η τελευταία κατασκευή απέτυχε: ανοίξτε «Κατάσταση δημοσίευσης…» για τον λόγο και πατήστε «Νέα κατασκευή».":
    "The last build failed: open “Publish status…” for the reason and press “Build again”.",
  "Στείλτε στον ιατρό το μήνυμα παρακάτω: αγοράζει τον τομέα στο όνομά του (πληρώνει ο ίδιος). Μόλις τον αγοράσει, «Σύνδεση τομέα…»: τον βάζει στον λογαριασμό του, τον συνδέει με τον ιστότοπο (και το www, που οδηγεί στον τομέα), ανοίγει το «Always Use HTTPS», κλείνει το workers.dev και κατασκευάζει ξανά· για τομέα που αγοράστηκε αλλού δείχνει τους nameservers του Cloudflare που ορίζονται στον καταχωρητή (έως 48 ώρες).":
    "Send the doctor the message below: they buy the domain in their name (they pay). Once bought, “Connect domain…”: it puts it in their account, connects it to the site (and www, which leads to the domain), turns on “Always Use HTTPS”, turns off workers.dev and builds again; for a domain bought elsewhere it shows the Cloudflare nameservers to set at the registrar (up to 48 hours).",
  "Πριν αλλάξουν οι nameservers: αν στο σχέδιο της «Σύνδεσης τομέα…» γράφει «Υπάρχει email σε αυτόν τον τομέα», αφήστε το να αντιγράψει τις εγγραφές MX/TXT/CNAME και προσθέστε στο Cloudflare (DNS → Records) τα κλειδιά DKIM του παρόχου email του ιατρού. Αλλιώς το email του ιατρείου σταματά. Χωρίς email στον τομέα δεν χρειάζεται τίποτα.":
    "Before the nameservers change: if the plan of “Connect domain…” says the domain already has email, let it copy the MX/TXT/CNAME records and add the DKIM keys of the doctor's email provider in Cloudflare (DNS → Records). Otherwise the office's email stops. With no email on the domain nothing is needed.",
  " Γίνεται μόνο του από τη «Σύνδεση τομέα…», όταν ο τομέας είναι ενεργός.":
    " Done by “Connect domain…” itself, once the domain is active.",
  " Ελέγχθηκε τώρα.": " Checked just now.",
  " Ο έλεγχος βρήκε ότι δεν έγινε ακόμη: επιλέξτε ξανά «Σύνδεση τομέα…».":
    " The check found it is not done yet: choose “Connect domain…” again.",
  " Δεν ελέγχθηκε τώρα (π.χ. χωρίς σύνδεση με το Cloudflare)· ανοίξτε ξανά τον οδηγό σε λίγο.":
    " Not checked now (for example no connection to Cloudflare); open the guide again in a little while.",
  "«Always Use HTTPS» ανοιχτό στον τομέα (http → https).": "“Always Use HTTPS” on for the domain (http → https).",
  "Η διεύθυνση workers.dev και οι προεπισκοπήσεις κλειστές, τώρα και σε κάθε επόμενη δημοσίευση, ώστε ο ιστότοπος να απαντά μόνο στον τομέα.":
    "The workers.dev address and the previews off, now and on every later publish, so the site answers only on the domain.",
  "Ο κωδικός επαλήθευσης Google φαίνεται στο δημόσιο DNS. Στο Search Console πατήστε «Verify» και στείλτε το sitemap.xml (Sitemaps).":
    "The Google verification code shows in public DNS. In Search Console press “Verify” and submit sitemap.xml (Sitemaps).",
  "Μόνο όταν έχει συνδεθεί ο πραγματικός τομέας, με τον λογαριασμό Google του ιατρού: Search Console → Add property → «Domain» → αντιγράψτε την εγγραφή TXT (google-site-verification=…). Μετά «Σύνδεση τομέα…» → «Κωδικός Google»: τη βάζει στο DNS. Ύστερα «Verify» και Sitemaps → sitemap.xml. Ο ιατρός προσθέτει το επαγγελματικό σας Gmail ως «Restricted» χρήστη (Settings → Users and permissions → Add user). Το βήμα σημειώνεται μόνο του όταν ο κωδικός φαίνεται στο δημόσιο DNS.":
    "Only once the real domain is connected, with the doctor's Google account: Search Console → Add property → “Domain” → copy the TXT record (google-site-verification=…). Then “Connect domain…” → “Google code”: it puts it in DNS. Then “Verify” and Sitemaps → sitemap.xml. The doctor adds your business Gmail as a “Restricted” user (Settings → Users and permissions → Add user). The step ticks itself once the code shows in public DNS.",
  // plan 62 Phase 5 — dash
  "Δουλέψτε κανονικά· η ενέργεια συνεχίζει εδώ. Μην κλείσετε τον επεξεργαστή.": "Keep working; the task carries on here. Do not close the editor.",
  "{name}: κατασκευάζεται…": "{name}: building…",
  "Στο Cloudflare ({usual}). Δουλέψτε κανονικά.": "On Cloudflare ({usual}). Keep working.",
  "Έγινε: {title}": "Done: {title}",
  "Σημειώσεις ({count})": "Notes ({count})",
  "Δεν έγινε: {title}": "Not done: {title}",
  "Ξανά": "Try again",
  "Δεν ήρθε απάντηση: {title}": "No answer came back: {title}",
  "Η ενέργεια μπορεί να έγινε· ελέγξτε την κατάσταση.": "The action may have run; check the status.",
  "Η ενέργεια σταμάτησε σε ένα βήμα που χρειάζεται εσάς· δείτε τις λεπτομέρειες.": "The task stopped at a step that needs you; see the details.",

  // RS-ONBOARD-01: «Έλεγχος παράδοσης» (handover.ts, handover-verify.ts, handover-dialog.tsx)
  "Έλεγχος παράδοσης": "Handover check",
  "Διαβάζεται…": "Reading…",
  "πέρασε": "passed",
  "δεν διαβάστηκε": "could not be read",
  "Μία ανάγνωση αντί για 12 ελέγχους με το χέρι: κατάσταση δημοσίευσης, έλεγχος για το Google, κατασκευή, τομέας, αποθετήριο και σελίδες του ιστότοπου. Κάθε γραμμή δείχνει «πέρασε», «απέτυχε» ή «δεν διαβάστηκε», με το τι να κάνετε. Το βήμα γίνεται «έγινε» μόνο όταν περάσουν όλες· ό,τι δεν διαβάστηκε δεν θεωρείται ότι πέρασε. Ό,τι δεν διαβάζεται από εδώ (η σύνδεση του ιατρού στον λογαριασμό του, το όνομα του κλειδιού κατασκευής, το αντίγραφο ασφαλείας του υπολογιστή σας) μένει σε εσάς.":
    "One read instead of 12 hand checks: publish status, Google check, build, domain, repository and the site's pages. Each line shows “passed”, “failed” or “could not be read”, with what to do. The step becomes “done” only when every line passes; a line that could not be read never counts as passed. What cannot be read from here (the doctor's login to their account, the name of the build key, the backup of your computer) stays with you.",
  "Ο ιστότοπος είναι συνδεδεμένος με ξεχωριστό αποθετήριο· ο έλεγχος παράδοσης αφορά ιστότοπους που δημοσιεύει ο επεξεργαστής.":
    "The site is linked to a separate repository; the handover check is for sites the editor publishes.",
  "Δημοσιευμένος και η έκδοση είναι η τελευταία δημοσίευση": "Published, and the version is the last publish",
  "Ο έλεγχος για το Google της τελευταίας δημοσίευσης πέρασε": "The Google check of the last publish passed",
  "Η τελευταία δημοσίευση δεν ήταν δοκιμαστική": "The last publish was not a test publish",
  "Η «Δημοσίευση» δεν σταματά (καμία κόκκινη γραμμή)": "“Publish” does not stop (no red row)",
  "Ο λογαριασμός Cloudflare είναι του πελάτη (Account ID)": "The Cloudflare account is the client's (Account ID)",
  "Μέλη του λογαριασμού Cloudflare": "Members of the Cloudflare account",
  "Ρυθμίσεις κατασκευής και μεταβλητές": "Build settings and variables",
  "Η τελευταία κατασκευή πέτυχε και είναι η δημοσιευμένη έκδοση": "The last build succeeded and is the published version",
  "Ο τομέας είναι συνδεδεμένος": "The domain is connected",
  "Το workers.dev και οι προεπισκοπήσεις είναι κλειστά": "workers.dev and the previews are off",
  "Το «Always Use HTTPS» είναι ανοιχτό": "“Always Use HTTPS” is on",
  "Το αποθετήριο είναι ιδιωτικό και έχει τον ιστότοπο και το αντίγραφο ασφαλείας": "The repository is private and holds the site and the backup",
  "Κανένας συνεργάτης στο αποθετήριο με δικαίωμα εγγραφής": "No collaborator on the repository can write",
  "Οι σελίδες απαντούν": "The pages answer",
  "Το noindex υπάρχει μόνο όσο ο ιστότοπος είναι κρυφός": "noindex is there only while the site is hidden",
  "Το canonical και το sitemap δείχνουν τη σωστή διεύθυνση": "The canonical and the sitemap use the right address",
  "Το /admin απαντά 404": "/admin answers 404",
  "Ο ιστότοπος δεν έχει δημοσιευτεί ακόμη, οπότε δεν υπάρχει τι να διαβαστεί.": "The site has not been published yet, so there is nothing to read.",
  "Κάντε πρώτα την «Πρώτη δημοσίευση…» και ξανατρέξτε τον έλεγχο.": "Do the “First publish…” first, then run the check again.",
  "Το κλειδί Cloudflare των «Ρυθμίσεων δημοσίευσης…» δεν είναι αποθηκευμένο ή δεν φτάνει στον λογαριασμό του ιστότοπου.":
    "The Cloudflare key of “Publish settings…” is not saved or does not reach the site's account.",
  "Αποθηκεύστε το κλειδί στις «Ρυθμίσεις δημοσίευσης…» και ξανατρέξτε τον έλεγχο, ή κάντε τον έλεγχο με το χέρι στο Cloudflare.":
    "Save the key in “Publish settings…” and run the check again, or check by hand in Cloudflare.",
  "Ο υπολογιστής δεν είναι συνδεδεμένος στον λογαριασμό GitHub των «Ρυθμίσεων δημοσίευσης…».":
    "This computer is not signed in to the GitHub account of “Publish settings…”.",
  "Ζητήστε από τον τεχνικό σας να συνδέσει τον λογαριασμό GitHub των ρυθμίσεων και ξανατρέξτε τον έλεγχο, ή κάντε τον έλεγχο με το χέρι στο GitHub.":
    "Ask your technician to sign in to the GitHub account of the settings and run the check again, or check by hand on GitHub.",
  "Ο πάροχος δεν απάντησε ή το κλειδί δεν έχει άδεια για αυτή την ανάγνωση.": "The provider did not answer, or the key has no permission for this read.",
  "Ξανατρέξτε τον έλεγχο σε λίγο· αν επιμένει, δείτε τις «Ρυθμίσεις δημοσίευσης…» για τις άδειες του κλειδιού ή κάντε τον έλεγχο με το χέρι.":
    "Run the check again in a moment; if it persists, see “Publish settings…” for the key's permissions, or check by hand.",
  "Οι σελίδες του ιστότοπου δεν διαβάστηκαν.": "The site's pages could not be read.",
  "Ανοίξτε τον ιστότοπο στο πρόγραμμα περιήγησης, δείτε ότι απαντά, και ξανατρέξτε τον έλεγχο.": "Open the site in a browser, see that it answers, and run the check again.",
  "«Κατάσταση δημοσίευσης…» δεν διαβάστηκε (χωρίς κλειδί ή χωρίς απάντηση από το Cloudflare).":
    "“Publish status…” could not be read (no key, or Cloudflare did not answer).",
  "Ο ιστότοπος δεν απάντησε με την έκδοσή του.": "The site did not answer with its version.",
  "Ελέγξτε ότι ο ιστότοπος ανοίγει και ξανατρέξτε τον έλεγχο σε λίγο.": "Check that the site opens and run the check again in a moment.",
  "Δημοσιευμένος· οι επισκέπτες βλέπουν την τελευταία δημοσίευση.": "Published; visitors see the last publish.",
  "Ο δημοσιευμένος ιστότοπος δείχνει άλλη έκδοση από την τελευταία δημοσίευση.": "The published site shows another version than the last publish.",
  "Κατάσταση: {badge}.": "Status: {badge}.",
  "Ανοίξτε «Κατάσταση δημοσίευσης…», περιμένετε την κατασκευή ή πατήστε «Νέα κατασκευή».": "Open “Publish status…”, wait for the build or choose “Build again”.",
  "Πέρασε σε {pages} σελίδες.": "Passed on {pages} pages.",
  "{count} ευρήματα στον έλεγχο για το Google.": "{count} findings in the Google check.",
  "Ανοίξτε «Κατάσταση δημοσίευσης…» για τη λίστα, διορθώστε και δημοσιεύστε ξανά.": "Open “Publish status…” for the list, fix them and publish again.",
  "Η τελευταία δημοσίευση ήταν δοκιμαστική.": "The last publish was a test publish.",
  "Κάντε μια κανονική «Δημοσίευση» από την κάρτα του ιστότοπου.": "Do a normal “Publish” from the site's card.",
  "Κανονική δημοσίευση.": "A normal publish.",
  "Οι έλεγχοι πριν τη δημοσίευση δεν διαβάστηκαν.": "The checks before publishing could not be read.",
  "Ανοίξτε «Τι λείπει πριν τη δημοσίευση» και δείτε τη λίστα.": "Open “What is missing before publishing” and see the list.",
  "Καμία κόκκινη γραμμή.": "No red row.",
  "{count} κόκκινες γραμμές σταματούν τη «Δημοσίευση».": "{count} red rows stop “Publish”.",
  "Ανοίξτε «Τι λείπει πριν τη δημοσίευση» και διορθώστε τες με «Μετάβαση».": "Open “What is missing before publishing” and fix them with “Go to”.",
  "Ο ιστότοπος δεν έχει γνωστό λογαριασμό Cloudflare.": "The site has no known Cloudflare account.",
  "Επιλέξτε «Κατάσταση δημοσίευσης…» για νέο έλεγχο.": "Choose “Publish status…” to check again.",
  "Το αρχείο του πελάτη δεν έχει Account ID για σύγκριση.": "The client file has no Account ID to compare with.",
  "Συγκρίνετε με το χέρι το Account ID της κάρτας με αυτό του λογαριασμού του ιατρού.": "Compare by hand the card's Account ID with the one of the doctor's account.",
  "Το Account ID της κάρτας είναι αυτό του αρχείου πελάτη.": "The card's Account ID is the one of the client file.",
  "Το Account ID της κάρτας διαφέρει από αυτό του αρχείου πελάτη.": "The card's Account ID differs from the one of the client file.",
  "Ο ιστότοπος μπορεί να είναι σε λάθος λογαριασμό: μην κάνετε άλλο βήμα, ελέγξτε τον λογαριασμό στο Cloudflare.":
    "The site may be in the wrong account: do not take another step, check the account in Cloudflare.",
  "Λείπει το μέλος {email}.": "The member {email} is missing.",
  "Το μέλος {email} δεν έχει τον ρόλο {role}.": "The member {email} does not have the role {role}.",
  "Το Cloudflare δεν έδειξε τους ρόλους των μελών.": "Cloudflare did not show the members' roles.",
  "Ελέγξτε στο Cloudflare: Account settings → Members.": "Check in Cloudflare: Account settings → Members.",
  "Άγνωστο μέλος: {email}.": "Unknown member: {email}.",
  "Διορθώστε τα μέλη στο Cloudflare: Account settings → Members (ο ιατρός και εσείς Super Administrator, οι συνεργάτες Administrator, οι υπόλοιποι Administrator Read Only).":
    "Fix the members in Cloudflare: Account settings → Members (the doctor and you Super Administrator, the colleagues Administrator, anyone else Administrator Read Only).",
  "Το email του Cloudflare σας ή του ιατρού δεν είναι γνωστό, οπότε δεν γίνεται σύγκριση με τα μέλη.":
    "Your Cloudflare email or the doctor's is not known, so they cannot be compared with the members.",
  "Γράψτε το email του ιατρού στους «Λογαριασμοί» του πελάτη, αποθηκεύστε ξανά το κλειδί στις «Ρυθμίσεις δημοσίευσης…» και ξανατρέξτε τον έλεγχο.":
    "Write the doctor's email in the client's “Accounts”, save the key again in “Publish settings…” and run the check again.",
  "{count} μέλη, όλα με τον σωστό ρόλο.": "{count} members, all with the right role.",
  "Ανοίξτε στο Cloudflare το Worker → Settings → Builds και διορθώστε, ή επιλέξτε «Δημοσίευση» ώστε να ξαναστηθούν οι ρυθμίσεις.":
    "In Cloudflare open the Worker → Settings → Builds and fix it, or choose “Publish” so the settings are set up again.",
  "Δεν υπάρχει αυτόματη κατασκευή για τις νέες δημοσιεύσεις.": "There is no automatic build for new publishes.",
  "Η κατασκευή δεν είναι συνδεδεμένη με αποθετήριο.": "The build is not connected to a repository.",
  "Η κατασκευή δεν έχει κλειδί κατασκευής.": "The build has no build key.",
  "Η αυτόματη κατασκευή και το κλειδί κατασκευής στη θέση τους (οι μεταβλητές δεν ισχύουν για ιστότοπο που συνδέθηκε όπως ήταν).":
    "The automatic build and the build key are in place (the variables do not apply to a site that was linked as it was).",
  "Οι μεταβλητές κατασκευής δεν έχουν την αναμενόμενη τιμή: {names}.": "The build variables do not have the expected value: {names}.",
  "Η αυτόματη κατασκευή, το κλειδί κατασκευής και οι μεταβλητές στη θέση τους.":
    "The automatic build, the build key and the variables are in place.",
  "Ανοίξτε «Κατάσταση δημοσίευσης…», δείτε τον λόγο και πατήστε «Νέα κατασκευή».": "Open “Publish status…”, see the reason and choose “Build again”.",
  "Το Cloudflare δεν δείχνει καμία κατασκευή.": "Cloudflare shows no build.",
  "Η τελευταία κατασκευή είναι ακόμη σε αναμονή.": "The last build is still queued.",
  "Η τελευταία κατασκευή δεν έχει τελειώσει ακόμη.": "The last build has not finished yet.",
  "Η τελευταία κατασκευή απέτυχε.": "The last build failed.",
  "Η τελευταία κατασκευή ακυρώθηκε.": "The last build was canceled.",
  "Η κατάσταση της τελευταίας κατασκευής δεν είναι γνωστή.": "The state of the last build is not known.",
  "Περιμένετε λίγα λεπτά και ξανατρέξτε τον έλεγχο.": "Wait a few minutes and run the check again.",
  "Η τελευταία κατασκευή πέτυχε, αλλά για άλλη έκδοση από την τελευταία δημοσίευση.": "The last build succeeded, but for another version than the last publish.",
  "Η τελευταία κατασκευή πέτυχε για την τελευταία δημοσίευση.": "The last build succeeded for the last publish.",
  "Ο τομέας {domain} είναι συνδεδεμένος.": "The domain {domain} is connected.",
  "Ο τομέας {domain} δεν υπάρχει στο Worker.": "The domain {domain} is not on the Worker.",
  "Επιλέξτε «Σύνδεση τομέα…» από την κάρτα του ιστότοπου.": "Choose “Connect domain…” from the site's card.",
  "Ο ιστότοπος δεν έχει συνδεμένο τομέα.": "The site has no connected domain.",
  "Επιλέξτε «Σύνδεση τομέα…» από την κάρτα του ιστότοπου αφού ο ιατρός αγοράσει τον τομέα.":
    "Choose “Connect domain…” from the site's card once the doctor has bought the domain.",
  "Το Cloudflare δεν απάντησε για αυτόν τον έλεγχο.": "Cloudflare did not answer for this check.",
  "Δεν έχει γίνει ακόμη.": "It is not done yet.",
  "Επιλέξτε ξανά «Σύνδεση τομέα…» από την κάρτα του ιστότοπου: το ολοκληρώνει.": "Choose “Connect domain…” again from the site's card: it finishes it.",
  "Το workers.dev και οι προεπισκοπήσεις είναι κλειστά.": "workers.dev and the previews are off.",
  "Το «Always Use HTTPS» είναι ανοιχτό.": "“Always Use HTTPS” is on.",
  "Ανοίξτε το αποθετήριο στο GitHub: Settings → General → Danger Zone → Change visibility → Private, και ελέγξτε ότι έχει τον ιστότοπο και το αντίγραφο ασφαλείας.":
    "Open the repository on GitHub: Settings → General → Danger Zone → Change visibility → Private, and check that it holds the site and the backup.",
  "Το αποθετήριο {repo} δεν βρέθηκε.": "The repository {repo} was not found.",
  "Το αποθετήριο {repo} είναι δημόσιο.": "The repository {repo} is public.",
  "Λείπει από το αποθετήριο: {branches}.": "Missing from the repository: {branches}.",
  "Δημοσιεύστε ξανά ώστε να ξαναγίνουν ο ιστότοπος (main) και το αντίγραφο ασφαλείας (restoria-draft).":
    "Publish again so the site (main) and the backup (restoria-draft) are made again.",
  "Ιδιωτικό, με τον ιστότοπο (main) και το αντίγραφο ασφαλείας (restoria-draft).":
    "Private, with the site (main) and the backup (restoria-draft).",
  "Συνεργάτες με δικαίωμα εγγραφής: {names}.": "Collaborators who can write: {names}.",
  "Αφαιρέστε τους στο GitHub: Settings → Collaborators (ο ιατρός μπορεί να έχει μόνο ανάγνωση, αν το ζητήσει).":
    "Remove them on GitHub: Settings → Collaborators (the doctor may have read access only, on request).",
  "Κανένας συνεργάτης με δικαίωμα εγγραφής ({count} με ανάγνωση).": "No collaborator who can write ({count} with read access).",
  "/admin απαντά 404: ο ιστότοπος δεν έχει επεξεργαστή.": "/admin answers 404: the site ships no editor.",
  "/admin απάντησε {status}, όχι 404.": "/admin answered {status}, not 404.",
  "Ο ιστότοπος δεν πρέπει να έχει σελίδα /admin: δημοσιεύστε ξανά με την τρέχουσα έκδοση της Restoria.": "The site must not have an /admin page: publish again with the current version of Restoria.",
  "{count} σελίδες δεν απάντησαν.": "{count} pages did not answer.",
  "Ανοίξτε τις σελίδες στο πρόγραμμα περιήγησης και δείτε γιατί δεν ανοίγουν· μετά ξανατρέξτε τον έλεγχο.": "Open the pages in a browser and see why they do not open; then run the check again.",
  "Και οι {pages} σελίδες απαντούν.": "All {pages} pages answer.",
  "Δεν απάντησαν όλες οι σελίδες, οπότε δεν κρίθηκαν όλες.": "Not every page answered, so not every page was judged.",
  "{count} σελίδες δεν ακολουθούν τη ρύθμιση «Εκτός μηχανών αναζήτησης».": "{count} pages do not follow the “Hidden from search engines” setting.",
  "Δημοσιεύστε ξανά· αν επιμένει, δείτε τον έλεγχο για το Google στην «Κατάσταση δημοσίευσης…».": "Publish again; if it persists, see the Google check in “Publish status…”.",
  "Το noindex ταιριάζει με τη ρύθμιση του ιστότοπου.": "noindex matches the site's setting.",
  "{count} ευρήματα για canonical ή sitemap.": "{count} findings about the canonical or the sitemap.",
  "Υπάρχουν αλλαγές που δεν δημοσιεύτηκαν· δημοσιεύστε πρώτα και ξανατρέξτε τον έλεγχο.": "There are changes that were not published. Publish first and run the check again.",
  "Ελέγξτε ότι ο «Τομέας» του ιστότοπου είναι ο σωστός και δημοσιεύστε ξανά.": "Check that the site's “Domain” is the right one and publish again.",
  "Το canonical και το sitemap χρησιμοποιούν τη σωστή διεύθυνση.": "The canonical and the sitemap use the right address.",

// RS-ONBOARD-05: «Δημοσίευση στο Google…» (go-public.ts, go-public-dialog.tsx)
  "Δημοσίευση στο Google…": "Publish to Google…",
  "Δεν μπορεί να ανοίξει ο ιστότοπος στο Google": "The site cannot be opened to Google yet",
  "{start}: ο τομέας δεν έχει συνδεθεί ακόμη (κάντε πρώτα «Σύνδεση τομέα…»).": "{start}: the domain is not connected yet (do “Connect domain…” first).",
  "{start}: τα νομικά στοιχεία δεν είναι συμπληρωμένα (στις «Ρυθμίσεις ιστότοπου» → «Ταυτότητα» → «Νομικά στοιχεία»).":
    "{start}: the legal details are not filled in (in “Site settings” → “Identity” → “Legal details”).",
  "{start}: λείπουν νομικά στοιχεία ({fields}) στις «Ρυθμίσεις ιστότοπου» → «Ταυτότητα» → «Νομικά στοιχεία».":
    "{start}: legal details are missing ({fields}) in “Site settings” → “Identity” → “Legal details”.",
  "{start}: οι «Νομικές σελίδες» δεν έχουν σημειωθεί ως ελεγμένες από δικηγόρο (στους «Πελάτες» → «Εργασίες» σημειώστε «Νομικές σελίδες»).":
    "{start}: the “Legal pages” are not ticked as checked by a lawyer (in “Clients” → “Tasks” tick “Legal pages”).",
  "{start}: λείπουν νομικές σελίδες ({pages}). Προσθέστε τες στις «Σελίδες» → «Νέα σελίδα» με διεύθυνση privacy, terms ή cookies.":
    "{start}: legal pages are missing ({pages}). Add them in “Pages” → “New page” with the address privacy, terms or cookies.",
  "Ανοίξτε το {address} με τον λογαριασμό Google του ιατρού.": "Open {address} with the doctor's Google account.",
  "Add property → «Domain» → {domain}· την εγγραφή TXT (google-site-verification=…) τη βάζει στο DNS η «Σύνδεση τομέα…» → «Κωδικός Google».":
    "Add property → “Domain” → {domain}. The TXT record (google-site-verification=…) is put in DNS by “Connect domain…” → “Google code”.",
  "«Verify», μετά Sitemaps → γράψτε {sitemapUrl} και πατήστε «Submit».": "“Verify”, then Sitemaps → type {sitemapUrl} and press “Submit”.",
  "Ο ιατρός προσθέτει το επαγγελματικό σας Gmail ως «Restricted» χρήστη (Settings → Users and permissions → Add user).":
    "The doctor adds your business Gmail as a “Restricted” user (Settings → Users and permissions → Add user).",
  "Διεύθυνση του sitemap": "Sitemap address",
  "Γίνεται…": "Working…",
  "Θα απενεργοποιηθεί το «Εκτός μηχανών αναζήτησης» και, αμέσως μετά, θα δείτε το κανονικό σχέδιο της «Δημοσίευσης», που επιβεβαιώνετε εσείς· άλλο δεν αλλάζει.":
    "“Hidden from search engines” will be turned off and, right after, you will see the normal “Publish” plan, which you confirm; nothing else changes.",
  "Το «Εκτός μηχανών αναζήτησης» είναι ήδη ανενεργό· θα δείτε το κανονικό σχέδιο της «Δημοσίευσης».":
    "“Hidden from search engines” is already off; you will see the normal “Publish” plan.",
  "Μετά τη δημοσίευση η «Κατάσταση δημοσίευσης…» δείχνει τον έλεγχο για το Google. Ύστερα, στο Search Console:":
    "After publishing, “Publish status…” shows the Google check. Then, in Search Console:",
  "Συνέχεια στη «Δημοσίευση»": "Continue to “Publish”",
  "Ένα βήμα για να βρίσκεται ο ιστότοπος στο Google: ελέγχει τα προαπαιτούμενα, απενεργοποιεί το «Εκτός μηχανών αναζήτησης» και ανοίγει τη «Δημοσίευση».":
    "One step to get the site onto Google: it checks the preconditions, turns off “Hidden from search engines” and opens “Publish”.",
  // RS-ONBOARD-02: the failed-build note of the guide (handover-build-note.ts)
  "{count} λ.":
    "{count} min",
  "{count} ω.":
    "{count} h",
  "{count} ημ.":
    "{count} d",
  "Δεν υπάρχει αναφορά ελέγχου όλων των ιστότοπων (δεν έχει τρέξει ακόμη· ζητήστε από τον τεχνικό σας να την τρέξει): η κατασκευή δεν θεωρείται επιβεβαιωμένη.":
    "There is no check report of all sites (it has not run yet; ask your technician to run it): the build is not counted as confirmed.",
  "Η τελευταία αναφορά ελέγχου όλων των ιστότοπων ({when}, πριν από {age}) δεν περιέχει αυτόν τον ιστότοπο (δεν είχε δημοσιευτεί ή ήταν κρυφός από το κοινό): η κατασκευή δεν θεωρείται επιβεβαιωμένη.":
    "The last check report of all sites ({when}, {age} ago) does not list this site (it was not published or was hidden from the public): the build is not counted as confirmed.",
  "Η τελευταία αναφορά ({when}, πριν από {age}) βρήκε ότι ο ιστότοπος δείχνει άλλη έκδοση από αυτήν που δημοσιεύτηκε: η κατασκευή απέτυχε ή δεν ολοκληρώθηκε. Ανοίξτε «Κατάσταση δημοσίευσης…» για τον λόγο.":
    "The last report ({when}, {age} ago) found the site showing another version than the one that was published: the build failed or did not finish. Open “Publish status…” for the reason.",
  "Η τελευταία αναφορά ({when}, πριν από {age}) δεν διάβασε σωστά την αρχική σελίδα του ιστότοπου: ελέγξτε τον και δείτε «Κατάσταση δημοσίευσης…».":
    "The last report ({when}, {age} ago) could not read the site's home page properly: check it and look at “Publish status…”.",
  "Η τελευταία αναφορά ({when}, πριν από {age}) είναι προγενέστερη από την τελευταία δημοσίευση και δεν δείχνει τη νέα έκδοση: ζητήστε από τον τεχνικό σας νέα αναφορά ελέγχου όλων των ιστότοπων.":
    "The last report ({when}, {age} ago) is older than the last publish and does not show the new version: ask your technician for a new check report of all sites.",
  "Η τελευταία αναφορά ({when}, πριν από {age}) είναι παλιά και δεν δείχνει την κατάσταση τώρα: ζητήστε από τον τεχνικό σας νέα αναφορά ελέγχου όλων των ιστότοπων.":
    "The last report ({when}, {age} ago) is old and does not show the state now: ask your technician for a new check report of all sites.",
  "Η τελευταία αναφορά ({when}, πριν από {age}) βρήκε την έκδοση να κατασκευάζεται ακόμη: ζητήστε από τον τεχνικό σας νέα αναφορά ελέγχου όλων των ιστότοπων σε λίγα λεπτά.":
    "The last report ({when}, {age} ago) found the version still building: ask your technician for a new check report of all sites in a few minutes.",
  "Η τελευταία αναφορά ({when}, πριν από {age}) διάβασε τον ιστότοπο, αλλά η έκδοση δεν συγκρίθηκε με την τελευταία δημοσίευση (λείπει η έκδοση που δείχνει ο ιστότοπος ή η καταγεγραμμένη): η κατασκευή δεν θεωρείται επιβεβαιωμένη.":
    "The last report ({when}, {age} ago) read the site, but its version was not compared with the last publish (the version the site shows or the recorded one is missing): the build is not counted as confirmed.",
  "Η τελευταία αναφορά ({when}, πριν από {age}): ο ιστότοπος δείχνει την έκδοση που δημοσιεύτηκε και η αρχική σελίδα απαντά.":
    "The last report ({when}, {age} ago): the site shows the version that was published and the home page answers.",

  // publish-settings-dialog.tsx, key-permissions-list.tsx, publish-provision-dialog.tsx — UXF-07: one save, the key's permissions first
  "Το κλειδί χρειάζεται αυτές τις άδειες:": "The key needs these permissions:",
  "Άνοιγμα της σελίδας API Tokens του Cloudflare": "Open the Cloudflare API Tokens page",
  "Δημιουργήστε το στο Cloudflare με τα δικαιώματα της λίστας και επικολλήστε το εδώ.": "Create it in Cloudflare with the permissions in the list and paste it here.",
  "Ο λογαριασμός GitHub με τον οποίο δημοσιεύει ο επεξεργαστής.": "The GitHub account the editor publishes with.",
  "Για τον τεχνικό σας": "For your technician",
  "Ζητήστε από τον τεχνικό σας να τρέξει:": "Ask your technician to run:",
  "Μία φορά, ως αυτός ο λογαριασμός· ο προεπιλεγμένος λογαριασμός του gh δεν έχει σημασία.": "Once, as that account; gh's default account does not matter.",
  "Κλείσιμο χωρίς αποθήκευση;": "Close without saving?",
  "Έχετε αλλαγές που δεν αποθηκεύτηκαν. Αν κλείσετε τώρα, θα χαθούν.": "You have changes that were not saved. If you close now, they are lost.",
  "Η λίστα έχει αλλαγές που δεν αποθηκεύτηκαν· πατήστε «Αποθήκευση».": "The list has unsaved changes; press “Save”.",
  "Πρώτα ορίστε τις ρυθμίσεις δημοσίευσης.": "Set the publish settings first.",
  "Άνοιγμα ρυθμίσεων δημοσίευσης…": "Open publish settings…",

  // missing-dialog.tsx, missing-copy.ts — UXF-12: grouped by where it is edited, «Μετάβαση» in place, «Άδειασμα όλων»
  "Η «Δημοσίευση» δεν προχωρά μέχρι να διορθωθούν τα παρακάτω.": "“Publish” does not go ahead until the items below are fixed.",
  "Γιατί σταματά;": "Why does it stop?",
  "Τι σημαίνουν;": "What do they mean?",
  "Στοιχεία ιατρείου": "Office details",
  "Άλλες ρυθμίσεις": "Other settings",
  "Σελίδα: {page}": "Page: {page}",
  "Στοιχεία του παραδείγματος": "Example items",
  "Ο ιστότοπος κρατά ακόμη στοιχεία του παραδείγματος. Αν τα αδειάσετε, οι ενότητες που μένουν χωρίς στοιχεία κρύβονται από τον ιστότοπο.":
    "The site still holds items from the example. If you empty them, the sections left without items are hidden from the site.",
  "Άδειασμα όλων": "Empty all",
  "Να αδειάσουν όλα τα στοιχεία του παραδείγματος;": "Empty all example items?",
  "Θα αδειάσουν:": "These will be emptied:",
  "Ό,τι έχετε αλλάξει εσείς δεν αγγίζεται. Μπορείτε να τα φέρετε πίσω με «Αναίρεση» ή Ctrl+Z.": "Anything you changed yourself is left alone. You can bring them back with “Undo” or Ctrl+Z.",
  "Άδειασαν {count} στοιχεία. Η «Αναίρεση» τα φέρνει πίσω.": "Emptied {count} items. “Undo” brings them back.",
  "Δεν άδειασε τίποτα: τα στοιχεία έχουν ήδη αλλάξει.": "Nothing was emptied: the items have already been changed.",
  "Τα στοιχεία επανήλθαν.": "The items are back.",
  "Άδειασμα": "Empty",
  "Επόμενο που λείπει ({count})": "Next missing ({count})",
  // brevo-key-copy.ts, publish/brevo-key.ts, publish/site-domain.ts — UXF-25: the Brevo key is checked before saving
  "Το Brevo δεν δέχτηκε το κλειδί (λάθος κλειδί ή μπλοκαρισμένη διεύθυνση IP στο Brevo). Ελέγξτε ότι το αντιγράψατε ολόκληρο. Το κλειδί δεν αποθηκεύτηκε.":
    "Brevo did not accept the key (a wrong key, or an IP address blocked in Brevo). Check that you copied all of it. The key was not saved.",
  "Το Brevo μπλόκαρε αυτόν τον υπολογιστή: η ρύθμιση «Authorised IPs» του λογαριασμού δεν τον επιτρέπει. Προσθέστε τη διεύθυνση IP του ή απενεργοποιήστε τον περιορισμό στο Brevo και πατήστε ξανά «Αποθήκευση». Το κλειδί δεν αποθηκεύτηκε.":
    "Brevo blocked this computer: the account's “Authorised IPs” setting does not allow it. Add its IP address or switch the restriction off in Brevo, and press “Save” again. The key was not saved.",
  "Το Brevo απάντησε με σφάλμα και δεν έλεγξε το κλειδί. Δοκιμάστε ξανά σε λίγο. Το κλειδί δεν αποθηκεύτηκε.":
    "Brevo answered with an error and did not check the key. Try again in a while. The key was not saved.",
  "Δεν ήταν δυνατός ο έλεγχος του κλειδιού: το Brevo δεν απάντησε. Ελέγξτε την πρόσβαση στο internet και πατήστε ξανά «Αποθήκευση». Το κλειδί δεν αποθηκεύτηκε.":
    "The key could not be checked: Brevo did not answer. Check the internet access and press “Save” again. The key was not saved.",
  "Γίνεται έλεγχος του κλειδιού στο Brevo και μετά αποθήκευση…": "Checking the key with Brevo, then saving…",
  // UXF-20: true step states, a tick in the guide, «Σήμανση ως παραδομένο» with its undo
  "Δεν έγινε ακόμη": "Not done yet",
  "Σήμανση ως παραδομένο": "Mark as handed over",
  "Έγινε": "Done",
  "Το πακέτο αποθηκεύτηκε στις λήψεις. Δεν άλλαξε τίποτα στους «Πελάτες»· η παράδοση σημειώνεται με το «Σήμανση ως παραδομένο».":
    "The pack was saved to your downloads. Nothing changed in “Clients”; the handover is marked with “Mark as handed over”.",
  "Στους «Πελάτες» ο πελάτης του ιστότοπου είναι τώρα «Παραδόθηκε».": "In “Clients” the site's client is now “Handed over”.",
  "Κανένας πελάτης στους «Πελάτες» δεν έχει αυτόν τον ιστότοπο· διαλέξτε τον εκεί στο «Ιστότοπος» για να φαίνεται η παράδοση.":
    "No client in “Clients” has this site; choose it there under “Site” so the handover shows.",
  "Το «Σήμανση ως παραδομένο» θα ανοίξει όταν γίνουν όλα τα βήματα. Μένουν: {steps}.": "“Mark as handed over” opens when every step is done. Still open: {steps}.",
  "Για το «Σήμανση ως παραδομένο» και για να σημειώνονται τα βήματα εδώ, διαλέξτε τον ιστότοπο σε έναν πελάτη στους «Πελάτες», στο «Ιστότοπος».":
    "For “Mark as handed over” and to tick steps here, choose this site on a client in “Clients”, under “Site”.",
  "Η παράδοση αναιρέθηκε: ο πελάτης γύρισε στην προηγούμενη κατάστασή του.": "The handover was undone: the client is back in their earlier state.",
  "Δεν γίνεται ακόμη «Σήμανση ως παραδομένο»: μένουν ανοιχτά τα βήματα {steps}.": "“Mark as handed over” is not possible yet: these steps are still open: {steps}.",
  "Αυτό το βήμα του οδηγού δεν σημειώνεται με το χέρι.": "This guide step is not ticked by hand.",
  "Κανένας πελάτης στους «Πελάτες» δεν έχει αυτόν τον ιστότοπο· διαλέξτε τον εκεί στο «Ιστότοπος» για να σημειώνονται τα βήματα.":
    "No client in “Clients” has this site; choose it there under “Site” so the steps can be ticked.",
  // UXF-20 review round
  "{step}: έγινε": "{step}: done",
  "Ο ιστότοπος δεν απαντά τώρα (κρυφός από το κοινό ή χωρίς δημοσίευση): ανοίξτε «Κατάσταση δημοσίευσης…» για τον λόγο.":
    "The site is not answering now (hidden from the public or not published): open “Publish status…” for the reason.",
  "Ο πελάτης είναι ήδη «Παραδόθηκε».": "The client is already “Handed over”.",
  // UXF-22: the publish dialogs name the action
  "Επισκευή": "Repair",
  "Αναβάθμιση": "Upgrade",
  "Αποστολή προσκλήσεων": "Send invitations",
  "Απόκρυψη από το κοινό": "Hide from the public",
  "Επανεμφάνιση στο κοινό": "Show to the public again",
  "Το σχέδιο είναι έτοιμο. Για να προχωρήσετε, πατήστε «{executeLabel}».": "The plan is ready. To go on, press “{executeLabel}”.",
  "Αργεί περισσότερο από συνήθως· συνεχίζει.": "Taking longer than usual; still working.",
  "Ο φάκελος είναι συνδεδεμένος μόνο για ανάγνωση": "The folder is linked for reading only",
  "Χρειάζεται πρώτη δημοσίευση": "Needs a first publish",
  "Ο ιστότοπος είναι κρυφός από το κοινό· πρώτα επανεμφανίστε τον": "The site is hidden from the public; show it again first",
  "Για να προχωρήσετε, πατήστε «Αναβάθμιση 1 ιστότοπου».": "To go on, press “Upgrade 1 site”.",
  "Για να προχωρήσετε, πατήστε «Αναβάθμιση {count} ιστότοπων».": "To go on, press “Upgrade {count} sites”.",
  "Το σχέδιο είναι έτοιμο. Γράψτε το όνομα του φακέλου και πατήστε «{executeLabel}».": "The plan is ready. Type the folder name and press “{executeLabel}”.",
  // UXF-23: the status that retries, the activity log in sentences, rollback versions told apart
  "Δεν ήταν δυνατή η ανάγνωση. Νέα προσπάθεια σε {n} δευτ.": "Could not read the status. Retrying in {n} s.",
  "Η κατασκευή συνεχίζεται.": "The build is still running.",
  "Δημοσιευμένη τώρα": "Published now",
  "Δημοσιεύτηκε από {account}": "Published by {account}",
  "Οι ενέργειες στο Cloudflare και στο GitHub για τον «{name}», με τη νεότερη πρώτη. Τα τεχνικά στοιχεία κάθε γραμμής είναι στις «Λεπτομέρειες».":
    "The actions on Cloudflare and GitHub for “{name}”, newest first. Each line's technical details are under “Details”.",
  "Ρύθμιση δημοσίευσης": "Publishing set-up",
  "Απόκρυψη από το κοινό ή επανεμφάνιση": "Hide from or show to the public",
  "Έλεγχος κατάστασης": "Status check",
  "Αναβάθμιση μηχανής": "Engine upgrade",
  "Αντίγραφο ασφαλείας": "Backup",
  "Ενέργεια": "Action",
  "εγκρίθηκε από εσάς": "approved by you",
  "εγκρίθηκε από εσάς (δοκιμαστική δημοσίευση)": "approved by you (test publish)",
  "σταμάτησε από ένα απρόσμενο σφάλμα": "stopped by an unexpected error",
  "ξεκίνησε ένα βήμα": "a step started",
  "ένα βήμα απέτυχε": "a step failed",
  "ένα βήμα ολοκληρώθηκε": "a step finished",
  "ένα βήμα περιμένει": "a step is waiting",
  "Λογαριασμοί και κλειδιά": "Accounts and keys",
  "σταμάτησε· χρειάζεται κάτι από εσάς": "stopped; it needs something from you",
  "ξεκίνησε νέα κατασκευή": "a new build started",
  "η κατασκευή δεν ξεκίνησε μόνη της· την ξεκίνησε ο επεξεργαστής": "the build did not start by itself; the editor started it",
  "ελέγχθηκε αν η κατασκευή εμφανίστηκε στο Cloudflare": "checked whether the build is listed on Cloudflare",
  "οι αλλαγές στάλθηκαν, αλλά δεν καταγράφηκαν σε αυτόν τον υπολογιστή": "the changes were sent but not recorded on this computer",
  "καταγράφηκε η νέα έκδοση": "the new version was recorded",
  "ο φάκελος συνδέθηκε για επεξεργασία και δημοσίευση": "the folder was connected for editing and publishing",
  "οι ειδοποιήσεις ασφαλείας του GitHub δεν ενεργοποιήθηκαν": "GitHub security alerts were not switched on",
  "διαγράφηκαν παλιοί υποψήφιοι χωρίς ιστότοπο": "old prospects without a site were deleted",
  "το κλειδί αποθηκεύτηκε στον ιστότοπο": "the key was saved on the site",
  "ετοιμάστηκε η προστασία της φόρμας (Turnstile)": "the form protection (Turnstile) was set up",
  "το κλειδί προστασίας της φόρμας αποθηκεύτηκε στον ιστότοπο": "the form protection key was saved on the site",
  "Σύγκριση σελίδων: {identical} από {views} προβολές ίδιες.": "Page compare: {identical} of {views} views identical.",
  "Βρέθηκαν διαφορές σε {count} προβολές σελίδων· δεν στάλθηκε τίποτα.": "Differences found in {count} page views; nothing was sent.",
  "Η αναβάθμιση στάλθηκε· ο δημοσιευμένος ιστότοπος διαφέρει από τη δοκιμασμένη κατασκευή (σελίδες με διαφορές: {count}).":
    "The upgrade was sent; the published site differs from the tested build (pages with differences: {count}).",
  "Αποδεχτήκατε τις διαφορές σελίδων: {views}.": "You accepted the page differences: {views}.",
  "ελέγχθηκε ποια έκδοση δείχνει ο δημοσιευμένος ιστότοπος": "the version the published site shows was checked",
  "ελέγχθηκαν οι σελίδες του δημοσιευμένου ιστότοπου («Έλεγχος μετά τη δημοσίευση»)": "the published site's pages were checked (“Check after publishing”)",
  "ελέγχθηκαν οι σελίδες του δημοσιευμένου ιστότοπου («Έλεγχος παράδοσης»)": "the published site's pages were checked (“Handover check”)",
  "ελέγχθηκε αν ο δημοσιευμένος ιστότοπος δείχνει τον επεξεργαστή («Έλεγχος παράδοσης»)": "checked whether the published site shows the editor (“Handover check”)",
  "ελέγχθηκε η προεπισκόπηση συνδέσμου (αρχική σελίδα και εικόνα κοινοποίησης)": "the link preview was checked (home page and share image)",
  "ελέγχθηκε ο λογαριασμός GitHub": "the GitHub account was checked",
  "έγινε ενέργεια στο GitHub": "an action was done on GitHub",
  "οι αλλαγές στάλθηκαν στο GitHub": "the changes were sent to GitHub",
  "οι αλλαγές καταγράφηκαν σε αυτόν τον υπολογιστή": "the changes were recorded on this computer",
  "διαβάστηκαν τα αρχεία από το GitHub": "the files were read from GitHub",
  "ετοιμάστηκαν τα αρχεία σε αυτόν τον υπολογιστή": "the files were prepared on this computer",
  "διαβάστηκαν στοιχεία από το {provider}": "details were read from {provider}",
  "έγινε αλλαγή στο {provider}": "a change was made on {provider}",
  "έγινε μια ενέργεια": "an action was done",
  // lib/client-preset.ts presetPhotosSentence — the photos of the client file's folder (UXF2-B12-B review, B2-20)
  "Αντιγράφηκε 1 φωτογραφία στα «Πολυμέσα» του ιστότοπου· τοποθετήστε τη στις ενότητες.{skipped}":
    "1 photo was copied to the site's “Media”; place it in the sections.{skipped}",
  "Αντιγράφηκαν {photosCopied} φωτογραφίες στα «Πολυμέσα» του ιστότοπου· τοποθετήστε τις στις ενότητες.{skipped}":
    "{photosCopied} photos were copied to the site's “Media”; place them in the sections.{skipped}",
  // UXF2-B5-C: the spam check dialog and the first-publish message (brevo-key-copy.ts, spam-check-opening.ts)
  "Έλεγχος κατά των spam": "Spam check",
  "Η φόρμα επικοινωνίας στέλνει μόνο όταν ο ιστότοπος έχει έλεγχο κατά των spam (Turnstile του Cloudflare). Δεν χρειάζεται κλειδί.": "The contact form sends only once the site has a spam check (Cloudflare Turnstile). No key is needed.",
  "Ρύθμιση ελέγχου": "Set up the check",
  "Δημιουργεί τον έλεγχο στο Cloudflare του πελάτη (ή βρίσκει τον υπάρχοντα). Δεν χρειάζεται κλειδί.": "Creates the check in the client's Cloudflare account (or finds the existing one). No key is needed.",
  "Έχω και newsletter (κλειδί Brevo)": "I also have a newsletter (Brevo key)",
  "Ο ιστότοπος δεν έχει ακόμη έλεγχο κατά των spam.": "The site has no spam check yet.",
  "Ο ιστότοπος έχει έλεγχο κατά των spam.": "The site has a spam check.",
  "Πρώτα: «Σύνδεση τομέα…».": "First: “Connect domain…”.",
  "Ο έλεγχος κατά των spam χρειάζεται πρώτα: 1) «Πρώτη δημοσίευση…», 2) «Σύνδεση τομέα…».": "The spam check needs first: 1) “First publish…”, 2) “Connect domain…”.",
  // UXF2-B5-B: publish status words and the tray (B5-02, -03, -14, -29)
  "Δημοσιευμένος {elapsedPhrase}": "Published {elapsedPhrase}",
  "Οι επισκέπτες βλέπουν ό,τι έχετε αποθηκεύσει.": "Visitors see everything you have saved.",
  "Οι επισκέπτες βλέπουν την τελευταία δημοσίευση· όσα αποθηκεύσατε μετά δεν έχουν δημοσιευτεί ακόμη.":
    "Visitors see the last publish; what you saved after it is not published yet.",
  "Οι επισκέπτες βλέπουν ακόμη παλαιότερη έκδοση.": "Visitors still see an older version.",
  "Τεχνικά στοιχεία": "Technical details",
  "Η ενέργεια συνεχίζει· το κουτί κλείνει με ✕ όταν τελειώσει.": "The action goes on; the box can be closed with ✕ once it ends.",
  "Απόκρυψη βημάτων": "Hide steps",
  // UXF2-B5-B review F3: a live version that no publish from here recorded
  "Οι επισκέπτες βλέπουν μια έκδοση που δεν δημοσιεύτηκε από αυτόν τον υπολογιστή.": "Visitors see a version that was not published from this computer.",
  // UXF2 E2E gate: «Πρώτη δημοσίευση…» on a phone's task bar (publish-copy.ts FIRST_PUBLISH_PHONE_LABEL)
  "Δημοσίευση…": "Publish…",
  // UXF2-B5-E: errors a technician fixes, the backup line, «Αρχείο ενεργειών…»
  "Η αναβάθμιση σταμάτησε πριν αλλάξει οτιδήποτε: ο φάκελος της Restoria σε αυτόν τον υπολογιστή δεν είναι ίδιος με το GitHub. Ζητήστε από τον τεχνικό σας να τον τακτοποιήσει και δοκιμάστε ξανά.":
    "The upgrade stopped before changing anything: the Restoria folder on this computer does not match GitHub. Ask your technician to tidy it, then try again.",
  "Το GitHub δεν δέχτηκε τα στοιχεία πρόσβασης του επεξεργαστή. Ζητήστε από τον τεχνικό σας να συνδέσει ξανά αυτόν τον υπολογιστή στο GitHub με τον λογαριασμό των «Ρυθμίσεων δημοσίευσης…».":
    "GitHub did not accept the editor's access. Ask your technician to sign this computer in to GitHub again with the account in “Publish settings…”.",
  "Το Cloudflare ή το GitHub δεν δέχτηκε τα στοιχεία πρόσβασης του επεξεργαστή. Ελέγξτε το κλειδί Cloudflare στις «Ρυθμίσεις δημοσίευσης…». Για το GitHub, ζητήστε από τον τεχνικό σας να συνδέσει ξανά αυτόν τον υπολογιστή στο GitHub με τον λογαριασμό των «Ρυθμίσεων δημοσίευσης…».":
    "Cloudflare or GitHub did not accept the editor's access. Check the Cloudflare key in “Publish settings…”. For GitHub, ask your technician to sign this computer in to GitHub again with the account in “Publish settings…”.",
  "δεν υπάρχει ακόμη": "not there yet",
  "Μόνο αποτυχίες": "Failures only",
  "Αποτυχίες: {count}.": "Failures: {count}.",
  "Δείχνονται οι {count} πιο πρόσφατες καταχωρίσεις.": "Showing the {count} most recent entries.",
  "Γίνεται αυτόματα λίγα λεπτά μετά από κάθε αποθήκευση και όταν κλείνετε τον επεξεργαστή.": "It is made automatically a few minutes after each save and when you close the editor.",
  // UXF2-B5-F: publish dialogs without dead ends (B5-12, B5-15, B5-19, B5-32)
  "Έχω νέο κλειδί από τον ιατρό": "I have a new key from the doctor",
  // UXF2-B5-D: plain words in plans, the words list and the guide
  "{domain} → ο ιστότοπος «{name}» στο Cloudflare": "{domain} → the site “{name}” on Cloudflare",
  "Ιστότοπος «{slug}» στο Cloudflare": "Site “{slug}” on Cloudflare",
  "Ο έλεγχος του Cloudflare που κρατά τα προγράμματα spam έξω από τις φόρμες· δεν χρειάζεται κλειδί.":
    "Cloudflare's check that keeps spam programs out of the forms; it needs no key.",
  "Οι εγγραφές που λένε στο διαδίκτυο πού βρίσκεται ο τομέας· τις γράφει ο επεξεργαστής.":
    "The records that tell the internet where the domain lives; the editor writes them.",
  "Ο ιστότοπος όπως τρέχει στο Cloudflare· με αυτό το όνομα φαίνεται στη σελίδα Workers του λογαριασμού.":
    "The site as it runs on Cloudflare; it has this name on the account's Workers page.",
  "Ο κωδικός 32 χαρακτήρων του λογαριασμού Cloudflare· φαίνεται στη διεύθυνση μετά το dash.cloudflare.com/.":
    "The Cloudflare account's 32-character code; it shows in the address after dash.cloudflare.com/.",
  "Ο ρόλος στο Cloudflare με πλήρη πρόσβαση σε έναν λογαριασμό.": "The Cloudflare role with full access to an account.",
  // UXF2-B5-D review: no bare branch name in a plan line or a handover check line
  "Στο GitHub ({sha7}).": "On GitHub ({sha7}).",
  "ο ιστότοπος ({branch})": "the site ({branch})",
  "το αντίγραφο ασφαλείας ({branch})": "the backup ({branch})",
  // publish/site-files.ts (RS-SITE-LEAN-FILES)
  "Δεν ήταν δυνατό να αφαιρεθούν τα αρχεία που δεν χρειάζεται ο ιστότοπος. Δεν στάλθηκε τίποτα.":
    "The files the site does not need could not be removed. Nothing was sent.",
  "Η προηγούμενη έκδοση της μηχανής δεν υπάρχει σε αυτόν τον υπολογιστή, οπότε δεν γίνεται επαναφορά. Τίποτα δεν άλλαξε. Ζητήστε από τον τεχνικό σας να ενημερώσει τον φάκελο της Restoria.":
    "The earlier engine version is not on this computer, so the site cannot go back. Nothing changed. Ask your technician to update the Restoria folder.",
  "Ο σημερινός ιστότοπος δεν μπόρεσε να κατασκευαστεί εδώ, οπότε δεν έγινε σύγκριση και δεν στάλθηκε τίποτα. Ο δημοσιευμένος ιστότοπος δεν άλλαξε. Δώστε στον τεχνικό σας τις τελευταίες γραμμές της κατασκευής:":
    "The site as it is now could not be built here, so nothing was compared and nothing was sent. The published site did not change. Give your technician the last lines of the build:",
  "Η σύγκριση σελίδων χρειάζεται Chrome ή Edge σε αυτόν τον υπολογιστή. Δεν στάλθηκε τίποτα.":
    "Comparing the pages needs Chrome or Edge on this computer. Nothing was sent.",
  // lib/publish-copy.ts: the upgrade's page differences
  "Διαφορές σελίδων": "Page differences",
  "Αποδοχή αυτών των διαφορών": "Accept these differences",
  "φωτεινό": "light",
  "σκοτεινό": "dark",
  "Η αναβάθμιση σταμάτησε: {count} από {views} προβολές σελίδων διαφέρουν από τον ιστότοπο όπως είναι τώρα. Δεν στάλθηκε τίποτα.":
    "The upgrade stopped: {count} of {views} page views differ from the site as it is now. Nothing was sent.",
  "Πριν: {path}": "Before: {path}",
  "Μετά: {path}": "After: {path}",
  "Επιτρεπόμενες διαφορές (δεν μετράνε): {labels}": "Allowed differences (not counted): {labels}",
  // lib/attention-copy.ts: the live differences after an upgrade
  "{name}: μετά την αναβάθμιση, {count} προβολές του δημοσιευμένου ιστότοπου διαφέρουν.": "{name}: after the upgrade, {count} views of the published site differ.",
  "Εικόνες…": "Images…",
  // publish/upgrade-queue.ts: a bulk run's site whose pages differ
  "Βρέθηκαν διαφορές σε σελίδες και δεν στάλθηκε τίποτα. Ανοίξτε «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου για να τις δείτε και να αποφασίσετε.":
    "Page differences were found and nothing was sent. Open “Upgrade engine…” from the site's menu to see them and decide.",
  // publish/engine-rollback.ts
  "Επαναφορά προηγούμενης μηχανής": "Go back to the previous engine",
  "Δεν υπάρχει προηγούμενη έκδοση της μηχανής που να ελέγχθηκε δημοσιευμένη.": "There is no earlier engine version that was checked online.",
  "Έκδοση μηχανής": "Engine version",
  "Από {current7} πίσω στην {target7}, που ελέγχθηκε δημοσιευμένη στις {date}.": "From {current7} back to {target7}, checked online on {date}.",
  "Καταχώριση «{message}» στο {repo}.": "Commit “{message}” to {repo}.",
  // lib/publish-copy.ts, publish-dialogs.tsx: the way back to the previous engine
  "Επαναφορά προηγούμενης μηχανής…": "Go back to the previous engine…",
  "Η μηχανή του ιστότοπου επιστρέφει στην έκδοση πριν από την τελευταία αναβάθμιση· το περιεχόμενο μένει όπως είναι τώρα.":
    "The site's engine returns to the version before the last upgrade; the content stays as it is now.",
  // publish/page-signature.ts: the differences an upgrade's page compare sets aside
  "Ο μήνας «Τελευταία ενημέρωση» στο υποσέλιδο": "The month of “Last update” in the footer",
  "Το έτος του © στο υποσέλιδο": "The year after © in the footer",
  // «Αναβάθμιση όλων…»: the compared sample (RS-UPG-SAFE-m)
  "Η αναβάθμιση σταμάτησε μόνη της: βρέθηκαν διαφορές σε σελίδες ενός ιστότοπου (δείτε τη γραμμή του παρακάτω) και δεν στάλθηκε. Δείτε τις διαφορές· με τη «Συνέχεια» προχωρούν οι υπόλοιποι ιστότοποι.":
    "The upgrade stopped by itself: pages of one site differ (see its line below) and it was not sent. Look at the differences; “Continue” goes on with the other sites.",
  "Η αναβάθμιση σταμάτησε: ο δημοσιευμένος ιστότοπος διαφέρει από αυτόν που ελέγχθηκε. Δείτε «Χρειάζονται προσοχή».":
    "The upgrade stopped: the published site differs from the one that was checked. See “Need attention”.",
  "Ανοίξτε τις εικόνες από τη γραμμή του ιστότοπου στο «Χρειάζονται προσοχή».":
    "Open the images from the site's row under “Need attention”.",
  "Οι σελίδες του συγκρίθηκαν πριν από την αποστολή· η σύγκριση στον δημοσιευμένο ιστότοπο δεν έγινε.":
    "Its pages were compared before sending; the comparison on the published site did not run.",
  "Χωρίς σύγκριση σελίδων.":
    "No page comparison.",
  "Θα συγκριθούν οι σελίδες του.":
    "Its pages will be compared.",
  "Οι σελίδες του συγκρίθηκαν πριν από την αποστολή.":
    "Its pages were compared before sending.",
  "Οι σελίδες του συγκρίθηκαν πριν από την αποστολή και στον δημοσιευμένο ιστότοπο.":
    "Its pages were compared before sending and on the published site.",
  "«{name}»: δημοσιεύτηκε· η σύγκριση των δημοσιευμένων σελίδων του δεν έχει τελειώσει ακόμη.":
    "“{name}”: published; the comparison of its published pages has not finished yet.",
  "«{name}»: διαφέρει. {message}":
    "“{name}”: differs. {message}",
  "«{name}»: διαφέρει ο δημοσιευμένος ιστότοπος. {message}":
    "“{name}”: the published site differs. {message}",
  "Συγκρίνονται οι δημοσιευμένες σελίδες ενός ιστότοπου· παίρνει αρκετά λεπτά…":
    "Comparing the published pages of a site; this takes many minutes…",
  "Διαφέρουν: {differ}":
    "Different: {differ}",
  "Θα συγκριθούν οι σελίδες σε {compared} από τους {count} ιστότοπους (δείγμα: οι πρώτοι, ένας για κάθε διαφορετική διάταξη ή εμφάνιση και λίγοι στην τύχη)· οι υπόλοιποι αναβαθμίζονται χωρίς σύγκριση.":
    "Pages will be compared on {compared} of the {count} sites (a sample: the first ones, one for each different layout or look, and a few at random); the others are upgraded without a comparison.",
  "Οι σελίδες του θα συγκριθούν πριν σταλεί.":
    "Its pages will be compared before it is sent.",
  "Θα συγκριθούν οι σελίδες και των {count} ιστότοπων, του καθενός πριν σταλεί.":
    "The pages of all {count} sites will be compared, each before it is sent.",
  "Κάθε σύγκριση ενός μεγάλου ιστότοπου κρατά πάνω από 20 λεπτά και γίνεται ξανά στον δημοσιευμένο ιστότοπο· αν βρεθεί διαφορά, η αναβάθμιση σταματά για να τη δείτε.":
    "Each comparison of a large site takes over 20 minutes and runs again on the published site; if something differs, the upgrade stops so you can look.",
  // publish/live-compare.ts via lib/publish-copy.ts auditSentence — the live re-check's lines in «Αρχείο ενεργειών…» (FR-004)
  "Έλεγχος σελίδων μετά τη δημοσίευση: η νέα έκδοση είναι δημοσιευμένη· οι σελίδες της συγκρίνονται με τη δοκιμασμένη κατασκευή.":
    "Page check after publishing: the new version is published; its pages are being compared with the tested build.",
  "Έλεγχος σελίδων μετά τη δημοσίευση: και οι {views} προβολές είναι ίδιες με τη δοκιμασμένη κατασκευή.":
    "Page check after publishing: all {views} views are the same as the tested build.",
  "Έλεγχος σελίδων μετά τη δημοσίευση: δεν έγινε, γιατί {why}. Η νέα έκδοση της μηχανής μένει χωρίς έλεγχο.":
    "Page check after publishing: not done, because {why}. The new engine version stays unchecked.",
  "η νέα έκδοση δεν εμφανίστηκε στον δημοσιευμένο ιστότοπο μέσα σε 15 λεπτά": "the new version did not appear on the published site within 15 minutes",
  "η κατασκευή στο Cloudflare απέτυχε ή σταμάτησε": "the build on Cloudflare failed or was stopped",
  "η δοκιμασμένη κατασκευή δεν βρέθηκε σε αυτόν τον υπολογιστή": "the tested build was not found on this computer",
  "δεν βρέθηκε Chrome ή Edge σε αυτόν τον υπολογιστή": "no Chrome or Edge was found on this computer",
  "ο ιστότοπος δεν έχει διεύθυνση": "the site has no address",
  "ο δημοσιευμένος ιστότοπος άλλαξε στο μεταξύ (άλλη δημοσίευση ή επαναφορά)": "the published site changed meanwhile (another publish or a restore)",
  "ξεκίνησε νεότερη αναβάθμιση του ιστότοπου": "a newer upgrade of the site started",
  "ο επεξεργαστής έκλεισε πριν από τον έλεγχο": "the editor was closed before the check",
  "παρουσιάστηκε ένα απρόσμενο σφάλμα": "an unexpected error occurred",
  // publish/upgrade.ts upgradeSteps — the upgrade's steps as the run takes them (E13)
  "Κατασκευή του ιστότοπου όπως είναι τώρα": "Build of the site as it is now",
  "Σε αυτόν τον υπολογιστή, για τη σύγκριση.": "On this computer, for the comparison.",
  "Κατασκευή της νέας έκδοσης": "Build of the new version",
  "Σε αυτόν τον υπολογιστή· αν αποτύχει, δεν στέλνεται τίποτα.": "On this computer; if it fails, nothing is sent.",
  "Σύγκριση των σελίδων": "Page comparison",
  "Κάθε σελίδα σε 390 και 1280 px, φωτεινή και σκοτεινή· αν κάτι διαφέρει, δεν στέλνεται τίποτα και βλέπετε τις διαφορές.":
    "Every page at 390 and 1280 px, light and dark; if something differs, nothing is sent and you see the differences.",
  "Ξεκινά μόνη της μετά την αποστολή. Όταν ο ιστότοπος δημοσιευτεί, οι σελίδες του συγκρίνονται ξανά με τη δοκιμασμένη κατασκευή.":
    "Starts by itself after sending. Once the site is published, its pages are compared again with the tested build.",
  // lib/activity-copy.ts — a run stopped for the Owner's choice, and one they canceled (E13)
  "{title}: περιμένει την επιλογή σας": "{title}: waiting for your choice",
  "Ακυρώθηκε: {title}": "Canceled: {title}",
  "Βρέθηκαν διαφορές σε σελίδες· δεν στάλθηκε τίποτα. Δείτε τες στις «Λεπτομέρειες» και επιλέξτε «Αποδοχή αυτών των διαφορών» ή «Άκυρο».":
    "Differences were found in pages; nothing was sent. Look at them under “Details” and choose “Accept these differences” or “Cancel”.",
  "Δεν στάλθηκε τίποτα· ο δημοσιευμένος ιστότοπος δεν άλλαξε.": "Nothing was sent; the published site did not change.",
  // lib/media-decode.ts — a cut-off or damaged photo refused at upload (AUD-03-d-001)
  "Η εικόνα «{name}» δεν διαβάζεται ολόκληρη: το αρχείο είναι κομμένο ή χαλασμένο. Ανεβάστε ξανά το αρχικό αρχείο.":
    "The image “{name}” cannot be read completely: the file is cut short or damaged. Upload the original file again.",
};
