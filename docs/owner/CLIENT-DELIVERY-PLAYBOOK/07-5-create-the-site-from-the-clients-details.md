# 5. Create the site from the client's details

Who: the Owner. About 5 minutes for a first site, 1 once the details are in hand.

**Quick checklist**
- [ ] New client… («Νέος πελάτης…») filled (or a client file loaded, or the Doctor's quickstart file imported)
- [ ] Accounts («Λογαριασμοί») written (can wait until the handover)
- [ ] Create site («Δημιουργία ιστότοπου»)
- [ ] The answer's list of leftovers read

1. Dashboard → **New client… («Νέος πελάτης…»)** (or, from Clients («Πελάτες»), the client's **Create site («Δημιουργία ιστότοπου»)**: the
   same form filled from his record). Required: Doctor («Ιατρός») → Doctor's name («Όνομα ιατρού») and Specialty («Ειδικότητα») (a list; Other… («Άλλη…») to type one). Fill
   what you have: Short biography («Σύντομο βιογραφικό»), the office's name, the address in parts, phones, email (the English twins — biography, Area, City … — are in the folded
   group English version (EN) («Αγγλική έκδοση (EN)»), and Legal («Νομικά») and Photos («Φωτογραφίες») are folded too: press a name to open it); Opening hours («Ωράριο») (Usual hours («Συνηθισμένο ωράριο») or My own hours… («Δικό μου ωράριο…») with one row per day, + second time range («+ δεύτερο διάστημα») for a split day and Same for all weekdays («Ίδιο για όλες τις καθημερινές») on Monday's row, or Later («Αργότερα»));
   Legal («Νομικά») (ΑΦΜ/ΓΕΜΗ only warn); Handover («Παράδοση») → «Cloudflare» (his account, once your key reaches it, else Later («Αργότερα»))
   and Domain («Τομέας»); Accounts («Λογαριασμοί»); Photos («Φωτογραφίες») → Portrait («Πορτρέτο»), Logo («Λογότυπο»), Others («Άλλες»).
   Step 4 Review («Έλεγχος») lists every fact you typed, each with Change («Αλλαγή») back to its field.
   Step 3 is marked Accounts (optional) («Λογαριασμοί (προαιρετικά)»). The sheet keeps what you typed as a draft on this computer: Esc, the X or
   Cancel («Άκυρο») closes it at once and the dashboard says «Κρατήθηκε ως πρόχειρο.» (it asks «Κλείσιμο χωρίς αποθήκευση;» only when nothing could be kept), and the next time the sheet opens it offers «Συνέχεια από το πρόχειρο της <date>» or «Διαγραφή πρόχειρου και νέα φόρμα»
   (photos are kept by name only: pick them again; a draft older than 14 days is dropped).
   You should now see: the filled form with no red field.
2. Accounts («Λογαριασμοί») (2 minutes): for his Cloudflare, Google, Brevo and registrar accounts, the login (email or username)
   and where he keeps the 2FA app and the recovery codes («κινητό ιατρού· χαρτί στο ιατρείο»). Never a password: there
   is no field for one. They go into the client file and onto his Clients («Πελάτες») record (where you can also fill them in
   later, [`EDITOR-GUIDE.md` §2.16](../EDITOR-GUIDE/04-2-everyday-work/18-216-clients-πελάτες-prospects-samples-and-emails.md)).
   You should now see: the guide step Accounts («Λογαριασμοί») done («έγινε») once the Cloudflare login is written.
3. Press **Δημιουργία ιστότοπου** (the only button: it makes the site so you can look at it first; the first publish comes later, from the site's «Τι λείπει πριν τη δημοσίευση…», at stage 6).
   You should now see: the site row with Only on this computer («Μόνο στον υπολογιστή»), and an answer that lists what still holds the example doctor's
   details (CV, reviews, the legal pages' sample sentences, the parking line…), each with **Go to («Μετάβαση»)** to its field.
4. **A new site starts clean:** none of the example doctor's social, listing or review links, no header booking button
   (unless you gave a DoctorAnytime link), no registry number «ΠΙΣ-12345», no rating, no featured reviews and no
   services. Add the client's own: Registration no. («Αριθμός μητρώου») (the form's Registration no. («Αριθμός μητρώου») fills it), the rating and reviews
   (Site settings («Ρυθμίσεις ιστότοπου») → Rating («Βαθμολογία»)), the services and the links. An older site, or a copy of the example, can
   still hold the example's: the publish checks refuse them and name each one. A review is taken off the site with its
   **Remove («Αφαίρεση»)**.
5. The client is written over the example everywhere (name in every Greek case, office, address, email, links); the
   specialty writes the title, the line under the office's name, the search-engine titles and descriptions and the
   footer line. Legal details («Νομικά στοιχεία») is filled from Legal («Νομικά») when you gave Legal name («Επωνυμία»), Tax ID (ΑΦΜ) («ΑΦΜ»), Tax office (ΔΟΥ) («ΔΟΥ») and Registered address («Έδρα»).
   The client file is kept in `data/clients/<folder>.json`.

*Alternative — a client file made earlier:* a client file made earlier (`data/clients/<folder>.json`) or the fictional example
`templates/clients/example-doctor.json` loads the same way: **New client… («Νέος πελάτης…») → Choose file… («Επιλογή αρχείου…»)**
→ review the filled form → **Δημιουργία**. Writing such a file by hand is a developer task ([client preset files](../../developer/DEVELOPER-GUIDE/12-9-deploying/01-client-preset-files-plan-36-task-6.md)). A file may carry `accounts` (per account `login` and `recovery`, no
password).

> **If it goes wrong:** a photo did not go up → the form's answer comes first; fix the file and add it in the editor. A
> red field → fill it; Later («Αργότερα») is allowed for hours and the Cloudflare account.
