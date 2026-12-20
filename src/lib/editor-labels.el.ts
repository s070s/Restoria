/**
 * Greek labels/descriptions for every `content.json` field an editor form
 * would render (plan 15 task 6 / SPEC.md §3.7.2) — a future CMS form must
 * never show an operator a raw `schema.ts` key like `brandLine` or
 * `priceLabel`. Keyed by the exact dotted leaf path
 * `scripts/lint-editor-labels.mjs` derives by walking `ContentSchema`'s own
 * JSON Schema — that script (and `npm run lint:editor-labels`) is the only
 * authoritative source of the path list; grep `schema.ts` by eye and you
 * will miss the union/record/array unwrapping rules it applies.
 *
 * A record-valued field (`theme.tokens`, `blocks`, …) is labeled once for its
 * declared value shape, not once per operator-authored key — the key itself
 * (a token name, a block id) is content, not a schema field. Two structurally identical fields that
 * happen to repeat under different parents (`pages.sections.*` and
 * `unassigned.*`, both `SectionEntry`; the five `practice.cv.*` groups, all
 * `CvEntry`) get their own entries because their *context* differs enough to
 * need different Greek phrasing (e.g. "unassigned" content is called out as
 * such so an operator doesn't mistake it for a live page).
 *
 * The one exception to "keyed by a schema leaf" is the `sections.<type>.<prop>`
 * group: those label a section's untyped `props` for the section editors,
 * belong to no schema leaf, and are not required by the lint. They are not
 * written in `SCHEMA_LABELS` below: `sectionPropLabels` is derived from the
 * field specs (`field-specs/`, plan 34 DESIGN §3.4) over the legacy per-type
 * map, and `editorLabels` flattens it into `sections.<type>.<path>` keys — one
 * source, so the two exports can never drift apart.
 *
 * Left in English by deliberate choice, noted per entry: brand/product names
 * (Google Maps, TikTok, …), technical ids with no Greek equivalent in
 * common use (slug, ΑΦΜ/ΔΟΥ/ΓΕΜΗ acronyms are Greek already and kept as-is),
 * and provider-specific integration fields (Brevo, Cal.com, Turnstile,
 * Cloudflare Analytics) that operators configure by copying a value from
 * that provider's own English-language dashboard.
 */

import { FIELD_SPECS, specLabelMap } from "./field-specs/index";
import { partFieldLabels } from "./field-specs/parts";

export interface EditorLabel {
  label: string;
  description: string;
}

/**
 * The labels of the animation setting's fields (RS-ANIM-02, `src/lib/animation/schema.ts`), one set for every place it
 * sits: a section, unplaced content and a component kind of the site. The key is the path under the setting; each Greek text
 * is written once here, and `animationLabels` puts it under the path of each owner.
 */
const ANIMATION_FIELD_LABELS: Record<string, EditorLabel> = {
  "enter.effect": {
    label: "Εφέ εμφάνισης",
    description: "Πώς εμφανίζεται: σταδιακά, με ολίσθηση, με μεγέθυνση και άλλα. Με την επιλογή «Κανένα» δεν έχει εφέ εμφάνισης.",
  },
  "enter.trigger": {
    label: "Πότε ξεκινά",
    description: "Όταν φορτώνει η σελίδα ή όταν ο επισκέπτης φτάνει στο σημείο κυλώντας.",
  },
  "enter.duration": {
    label: "Διάρκεια εμφάνισης",
    description: "Πόσο διαρκεί η εμφάνιση, σε χιλιοστά του δευτερολέπτου (100 έως 3000). Χωρίς τιμή, ακολουθεί το επίπεδο κίνησης του ιστότοπου.",
  },
  "enter.delay": {
    label: "Καθυστέρηση εμφάνισης",
    description: "Πόσο περιμένει πριν ξεκινήσει, σε χιλιοστά του δευτερολέπτου (0 έως 3000).",
  },
  "enter.easing.x1": {
    label: "Καμπύλη εμφάνισης: x1",
    description: "Η δική σας καμπύλη επιτάχυνσης της εμφάνισης: οριζόντια θέση του πρώτου σημείου ελέγχου (0 έως 1).",
  },
  "enter.easing.y1": {
    label: "Καμπύλη εμφάνισης: y1",
    description: "Η δική σας καμπύλη επιτάχυνσης της εμφάνισης: κατακόρυφη θέση του πρώτου σημείου ελέγχου (-1 έως 2).",
  },
  "enter.easing.x2": {
    label: "Καμπύλη εμφάνισης: x2",
    description: "Η δική σας καμπύλη επιτάχυνσης της εμφάνισης: οριζόντια θέση του δεύτερου σημείου ελέγχου (0 έως 1).",
  },
  "enter.easing.y2": {
    label: "Καμπύλη εμφάνισης: y2",
    description: "Η δική σας καμπύλη επιτάχυνσης της εμφάνισης: κατακόρυφη θέση του δεύτερου σημείου ελέγχου (-1 έως 2).",
  },
  "enter.distance": {
    label: "Απόσταση εμφάνισης",
    description: "Από πόσο μακριά ξεκινά η κίνηση, σε pixel (0 έως 200).",
  },
  "enter.intensity": {
    label: "Ένταση εμφάνισης",
    description: "Πόσο έντονο είναι το εφέ εμφάνισης, από 0 έως 100.",
  },
  "enter.direction": {
    label: "Κατεύθυνση εμφάνισης",
    description: "Προς ποια κατεύθυνση κινείται καθώς εμφανίζεται: για παράδειγμα «πάνω» σημαίνει ότι ανεβαίνει στη θέση του.",
  },
  "enter.fade": {
    label: "Με σταδιακή εμφάνιση",
    description: "Αν είναι κλειστό, κινείται χωρίς να ξεθωριάζει.",
  },
  "enter.replay": {
    label: "Επανάληψη εμφάνισης",
    description: "Μία φορά, κάθε φορά που ξαναφαίνεται, ή και αντίστροφα όταν φεύγει από την οθόνη.",
  },
  "enter.anchor": {
    label: "Γραμμή εκκίνησης",
    description: "Η γραμμή της οθόνης που πρέπει να περάσει για να ξεκινήσει: κάτω ή στη μέση.",
  },
  "enter.visible": {
    label: "Πόσο πρέπει να φαίνεται",
    description: "Το ποσοστό του που πρέπει να φανεί πριν ξεκινήσει, από 0 έως 100.",
  },
  "enter.items": {
    label: "Ένα-ένα",
    description: "Τα περιεχόμενα εμφανίζονται το ένα μετά το άλλο, αντί για όλα μαζί.",
  },
  "enter.stagger": {
    label: "Διάστημα ανάμεσά τους",
    description: "Πόσο περιμένει το καθένα μετά το προηγούμενο, σε χιλιοστά του δευτερολέπτου (0 έως 300).",
  },
  "hover.effect": {
    label: "Εφέ ποντικιού και πληκτρολογίου",
    description: "Πώς αντιδρά όταν περνά από πάνω το ποντίκι ή όταν το επιλέγει το πληκτρολόγιο. Με την επιλογή «Κανένα» δεν αντιδρά καθόλου.",
  },
  "hover.duration": {
    label: "Διάρκεια αντίδρασης",
    description: "Πόσο διαρκεί η αντίδραση, σε χιλιοστά του δευτερολέπτου (100 έως 1000). Χωρίς τιμή, ακολουθεί το επίπεδο κίνησης του ιστότοπου.",
  },
  "hover.easing.x1": {
    label: "Καμπύλη αντίδρασης: x1",
    description: "Η δική σας καμπύλη επιτάχυνσης της αντίδρασης: οριζόντια θέση του πρώτου σημείου ελέγχου (0 έως 1).",
  },
  "hover.easing.y1": {
    label: "Καμπύλη αντίδρασης: y1",
    description: "Η δική σας καμπύλη επιτάχυνσης της αντίδρασης: κατακόρυφη θέση του πρώτου σημείου ελέγχου (-1 έως 2).",
  },
  "hover.easing.x2": {
    label: "Καμπύλη αντίδρασης: x2",
    description: "Η δική σας καμπύλη επιτάχυνσης της αντίδρασης: οριζόντια θέση του δεύτερου σημείου ελέγχου (0 έως 1).",
  },
  "hover.easing.y2": {
    label: "Καμπύλη αντίδρασης: y2",
    description: "Η δική σας καμπύλη επιτάχυνσης της αντίδρασης: κατακόρυφη θέση του δεύτερου σημείου ελέγχου (-1 έως 2).",
  },
  "hover.distance": {
    label: "Απόσταση ανύψωσης",
    description: "Πόσο ανασηκώνεται, σε pixel (0 έως 40). Το στοιχείο πρέπει να μένει κάτω από το ποντίκι.",
  },
  "hover.intensity": {
    label: "Ένταση αντίδρασης",
    description: "Πόσο έντονη είναι η αντίδραση, από 0 έως 100.",
  },
  "hover.direction": {
    label: "Κατεύθυνση αντίδρασης",
    description: "Προς ποια κατεύθυνση ανασηκώνεται: πάνω, κάτω, αριστερά ή δεξιά.",
  },
  "hover.variant": {
    label: "Παραλλαγή αντίδρασης",
    description: "Μια παραλλαγή του ίδιου εφέ, για παράδειγμα από ποια πλευρά γεμίζει το χρώμα. Χωρίς τιμή, το εφέ είναι στην απλή του μορφή.",
  },
  "hover.tone": {
    label: "Χρώμα αντίδρασης",
    description: "Ένα από τα χρώματα του ιστότοπου: έμφαση, κύριο ή χρώμα κειμένου. Ποτέ ελεύθερο χρώμα.",
  },
  "hover.target": {
    label: "Τι κινείται στην αντίδραση",
    description: "Το ίδιο το στοιχείο, το εικονίδιο ή η εικόνα μέσα του.",
  },
  "hover.shadow": {
    label: "Σκιά αντίδρασης",
    description: "Αν θα εμφανίζεται σκιά κάτω από το στοιχείο καθώς αντιδρά.",
  },
  "play.effect": {
    label: "Εφέ προσοχής",
    description: "Μια σύντομη κίνηση που τραβά το βλέμμα: παλμός, κούνημα, αναπήδηση και άλλα. Με την επιλογή «Κανένα» δεν παίζει.",
  },
  "play.trigger": {
    label: "Πότε παίζει",
    description: "Όταν φορτώνει η σελίδα, όταν ο επισκέπτης φτάνει κυλώντας, όταν περνά το ποντίκι ή όταν πατά.",
  },
  "play.duration": {
    label: "Διάρκεια κίνησης",
    description: "Πόσο διαρκεί κάθε κύκλος, σε χιλιοστά του δευτερολέπτου (300 έως 3000). Χωρίς τιμή, κρατά τη φυσική διάρκεια του εφέ.",
  },
  "play.delay": {
    label: "Καθυστέρηση κίνησης",
    description: "Πόσο περιμένει πριν παίξει, σε χιλιοστά του δευτερολέπτου (0 έως 3000).",
  },
  "play.easing.x1": {
    label: "Καμπύλη κίνησης: x1",
    description: "Η δική σας καμπύλη επιτάχυνσης της κίνησης: οριζόντια θέση του πρώτου σημείου ελέγχου (0 έως 1).",
  },
  "play.easing.y1": {
    label: "Καμπύλη κίνησης: y1",
    description: "Η δική σας καμπύλη επιτάχυνσης της κίνησης: κατακόρυφη θέση του πρώτου σημείου ελέγχου (-1 έως 2).",
  },
  "play.easing.x2": {
    label: "Καμπύλη κίνησης: x2",
    description: "Η δική σας καμπύλη επιτάχυνσης της κίνησης: οριζόντια θέση του δεύτερου σημείου ελέγχου (0 έως 1).",
  },
  "play.easing.y2": {
    label: "Καμπύλη κίνησης: y2",
    description: "Η δική σας καμπύλη επιτάχυνσης της κίνησης: κατακόρυφη θέση του δεύτερου σημείου ελέγχου (-1 έως 2).",
  },
  "play.intensity": {
    label: "Ένταση κίνησης",
    description: "Πόσο έντονη είναι η κίνηση, από 0 έως 100.",
  },
  "play.direction": {
    label: "Κατεύθυνση κίνησης",
    description: "Πάνω ή κάτω, για τα εφέ που κινούνται κατακόρυφα.",
  },
  "play.variant": {
    label: "Παραλλαγή κίνησης",
    description: "Μια παραλλαγή του ίδιου εφέ. Χωρίς τιμή, το εφέ είναι στην απλή του μορφή.",
  },
  "play.repeat": {
    label: "Επαναλήψεις",
    description: "Πόσες φορές παίζει (1 έως 10). Το «Συνεχώς» επιτρέπεται μόνο όταν η κίνηση ξεκινά με το ποντίκι. Ό,τι ξεκινά μόνο του σταματά μέσα σε 5 δευτερόλεπτα.",
  },
  "play.target": {
    label: "Τι κινείται στην κίνηση",
    description: "Το ίδιο το στοιχείο, το εικονίδιο ή η εικόνα μέσα του.",
  },
  "follow.effect": {
    label: "Εφέ με την κύλιση",
    description: "Κίνηση που ακολουθεί την κύλιση της σελίδας: ξεθώριασμα ή παράλλαξη. Δουλεύει μόνο σε προγράμματα περιήγησης που το υποστηρίζουν.",
  },
  "follow.intensity": {
    label: "Ένταση με την κύλιση",
    description: "Πόσο έντονο είναι το εφέ με την κύλιση, από 0 έως 100.",
  },
  "follow.direction": {
    label: "Κατεύθυνση με την κύλιση",
    description: "Πάνω ή κάτω, για την παράλλαξη.",
  },
  "reducedMotion": {
    label: "Όταν ζητείται λιγότερη κίνηση",
    description: "Τι βλέπει ένας επισκέπτης που έχει ζητήσει λιγότερη κίνηση από τη συσκευή του: καμία κίνηση ή μόνο σταδιακή εμφάνιση.",
  },
};

