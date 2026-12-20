/**
 * English for the domain and email workflows of «Λογαριασμοί και κλειδιά…» (RS-AUTO): registrars, DNS records,
 * Email Routing and Sending, Turnstile; one block per workflow file.
 */
export const EN: Readonly<Record<string, string>> = {
  // R/publish/email-routing.ts
  "Ο τομέας έχει ήδη γραμματοκιβώτιο σε άλλον πάροχο (εγγραφές MX). Η προώθηση του Cloudflare δεν ενεργοποιήθηκε, για να μη σταματήσει να λειτουργεί η υπάρχουσα αλληλογραφία.":
    "The domain already has a mailbox at another provider (MX records). Cloudflare forwarding was not switched on, so the existing mail keeps working.",
  "Η διεύθυνση «{address}» προωθείται ήδη σε άλλη διεύθυνση, οπότε δεν άλλαξε τίποτα.":
    "The address “{address}” already forwards to another address, so nothing was changed.",
  "Το «{name}» δεν κάνει για διεύθυνση email: μόνο λατινικά γράμματα, αριθμοί και τα . _ + - .":
    "“{name}” is not valid for an email address: only Latin letters, digits and . _ + - .",
  "Το Cloudflare δεν έδωσε το όνομα του τομέα. Δοκιμάστε ξανά σε λίγο.": "Cloudflare did not give the domain's name. Try again in a moment.",
  // R/publish/email-sending.ts
  "Το «{name}» δεν κάνει για όνομα υποτομέα: μόνο λατινικά γράμματα, αριθμοί και παύλα.":
    "“{name}” is not valid for a subdomain name: only Latin letters, digits and hyphens.",
  "Η αποστολή email ενεργοποιήθηκε στο Cloudflare, αλλά δεν είναι βέβαιο ότι προστέθηκαν μόνες τους οι εγγραφές DNS (MX, SPF, DKIM). Ανοίξτε τη σελίδα Email Sending του Cloudflare και ελέγξτε ότι ο τομέας φαίνεται έτοιμος.":
    "Email sending was switched on in Cloudflare, but it is not certain that the DNS records (MX, SPF, DKIM) were added automatically. Open Cloudflare's Email Sending page and check that the domain shows as ready.",
  // R/publish/turnstile-widget.ts
  "Ο έλεγχος Turnstile με αυτό το κλειδί δεν βρέθηκε στον λογαριασμό Cloudflare. Ελέγξτε το κλειδί και δοκιμάστε ξανά.":
    "The Turnstile check with this key was not found in the Cloudflare account. Check the key and try again.",
  "Το Cloudflare δεν έδωσε το όνομα του ελέγχου Turnstile, οπότε δεν άλλαξε τίποτα. Δοκιμάστε ξανά σε λίγο.":
    "Cloudflare did not give the Turnstile check's name, so nothing was changed. Try again in a moment.",
  // A site's domain workflows (RS-AUTO-08)
  "Ο ιστότοπος δεν έχει τομέα. Γράψτε τον στις «Ρυθμίσεις ιστότοπου» → «Ταυτότητα» → «Τομέας» και ξεκινήστε τη ροή ξανά.":
    "The site has no domain. Enter it in “Site settings” → “Identity” → “Domain” and start the workflow again.",
  "Ο τομέας {domain} δεν είναι ακόμη στο Cloudflare. Προσθέστε τον πρώτα με «Σύνδεση τομέα…» και ξεκινήστε τη ροή ξανά.":
    "The domain {domain} is not on Cloudflare yet. Add it first with “Connect domain…” and start the workflow again.",
  // «Παλιά εγγραφή www» (RS-AUTO-08-b)
  "Παλιά εγγραφή www": "Old www record",
  "Διαγράφει την εγγραφή www του παλιού παρόχου, που εμποδίζει τη σύνδεση του www με τον ιστότοπο.":
    "Deletes the old provider's www record, which keeps www from being connected to the site.",
  "Εγγραφές www στο Cloudflare": "www records on Cloudflare",
  "Διαγραφή των παλιών εγγραφών www": "Delete the old www records",
  "Βρέθηκαν: {records}": "Found: {records}",
  "Δεν υπάρχει η λίστα των εγγραφών www του προηγούμενου βήματος· ξεκινήστε τη ροή ξανά.": "The previous step's list of www records is missing; start the flow again.",
  "Θα διαγραφούν: {records}": "Will be deleted: {records}",
  "Δεν υπάρχει παλιά εγγραφή στο {www}.": "There is no old record on {www}.",
  "Το {www} είναι ήδη συνδεδεμένο με τον ιστότοπο.": "{www} is already connected to the site.",
  "Η εγγραφή {record} άλλαξε στο Cloudflare· δεν διαγράφηκε. Ξεκινήστε τη ροή ξανά.":
    "The record {record} changed on Cloudflare; it was not deleted. Start the workflow again.",
  "Διαγράφηκαν: {records}. Επιλέξτε ξανά «Σύνδεση τομέα…».": "Deleted: {records}. Choose “Connect domain…” again.",
  // R/lib/workflow-domain-email.ts
  "Email του τομέα": "The domain's email",
  "Προώθηση των μηνυμάτων του info@ του τομέα στο email του γιατρού μέσω Cloudflare, και ενεργοποίηση της αποστολής email από τον τομέα.":
    "Forwarding of the domain's info@ messages to the Doctor's email through Cloudflare, and switching on email sending from the domain.",
  "Υπάρχει ήδη γραμματοκιβώτιο;": "Is there a mailbox already?",
  "Ενεργοποίηση της προώθησης email": "Switch on email forwarding",
  "Email του γιατρού": "The Doctor's email",
  "Γράψτε το email του γιατρού, όπου θα φτάνουν τα μηνύματα που στέλνονται στο info@ του τομέα.":
    "Type the Doctor's email, where the messages sent to the domain's info@ will arrive.",
  "Προσθήκη της διεύθυνσης προορισμού": "Add the destination address",
  "Επιβεβαίωση της διεύθυνσης": "Confirm the address",
  "Ο γιατρός ανοίγει το μήνυμα που του έστειλε το Cloudflare και πατά τον σύνδεσμο επιβεβαίωσης. Μετά επιβεβαιώστε το βήμα εδώ· αν δεν έχει φτάσει ακόμη, μένει ανοιχτό.":
    "The Doctor opens the message Cloudflare sent him and presses the confirmation link. Then confirm the step here; if it has not arrived yet, it stays open.",
  "Κανόνας προώθησης του info@": "Forwarding rule for info@",
  "Αποστολή email από τον τομέα": "Send email from the domain",
  // R/publish/workflow-domain-email-impl.ts
  "Stop: ο τομέας έχει ήδη γραμματοκιβώτιο ({hosts}). Η προώθηση του Cloudflare δεν θα ενεργοποιηθεί, για να μη σταματήσει να λειτουργεί η υπάρχουσα αλληλογραφία.":
    "Stop: the domain already has a mailbox ({hosts}). Cloudflare forwarding will not be switched on, so the existing mail keeps working.",
  "Γράψτε πρώτα το email του γιατρού.": "Type the Doctor's email first.",
  "Ο τομέας δεν έχει γραμματοκιβώτιο· μπορεί να γίνει προώθηση.": "The domain has no mailbox; forwarding can be set up.",
  "Η προώθηση email ενεργοποιήθηκε.": "Email forwarding was switched on.",
  "Η προώθηση email ήταν ήδη ενεργή.": "Email forwarding was already on.",
  "Το Cloudflare έστειλε μήνυμα επιβεβαίωσης στη διεύθυνση {email}.": "Cloudflare sent a confirmation message to {email}.",
  "και είναι επιβεβαιωμένη": "and is confirmed",
  "αλλά δεν έχει επιβεβαιωθεί ακόμη": "but is not confirmed yet",
  "Η διεύθυνση {email} υπήρχε ήδη, {known}.": "The address {email} already existed, {known}.",
  "Η διεύθυνση {email} επιβεβαιώθηκε.": "The address {email} was confirmed.",
  "Η διεύθυνση {email} δεν έχει επιβεβαιωθεί ακόμη. Ο γιατρός πρέπει να ανοίξει το μήνυμα του Cloudflare και να πατήσει τον σύνδεσμο.":
    "The address {email} is not confirmed yet. The Doctor must open Cloudflare's message and press the link.",
  "Το {address} προωθείται πλέον στο {email}.": "{address} now forwards to {email}.",
  "Ο κανόνας για το {address} υπήρχε ήδη.": "The rule for {address} already existed.",
  "Ελέγξτε τη σελίδα Email Sending του Cloudflare.": "Check Cloudflare's Email Sending page.",
  "Η αποστολή email ενεργοποιήθηκε για τον τομέα.": "Email sending was switched on for the domain.",
  "Η αποστολή email ήταν ήδη ενεργή.": "Email sending was already on.",
  "Η προώθηση είναι ήδη ενεργή· δεν θα αλλάξει τίποτα.": "Forwarding is already on; nothing will change.",
  // R/lib/workflow-turnstile-hosts.ts
  "Διευθύνσεις του Turnstile": "Turnstile addresses",
  "Προσθέτει στον έλεγχο Turnstile του ιστότοπου τις διευθύνσεις του (workers.dev και τομέας) και ελέγχει ότι το Worker έχει το μυστικό κλειδί του.":
    "Adds the site's addresses (workers.dev and domain) to its Turnstile check and verifies that the Worker holds its secret key.",
  "Διευθύνσεις στον έλεγχο Turnstile": "Addresses in the Turnstile check",
  "Μυστικό κλειδί του Turnstile στο Worker": "Turnstile secret key in the Worker",
  // R/publish/workflow-turnstile-hosts-impl.ts
  "Ο ιστότοπος δεν έχει ακόμη έλεγχο Turnstile. Φτιάξτε τον πρώτα με το «Μόνο έλεγχος Turnstile» ή με το «Κλειδί Brevo…».":
    "The site has no Turnstile check yet. Make it first with “Turnstile check only” or “Brevo key…”.",
  "Ο ιστότοπος δεν έχει ακόμη διεύθυνση (workers.dev ή τομέα) για να μπει στον έλεγχο Turnstile. Δημοσιεύστε πρώτα τον ιστότοπο.":
    "The site has no address (workers.dev or domain) yet to put in the Turnstile check. Publish the site first.",
  "Το Worker του ιστότοπου δεν έχει το μυστικό κλειδί του Turnstile ({name}). Βάλτε το με το «Μόνο έλεγχος Turnstile» ή με το «Κλειδί Brevo…»· η «Επισκευή δημοσίευσης…» δεν το βάζει.":
    "The site's Worker does not hold the Turnstile secret key ({name}). Put it there with “Turnstile check only” or “Brevo key…”; “Repair publishing…” does not.",
  "Ο έλεγχος Turnstile έχει τώρα τις διευθύνσεις: {list}.": "The Turnstile check now has the addresses: {list}.",
  "Ο έλεγχος Turnstile είχε ήδη όλες τις διευθύνσεις: {list}.": "The Turnstile check already had all the addresses: {list}.",
  "Θα προστεθούν: {list}.": "Will be added: {list}.",
  "Το Worker έχει το μυστικό κλειδί του Turnstile.": "The Worker holds the Turnstile secret key.",
  // R/lib/workflow-domain-dkim.ts
  "Εγγραφές DKIM": "DKIM records",
  "Προσθέτει στο Cloudflare τις εγγραφές DKIM που ζητά ο πάροχος email του τομέα.": "Adds to Cloudflare the DKIM records that the domain's email provider asks for.",
  "Ο τομέας στο Cloudflare": "The domain on Cloudflare",
  "Επικόλληση των εγγραφών": "Paste the records",
  "Αντιγράψτε από τη σελίδα του παρόχου email τις εγγραφές DKIM και επικολλήστε τες εδώ, μία σε κάθε γραμμή, ως «όνομα τύπος τιμή» (ο τύπος είναι TXT ή CNAME).":
    "Copy the DKIM records from the email provider's page and paste them here, one per line, as “name type value” (the type is TXT or CNAME).",
  "Ελέγξτε τις εγγραφές που γράφει η γραμμή του βήματος. Αν είναι σωστές, πατήστε «Έλεγχος» και θα προστεθούν στο Cloudflare· αλλιώς πατήστε «Για αργότερα».":
    "Check the records the step's line lists. If they are right, press “Review” and they will be added to Cloudflare; otherwise press “For later”.",
  "Προσθήκη στο Cloudflare": "Add to Cloudflare",
  // R/publish/workflow-domain-dkim-impl.ts
  "Ο τομέας {domain} είναι στο Cloudflare.": "The domain {domain} is on Cloudflare.",
  "Διαβάστηκε.": "Read.",
  "Δεν επικολλήθηκαν εγγραφές DKIM. Ξεκινήστε τη ροή ξανά.": "No DKIM records were pasted. Start the workflow again.",
  "Η γραμμή {line} δεν είναι εγγραφή DKIM: {text}": "Line {line} is not a DKIM record: {text}",
  "Στο {name} υπάρχει ήδη άλλη εγγραφή, οπότε δεν μπορεί να μπει CNAME. Διαγράψτε την από το Cloudflare και δοκιμάστε ξανά.":
    "{name} already holds another record, so a CNAME cannot go there. Delete it in Cloudflare and try again.",
  "Θα προστεθούν στο Cloudflare οι εγγραφές που επικολλήσατε.": "The records you pasted will be added to Cloudflare.",
  "Οι εγγραφές υπήρχαν ήδη στο Cloudflare· δεν άλλαξε τίποτα.": "The records were already on Cloudflare; nothing changed.",
  "Θα προστεθούν: {records}": "Will be added: {records}",
  "Προστέθηκαν: {records}. Υπήρχαν ήδη: {present}.": "Added: {records}. Already there: {present}.",
  // R/lib/deep-links.ts (registrar help pages)
  "Οι τομείς σας στον καταχωρητή Cloudflare": "Your domains at the Cloudflare registrar",
  "Papaki: αλλαγή nameservers": "Papaki: changing nameservers",
  "Pointer: αλλαγή nameservers": "Pointer: changing nameservers",
  "Top.Host: αλλαγή nameservers": "Top.Host: changing nameservers",
  "GoDaddy: αλλαγή nameservers": "GoDaddy: changing nameservers",
  // R/lib/workflow-domain-nameservers.ts
  "Nameservers του τομέα": "The domain's nameservers",
  "Δείχνει τους nameservers που έδωσε το Cloudflare στον τομέα, για να τους βάλετε στον καταχωρητή, και περιμένει να ενεργοποιηθεί ο τομέας.":
    "Shows the nameservers Cloudflare gave the domain, to set at the registrar, and waits for the domain to become active.",
  "Οι nameservers του Cloudflare": "Cloudflare's nameservers",
  "Αλλαγή στον καταχωρητή": "Change at the registrar",
  "Ανοίξτε τη σελίδα του καταχωρητή όπου αγοράστηκε ο τομέας (αν δεν είναι στη λίστα, ψάξτε στη βοήθειά του για την αλλαγή nameservers), μπείτε με τον λογαριασμό σας και αντικαταστήστε τους nameservers με τους δύο που αντιγράφετε από εδώ. Η αλλαγή γίνεται μόνο με δικό σας κλικ και τα στοιχεία σας πληκτρολογούνται μόνο στη σελίδα του καταχωρητή. Μετά πατήστε «Έλεγχος».":
    "Open the page of the registrar where the domain was bought (if it is not in the list, look in its help for changing nameservers), sign in with your account and replace the nameservers with the two you copy from here. The change is only your own click, and your details are typed only on the registrar's page. Then press “Review”.",
  "Αναμονή μέχρι να ενεργοποιηθεί": "Wait until it is active",
  // R/publish/workflow-domain-nameservers-impl.ts
  "Ο τομέας είναι ήδη ενεργός στο Cloudflare.": "The domain is already active on Cloudflare.",
  "Θα διαβαστούν οι nameservers του Cloudflare για τον τομέα.": "The domain's Cloudflare nameservers will be read.",
  "Το Cloudflare δεν έδωσε ακόμη nameservers για τον τομέα. Δοκιμάστε ξανά σε λίγο.": "Cloudflare has not given the domain nameservers yet. Try again in a moment.",
  "Nameservers του Cloudflare: {ns1}, {ns2}": "Cloudflare's nameservers: {ns1}, {ns2}",
  "Θα περιμένει λίγο μέχρι να ενεργοποιηθεί ο τομέας.": "It will wait a little for the domain to become active.",
  "Ο τομέας είναι ενεργός· συνεχίστε με {connect}.": "The domain is active; continue with {connect}.",
  "Ο τομέας δεν είναι ακόμη ενεργός. Η αλλαγή φτάνει σε λίγα λεπτά έως 48 ώρες· πατήστε {retry} αργότερα.":
    "The domain is not active yet. The change arrives in a few minutes up to 48 hours; press {retry} later.",
  // R/lib/deep-links.ts (registrar home pages)
  "Αγορά τομέα στο Cloudflare": "Buy a domain at Cloudflare",
  "Αγορά τομέα στο Papaki": "Buy a domain at Papaki",
  "Αγορά τομέα στο Pointer": "Buy a domain at Pointer",
  "Αγορά τομέα στο Top.Host": "Buy a domain at Top.Host",
  "Αγορά τομέα στο GoDaddy": "Buy a domain at GoDaddy",
  // R/lib/workflow-domain-purchase.ts
  "Αγορά τομέα": "Buy a domain",
  "Δείχνει τον τομέα του ιστότοπου, ανοίγει τη σελίδα του καταχωρητή για την αγορά και ελέγχει στο δημόσιο DNS ότι ο τομέας υπάρχει.":
    "Shows the site's domain, opens the registrar's page for the purchase and checks in the public DNS that the domain exists.",
  "Ο τομέας του ιστότοπου": "The site's domain",
  "Αγορά στον καταχωρητή": "Buy at the registrar",
  "Ανοίξτε τη σελίδα του καταχωρητή που διαλέξατε και αγοράστε τον τομέα που γράφει το πεδίο, με τα στοιχεία του γιατρού ή του ιατρείου όπως συμφωνήθηκε. Η πληρωμή είναι δικό σας κλικ στη σελίδα του καταχωρητή· ο επεξεργαστής δεν πατά τίποτα εκεί. Μετά πατήστε «Έλεγχος».":
    "Open the page of the registrar you chose and buy the domain shown in the field, with the Doctor's or the office's details as agreed. The payment is your own click on the registrar's page; the editor presses nothing there. Then press “Review”.",
  "Ο τομέας υπάρχει": "The domain exists",
  // R/publish/workflow-domain-purchase-impl.ts
  "Τομέας: {domain}": "Domain: {domain}",
  "Θα ελεγχθεί στο δημόσιο DNS αν ο τομέας υπάρχει.": "The public DNS will be asked whether the domain exists.",
  "Δεν διαβάστηκε το DNS αυτή τη στιγμή. Δοκιμάστε ξανά σε λίγο.": "The DNS could not be read right now. Try again in a moment.",
  "Ο τομέας δεν φαίνεται ακόμη αγορασμένος. Ολοκληρώστε την αγορά στον καταχωρητή και δοκιμάστε ξανά σε λίγα λεπτά.":
    "The domain does not look bought yet. Finish the purchase at the registrar and try again in a few minutes.",
  "Ο τομέας {domain} υπάρχει.": "The domain {domain} exists.",
  "Ο τομέας {domain} υπάρχει· nameservers: {servers}": "The domain {domain} exists; nameservers: {servers}",
};