/** `ANIMATION_FIELD_LABELS` under `prefix`, for the groups named (`enter`, `hover`, `play`, `follow`, `reducedMotion`). */
function animationLabels(prefix: string, groups: readonly string[]): Record<string, EditorLabel> {
  const labels: Record<string, EditorLabel> = {};
  for (const [suffix, label] of Object.entries(ANIMATION_FIELD_LABELS)) {
    if (groups.some((group) => suffix === group || suffix.startsWith(`${group}.`))) labels[`${prefix}.${suffix}`] = label;
  }
  return labels;
}

const SCHEMA_LABELS: Record<string, EditorLabel> = {
  // --- announcement ---------------------------------------------------
  "announcement.enabled": {
    label: "Να εμφανίζεται",
    description: "Η μπάρα με το μήνυμα φαίνεται στην κορυφή κάθε σελίδας, μέσα στις ημερομηνίες που ορίσετε.",
  },
  "announcement.link": {
    label: "Σύνδεσμος",
    description: "Διαλέξτε μια σελίδα του ιστότοπου ή «Εξωτερικός σύνδεσμος» και γράψτε τη διεύθυνση. Προαιρετικό: με «— καμία —» η μπάρα δεν έχει σύνδεσμο.",
  },
  "announcement.message.el": {
    label: "Μήνυμα",
    description: "Το κείμενο της μπάρας.",
  },
  "announcement.message.en": {
    label: "Μήνυμα",
    description: "Το κείμενο της μπάρας στα αγγλικά. Αν μείνει κενό, οι αγγλικές σελίδες δείχνουν το ελληνικό.",
  },
  "announcement.showFrom": {
    label: "Εμφάνιση από",
    description: "Η ημέρα που η μπάρα αρχίζει να φαίνεται. Αν μείνει κενή, φαίνεται αμέσως.",
  },
  "announcement.showUntil": {
    label: "Εμφάνιση έως",
    description: "Μετά από αυτή την ημέρα η μπάρα κρύβεται μόνη της.",
  },
  "announcement.tone": {
    label: "Είδος",
    description:
      "Πληροφορία: η μπάρα έχει τα χρώματα του ιστότοπου. Προειδοποίηση: η μπάρα γίνεται πορτοκαλί, για κάτι που ο επισκέπτης πρέπει να προσέξει, π.χ. αλλαγή ωραρίου.",
  },

  // --- blocks (shared, reusable sections) ------------------------------
  "blocks.hidden": {
    label: "Κρυφή κοινή ενότητα",
    description:
      "Αν είναι ενεργό, η κοινή ενότητα δεν φαίνεται μέσα σε σελίδα· ανοίγει μόνο ως μικρό παράθυρο πάνω από τη σελίδα, από ένα κουμπί ή σύνδεσμο που τη δείχνει.",
  },
  "blocks.props": {
    label: "Ρυθμίσεις κοινής ενότητας",
    description: "Το περιεχόμενο/οι ρυθμίσεις αυτής της κοινής ενότητας — διαφέρουν ανάλογα με τον τύπο.",
  },
  "blocks.type": {
    label: "Τύπος κοινής ενότητας",
    description: "Ο τύπος ενότητας που αντιπροσωπεύει αυτή την κοινή ενότητα (π.χ. κεφαλίδα, κάλεσμα υποσέλιδου).",
  },

  // --- blog -------------------------------------------------------------
  "blog.categories": {
    label: "Κατηγορίες ιστολογίου",
    description: "Η λίστα των διαθέσιμων κατηγοριών ανάρτησης.",
  },
  "blog.enabled": {
    label: "Ενεργό ιστολόγιο",
    description: "Αν είναι ενεργό, ο ιστότοπος διαθέτει σελίδα ιστολογίου.",
  },

  // --- contact ------------------------------------------------------------
  "contact.address.areaEn": {
    label: "Περιοχή (Αγγλικά)",
    description: "Η αγγλική γραφή της περιοχής, για τις αγγλικές σελίδες.",
  },
  "contact.address.cityEn": {
    label: "Πόλη (Αγγλικά)",
    description: "Η αγγλική γραφή της πόλης, για τις αγγλικές σελίδες.",
  },
  "contact.address.streetEn": {
    label: "Οδός (Αγγλικά)",
    description: "Η αγγλική γραφή της οδού και του αριθμού, για τις αγγλικές σελίδες.",
  },
  "contact.address.area": {
    label: "Περιοχή",
    description: "Η συνοικία/περιοχή της διεύθυνσης. Στο EN η αγγλική γραφή της (π.χ. Neos Kosmos)· αν μείνει κενό, οι αγγλικές σελίδες δείχνουν την ελληνική.",
  },
  "contact.address.city": {
    label: "Πόλη",
    description: "Η πόλη της διεύθυνσης. Στο EN η αγγλική γραφή της (π.χ. Athens)· αν μείνει κενό, οι αγγλικές σελίδες δείχνουν την ελληνική.",
  },
  "contact.address.full": {
    label: "Πλήρης διεύθυνση",
    description: "Η διεύθυνση ολόκληρη, για τον χάρτη και τις οδηγίες. Αν μείνει κενή, φτιάχνεται από τα μέρη της διεύθυνσης. Οι αγγλικές σελίδες τη φτιάχνουν από τα αγγλικά μέρη, όταν υπάρχουν.",
  },
  "contact.address.region": {
    label: "Περιφέρεια",
    description: "Η περιφέρεια της διεύθυνσης (π.χ. Αττική), μόνο για τα δεδομένα που διαβάζουν οι μηχανές αναζήτησης· δεν φαίνεται στη σελίδα. Αν μείνει κενή, δεν δηλώνεται.",
  },
  "contact.address.street": {
    label: "Οδός, αριθμός",
    description: "Το όνομα της οδού και ο αριθμός. Στο EN η αγγλική γραφή (π.χ. 100 Syngrou Avenue)· αν μείνει κενό, οι αγγλικές σελίδες δείχνουν την ελληνική.",
  },
  "contact.address.zip": {
    label: "Ταχυδρομικός κώδικας",
    description: "Π.χ. 11745.",
  },
  "contact.closures.from": {
    label: "Πρώτη μέρα",
    description: "Η πρώτη μέρα που το ιατρείο είναι κλειστό.",
  },
  "contact.closures.label.el": {
    label: "Αιτία",
    description: "Προαιρετικά, π.χ. διακοπές. Φαίνεται δίπλα στην ημερομηνία στη σελίδα.",
  },
  "contact.closures.label.en": {
    label: "Αιτία",
    description: "Η αιτία στα αγγλικά.",
  },
  "contact.closures.to": {
    label: "Τελευταία μέρα",
    description: "Η τελευταία μέρα που το ιατρείο είναι κλειστό. Την επόμενη μέρα ισχύει πάλι το ωράριο.",
  },
  "contact.coords": {
    label: "Σημείο στον χάρτη",
    description:
      "Οι συντεταγμένες του ιατρείου, όπως τις δίνουν οι Χάρτες Google με δεξί κλικ πάνω στο σημείο (π.χ. 37.97598, 23.73464). Κενό: ο χάρτης δείχνει τη διεύθυνση.",
  },
  "contact.coords.lat": {
    label: "Γεωγραφικό πλάτος",
    description: "Συντεταγμένη για την τοποθέτηση στον χάρτη.",
  },
  "contact.coords.lng": {
    label: "Γεωγραφικό μήκος",
    description: "Συντεταγμένη για την τοποθέτηση στον χάρτη.",
  },
  "contact.email": {
    label: "Email επικοινωνίας",
    description: "Η διεύθυνση στην οποία σας γράφουν οι επισκέπτες.",
  },
  "contact.hours.day": {
    label: "Ημέρα",
    description: "Η ημέρα της εβδομάδας στην οποία αναφέρεται αυτό το ωράριο.",
  },
  "contact.hours.open": {
    label: "Ανοιχτά",
    description: "Αν είστε ανοιχτά αυτή την ημέρα.",
  },
  "contact.hours.ranges.close": {
    label: "Ώρα κλεισίματος",
    description: "Η ώρα που κλείνετε σε αυτό το διάστημα, π.χ. 14:00.",
  },
  "contact.hours.ranges.open": {
    label: "Ώρα ανοίγματος",
    description: "Η ώρα που ανοίγετε σε αυτό το διάστημα, π.χ. 09:00.",
  },
  "contact.hours.times": {
    label: "Παλιό ωράριο",
    description: "Παλιά μορφή ωραρίου ως ελεύθερο κείμενο — προτιμήστε τα ξεχωριστά εύρη ώρας ανοίγματος/κλεισίματος.",
  },
  "contact.mobile": {
    label: "Κινητό τηλέφωνο",
    description:
      "Ο αριθμός για τα κουμπιά WhatsApp και Viber· δεν φαίνεται ως κείμενο. Γράψτε τον ως 69XXXXXXXX ή +30 69X XXX XXXX (αριθμός εξωτερικού: + και ο κωδικός χώρας). Αν μείνει κενό, τα κουμπιά δεν εμφανίζονται.",
  },
  "contact.mobileApps.viber": {
    label: "Κουμπί Viber",
    description: "Δείχνει κουμπί για συνομιλία στο Viber. Απενεργοποιήστε το αν ο αριθμός δεν έχει Viber.",
  },
  "contact.mobileApps.whatsapp": {
    label: "Κουμπί WhatsApp",
    description: "Δείχνει κουμπί για συνομιλία στο WhatsApp. Απενεργοποιήστε το αν ο αριθμός δεν έχει WhatsApp.",
  },
  "contact.phone": {
    label: "Τηλέφωνο",
    description: "Ο αριθμός που βλέπουν και καλούν οι επισκέπτες.",
  },
  "contact.socials.facebook": {
    label: "Σύνδεσμος Facebook",
    description: "Ο σύνδεσμος προς τη σελίδα Facebook.",
  },
  "contact.socials.instagram": {
    label: "Σύνδεσμος Instagram",
    description: "Ο σύνδεσμος προς το προφίλ Instagram.",
  },
  "contact.socials.linkedin": {
    label: "Σύνδεσμος LinkedIn",
    description: "Ο σύνδεσμος προς το προφίλ LinkedIn.",
  },
  "contact.socials.pinterest": {
    label: "Σύνδεσμος Pinterest",
    description: "Ο σύνδεσμος προς το προφίλ Pinterest.",
  },
  "contact.socials.threads": {
    label: "Σύνδεσμος Threads",
    description: "Ο σύνδεσμος προς το προφίλ Threads.",
  },
  "contact.socials.tiktok": {
    label: "Σύνδεσμος TikTok",
    description: "Ο σύνδεσμος προς το προφίλ TikTok.",
  },
  "contact.socials.x": {
    label: "Σύνδεσμος X",
    description: "Ο σύνδεσμος προς το προφίλ X (Twitter).",
  },
  "contact.socials.youtube": {
    label: "Σύνδεσμος YouTube",
    description: "Ο σύνδεσμος προς το κανάλι YouTube.",
  },

  // --- elements (the 9 composable per-element building blocks, plan 15
  // task 12 / SPEC.md §3.4.2-3). `FreeformElement`/`ElementLayout` are not
  // wired into `ContentSchema`'s own parse tree yet (see schema.ts's own
  // docblock), so `npm run lint:editor-labels` does not require these two
  // paths — they're kept here anyway so the admin's position/modal editor
  // can consult them via the same `fieldMeta()` convention every other
  // field uses, rather than a bare string literal. The old `elements.animations.*`
  // entries are gone: an element's motion is the animation panel's (RS-ANIM-05). ---
  "elements.layout.x": {
    label: "Στήλη (x)",
    description: "Θέση εκκίνησης του στοιχείου στο πλέγμα 12 στηλών: από 0 (αριστερά) έως 11.",
  },
  "elements.layout.y": {
    label: "Σειρά (y)",
    description: "Θέση εκκίνησης του στοιχείου στις σειρές του πλέγματος: από 0 (πάνω) έως 23.",
  },
  "elements.layout.w": {
    label: "Πλάτος (στήλες)",
    description: "Πόσες στήλες του πλέγματος καταλαμβάνει το στοιχείο: από 1 έως 12. Δεν περνά τη δεξιά άκρη του πλέγματος.",
  },
  "elements.layout.h": {
    label: "Ύψος (σειρές)",
    description: "Πόσες σειρές του πλέγματος καταλαμβάνει το στοιχείο: από 1 έως 24.",
  },
  "elements.layout.order": {
    label: "Σειρά εμφάνισης",
    description: "Η σειρά του στοιχείου σε αυτό το μέγεθος οθόνης, από -99 έως 99 (μικρότερος = νωρίτερα). Αλλάζει μόνο ό,τι βλέπει ο επισκέπτης, όχι τη σειρά που διαβάζουν οι αναγνώστες οθόνης.",
  },
  "elements.layout.hidden": {
    label: "Κρυφό",
    description: "Το στοιχείο μένει στη σελίδα αλλά δεν φαίνεται σε αυτό το μέγεθος οθόνης.",
  },
  "elements.props.href": {
    label: "Διεύθυνση",
    description: "Η διεύθυνση που ανοίγει: ξεκινά με https://, mailto: ή tel:, ή είναι μια σελίδα του ιστότοπου (π.χ. /contact, χωρίς /el ή /en — η γλώσσα μπαίνει μόνη της). Με οτιδήποτε άλλο το κουμπί/σύνδεσμος δεν εμφανίζεται.",
  },
  "elements.props.target": {
    label: "Προορισμός",
    description: "Πού οδηγεί το κουμπί/σύνδεσμος όταν δεν ανοίγει αναδυόμενο παράθυρο: μια σελίδα του ιστότοπου, στη γλώσσα του επισκέπτη, ή «Εξωτερικός σύνδεσμος» για μια διεύθυνση που γράφετε.",
  },
  "elements.props.text": {
    label: "Κείμενο",
    description: "Το κείμενο της παραγράφου, στα ελληνικά (ΕΛ) και στα αγγλικά (EN). Χωρίς αγγλικό κείμενο η αγγλική σελίδα δείχνει το ελληνικό.",
  },
  "elements.props.label": {
    label: "Κείμενο κουμπιού",
    description: "Τι γράφει το κουμπί ή ο σύνδεσμος, στα ελληνικά (ΕΛ) και στα αγγλικά (EN). Χωρίς αγγλικό κείμενο η αγγλική σελίδα δείχνει το ελληνικό.",
  },
  "elements.props.src": {
    label: "Εικόνα",
    description: "Διαλέξτε την από τα «Πολυμέσα».",
  },
  "elements.props.alt": {
    label: "Περιγραφή εικόνας",
    description: "Μία σύντομη πρόταση που λέει τι δείχνει η εικόνα, για όσους δεν τη βλέπουν, στα ελληνικά (ΕΛ) και στα αγγλικά (EN). Δεν εμφανίζεται στη σελίδα· τη διαβάζουν οι αναγνώστες οθόνης.",
  },
  "elements.props.images": {
    label: "Εικόνες",
    description: "Οι εικόνες της συλλογής, με τη σειρά που εμφανίζονται. Με το «Πολλές εικόνες…» διαλέγετε πολλές μαζί από τα «Πολυμέσα».",
  },
  "elements.props.images.src": {
    label: "Εικόνα",
    description: "Το αρχείο της εικόνας. Διαλέξτε την με το «Επιλογή φωτογραφίας…». Μια γραμμή χωρίς εικόνα δεν εμφανίζεται.",
  },
  "elements.props.images.alt": {
    label: "Περιγραφή εικόνας",
    description: "Μία σύντομη πρόταση που λέει τι δείχνει η εικόνα, για όσους δεν τη βλέπουν, π.χ. «Ο χώρος αναμονής». Δεν εμφανίζεται στη σελίδα· τη διαβάζουν οι αναγνώστες οθόνης.",
  },
  "elements.props.url": {
    label: "Διεύθυνση βίντεο",
    description: "Σύνδεσμος ενσωμάτωσης YouTube ή Vimeo (https://…), ή διαδρομή αρχείου βίντεο μέσα στα «Πολυμέσα». Διευθύνσεις άλλων ιστότοπων δεν εμφανίζονται.",
  },
  "elements.props.embedUrl": {
    label: "Σύνδεσμος χάρτη",
    description:
      "Επικολλήστε εδώ τον σύνδεσμο από Google Maps: Κοινοποίηση → Ενσωμάτωση χάρτη. Δεκτές είναι μόνο διευθύνσεις ενσωμάτωσης του Google Maps (https://)· με οποιαδήποτε άλλη δεν εμφανίζεται χάρτης.",
  },
  "elements.props.height": {
    label: "Ύψος (px)",
    description: "Ύψος του κενού διαστήματος σε pixel.",
  },
  "elements.modalBlockId": {
    label: "Αναδυόμενο παράθυρο",
    description:
      "Μόνο για κουμπιά/συνδέσμους: ποια κρυφή κοινή ενότητα ανοίγει σαν μικρό παράθυρο πάνω από τη σελίδα όταν πατηθεί, αντί για τον «Προορισμό». Κλείνει με το «×», με το Esc ή με ένα κλικ έξω από αυτό.",
  },

  // --- forms (forms builder, plan 23) -------------------------------------
  "forms.fields.id": {
    label: "Αναγνωριστικό πεδίου",
    description: "Φτιάχνεται μόνο του από την ετικέτα. Δεν το βλέπει ο επισκέπτης· αλλάξτε το μόνο αν χρειάζεται, και να μην ταυτίζεται με άλλο πεδίο.",
  },
  "forms.fields.label.el": {
    label: "Ετικέτα",
    description: "Ό,τι διαβάζει ο επισκέπτης πάνω από το πεδίο, π.χ. «Τηλέφωνο».",
  },
  "forms.fields.label.en": {
    label: "Ετικέτα",
    description: "Η ετικέτα στα αγγλικά.",
  },
  "forms.fields.options.id": {
    label: "Αναγνωριστικό επιλογής",
    description: "Φτιάχνεται μόνο του από το κείμενο της επιλογής. Δεν το βλέπει ο επισκέπτης· αλλάξτε το μόνο αν χρειάζεται.",
  },
  "forms.fields.options.label.el": {
    label: "Κείμενο επιλογής",
    description: "Ό,τι διαβάζει ο επισκέπτης στη λίστα επιλογών.",
  },
  "forms.fields.options.label.en": {
    label: "Κείμενο επιλογής",
    description: "Το κείμενο της επιλογής στα αγγλικά.",
  },
  "forms.fields.hint.el": {
    label: "Βοήθεια κάτω από την ετικέτα",
    description: "Μια σύντομη οδηγία που φαίνεται πάντα κάτω από την ετικέτα και τη διαβάζουν οι αναγνώστες οθόνης. Δεν σβήνει όταν ο επισκέπτης γράφει.",
  },
  "forms.fields.hint.en": {
    label: "Βοήθεια κάτω από την ετικέτα",
    description: "Η οδηγία στα αγγλικά.",
  },
  "forms.fields.placeholder.el": {
    label: "Ενδεικτικό κείμενο",
    description: "Ένα αχνό παράδειγμα μέσα στο άδειο πεδίο· σβήνει μόλις ο επισκέπτης γράψει.",
  },
  "forms.fields.placeholder.en": {
    label: "Ενδεικτικό κείμενο",
    description: "Το ενδεικτικό κείμενο στα αγγλικά.",
  },
  "forms.fields.required": {
    label: "Υποχρεωτικό",
    description: "Η φόρμα δεν στέλνεται αν ο επισκέπτης αφήσει αυτό το πεδίο κενό.",
  },
  "forms.fields.type": {
    label: "Είδος πεδίου",
    description: "Το είδος του πεδίου (κείμενο, email, τηλέφωνο, αναπτυσσόμενη λίστα κ.λπ.).",
  },
  "forms.id": {
    label: "Αναγνωριστικό φόρμας",
    description: "Φτιάχνεται μόνο του από το όνομα. Χρησιμοποιείται στη διεύθυνση υποβολής· αλλάξτε το μόνο αν χρειάζεται.",
  },
  "forms.name.el": {
    label: "Όνομα",
    description: "Για να ξεχωρίζετε τη φόρμα στον επεξεργαστή· ο επισκέπτης δεν το βλέπει.",
  },
  "forms.name.en": {
    label: "Όνομα",
    description: "Το όνομα της φόρμας στα αγγλικά.",
  },
  "forms.submitLabel.el": {
    label: "Κουμπί αποστολής",
    description: "Τι γράφει το κουμπί, π.χ. «Αποστολή».",
  },
  "forms.submitLabel.en": {
    label: "Κουμπί αποστολής",
    description: "Το κείμενο του κουμπιού στα αγγλικά.",
  },
  "forms.successMessage.el": {
    label: "Μήνυμα επιτυχίας",
    description: "Ό,τι βλέπει ο επισκέπτης μόλις σταλεί η φόρμα.",
  },
  "forms.successMessage.en": {
    label: "Μήνυμα επιτυχίας",
    description: "Το μήνυμα επιτυχίας στα αγγλικά.",
  },

  // --- identity -------------------------------------------------------------
  "identity.brandLine.el": {
    label: "Σλόγκαν",
    description: "Σύντομη φράση κάτω από το όνομα, π.χ. στην αρχική σελίδα. Στους νέους ιστότοπους έρχεται από την ειδικότητα και αλλάζει χωριστά.",
  },
  "identity.brandLine.en": {
    label: "Σλόγκαν",
    description: "Το σλόγκαν στα αγγλικά.",
  },
  "identity.domain": {
    label: "Τομέας",
    description: "Η διεύθυνση του ιστότοπου στο διαδίκτυο. Συνήθως δεν χρειάζεται να την αλλάξετε.",
  },
  "identity.englishEnabled": {
    label: "Αγγλική έκδοση",
    description:
      "Ο ιστότοπος υπάρχει και στα αγγλικά, με επιλογή γλώσσας στο μενού. Κλειστό: μόνο ελληνικά, χωρίς αγγλικές σελίδες και χωρίς επιλογή γλώσσας.",
  },
  "identity.icons.appleIcon": {
    label: "Εικονίδιο iPhone",
    description:
      "Εικόνα PNG για συσκευές Apple: εμφανίζεται όταν ο ιστότοπος προστεθεί στην αρχική οθόνη ενός iPhone ή iPad.",
  },
  "identity.icons.favicon": {
    label: "Εικονίδιο καρτέλας (.ico)",
    description: "Το κλασικό μικρό εικονίδιο (αρχείο .ico) της καρτέλας του προγράμματος περιήγησης και των σελιδοδεικτών.",
  },
  "identity.icons.icon": {
    label: "Εικονίδιο ιστότοπου",
    description: "Το κύριο εικονίδιο της καρτέλας του προγράμματος περιήγησης, ως αρχείο SVG ή PNG. Αν δεν οριστούν εικονίδια, χρησιμοποιείται το προεπιλεγμένο του προτύπου.",
  },
  "identity.legal.doy": {
    label: "ΔΟΥ",
    description: "Η αρμόδια δημόσια οικονομική υπηρεσία.",
  },
  "identity.legal.gemi": {
    label: "Αριθμός ΓΕΜΗ",
    description: "Ο αριθμός καταχώρισης στο Γενικό Εμπορικό Μητρώο: συνήθως 12 ψηφία. Αν δεν ταιριάζει, εμφανίζεται προειδοποίηση, αλλά η αποθήκευση γίνεται κανονικά.",
  },
  "identity.legal.legalName.el": {
    label: "Επωνυμία",
    description: "Η επίσημη επωνυμία του ιατρείου, όπως αναγράφεται στα παραστατικά.",
  },
  "identity.legal.legalName.en": {
    label: "Επωνυμία",
    description: "Η επίσημη επωνυμία στα αγγλικά, όταν υπάρχει.",
  },
  "identity.legal.registeredAddress": {
    label: "Έδρα",
    description: "Η επίσημη καταχωρημένη διεύθυνση του ιατρείου, στη γραμμή νομικών στοιχείων του υποσέλιδου. Κενή: δεν εμφανίζεται.",
  },
  "identity.legal.vatNumber": {
    label: "ΑΦΜ",
    description: "Ο αριθμός φορολογικού μητρώου: 9 ψηφία. Αν δεν ταιριάζει, εμφανίζεται προειδοποίηση, αλλά η αποθήκευση γίνεται κανονικά.",
  },
  "identity.logo": {
    label: "Λογότυπο",
    description: "Το λογότυπο του ιατρείου.",
  },
  "identity.name.el": {
    label: "Όνομα ιατρείου",
    description: "Το όνομα όπως εμφανίζεται σε όλο τον ιστότοπο. Αν μείνει κενό, είναι το «Όνομα ιατρού».",
  },
  "identity.name.en": {
    label: "Όνομα ιατρείου",
    description: "Το όνομα στα αγγλικά.",
  },
  "identity.noindex": {
    label: "Εκτός μηχανών αναζήτησης",
    description:
      "Αν είναι ενεργό, ζητά από τις μηχανές αναζήτησης (Google κ.ά.) να μην ευρετηριάσουν τον ιστότοπο — χρήσιμο μόνο για δοκιμαστικές εκδόσεις.",
  },
  "identity.robotsExtra": {
    label: "Κανόνες robots.txt",
    description:
      "Προχωρημένη ρύθμιση — πρόσθετες γραμμές για μηχανές αναζήτησης, πέρα από τους βασικούς κανόνες του ιστότοπου.",
  },
  "identity.seoSiteName.el": {
    label: "Όνομα στις κοινοποιήσεις",
    description: "Το πλήρες όνομα που φαίνεται στο Google και όταν μοιράζονται οι σελίδες σας, όταν θέλετε να διαφέρει από το «Όνομα ιατρείου». Στους νέους ιστότοπους μένει κενό και ακολουθεί το «Όνομα ιατρού» και την «Ειδικότητα».",
  },
  "identity.seoSiteName.en": {
    label: "Όνομα στις κοινοποιήσεις",
    description: "Το εναλλακτικό όνομα στα αγγλικά.",
  },
  "identity.wordmark.el": {
    label: "Σύντομο όνομα",
    description: "Σύντομη μορφή του ονόματος για το μενού και το υποσέλιδο, όταν διαφέρει από το πλήρες.",
  },
  "identity.wordmark.en": {
    label: "Σύντομο όνομα",
    description: "Το σύντομο όνομα στα αγγλικά.",
  },

  // --- integrations (plan 18/23/25) -----------------------------------------
  "integrations.analytics.beaconToken": {
    label: "Cloudflare Analytics",
    description:
      "Ο κωδικός (beacon token) του Cloudflare Analytics. Τεχνικό πεδίο — παρέχεται κατά την ενεργοποίηση της υπηρεσίας στατιστικών επισκεψιμότητας.",
  },
  "integrations.analytics.enabled": {
    label: "Στατιστικά",
    description: "Αν καταγράφονται στατιστικά επισκεψιμότητας για τον ιστότοπο.",
  },
  "integrations.brevo.doiTemplateId": {
    label: "Πρότυπο email",
    description:
      "Ο αριθμός του email επιβεβαίωσης που στέλνει το Brevo σε κάθε νέο συνδρομητή. Στο Brevo: Campaigns → Templates, ο αριθμός με το # δίπλα στο όνομα του προτύπου (γράψτε μόνο τα ψηφία).",
  },
  "integrations.brevo.listId": {
    label: "Λίστα παραληπτών ενημερωτικού",
    description: "Ο αριθμός της λίστας όπου μπαίνουν οι νέοι συνδρομητές. Στο Brevo, την υπηρεσία του ενημερωτικού: Contacts → Lists, η στήλη ID.",
  },
  "integrations.brevo.returnPage": {
    label: "Σελίδα επιστροφής",
    description:
      "Η σελίδα του ιστότοπου που ανοίγει όταν ο επισκέπτης πατήσει τον σύνδεσμο επιβεβαίωσης στο email του. Αν δεν διαλέξετε, ανοίγει η αρχική σελίδα.",
  },
  "integrations.calcom.eventType": {
    label: "Ραντεβού Cal.com",
    description: "Τεχνικό πεδίο — ποιο είδος ραντεβού στο Cal.com χρησιμοποιείται.",
  },
  "integrations.calcom.username": {
    label: "Λογαριασμός Cal.com",
    description: "Το όνομα χρήστη στο Cal.com.",
  },
  "integrations.formDelivery.enabled": {
    label: "Αποστολή φορμών",
    description:
      "Αν είναι ενεργό, οι φόρμες του ιστότοπου στέλνουν τα μηνύματα στο email σας. Ενεργοποιήστε το μόνο αφού έχει ρυθμιστεί η αποστολή email του τομέα. Όσο είναι ανενεργό, στη θέση της φόρμας εμφανίζεται ένα μήνυμα με το τηλέφωνο και το email.",
  },
  "integrations.formDelivery.recipient": {
    label: "Παραλήπτης φόρμας",
    description:
      "Τα μηνύματα από τη φόρμα επικοινωνίας του ιστότοπου πηγαίνουν σε αυτή τη διεύθυνση. Αν μείνει κενό, χρησιμοποιείται το «Email επικοινωνίας» (ή, αν έχει ήδη οριστεί διεύθυνση για τη φόρμα, εκείνη). Η διεύθυνση πρέπει πρώτα να επιβεβαιωθεί στην προώθηση email του τομέα, αλλιώς η φόρμα δεν μπορεί να στείλει.",
  },
  "integrations.turnstile.siteKey": {
    label: "Έλεγχος κατά των spam",
    description:
      "Το κλειδί του ελέγχου κατά των spam. Τεχνικό πεδίο — προστατεύει τις φόρμες από αυτοματοποιημένη κατάχρηση.",
  },

  // --- pages / sections --------------------------------------------------
  "pages.enabled": {
    label: "Ενεργή σελίδα",
    description: "Αν είναι ανενεργή, η σελίδα δεν δημοσιεύεται.",
  },
  "pages.nav.area": {
    label: "Θέση μενού",
    description:
      "Πού εμφανίζεται ο σύνδεσμος της σελίδας στην πλοήγηση: στο μενού της κεφαλίδας ή στη γραμμή νομικών συνδέσμων του υποσέλιδου.",
  },
  "pages.nav.group": {
    label: "Ομάδα μενού",
    description: "Το αναπτυσσόμενο μενού της κεφαλίδας στο οποίο ανήκει η σελίδα. Οι ομάδες μενού ορίζονται από «Ρυθμίσεις ιστότοπου → Κεφαλίδα & υποσέλιδο». Χωρίς ομάδα, η σελίδα είναι κύριο στοιχείο του μενού.",
  },
  "pages.nav.inFooter": {
    label: "Και στο υποσέλιδο",
    description: "Εμφανίζει τον σύνδεσμο και σε μια μικρή γραμμή στο κάτω μέρος κάθε σελίδας, πάνω από τους νομικούς συνδέσμους.",
  },
  "pages.nav.label.el": {
    label: "Τίτλος σελίδας",
    description:
      "Ο τίτλος της σελίδας: το κείμενο του συνδέσμου προς αυτήν, στο μενού ή στο υποσέλιδο. Με αυτόν την αναφέρει και η λίστα σελίδων του επεξεργαστή· αλλάζει και με το «Μετονομασία…».",
  },
  "pages.nav.label.en": {
    label: "Τίτλος σελίδας",
    description: "Ο τίτλος της σελίδας στα αγγλικά.",
  },
  "pages.nav.order": {
    label: "Σειρά μενού",
    description: "Η σειρά εμφάνισης του συνδέσμου — ο μικρότερος αριθμός εμφανίζεται πρώτος.",
  },
  "pages.navLeft.area": {
    label: "Θέση μενού (πριν την απόκρυψη)",
    description: "Πού ήταν ο σύνδεσμος της σελίδας πριν κλείσει το «Εμφάνιση στο μενού»· εκεί επιστρέφει όταν ανοίξει ξανά.",
  },
  "pages.navLeft.group": {
    label: "Ομάδα μενού (πριν την απόκρυψη)",
    description: "Η ομάδα μενού που είχε η σελίδα πριν κλείσει το «Εμφάνιση στο μενού».",
  },
  "pages.navLeft.inFooter": {
    label: "Και στο υποσέλιδο (πριν την απόκρυψη)",
    description: "Αν ο σύνδεσμος ήταν και στο υποσέλιδο πριν κλείσει το «Εμφάνιση στο μενού».",
  },
  "pages.navLeft.label.el": {
    label: "Τίτλος σελίδας (πριν την απόκρυψη)",
    description: "Ο τίτλος της σελίδας όσο είναι εκτός μενού· επιστρέφει στο μενού όταν ανοίξει ξανά το «Εμφάνιση στο μενού».",
  },
  "pages.navLeft.label.en": {
    label: "Τίτλος σελίδας (πριν την απόκρυψη)",
    description: "Ο τίτλος της σελίδας στα αγγλικά όσο είναι εκτός μενού.",
  },
  "pages.navLeft.order": {
    label: "Σειρά μενού (πριν την απόκρυψη)",
    description: "Η θέση της σελίδας στο μενού πριν κλείσει το «Εμφάνιση στο μενού».",
  },
  "pages.sections.$ref": {
    label: "Κοινή ενότητα",
    description: "Ποια κοινή ενότητα εμφανίζεται εδώ.",
  },
  "pages.sections.hidden": {
    label: "Κρυφή ενότητα",
    description:
      "Αν είναι ενεργό, η ενότητα δεν εμφανίζεται στον δημοσιευμένο ιστότοπο. Το περιεχόμενό της μένει και μπορείτε να την εμφανίσετε ξανά οποιαδήποτε στιγμή.",
  },
  "pages.sections.animation": {
    label: "Κίνηση ενότητας",
    description: "Η κίνηση αυτής της ενότητας: πώς εμφανίζεται και τι ακολουθούν τα στοιχεία μέσα της. Χωρίς ρύθμιση, ακολουθεί την κίνηση του ιστότοπου.",
  },
  ...animationLabels("pages.sections.animation", ["enter", "reducedMotion"]),
  "pages.sections.mode": {
    label: "Σύνδεση ενότητας",
    description:
      "Τρόπος σύνδεσης: αν οι αλλαγές στην κοινή ενότητα ενημερώνουν αυτή την εμφάνιση αυτόματα, ή αν έχει το δικό της ανεξάρτητο περιεχόμενο.",
  },
  "pages.sections.props": {
    label: "Ρυθμίσεις ενότητας",
    description: "Το περιεχόμενο/οι ρυθμίσεις αυτής της ενότητας — διαφέρουν ανάλογα με τον τύπο.",
  },
  "pages.sections.type": {
    label: "Τύπος ενότητας",
    description: "Το είδος της ενότητας (π.χ. μενού, κριτικές, στοιχεία επικοινωνίας).",
  },
  "pages.seo.description.el": {
    label: "Περιγραφή στο Google",
    description:
      "Η περιγραφή της σελίδας για τις μηχανές αναζήτησης: εμφανίζεται στα αποτελέσματα αναζήτησης, κάτω από τον τίτλο. Ιδανικά έως 160 χαρακτήρες.",
  },
  "pages.seo.description.en": {
    label: "Περιγραφή στο Google",
    description: "Η περιγραφή στα αγγλικά.",
  },
  "pages.seo.ogImage": {
    label: "Εικόνα κοινοποίησης",
    description:
      "Η εικόνα που εμφανίζεται όταν οποιαδήποτε σελίδα του ιστότοπου μοιράζεται σε μέσα κοινωνικής δικτύωσης ή σε εφαρμογές μηνυμάτων. Είναι μία για όλο τον ιστότοπο και ορίζεται εδώ, στην αρχική σελίδα.",
  },
  "pages.seo.title.el": {
    label: "Τίτλος στο Google",
    description:
      "Ο τίτλος της σελίδας για τις μηχανές αναζήτησης: εμφανίζεται στην καρτέλα του προγράμματος περιήγησης και στα αποτελέσματα αναζήτησης. Ιδανικά έως 60 χαρακτήρες.",
  },
  "pages.seo.title.en": {
    label: "Τίτλος στο Google",
    description: "Ο τίτλος στα αγγλικά.",
  },
  "pages.slug": {
    label: "Διεύθυνση σελίδας",
    description: "Το τελευταίο κομμάτι της διεύθυνσης της σελίδας, π.χ. contact στο /el/contact.",
  },

  // --- practice (doctor vertical, plan 17) ------------------------------
  "practice.association.el": {
    label: "Ιατρικός σύλλογος",
    description:
      "Ο σύλλογος στον οποίο είναι εγγεγραμμένος ο ιατρός με τον αριθμό μητρώου, π.χ. «Ιατρικός Σύλλογος Αθηνών». Αν μείνει κενό, ο σύλλογος δεν αναφέρεται.",
  },
  "practice.association.en": {
    label: "Ιατρικός σύλλογος",
    description:
      "Το όνομα του συλλόγου στα αγγλικά, π.χ. «Athens Medical Association».",
  },
  "practice.credentials.institution": {
    label: "Ίδρυμα",
    description: "Το πανεπιστήμιο ή ο φορέας που έδωσε τον τίτλο.",
  },
  "practice.credentials.institution.el": {
    label: "Ίδρυμα",
    description: "Το πανεπιστήμιο ή ο φορέας που έδωσε τον τίτλο.",
  },
  "practice.credentials.institution.en": {
    label: "Ίδρυμα",
    description: "Το όνομα του ιδρύματος στα αγγλικά· αν μείνει κενό, οι αγγλικές σελίδες δείχνουν το ελληνικό.",
  },
  "practice.credentials.title.el": {
    label: "Τίτλος σπουδών",
    description: "Ο τίτλος σπουδών ή η πιστοποίηση.",
  },
  "practice.credentials.title.en": {
    label: "Τίτλος σπουδών",
    description: "Ο τίτλος στα αγγλικά.",
  },
  "practice.credentials.year": {
    label: "Έτος",
    description: "Το έτος που αποκτήθηκε ο τίτλος.",
  },

  "practice.cv.collaborations.period.el": {
    label: "Περίοδος",
    description: 'Το χρονικό διάστημα της συνεργασίας, π.χ. «2023–σήμερα».',
  },
  "practice.cv.collaborations.period.en": {
    label: "Περίοδος",
    description: "Το χρονικό διάστημα στα αγγλικά.",
  },
  "practice.cv.collaborations.subtitle.el": {
    label: "Φορέας",
    description: "Ο φορέας/οργανισμός της συνεργασίας, όταν υπάρχει.",
  },
  "practice.cv.collaborations.subtitle.en": {
    label: "Φορέας",
    description: "Ο φορέας/οργανισμός στα αγγλικά.",
  },
  "practice.cv.collaborations.title.el": {
    label: "Τίτλος εγγραφής",
    description: "Ο τίτλος αυτής της συνεργασίας.",
  },
  "practice.cv.collaborations.title.en": {
    label: "Τίτλος εγγραφής",
    description: "Ο τίτλος στα αγγλικά.",
  },
  "practice.cv.collaborations.url": {
    label: "Σύνδεσμος",
    description:
      "Μια πλήρης διεύθυνση για αυτή την εγγραφή. Αν μείνει κενό, η εγγραφή εμφανίζεται χωρίς σύνδεσμο.",
  },

  "practice.cv.education.period.el": {
    label: "Περίοδος",
    description: 'Το χρονικό διάστημα σπουδών, π.χ. «2018–2023».',
  },
  "practice.cv.education.period.en": {
    label: "Περίοδος",
    description: "Το χρονικό διάστημα στα αγγλικά.",
  },
  "practice.cv.education.subtitle.el": {
    label: "Ίδρυμα",
    description: "Το εκπαιδευτικό ίδρυμα, όταν υπάρχει.",
  },
  "practice.cv.education.subtitle.en": {
    label: "Ίδρυμα",
    description: "Το ίδρυμα στα αγγλικά.",
  },
  "practice.cv.education.title.el": {
    label: "Τίτλος εγγραφής",
    description: "Ο τίτλος σπουδών.",
  },
  "practice.cv.education.title.en": {
    label: "Τίτλος εγγραφής",
    description: "Ο τίτλος στα αγγλικά.",
  },
  "practice.cv.education.url": {
    label: "Σύνδεσμος",
    description:
      "Μια πλήρης διεύθυνση για αυτή την εγγραφή. Αν μείνει κενό, η εγγραφή εμφανίζεται χωρίς σύνδεσμο.",
  },

  "practice.cv.experience.period.el": {
    label: "Περίοδος",
    description: 'Το χρονικό διάστημα εργασιακής εμπειρίας, π.χ. «2020–σήμερα».',
  },
  "practice.cv.experience.period.en": {
    label: "Περίοδος",
    description: "Το χρονικό διάστημα στα αγγλικά.",
  },
  "practice.cv.experience.subtitle.el": {
    label: "Φορέας",
    description: "Ο φορέας/οργανισμός της εμπειρίας, όταν υπάρχει.",
  },
  "practice.cv.experience.subtitle.en": {
    label: "Φορέας",
    description: "Ο φορέας/οργανισμός στα αγγλικά.",
  },
  "practice.cv.experience.title.el": {
    label: "Τίτλος εγγραφής",
    description: "Ο τίτλος αυτής της εργασιακής εμπειρίας.",
  },
  "practice.cv.experience.title.en": {
    label: "Τίτλος εγγραφής",
    description: "Ο τίτλος στα αγγλικά.",
  },
  "practice.cv.experience.url": {
    label: "Σύνδεσμος",
    description:
      "Μια πλήρης διεύθυνση για αυτή την εγγραφή. Αν μείνει κενό, η εγγραφή εμφανίζεται χωρίς σύνδεσμο.",
  },

  "practice.cv.memberships.period.el": {
    label: "Περίοδος",
    description: "Το χρονικό διάστημα της συμμετοχής.",
  },
  "practice.cv.memberships.period.en": {
    label: "Περίοδος",
    description: "Το χρονικό διάστημα στα αγγλικά.",
  },
  "practice.cv.memberships.subtitle.el": {
    label: "Φορέας",
    description: "Ο φορέας, όταν υπάρχει.",
  },
  "practice.cv.memberships.subtitle.en": {
    label: "Φορέας",
    description: "Ο φορέας στα αγγλικά.",
  },
  "practice.cv.memberships.title.el": {
    label: "Τίτλος εγγραφής",
    description: "Ο τίτλος/η ιδιότητα αυτής της συμμετοχής (π.χ. μέλος επιστημονικού συλλόγου).",
  },
  "practice.cv.memberships.title.en": {
    label: "Τίτλος εγγραφής",
    description: "Ο τίτλος στα αγγλικά.",
  },
  "practice.cv.memberships.url": {
    label: "Σύνδεσμος",
    description:
      "Μια πλήρης διεύθυνση για αυτή την εγγραφή. Αν μείνει κενό, η εγγραφή εμφανίζεται χωρίς σύνδεσμο.",
  },

  "practice.cv.publications.period.el": {
    label: "Ημερομηνία",
    description: "Η ημερομηνία ή το έτος της δημοσίευσης.",
  },
  "practice.cv.publications.period.en": {
    label: "Ημερομηνία",
    description: "Η ημερομηνία/έτος στα αγγλικά.",
  },
  "practice.cv.publications.subtitle.el": {
    label: "Περιοδικό",
    description: "Το περιοδικό/μέσο δημοσίευσης, όταν υπάρχει.",
  },
  "practice.cv.publications.subtitle.en": {
    label: "Περιοδικό",
    description: "Το περιοδικό/μέσο στα αγγλικά.",
  },
  "practice.cv.publications.title.el": {
    label: "Τίτλος εγγραφής",
    description: "Ο τίτλος της δημοσίευσης.",
  },
  "practice.cv.publications.title.en": {
    label: "Τίτλος εγγραφής",
    description: "Ο τίτλος στα αγγλικά.",
  },
  "practice.cv.publications.url": {
    label: "Σύνδεσμος",
    description:
      "Η πλήρης διεύθυνση της δημοσίευσης, π.χ. https://doi.org/… ή η σελίδα της στο PubMed. Αν μείνει κενό, η εγγραφή εμφανίζεται χωρίς σύνδεσμο.",
  },

  "practice.doctorName.el": {
    label: "Όνομα ιατρού",
    description: "Το πλήρες όνομα του ιατρού.",
  },
  "practice.doctorName.en": {
    label: "Όνομα ιατρού",
    description: "Το όνομα στα αγγλικά.",
  },
  "practice.expertise.el": {
    label: "Τομείς εξειδίκευσης",
    description: "Σύντομες ετικέτες εξειδίκευσης, ξεχωριστές από την πλήρη λίστα υπηρεσιών.",
  },
  "practice.expertise.en": {
    label: "Τομείς εξειδίκευσης",
    description: "Οι ετικέτες εξειδίκευσης στα αγγλικά.",
  },
  "practice.insurance": {
    label: "Ασφαλιστικά ταμεία",
    description: "Τα ταμεία και οι ασφαλιστικοί φορείς που δέχεστε.",
  },
  "practice.insurance.el": {
    label: "Ασφαλιστικά ταμεία",
    description: "Τα ταμεία και οι ασφαλιστικοί φορείς που δέχεστε.",
  },
  "practice.insurance.en": {
    label: "Ασφαλιστικά ταμεία",
    description: "Τα ονόματα των ταμείων στα αγγλικά· ένα κενό δείχνει το ελληνικό στις αγγλικές σελίδες.",
  },
  "practice.languages": {
    label: "Γλώσσες",
    description: "Οι γλώσσες στις οποίες παρέχεται εξυπηρέτηση.",
  },
  "practice.medicalSpecialty": {
    label: "Ειδικότητα στο Google",
    description:
      "Προαιρετικό. Η ειδικότητα για τις μηχανές αναζήτησης, από τη λίστα που καταλαβαίνουν (Google κ.ά.)· οι επισκέπτες βλέπουν πάντα το πεδίο «Ειδικότητα». Αν η ειδικότητα δεν υπάρχει στη λίστα, αφήστε «Δεν έχει οριστεί».",
  },
  "practice.registrationNo": {
    label: "Αριθμός μητρώου",
    description: "Ο αριθμός εγγραφής στον ιατρικό σύλλογο.",
  },
  "practice.registrationNo.el": {
    label: "Αριθμός μητρώου",
    description: "Ο αριθμός εγγραφής στον ιατρικό σύλλογο.",
  },
  "practice.registrationNo.en": {
    label: "Αριθμός μητρώου",
    description: "Ο αριθμός όπως γράφεται στις αγγλικές σελίδες, π.χ. χωρίς ελληνικά γράμματα. Αν μείνει κενό, δείχνουν τον ελληνικό.",
  },
  "practice.services.body.el": {
    label: "Κείμενο σελίδας",
    description: "Το πλήρες κείμενο της σελίδας της υπηρεσίας. Χωρίστε τις παραγράφους με μία κενή γραμμή.",
  },
  "practice.services.body.en": {
    label: "Κείμενο σελίδας",
    description: "Το πλήρες κείμενο της σελίδας της υπηρεσίας στα αγγλικά. Χωρίστε τις παραγράφους με μία κενή γραμμή.",
  },
  "practice.services.description.el": {
    label: "Σύντομη περιγραφή",
    description: "Σύντομη περιγραφή: εμφανίζεται στην κάρτα και ως εισαγωγή στη σελίδα της υπηρεσίας.",
  },
  "practice.services.description.en": {
    label: "Σύντομη περιγραφή",
    description: "Η περιγραφή στα αγγλικά.",
  },
  "practice.services.duration": {
    label: "Διάρκεια (λεπτά)",
    description: "Η ενδεικτική διάρκεια της υπηρεσίας σε λεπτά.",
  },
  "practice.services.faq": {
    label: "Συχνές ερωτήσεις",
    description:
      "Προαιρετικό. Συχνές ερωτήσεις για αυτή την υπηρεσία, με την απάντησή τους, στη σελίδα της υπηρεσίας. Γράψτε μόνο κείμενο που έχει εγκρίνει ο ιατρός.",
  },
  "practice.services.faq.a.el": {
    label: "Απάντηση",
    description:
      "Η απάντηση στην ερώτηση. Αφήστε μια κενή γραμμή για νέα παράγραφο.",
  },
  "practice.services.faq.a.en": {
    label: "Απάντηση",
    description:
      "Η απάντηση στα αγγλικά.",
  },
  "practice.services.faq.q.el": {
    label: "Ερώτηση",
    description:
      "Η ερώτηση, όπως θα τη ρωτούσε ένας ασθενής, π.χ. «Πονάει η εξέταση;».",
  },
  "practice.services.faq.q.en": {
    label: "Ερώτηση",
    description:
      "Η ερώτηση στα αγγλικά.",
  },
  "practice.services.group.el": {
    label: "Ομάδα",
    description:
      "Οι υπηρεσίες με την ίδια ομάδα εμφανίζονται μαζί κάτω από αυτόν τον τίτλο, π.χ. «Παθήσεις» ή «Θεραπείες». Αν μείνει κενό, η υπηρεσία δεν ανήκει σε ομάδα.",
  },
  "practice.services.group.en": {
    label: "Ομάδα",
    description: "Ο τίτλος της ομάδας στα αγγλικά.",
  },
  "practice.services.icon": {
    label: "Εικονίδιο",
    description: "Ένα μικρό εικονίδιο για την υπηρεσία, στην κάρτα της.",
  },
  "practice.services.iconFrame": {
    label: "Πλαίσιο εικονιδίου",
    description: "Με πλαίσιο: το εικονίδιο μέσα σε χρωματιστό κύκλο. Ελεύθερο: μόνο το εικονίδιο, στο μέγεθος του κύκλου, χωρίς φόντο. Χωρίς φόντο: ο ίδιος κύκλος, χωρίς το χρώμα του.",
  },
  "practice.services.image": {
    label: "Φωτογραφία",
    description:
      "Η μεγάλη εικόνα στην κορυφή της σελίδας της υπηρεσίας. Αν μείνει κενή, εμφανίζεται το εικονίδιο σε πλαίσιο.",
  },
  "practice.services.imageAlt.el": {
    label: "Περιγραφή φωτογραφίας",
    description: "Τι δείχνει η φωτογραφία, για όσους δεν βλέπουν. Αφήστε το κενό αν η εικόνα είναι διακοσμητική.",
  },
  "practice.services.imageAlt.en": {
    label: "Περιγραφή φωτογραφίας",
    description: "Η περιγραφή της φωτογραφίας στα αγγλικά· αφήστε κενό αν η εικόνα είναι διακοσμητική.",
  },
  "practice.services.imageFrame": {
    label: "Πλαίσιο φωτογραφίας",
    description: "Με πλαίσιο: η φωτογραφία της υπηρεσίας μπαίνει στο σχήμα της θέσης της, με απαλό φόντο και στρογγυλεμένες γωνίες. Ελεύθερη: φαίνεται ολόκληρη, με το δικό της σχήμα, χωρίς φόντο και γωνίες. Χωρίς φόντο: το ίδιο πλαίσιο, χωρίς το απαλό φόντο του.",
  },
  "practice.services.name.el": {
    label: "Όνομα",
    description: "Το όνομα της υπηρεσίας.",
  },
  "practice.services.name.en": {
    label: "Όνομα",
    description: "Το όνομα στα αγγλικά.",
  },
  "practice.services.related": {
    label: "Σχετικές υπηρεσίες",
    description:
      "Προαιρετικό. Οι υπηρεσίες που προτείνονται στο τέλος της σελίδας αυτής της υπηρεσίας. Αν δεν επιλέξετε καμία, προτείνονται αυτόματα άλλες υπηρεσίες της λίστας.",
  },
  "practice.services.reviewedAt": {
    label: "Ημερομηνία ελέγχου",
    description:
      "Η ημέρα που ο ιατρός έλεγξε ή ενέκρινε το κείμενο της σελίδας· εμφανίζεται ως «Τελευταίος έλεγχος». Αν μείνει κενό, δεν εμφανίζεται ημερομηνία.",
  },
  "practice.services.seo.description.el": {
    label: "Περιγραφή στο Google",
    description:
      "Η περιγραφή της σελίδας υπηρεσίας για τις μηχανές αναζήτησης. Προαιρετικό· αν μείνει κενό χρησιμοποιείται η περιγραφή και η αρχή του κειμένου.",
  },
  "practice.services.seo.description.en": {
    label: "Περιγραφή στο Google",
    description:
      "Η περιγραφή της σελίδας υπηρεσίας για τις μηχανές αναζήτησης, στα αγγλικά. Προαιρετικό· αν μείνει κενό χρησιμοποιείται η περιγραφή και η αρχή του κειμένου.",
  },
  "practice.services.seo.title.el": {
    label: "Τίτλος στο Google",
    description:
      "Ο τίτλος της σελίδας υπηρεσίας για τις μηχανές αναζήτησης. Προαιρετικό· αν μείνει κενό χρησιμοποιείται το όνομα της υπηρεσίας.",
  },
  "practice.services.seo.title.en": {
    label: "Τίτλος στο Google",
    description:
      "Ο τίτλος της σελίδας υπηρεσίας για τις μηχανές αναζήτησης, στα αγγλικά. Προαιρετικό· αν μείνει κενό χρησιμοποιείται το όνομα της υπηρεσίας.",
  },
  "practice.services.sections": {
    label: "Τμήματα κειμένου",
    description:
      "Προαιρετικό. Τμήματα της σελίδας της υπηρεσίας, το καθένα με δικό του υπότιτλο, μετά το κείμενο, π.χ. «Πώς γίνεται», «Ανάρρωση», «Κίνδυνοι». Γράψτε μόνο κείμενο που έχει εγκρίνει ο ιατρός.",
  },
  "practice.services.sections.heading.el": {
    label: "Υπότιτλος",
    description:
      "Ο υπότιτλος του τμήματος, κατά προτίμηση ως ερώτηση, π.χ. «Πώς γίνεται η εξέταση;».",
  },
  "practice.services.sections.heading.en": {
    label: "Υπότιτλος",
    description:
      "Ο υπότιτλος στα αγγλικά.",
  },
  "practice.services.sections.text.el": {
    label: "Κείμενο",
    description:
      "Το κείμενο του τμήματος. Χωρίστε τις παραγράφους με μία κενή γραμμή.",
  },
  "practice.services.sections.text.en": {
    label: "Κείμενο",
    description:
      "Το κείμενο στα αγγλικά. Χωρίστε τις παραγράφους με μία κενή γραμμή.",
  },
  "practice.services.slug": {
    label: "Διεύθυνση σελίδας",
    description:
      "Το αναγνωριστικό της υπηρεσίας: το τέλος της διεύθυνσης της σελίδας της, π.χ. /services/prostate-exam. Σε νέα υπηρεσία γράφεται μόνο του από το ελληνικό όνομα και μπορείτε να το αλλάξετε: μόνο λατινικά μικρά γράμματα, αριθμοί και παύλες. Μην το αλλάζετε μετά τη δημοσίευση.",
  },
  "practice.specialty.el": {
    label: "Ειδικότητα",
    description: "Η ιατρική ειδικότητα.",
  },
  "practice.specialty.en": {
    label: "Ειδικότητα",
    description: "Η ειδικότητα στα αγγλικά.",
  },

  // --- presence (outbound platform links) ---------------------------------
  "presence.doctoranytime": {
    label: "Σύνδεσμος DoctorAnytime",
    description: "Ο σύνδεσμος του προφίλ στο DoctorAnytime. Ολόκληρη η διεύθυνση. Από εδώ διαβάζει το κουμπί «Ανάγνωση αριθμών» της Βαθμολογίας.",
  },
  "presence.google": {
    label: "Καταχώριση Google",
    description:
      "Ο σύνδεσμος της καταχώρισης στο Google. Ολόκληρη η διεύθυνση.",
  },
  "presence.googleMaps": {
    label: "Χάρτες Google",
    description:
      "Ο σύνδεσμος της τοποθεσίας στο Google Maps. Ολόκληρη η διεύθυνση. Από εδώ διαβάζει το κουμπί «Ανάγνωση αριθμών» της Βαθμολογίας: ανοίξτε το ιατρείο στο Google Maps και αντιγράψτε τη διεύθυνση από τη γραμμή διευθύνσεων του προγράμματος περιήγησης.",
  },
  "presence.vrisko": {
    label: "Σύνδεσμος Vrisko",
    description: "Ο σύνδεσμος της καταχώρισης στο Vrisko. Ολόκληρη η διεύθυνση.",
  },
  "presence.xrysosOdigos": {
    label: "Χρυσός Οδηγός",
    description:
      "Ο σύνδεσμος της καταχώρισης στον Χρυσό Οδηγό. Ολόκληρη η διεύθυνση.",
  },

  // --- rating --------------------------------------------------------------
  "rating.asOf": {
    label: "Ημερομηνία μέτρησης",
    description: "Πότε καταγράφηκε η βαθμολογία — όχι πότε γράφτηκε ή πότε δημοσιεύτηκε ο ιστότοπος.",
  },
  "rating.average": {
    label: "Μέση βαθμολογία",
    description: "Η μέση βαθμολογία από τις κριτικές.",
  },
  "rating.count": {
    label: "Πλήθος κριτικών",
    description: "Ο συνολικός αριθμός κριτικών.",
  },
  "rating.sources.doctorAnytime.count": {
    label: "Κριτικές DoctorAnytime",
    description:
      "Πόσες κριτικές δείχνει το DoctorAnytime. Τη συμπληρώνει το κουμπί «Ανάγνωση αριθμών».",
  },
  "rating.sources.doctorAnytime.average": {
    label: "Βαθμολογία DoctorAnytime",
    description:
      "Η μέση βαθμολογία στο DoctorAnytime, σε κλίμακα 1-5 (το DoctorAnytime βαθμολογεί με άριστα το 10).",
  },
  "rating.sources.google.count": {
    label: "Κριτικές Google",
    description:
      "Πόσες κριτικές δείχνει το Google Maps. Τη συμπληρώνει το κουμπί «Ανάγνωση αριθμών».",
  },
  "rating.sources.google.average": {
    label: "Βαθμολογία Google",
    description: "Η μέση βαθμολογία (1-5 αστέρια) στο Google Maps.",
  },
  "rating.featuredReviews.author": {
    label: "Συντάκτης",
    description: "Το όνομα όπως εμφανίζεται στο Google. Στον ιστότοπο εμφανίζονται μόνο τα αρχικά (π.χ. «Μ. Κ.»).",
  },
  "rating.featuredReviews.stars": {
    label: "Αστέρια",
    description: "Η βαθμολογία (1-5 αστέρια) αυτής της κριτικής.",
  },
  "rating.featuredReviews.text": {
    label: "Κείμενο",
    description: "Το κείμενο της κριτικής, όπως γράφτηκε — χωρίς μετάφραση.",
  },
  "rating.featuredReviews.originalDate": {
    label: "Ημερομηνία",
    description: "Πότε δημοσιεύτηκε η αρχική κριτική στο Google.",
  },
  "rating.featuredReviews.sourceUrl": {
    label: "Σύνδεσμος",
    description: "Σύνδεσμος προς την αρχική κριτική στο Google, για επιβεβαίωση.",
  },
  "rating.featuredReviews.source": {
    label: "Πηγή",
    description: "Το όνομα της πλατφόρμας που εμφανίζεται δίπλα στην ημερομηνία της κριτικής, π.χ. «Google» ή «DoctorAnytime» — προαιρετικό.",
  },
  "rating.candidates.author": {
    label: "Συντάκτης",
    description: "Το όνομα όπως εμφανίζεται στο Google.",
  },
  "rating.candidates.stars": {
    label: "Αστέρια",
    description: "Η βαθμολογία (1-5 αστέρια) αυτής της κριτικής.",
  },
  "rating.candidates.text": {
    label: "Κείμενο",
    description: "Το κείμενο της κριτικής, όπως γράφτηκε — χωρίς μετάφραση.",
  },
  "rating.candidates.originalDate": {
    label: "Ημερομηνία",
    description: "Πότε δημοσιεύτηκε η αρχική κριτική στο Google.",
  },
  "rating.candidates.sourceUrl": {
    label: "Σύνδεσμος",
    description: "Σύνδεσμος προς την αρχική κριτική στο Google, για επιβεβαίωση.",
  },
  "rating.candidates.source": {
    label: "Πηγή",
    description: "Το όνομα της πλατφόρμας από την οποία προέρχεται η κριτική, π.χ. «Google» — προαιρετικό.",
  },

  // --- redirects -------------------------------------------------------------
  // The list itself, not a schema leaf: the Ιστότοπος tab's list widget shows it as its heading (plan 34).
  redirects: {
    label: "Ανακατευθύνσεις",
    description:
      "Παλιές διευθύνσεις του ιστότοπου που οδηγούν αυτόματα σε νέες, π.χ. όταν μια σελίδα άλλαξε διεύθυνση. Ισχύουν μετά την επόμενη δημοσίευση.",
  },
  "redirects.from": {
    label: "Παλιά διεύθυνση",
    description: "Η παλιά διεύθυνση, όπως γράφεται μετά το όνομα του ιστότοπου, π.χ. /el/palia-selida. Δεν πρέπει να είναι διεύθυνση σελίδας που λειτουργεί.",
  },
  "redirects.permanent": {
    label: "Μόνιμη",
    description: "Αν είναι ενεργό, η αλλαγή είναι οριστική και οι μηχανές αναζήτησης θυμούνται τη νέα διεύθυνση. Αν είναι ανενεργό, η ανακατεύθυνση είναι προσωρινή.",
  },
  "redirects.to": {
    label: "Νέα διεύθυνση",
    description: "Η διεύθυνση στην οποία οδηγείται ο επισκέπτης: μια διαδρομή του ιστότοπου, π.χ. /el/nea-selida, ή ένας πλήρης σύνδεσμος που ξεκινά με https://.",
  },

  // --- site (header, footer and 404 copy that belongs to no page; the
  // engine-doctor-parity spec §2.3). Every field is optional — an empty one
  // simply omits its element. ---------------------------------------------
  "site.footer.blurb.el": {
    label: "Κείμενο υποσέλιδου",
    description: "Η σύντομη φράση κάτω από το όνομα στο υποσέλιδο. Αν μείνει κενή, δεν εμφανίζεται.",
  },
  "site.footer.blurb.en": {
    label: "Κείμενο υποσέλιδου",
    description: "Η σύντομη φράση του υποσέλιδου στα αγγλικά.",
  },
  "site.footer.newsletter.body.el": {
    label: "Κείμενο newsletter",
    description: "Η σύντομη περιγραφή πάνω από τη φόρμα εγγραφής στο newsletter του υποσέλιδου.",
  },
  "site.footer.newsletter.body.en": {
    label: "Κείμενο newsletter",
    description: "Η περιγραφή της φόρμας newsletter του υποσέλιδου στα αγγλικά.",
  },
  "site.footer.newsletter.consentText.el": {
    label: "Συγκατάθεση newsletter",
    description:
      "Η πρόταση κάτω από το πεδίο του email, πριν από τον σύνδεσμο «Πολιτική Απορρήτου», που εμφανίζεται πάντα. Αν μείνει κενή, εμφανίζεται μια προεπιλεγμένη πρόταση.",
  },
  "site.footer.newsletter.consentText.en": {
    label: "Συγκατάθεση newsletter",
    description: "Η ίδια πρόταση στα αγγλικά. Αν μείνει κενή, εμφανίζεται μια προεπιλεγμένη αγγλική πρόταση.",
  },
  "site.footer.newsletter.enabled": {
    label: "Φόρμα newsletter",
    description:
      "Αν είναι ενεργό, το υποσέλιδο εμφανίζει τη φόρμα εγγραφής στο newsletter. Όταν το απενεργοποιήσετε, τα κείμενά του διατηρούνται.",
  },
  "site.footer.newsletter.pages": {
    label: "Σε ποιες σελίδες",
    description:
      "Πού εμφανίζεται το newsletter του υποσέλιδου: σε όλες τις σελίδες ή μόνο στην αρχική και στην επικοινωνία (τη σελίδα με διεύθυνση /contact). Στις άλλες σελίδες (π.χ. απόρρητο, υπηρεσίες) δεν φαίνεται η φόρμα ούτε φορτώνεται ο έλεγχος Cloudflare Turnstile.",
  },
  "site.footer.newsletter.successMessage.el": {
    label: "Μήνυμα επιτυχίας",
    description:
      "Το μήνυμα που βλέπει ο επισκέπτης μόλις γραφτεί, π.χ. να ανοίξει το email επιβεβαίωσης. Αν μείνει κενό, εμφανίζεται «Σας στείλαμε ένα email. Πατήστε τον σύνδεσμο που περιέχει για να ολοκληρωθεί η εγγραφή.».",
  },
  "site.footer.newsletter.successMessage.en": {
    label: "Μήνυμα επιτυχίας",
    description: "Το ίδιο μήνυμα στα αγγλικά. Αν μείνει κενό, εμφανίζεται «We sent you an email. Follow the link in it to complete your subscription.».",
  },
  "site.footer.newsletter.title.el": {
    label: "Τίτλος newsletter",
    description: "Ο τίτλος πάνω από τη φόρμα εγγραφής στο newsletter του υποσέλιδου.",
  },
  "site.footer.newsletter.title.en": {
    label: "Τίτλος newsletter",
    description: "Ο τίτλος της φόρμας newsletter του υποσέλιδου στα αγγλικά.",
  },
  "site.footer.showLocation": {
    label: "Περιοχή και πόλη",
    description:
      "Αν είναι ενεργό, το κάτω μέρος του υποσέλιδου εμφανίζει τη γραμμή «περιοχή, πόλη» (π.χ. «Ηλιούπολη, Αθήνα»).",
  },
  "site.footer.layout": {
    label: "Εμφάνιση",
    description:
      "Πώς εμφανίζεται το κάτω μέρος της σελίδας. Στήλες: όπως σήμερα, το όνομα και τα στοιχεία σε στήλες. Μεγάλο όνομα: μια σύντομη φράση και ένα κουμπί κλήσης αριστερά, οι σύνδεσμοι δεξιά και το όνομα του ιατρείου με πολύ μεγάλα γράμματα στο κάτω μέρος, σε απαλό χρώμα.",
  },
  "site.footer.brandIcons": {
    label: "Χρώματα εικονιδίων",
    description:
      "Τα στρογγυλά εικονίδια του υποσέλιδου (DoctorAnytime, WhatsApp, Viber, LinkedIn, Facebook κ.λπ.) με το λογότυπο και το χρώμα κάθε εφαρμογής: «Όχι» τα αφήνει όπως είναι σήμερα, «Με ποντίκι» τα χρωματίζει όταν ο επισκέπτης περνά από πάνω τους, «Πάντα» είναι χρωματιστά συνέχεια. Τα χρώματα του ιστότοπου δεν αλλάζουν.",
  },
  "site.footer.showRegistry": {
    label: "Γραμμή μητρώου",
    description:
      "Αν είναι ενεργό, το υποσέλιδο δείχνει τη γραμμή «Αρ. Μητρώου …» με τον ιατρικό σύλλογο. Ενεργοποιήστε το μόνο αφού ελέγξετε τον αριθμό και τον σύλλογο στα στοιχεία του ιατρείου.",
  },
  "site.footer.showUpdated": {
    label: "Ημερομηνία ενημέρωσης",
    description:
      "Αν είναι ενεργό, το υποσέλιδο γράφει «Τελευταία ενημέρωση: μήνας έτος», από την ημερομηνία της τελευταίας δημοσίευσης. Ο Κώδικας Ιατρικής Δεοντολογίας (ν. 3418/2005, άρθρο 18) ζητά ο ιστότοπος ιατρού να δείχνει πότε ενημερώθηκε τελευταία φορά.",
  },
  "site.header.cta.href": {
    label: "Σύνδεσμος κουμπιού",
    description:
      "Διαλέξτε μια σελίδα του ιστότοπου ή «Εξωτερικός σύνδεσμος» και γράψτε τη διεύθυνση. Ένας πλήρης σύνδεσμος (π.χ. προς το DoctorAnytime) ανοίγει σε νέα καρτέλα. Με «— καμία —» ακολουθεί τον σύνδεσμο DoctorAnytime.",
  },
  "site.header.cta.label.el": {
    label: "Κείμενο κουμπιού",
    description: "Τι γράφει το κουμπί της κεφαλίδας, π.χ. «Ραντεβού».",
  },
  "site.header.cta.label.en": {
    label: "Κείμενο κουμπιού",
    description: "Το κείμενο του κουμπιού στα αγγλικά.",
  },
  // The list itself, not a schema leaf: the heading of the Ιστότοπος tab's list widget (plan 34).
  "site.header.groups": {
    label: "Ομάδες μενού",
    description:
      "Αναπτυσσόμενα μενού της κεφαλίδας που ομαδοποιούν σελίδες. Μια ομάδα δεν έχει δική της σελίδα, εκτός αν συμπληρώσετε τη «Σελίδα ομάδας»· κάθε σελίδα μπαίνει σε ομάδα από τις «Ρυθμίσεις σελίδας» της, στο πεδίο «Ομάδα μενού». Αν αφαιρέσετε μια ομάδα, οι σελίδες της μένουν στο μενού ως κύρια στοιχεία του. Η σειρά της λίστας είναι η σειρά των ομάδων στο μενού.",
  },
  // Not drawn by the form: the editor assigns it (`withGroupKeys`, field-specs/site.ts). Labelled as every schema leaf is.
  "site.header.groups.key": {
    label: "Αναγνωριστικό ομάδας",
    description:
      "Το εσωτερικό όνομα με το οποίο οι σελίδες δηλώνουν ότι ανήκουν στην ομάδα. Το ορίζει ο επεξεργαστής και δεν εμφανίζεται ούτε στον ιστότοπο ούτε στις φόρμες.",
  },
  "site.header.groups.label.el": {
    label: "Τίτλος ομάδας",
    description:
      "Το κείμενο του αναπτυσσόμενου μενού. Μια ομάδα χωρίς ελληνικό τίτλο δεν εμφανίζεται στο μενού, ούτε οι σελίδες της.",
  },
  "site.header.groups.label.en": {
    label: "Τίτλος ομάδας",
    description:
      "Ο τίτλος στα αγγλικά — προαιρετικό· αλλιώς χρησιμοποιούνται τα ελληνικά.",
  },
  // Not drawn by the form either: the order of the list writes it (`menuLineAfterGroupChange`, page-ops.ts). Labelled as every schema leaf is.
  "site.header.groups.order": {
    label: "Σειρά ομάδας",
    description:
      "Η σειρά της ομάδας στο μενού. Ομάδες και κύρια στοιχεία του μενού μοιράζονται την ίδια σειρά: μικρότερος αριθμός = πιο αριστερά.",
  },
  "site.header.groups.page": {
    label: "Σελίδα ομάδας",
    description:
      "Προαιρετικό: διαλέξτε μια σελίδα του ιστότοπου. Τότε ο τίτλος της ομάδας στο μενού ανοίγει αυτή τη σελίδα και το βελάκι δίπλα του ανοίγει το αναπτυσσόμενο μενού. «Καμία»: ο τίτλος μόνο ανοίγει το μενού. Αν η σελίδα είναι απενεργοποιημένη, ο τίτλος μένει όπως ήταν.",
  },
  "site.header.groups.source": {
    label: "Περιεχόμενα ομάδας",
    description: "Τι δείχνει το αναπτυσσόμενο μενού: μόνο τις σελίδες που ανήκουν στην ομάδα, ή και τις υπηρεσίες του ιατρείου, που προστίθενται αυτόματα μετά από αυτές.",
  },
  "site.header.homeLink": {
    label: "Σύνδεσμος Αρχικής",
    description:
      "Ο σύνδεσμος «Αρχική» στο μενού: εμφανίζει την Αρχική και στο μενού του υπολογιστή, στη θέση που ορίζει η σειρά της (0 = πρώτη)· στο κινητό εμφανίζεται πάντα.",
  },
  "site.header.mobileLayout": {
    label: "Διάταξη κινητού",
    description:
      "Διάταξη της κεφαλίδας στα κινητά: πού μπαίνουν το όνομα και το κουμπί του μενού στις μικρές οθόνες. Με το λογότυπο στο κέντρο, το μενού ανοίγει από αριστερά· αυτή η διάταξη ισχύει μόνο όταν ο ιστότοπος έχει λογότυπο.",
  },
  "site.header.mobileMenu": {
    label: "Μενού κινητού",
    description:
      "Πώς εμφανίζεται το μενού στα κινητά. «Πλαϊνό»: το κουμπί ☰ ανοίγει το μενού από το πλάι. «Μπάρα»: οι σελίδες σε μια γραμμή κάτω από την κεφαλίδα, που κυλάει δεξιά-αριστερά. «Καρτέλες»: έως 5 κουμπιά στο κάτω μέρος της οθόνης, με το «Περισσότερα» για τα υπόλοιπα. «Πάνω μπάρα»: όλα μένουν ορατά στην κεφαλίδα, χωρίς κουμπί ☰ — το όνομα και τα κουμπιά στην πρώτη γραμμή, οι σελίδες από κάτω, σε όσες γραμμές χρειαστεί. Δείτε το στην προεπισκόπηση με το «Κινητό». Στον υπολογιστή το μενού δεν αλλάζει.",
  },
  "site.header.nameBesideLogo": {
    label: "Όνομα δίπλα στο λογότυπο",
    description:
      "Αν η κεφαλίδα γράφει το όνομα του ιατρείου δίπλα στο λογότυπο. «Αυτόματα»: εμφανίζεται όταν χωράει στη γραμμή. «Ποτέ»: φαίνεται μόνο το λογότυπο, σε κάθε γλώσσα και σε κάθε πλάτος· το όνομα μένει για όσους χρησιμοποιούν αναγνώστη οθόνης. Ισχύει μόνο όταν ο ιστότοπος έχει λογότυπο.",
  },
  "site.header.overHero": {
    label: "Μενού πάνω στην πρώτη οθόνη",
    description:
      "Η μπάρα του μενού στέκεται διάφανη πάνω στο χρώμα ή στη φωτογραφία της πρώτης οθόνης και γίνεται η συνηθισμένη συμπαγής μπάρα μόλις ο επισκέπτης κυλήσει τη σελίδα. Ισχύει μόνο σε σελίδα που ξεκινά με πρώτη οθόνη σε όλο το πλάτος («Πλήρης φωτογραφία», «Χρώμα και φωτογραφία», «Φωτογραφία, κείμενο κάτω αριστερά»). Με «Μπάρα» ή «Πάνω μπάρα» στο κινητό ισχύει μόνο στον υπολογιστή· με τη μπάρα «Αιωρούμενη, σαν χάπι» δεν αλλάζει τίποτα.",
  },
  "site.header.logoBacking": {
    label: "Λευκό φόντο πίσω από το λογότυπο",
    description:
      "Όταν το μενού στέκεται πάνω στην πρώτη οθόνη με λευκά γράμματα (σε έντονο χρώμα): ενεργό, το λογότυπο κρατά τα δικά του χρώματα πάνω σε έναν μικρό λευκό κύκλο· κλειστό, το λογότυπο βάφεται λευκό. Ταιριάζει σε στρογγυλό ή τετράγωνο λογότυπο· οι γωνίες ενός φαρδιού λογοτύπου στρογγυλεύουν. Ισχύει μόνο με το «Μενού πάνω στην πρώτη οθόνη» ενεργό και μόνο όταν ο ιστότοπος έχει λογότυπο.",
  },
  "site.easyUse": {
    label: "Εύκολη χρήση",
    description:
      "Μεγαλύτερα και πιο καθαρά κουμπιά για τους επισκέπτες, κυρίως τους μεγαλύτερους: στις ερωτήσεις, στις σελίδες υπηρεσιών, στις κριτικές, στη φόρμα επικοινωνίας και στον χάρτη. Κλειστή, ο ιστότοπος μένει όπως είναι.",
  },
  "site.header.showBrandLine": {
    label: "Σλόγκαν στην κεφαλίδα",
    description: "Αν είναι ενεργό, το σλόγκαν του ιατρείου εμφανίζεται κάτω από το όνομα στην κεφαλίδα.",
  },
  "site.mobileBar.enabled": {
    label: "Να εμφανίζεται",
    description:
      "Στις μικρές οθόνες εμφανίζεται στο κάτω μέρος μια μπάρα με κουμπιά για κλήση, κράτηση και οδηγίες πρόσβασης.",
  },
  "site.mobileBar.items": {
    label: "Κουμπιά",
    description:
      "Ποια κουμπιά εμφανίζει η μπάρα γρήγορων ενεργειών. Η «Κλήση» χρησιμοποιεί το τηλέφωνο, το «Ραντεβού» το κουμπί της κεφαλίδας (αλλιώς το DoctorAnytime) και ο «Χάρτης» το Google Maps ή τη διεύθυνση. Ένα κουμπί χωρίς αυτά τα στοιχεία δεν εμφανίζεται.",
  },
  "site.mobileBar.bookLabel.el": {
    label: "Κείμενο κράτησης",
    description:
      "Τι γράφει το κουμπί κράτησης της μπάρας, π.χ. «Ραντεβού». Μία σύντομη λέξη, ώστε κάθε κουμπί να χωρά σε μία γραμμή. Αν μείνει κενό, γράφει «Ραντεβού».",
  },
  "site.mobileBar.bookLabel.en": {
    label: "Κείμενο κράτησης",
    description: "Το κείμενο του κουμπιού κράτησης της μπάρας στα αγγλικά.",
  },
  "site.notFound.body.el": {
    label: "Κείμενο 404",
    description:
      "Το μήνυμα της σελίδας 404 («δεν βρέθηκε») κάτω από τον τίτλο, όταν ο επισκέπτης ανοίξει διεύθυνση που δεν υπάρχει.",
  },
  "site.notFound.body.en": {
    label: "Κείμενο 404",
    description: "Το μήνυμα της σελίδας «δεν βρέθηκε» στα αγγλικά.",
  },
  "site.notFound.title.el": {
    label: "Τίτλος 404",
    description:
      "Ο τίτλος της σελίδας 404 («δεν βρέθηκε») που βλέπει ο επισκέπτης όταν ανοίξει διεύθυνση που δεν υπάρχει.",
  },
  "site.notFound.title.en": {
    label: "Τίτλος 404",
    description: "Ο τίτλος της σελίδας «δεν βρέθηκε» στα αγγλικά.",
  },
  "site.serviceNote.el": {
    label: "Σημείωση υπηρεσιών",
    description:
      "Μία σύντομη σημείωση στο τέλος της σελίδας κάθε υπηρεσίας, π.χ. ότι το κείμενο είναι ενημερωτικό και δεν αντικαθιστά την ιατρική εξέταση. Χρειάζεται την έγκριση του ιατρού. Αν μείνει κενό, δεν εμφανίζεται.",
  },
  "site.serviceNote.en": {
    label: "Σημείωση υπηρεσιών",
    description: "Η σημείωση στα αγγλικά.",
  },
  "site.showLinks": {
    label: "Εμφάνιση συνδέσμων",
    description:
      "Αν το απενεργοποιήσετε, ο ιστότοπος κρύβει τους συνδέσμους προς τα κοινωνικά δίκτυα, τους καταλόγους (Google, DoctorAnytime, Χρυσός Οδηγός, Vrisko) και τις κριτικές. Το τηλέφωνο, το WhatsApp, το Viber, το κλείσιμο ραντεβού και οι οδηγίες πρόσβασης μένουν. Οι σύνδεσμοι δεν σβήνονται: ανοίγοντάς το ξανά, ξαναφαίνονται.",
  },

  // --- theme (fonts, text styles, color tokens; plan 26) --------------------
  "theme.baseFontSize": {
    label: "Μέγεθος κειμένου",
    description:
      "Το μέγεθος όλων των κειμένων, ως ποσοστό (%) του κανονικού μεγέθους του προγράμματος περιήγησης, π.χ. 106,25 για λίγο μεγαλύτερα γράμματα. Αν μείνει κενό, ισχύει το κανονικό.",
  },
  "theme.fonts.fallback": {
    label: "Εναλλακτική γραμματοσειρά",
    description: "Οι γραμματοσειρές που χρησιμοποιούνται αν η κύρια δεν φορτώσει, π.χ. Georgia, serif.",
  },
  "theme.fonts.family": {
    label: "Όνομα γραμματοσειράς",
    description: "Το όνομα της γραμματοσειράς.",
  },
  "theme.fonts.source": {
    label: "Προέλευση γραμματοσειράς",
    description: "Αν προέρχεται από Google Fonts, δικό σας αρχείο ή γραμματοσειρά συστήματος.",
  },
  "theme.fonts.url": {
    label: "Αρχείο γραμματοσειράς",
    description: "Χρησιμοποιείται μόνο όταν η προέλευση είναι δικό σας αρχείο.",
  },
  "theme.fonts.weights": {
    label: "Διαθέσιμα πάχη",
    description:
      "Τα πάχη γραμματοσειράς (π.χ. 300, 400, 700) που φορτώνονται για αυτή τη γραμματοσειρά. Είναι απαραίτητα για γραμματοσειρές Google που δεν είναι «μεταβλητές» — αλλιώς η δημοσίευση του ιστότοπου αποτυγχάνει.",
  },
  "theme.letterCase": {
    label: "Κεφαλαία γράμματα",
    description:
      "Ποιες ομάδες κειμένου (τίτλοι, μενού, κουμπιά, ετικέτες) ο ιστότοπος δείχνει με κεφαλαία και ποιες με πεζά. Χωρίς ρύθμιση, όλες με κεφαλαία.",
  },
  "theme.letterCase.buttons": {
    label: "Κουμπιά",
    description: "Τα στρογγυλά κουμπιά (π.χ. για ραντεβού): κεφαλαία ή πεζά.",
  },
  "theme.letterCase.labels": {
    label: "Μικρές ετικέτες",
    description: "Τα μικρά κείμενα πάνω από τους τίτλους, στο υποσέλιδο και στις κάρτες: κεφαλαία ή πεζά.",
  },
  "theme.letterCase.menu": {
    label: "Μενού",
    description: "Οι σύνδεσμοι του μενού: κεφαλαία ή πεζά.",
  },
  "theme.letterCase.titles": {
    label: "Τίτλοι",
    description: "Οι μεγάλοι τίτλοι ενοτήτων: κεφαλαία ή πεζά.",
  },
  "theme.siteStyle": {
    label: "Ύφος ιστότοπου",
    description: "Αλλάζει μαζί την πρώτη οθόνη, το μενού και την εμφάνιση των ενοτήτων. Κείμενα, φωτογραφίες, χρώματα και γραμματοσειρές μένουν ίδια. Το «Κλασικό» δίνει την πρώτη οθόνη της μηχανής: μια διάταξη που είχατε διαλέξει πριν από άλλο ύφος (π.χ. κεντραρισμένη) γυρίζει μόνο με «Αναίρεση».",
  },
  "theme.reading": {
    label: "Ανάγνωση κειμένου",
    description:
      "«Άνετη ανάγνωση» κάνει το κείμενο πιο εύκολο στην ανάγνωση: γράμματα τουλάχιστον 18 px και έως περίπου 66 γράμματα ανά γραμμή. Χωρίς ρύθμιση, τα σημερινά μεγέθη.",
  },
  "theme.motion": {
    label: "Κίνηση",
    description: "Πόση κίνηση έχει ο ιστότοπος καθώς κυλάει η σελίδα. Χωρίς ρύθμιση, ο ιστότοπος κρατά την κίνηση που έχει ήδη.",
  },
  "theme.motion.level": {
    label: "Επίπεδο κίνησης",
    description: "Καμία κίνηση, ήρεμη ή ζωντανή. Όποιος έχει ζητήσει λιγότερη κίνηση από τη συσκευή του δεν βλέπει καμία, όποιο επίπεδο κι αν επιλεγεί.",
  },
  "theme.motion.enterExtra": {
    label: "Επιπλέον χρόνος εισόδου",
    description: "Χιλιοστά του δευτερολέπτου (0 έως 1000, ανά 50) που προστίθενται στη διάρκεια κάθε εισόδου που δεν έχει δική της διάρκεια. Χωρίς ρύθμιση, καμία προσθήκη.",
  },
  "theme.sections": {
    label: "Όψη ενοτήτων",
    description: "Φόντο που ξεχωρίζει τις ενότητες της σελίδας και εστίαση στην κύλιση. Χωρίς ρύθμιση, οι ενότητες μένουν όπως ήταν.",
  },
  "theme.sections.background": {
    label: "Φόντο ενοτήτων",
    description: "Μια λωρίδα χρώματος πίσω από κάθε ενότητα. Οι ενότητες με δικό τους φόντο το σβήνουν απαλά στα άκρα του· η κεφαλίδα δεν αλλάζει.",
  },
  "theme.sections.background.pattern": {
    label: "Τρόπος",
    description: "Εναλλαγή: οι ενότητες παίρνουν με τη σειρά τα χρώματα. Ροή: κάθε ενότητα περνά από το χρώμα της στο επόμενο, σαν μία μεγάλη διαβάθμιση.",
  },
  "theme.sections.background.colors": {
    label: "Χρώματα ενοτήτων",
    description: "Από ένα έως τρία χρώματα του ιστότοπου (φόντο σελίδας, επιφάνεια, δευτερεύον, ήπιο).",
  },
  "theme.sections.background.edge": {
    label: "Όριο ανάμεσα στις ενότητες",
    description: "Απαλό: τα χρώματα δύο ενοτήτων ανακατεύονται σε μια ζώνη γύρω από το όριο, χωρίς γραμμή. Καθαρό: σταθερή λωρίδα. Φύλλο: κάθε ενότητα μπαίνει λίγο πάνω στην προηγούμενη, με μεγάλες στρογγυλές γωνίες επάνω.",
  },
  "theme.sections.background.tint": {
    label: "Ένταση απόχρωσης",
    description: "Πόσο από το χρώμα του ιστότοπου μπαίνει στην απόχρωση: Ήπια, Μέτρια ή Έντονη. Χωρίς ρύθμιση, Ήπια. Φαίνεται μόνο όταν κάποιο χρώμα ενότητας είναι η απόχρωση.",
  },
  "theme.sections.background.tintPercent": {
    label: "Ένταση απόχρωσης (ακριβής)",
    description: "Το ακριβές ποσοστό του χρώματος του ιστότοπου μέσα στην απόχρωση, από 0% ως 40%. Αντικαθιστά την επιλογή Ήπια, Μέτρια ή Έντονη. Χωρίς ρύθμιση, ισχύει η επιλογή.",
  },
  "theme.sections.background.blendLength": {
    label: "Μήκος μετάβασης",
    description: "Πόσο μακριά από το όριο δύο ενοτήτων ανακατεύονται τα χρώματά τους, από 20 έως 300 px. Χωρίς ρύθμιση, 180 px. Ισχύει μόνο στο απαλό όριο της εναλλαγής χρωμάτων.",
  },
  "theme.sections.focusFloor": {
    label: "Ελάχιστη ορατότητα",
    description: "Πόσο ορατό μένει το ξεθωριασμένο περιεχόμενο, από 0% ως 90%. Χωρίς ρύθμιση, ισχύει η ένταση της εστίασης (ήπια 40%, έντονη 20%). Φαίνεται μόνο όταν η εστίαση είναι ενεργή.",
  },
  "theme.sections.focusReach": {
    label: "Απόσταση εξασθένισης",
    description: "Σε ποια απόσταση από το μέσο της ορατής οθόνης το περιεχόμενο φτάνει στην ελάχιστη ορατότητα, από 10% ως 50% του ύψους της. Χωρίς ρύθμιση, ισχύει η ένταση της εστίασης (ήπια 50%, έντονη 33%). Φαίνεται μόνο όταν η εστίαση είναι ενεργή.",
  },
  "theme.sections.focus": {
    label: "Εστίαση στην κύλιση",
    description: "Κάθε στοιχείο (τίτλος, κείμενο, κάρτα, εικόνα, κουμπιά) ξεθωριάζει ανάλογα με τη δική του θέση: αυτό που βρίσκεται στο μέσο της οθόνης, κάτω από το μενού, φαίνεται πλήρως, των άλλων ξεθωριάζει ομαλά ως το 40% στα άκρα της οθόνης, πάνω και κάτω, ενώ το φόντο και το μενού δεν ξεθωριάζουν ποτέ. Δεν ισχύει όταν ο επισκέπτης έχει ζητήσει λιγότερη κίνηση.",
  },
  "theme.sections.focusStrength": {
    label: "Ένταση εστίασης",
    description: "Ήπια: το περιεχόμενο των άλλων στοιχείων ξεθωριάζει ως το 40% στα άκρα της οθόνης. Έντονη: ως το 20%, και φτάνει εκεί ήδη στο ένα τρίτο του ύψους της ορατής οθόνης από το μέσο. Χωρίς ρύθμιση, Ήπια. Φαίνεται μόνο όταν η εστίαση είναι ενεργή.",
  },
  "theme.motion.components": {
    label: "Κίνηση ανά είδος στοιχείου",
    description: "Κίνηση που παίρνουν όλα τα κουμπιά, όλες οι κάρτες, όλες οι εικόνες ή όλα τα εικονίδια του ιστότοπου. Χωρίς ρύθμιση, κρατούν όποια κίνηση έχουν ήδη.",
  },
  "theme.motion.components.button": {
    label: "Κουμπιά",
    description: "Η κίνηση όλων των κουμπιών των ενοτήτων.",
  },
  ...animationLabels("theme.motion.components.button", ["hover", "play", "follow", "reducedMotion"]),
  "theme.motion.components.card": {
    label: "Κάρτες",
    description: "Η κίνηση όλων των καρτών που είναι σύνδεσμοι.",
  },
  ...animationLabels("theme.motion.components.card", ["hover", "play", "follow", "reducedMotion"]),
  "theme.motion.components.image": {
    label: "Εικόνες",
    description: "Η κίνηση όλων των εικόνων των ενοτήτων.",
  },
  ...animationLabels("theme.motion.components.image", ["hover", "play", "follow", "reducedMotion"]),
  "theme.motion.components.icon": {
    label: "Εικονίδια",
    description: "Η κίνηση των εικονιδίων μέσα σε κουμπιά και κάρτες που πατιούνται.",
  },
  ...animationLabels("theme.motion.components.icon", ["hover", "play", "follow", "reducedMotion"]),
  "theme.shape": {
    label: "Στρογγυλότητα",
    description: "Πόσο στρογγυλά είναι τα κουτιά και οι κάρτες, τα κουμπιά και η μπάρα του μενού. Χωρίς ρύθμιση, ο ιστότοπος κρατά την εμφάνιση που έχει ήδη.",
  },
  "theme.shape.buttons": {
    label: "Κουμπιά",
    description: "Το σχήμα των κουμπιών: με στρογγυλά άκρα ή με απαλές γωνίες.",
  },
  "theme.shape.corners": {
    label: "Γωνίες",
    description: "Οι γωνίες των κουτιών και των καρτών: τετράγωνες, κανονικές, απαλές ή στρογγυλές.",
  },
  "theme.shape.menuBar": {
    label: "Μπάρα μενού",
    description: "Η μπάρα του μενού: σε όλο το πλάτος ή αιωρούμενη με στρογγυλεμένες άκρες.",
  },
  "theme.textStyles.colorToken": {
    label: "Χρώμα κειμένου",
    description: "Ποιο χρώμα από την παλέτα του ιστότοπου χρησιμοποιεί αυτό το στυλ κειμένου. Αν μείνει κενό, το στυλ δεν αλλάζει το χρώμα.",
  },
  "theme.textStyles.fontRef": {
    label: "Γραμματοσειρά",
    description: "Ποια από τις παραπάνω γραμματοσειρές χρησιμοποιεί αυτό το στυλ κειμένου.",
  },
  "theme.textStyles.letterSpacing": {
    label: "Απόσταση γραμμάτων",
    description: "Η απόσταση μεταξύ των γραμμάτων, σε em (π.χ. 0,1). Με 0 (η προεπιλογή) το στοιχείο κρατά τη δική του απόσταση.",
  },
  "theme.textStyles.lineHeight": {
    label: "Ύψος γραμμής",
    description: "Το ύψος γραμμής του κειμένου. Αν μείνει κενό, το στυλ δεν το αλλάζει.",
  },
  "theme.textStyles.sizeRem.desktop": {
    label: "Μέγεθος (υπολογιστής)",
    description: "Το μέγεθος γραμματοσειράς σε οθόνη υπολογιστή. Αν δεν οριστεί μέγεθος, το στυλ δεν το αλλάζει.",
  },
  "theme.textStyles.sizeRem.mobile": {
    label: "Μέγεθος (κινητό)",
    description: "Το μέγεθος γραμματοσειράς σε κινητό. Αν δεν οριστεί μέγεθος, το στυλ δεν το αλλάζει.",
  },
  "theme.textStyles.sizeRem.tablet": {
    label: "Μέγεθος (tablet)",
    description: "Το μέγεθος γραμματοσειράς σε tablet. Αν δεν οριστεί μέγεθος, το στυλ δεν το αλλάζει.",
  },
  "theme.textStyles.weight": {
    label: "Πάχος γραμματοσειράς",
    description: "Το πάχος (βαρύτητα) της γραμματοσειράς.",
  },
  "theme.tokens.dark": {
    label: "Σκούρο χρώμα",
    description: "Η τιμή αυτού του χρώματος όταν ο επισκέπτης χρησιμοποιεί σκούρο θέμα.",
  },
  "theme.tokens.light": {
    label: "Φωτεινό χρώμα",
    description: "Η τιμή αυτού του χρώματος όταν ο επισκέπτης χρησιμοποιεί φωτεινό θέμα.",
  },

  // --- translationReview (machine translations waiting to be checked — p27-04; no form draws them, the
  // marker under each bilingual field does) ---
  "translationReview.el": {
    label: "Ελληνικό κείμενο",
    description: "Το ελληνικό κείμενο ενός πεδίου που μεταφράστηκε αυτόματα.",
  },
  "translationReview.en": {
    label: "Αυτόματη μετάφραση",
    description: "Τα αγγλικά που έγραψε η αυτόματη μετάφραση και δεν έχουν ελεγχθεί ακόμη.",
  },

  // --- unassigned (holding pen for content a template switch couldn't
  // place — plan 26 §3.3; same SectionEntry shape as pages.sections above,
  // labeled separately so an operator never mistakes it for a live page) ---
  "unassigned.$ref": {
    label: "Κοινή ενότητα",
    description: "Ποια κοινή ενότητα αντιστοιχεί σε αυτό το μη τοποθετημένο περιεχόμενο.",
  },
  "unassigned.hidden": {
    label: "Κρυφή ενότητα",
    description:
      "Μη τοποθετημένο περιεχόμενο: αν είναι ενεργό, η ενότητα μένει κρυφή και όταν την τοποθετήσετε σε μια σελίδα. Το περιεχόμενό της δεν χάνεται.",
  },
  "unassigned.animation": {
    label: "Κίνηση ενότητας",
    description: "Η κίνηση αυτής της ενότητας: πώς εμφανίζεται και τι ακολουθούν τα στοιχεία μέσα της. Χωρίς ρύθμιση, ακολουθεί την κίνηση του ιστότοπου.",
  },
  ...animationLabels("unassigned.animation", ["enter", "reducedMotion"]),
  "unassigned.mode": {
    label: "Σύνδεση ενότητας",
    description:
      "Μη τοποθετημένο περιεχόμενο: αν οι αλλαγές στην κοινή ενότητα το ενημερώνουν αυτόματα, ή αν έχει ανεξάρτητο περιεχόμενο.",
  },
  "unassigned.props": {
    label: "Ρυθμίσεις ενότητας",
    description: "Περιεχόμενο από το προηγούμενο πρότυπο που δεν έχει ακόμη τοποθετηθεί σε καμία σελίδα.",
  },
  "unassigned.type": {
    label: "Τύπος ενότητας",
    description: "Το είδος αυτού του μη τοποθετημένου περιεχομένου.",
  },
};

/** `{type: {path: label}}` → `{"sections.<type>.<path>": label}`, the keys `fieldMeta()` looks up. */
function flattenSectionLabels(labels: Record<string, Record<string, EditorLabel>>): Record<string, EditorLabel> {
  const out: Record<string, EditorLabel> = {};
  for (const [type, props] of Object.entries(labels)) {
    for (const [path, label] of Object.entries(props)) out[`sections.${type}.${path}`] = label;
  }
  return out;
}

/**
 * Every registry section type's prop labels, keyed type → path, exactly as the field specs declare them (plan 34,
 * DESIGN §3.4): a `sections.*` label is written nowhere but in a spec. A section's `props` is one leaf
 * (`pages.sections.props`) to `lint:editor-labels`, so the spec-walk tests check these instead. Registry types
 * only (`section-registry.test.ts` requires every key to be a registry type). The «Σύνθεση» type also labels its
 * parts' fields, as `<kind>.<name>` (`partFieldLabels`): its tree editor draws them at `sections.parts.<kind>.<name>`.
 */
export const sectionPropLabels: Record<string, Record<string, EditorLabel>> = { ...specLabelMap(FIELD_SPECS), parts: partFieldLabels() };

/**
 * Every label the editor looks up by path (`fieldMeta()`): the schema leaves, then the section props of
 * `sectionPropLabels` as `sections.<type>.<path>`.
 */
export const editorLabels: Record<string, EditorLabel> = {
  ...SCHEMA_LABELS,
  ...flattenSectionLabels(sectionPropLabels),
};
