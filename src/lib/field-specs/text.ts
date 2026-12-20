import type { SpecMap, VariantOption } from "../field-spec";
import {
  CONTACT_DETAILS_LAYOUTS,
  NEWSLETTER_STYLES,
  PROSE_WIDTHS,
  resolveContactDetailsLayout,
  resolveNewsletterStyle,
  resolveProseWidth,
  type ContactDetailsLayout,
  type NewsletterStyle,
  type ProseWidth,
} from "../text-variants";
import { headingFields, image, text, title, variantOptions } from "./builders";

/**
 * Field specs of the text group (plan 34, DESIGN §3.4/§7): prose, newsletter, contact-details, contact-form, legal, cal-booking.
 * One map per group so parallel packages never edit the same file.
 */
/** The prose widths' choices, in `PROSE_WIDTHS` order (a keyword added there without an entry here fails `tsc`). */
const PROSE_WIDTH_OPTIONS: Record<ProseWidth, Omit<VariantOption, "value">> = {
  narrow: {
    label: "Στενή στήλη",
    schematic: [
      [30, 14, 40, 8, "text"],
      [30, 30, 40, 4, "line"],
      [30, 38, 40, 4, "line"],
      [30, 46, 40, 4, "line"],
      [30, 58, 40, 4, "line"],
      [30, 66, 30, 4, "line"],
    ],
  },
  wide: {
    label: "Φαρδιά στήλη",
    schematic: [
      [12, 14, 76, 8, "text"],
      [12, 30, 76, 4, "line"],
      [12, 38, 76, 4, "line"],
      [12, 46, 76, 4, "line"],
      [12, 58, 76, 4, "line"],
      [12, 66, 56, 4, "line"],
    ],
  },
  statement: {
    label: "Δήλωση",
    schematic: [
      [20, 30, 60, 10, "text"],
      [25, 46, 50, 10, "text"],
      [32, 62, 36, 10, "text"],
    ],
  },
  split: {
    label: "Τίτλος αριστερά",
    schematic: [
      [6, 20, 30, 10, "text"],
      [44, 20, 50, 8, "line"],
      [44, 34, 50, 8, "line"],
      [44, 48, 50, 8, "line"],
      [44, 66, 20, 10, "block"],
    ],
  },
};

/** The newsletter's styles, in `NEWSLETTER_STYLES` order. */
const NEWSLETTER_STYLE_OPTIONS: Record<NewsletterStyle, Omit<VariantOption, "value">> = {
  plain: {
    label: "Απλό",
    schematic: [
      [30, 20, 40, 10, "text"],
      [30, 40, 40, 10, "line"],
      [30, 56, 40, 10, "block"],
      [30, 72, 40, 4, "line"],
    ],
  },
  card: {
    label: "Κάρτα",
    schematic: [
      [22, 10, 56, 80, "block"],
      [30, 20, 40, 10, "text"],
      [30, 40, 40, 10, "line"],
      [30, 56, 40, 10, "block"],
      [30, 72, 40, 4, "line"],
    ],
  },
};

/** The contact details' layouts, in `CONTACT_DETAILS_LAYOUTS` order. */
const CONTACT_DETAILS_LAYOUT_OPTIONS: Record<ContactDetailsLayout, Omit<VariantOption, "value">> = {
  cards: {
    label: "Κάρτες",
    schematic: [
      [25, 8, 50, 10, "text"],
      [20, 30, 28, 24, "block"],
      [52, 30, 28, 24, "block"],
      [20, 62, 28, 24, "block"],
      [52, 62, 28, 24, "block"],
    ],
  },
  "split-with-map": {
    label: "Με χάρτη",
    schematic: [
      [25, 8, 50, 10, "text"],
      [6, 28, 40, 14, "block"],
      [6, 46, 40, 14, "block"],
      [6, 64, 40, 14, "block"],
      [54, 28, 40, 60, "image"],
    ],
  },
  opening: {
    label: "Άνοιγμα με φωτογραφία",
    schematic: [
      [4, 10, 44, 50, "block"],
      [8, 20, 30, 6, "text"],
      [8, 32, 24, 4, "line"],
      [8, 44, 18, 8, "block"],
      [52, 10, 44, 50, "image"],
      [4, 66, 44, 26, "block"],
      [52, 66, 44, 26, "block"],
    ],
  },
};

/** The fields only the contact page's opening draws (the other layouts keep the values but do not offer them). */
const OPENING_ONLY = { variants: ["opening"] };

export const TEXT_SPECS: SpecMap = {
  prose: {
    type: "prose",
    variant: {
      name: "width",
      label: "Πλάτος κειμένου",
      description: "Διαλέξτε το πλάτος του κειμένου.",
      more:
        "Στενή στήλη: το κείμενο σε άνετο πλάτος ανάγνωσης, κατάλληλο για μεγάλα κείμενα. Φαρδιά στήλη: το κείμενο απλώνεται σε μεγαλύτερο πλάτος στις μεγάλες οθόνες· στο κινητό οι δύο επιλογές δείχνουν ίδιες. Δήλωση: μία σύντομη παράγραφος με μεγάλα γράμματα, στο κέντρο, για μια φράση για το πώς δουλεύει το ιατρείο· ένα μεγαλύτερο κείμενο εμφανίζεται όπως στη στενή στήλη. Τίτλος αριστερά: ο τίτλος σε αριστερή στήλη, το κείμενο και ένα κουμπί δεξιά· στο κινητό ο τίτλος μπαίνει πρώτος.",
      options: variantOptions(PROSE_WIDTH_OPTIONS, PROSE_WIDTHS),
      default: resolveProseWidth(undefined),
    },
    fields: [
      {
        name: "heading",
        kind: "text",
        localized: true,
        label: "Τίτλος",
        description: "Τίτλος πάνω από το κείμενο. Αν μείνει κενός, δεν εμφανίζεται.",
      },
      {
        name: "body",
        kind: "text",
        localized: true,
        multiline: true,
        rich: true,
        label: "Κείμενο",
        description: "Το κείμενο της ενότητας. Μια κενή γραμμή ανάμεσα σε δύο κομμάτια τα χωρίζει σε παραγράφους.",
      },
      // «Τίτλος αριστερά» only (RS-UI-V10).
      {
        name: "linkLabel",
        kind: "text",
        localized: true,
        label: "Κείμενο κουμπιού",
        description:
          "Το κείμενο ενός κουμπιού κάτω από το κείμενο, π.χ. «Πλήρες βιογραφικό». Εμφανίζεται μόνο μαζί με τη «Διεύθυνση κουμπιού»· αν μείνει κενό, το κουμπί δεν εμφανίζεται.",
        showIf: { variants: ["split"] },
      },
      {
        name: "linkHref",
        kind: "text",
        localized: false,
        pageLink: true,
        label: "Διεύθυνση κουμπιού",
        description:
          "Πού οδηγεί το κουμπί: διαλέξτε μια σελίδα του ιστότοπου ή «Εξωτερικός σύνδεσμος» για μια διεύθυνση που γράφετε εσείς. Αν μείνει «— καμία —», το κουμπί δεν εμφανίζεται.",
        showIf: { variants: ["split"] },
      },
    ],
    defaults: {
      body: {
        el: "Γράψτε εδώ το κείμενό σας. Μια κενή γραμμή ξεκινά νέα παράγραφο.",
        en: "Write your text here. A blank line starts a new paragraph.",
      },
    },
  },
  "contact-details": {
    type: "contact-details",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πώς εμφανίζονται τα στοιχεία επικοινωνίας.",
      more:
        "Κάρτες: η διεύθυνση, το τηλέφωνο, το ωράριο και η στάθμευση σε κάρτες, δύο σε κάθε σειρά. Με χάρτη: οι κάρτες αριστερά και ο χάρτης Google δεξιά· στο κινητό ο χάρτης εμφανίζεται κάτω από τις κάρτες. Ο χάρτης φορτώνει μόνο αφού ο επισκέπτης πατήσει «Φόρτωση χάρτη», εκτός αν είναι ανενεργή η «Φόρτωση με κλικ». Ο χάρτης παίρνει τη διεύθυνση από «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο». Άνοιγμα με φωτογραφία: στην αρχή της σελίδας ένα πλαίσιο στο σκούρο χρώμα του ιστότοπου με τον τίτλο, το κείμενο και τα κουμπιά κλήσης και μηνυμάτων, δίπλα σε μια φωτογραφία· στο κινητό η φωτογραφία πρώτα. Οι κάρτες ακολουθούν από κάτω.",
      options: variantOptions(CONTACT_DETAILS_LAYOUT_OPTIONS, CONTACT_DETAILS_LAYOUTS),
      default: resolveContactDetailsLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος. Αν μείνει κενή, δεν εμφανίζεται.",
        "Ο μεγάλος τίτλος της σελίδας επικοινωνίας. Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος, σε μέγεθος τίτλου.",
      ),
      {
        name: "intro",
        kind: "text",
        localized: true,
        label: "Πρόλογος",
        description: "Η σύντομη πρόταση κάτω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
      },
      // «Άνοιγμα με φωτογραφία» only (RS-UI-S17).
      { ...image("photo", "Φωτογραφία", "Μια ήρεμη φωτογραφία του ιατρείου δίπλα στο πλαίσιο."), showIf: OPENING_ONLY },
      { ...text("photoAlt", "Περιγραφή φωτογραφίας", "Σύντομη περιγραφή της φωτογραφίας για όσους δεν τη βλέπουν. Αν μείνει κενή, η φωτογραφία θεωρείται διακοσμητική."), showIf: OPENING_ONLY },
      {
        name: "addressTitle",
        kind: "text",
        localized: true,
        label: "Τίτλος διεύθυνσης",
        description:
          "Ο τίτλος πάνω από τη διεύθυνση. Η διεύθυνση και ο σύνδεσμος οδηγιών προέρχονται από τα στοιχεία επικοινωνίας του ιατρείου.",
      },
      {
        name: "phoneTitle",
        kind: "text",
        localized: true,
        label: "Τίτλος τηλεφώνου",
        description: "Ο τίτλος πάνω από το τηλέφωνο. Το τηλέφωνο προέρχεται από τα στοιχεία επικοινωνίας του ιατρείου.",
      },
      {
        name: "hoursTitle",
        kind: "text",
        localized: true,
        label: "Τίτλος ωραρίου",
        description: "Ο τίτλος πάνω από το ωράριο. Οι ώρες προέρχονται από το ωράριο λειτουργίας του ιατρείου.",
      },
      {
        name: "parkingTitle",
        kind: "text",
        localized: true,
        label: "Τίτλος στάθμευσης",
        description: "Ο τίτλος πάνω από το κείμενο για τη στάθμευση.",
      },
      {
        name: "parkingBody",
        kind: "text",
        localized: true,
        multiline: true,
        label: "Κείμενο στάθμευσης",
        description:
          "Οδηγίες για τη στάθμευση. Αν μείνει κενό (και στις δύο γλώσσες), ολόκληρη η κάρτα στάθμευσης δεν εμφανίζεται.",
      },
      {
        name: "requireConsent",
        kind: "toggle",
        // On by default (`splitMapLoadsOnDemand`): no request to Google before the visitor asks (UXF2-B6-D review).
        default: true,
        showIf: { variants: ["split-with-map"] },
        label: "Φόρτωση με κλικ",
        description:
          "Όσο είναι ενεργό (η προεπιλογή), ο χάρτης φορτώνεται μόνο αφού ο επισκέπτης πατήσει «Φόρτωση χάρτη». Ανενεργό, ο χάρτης φορτώνεται μόνος του όταν ο επισκέπτης φτάσει σε αυτόν και η Google λαμβάνει τη διεύθυνση IP του· τότε πρέπει να το αναφέρουν η πολιτική απορρήτου και η πολιτική cookies του ιστότοπου.",
      },
    ],
    defaults: {
      kicker: { el: "Επικοινωνία", en: "Contact" },
      title: { el: "Πώς θα μας βρείτε", en: "How to find us" },
      addressTitle: { el: "Διεύθυνση", en: "Address" },
      phoneTitle: { el: "Τηλέφωνο", en: "Phone" },
      hoursTitle: { el: "Ώρες λειτουργίας", en: "Opening hours" },
      parkingTitle: { el: "Στάθμευση", en: "Parking" },
    },
    data: {
      note: "Η διεύθυνση, το τηλέφωνο και το ωράριο είναι κοινά για όλο τον ιστότοπο.",
      source: "contact",
    },
  },
  "contact-form": {
    type: "contact-form",
    fields: [
      title("Ο τίτλος πάνω από τη φόρμα, π.χ. «Στείλτε μας μήνυμα». Αν μείνει κενός, δεν εμφανίζεται."),
      {
        name: "intro",
        kind: "text",
        localized: true,
        label: "Πρόλογος",
        description: "Η σύντομη πρόταση κάτω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
      },
      {
        name: "consentText",
        kind: "text",
        localized: true,
        multiline: true,
        label: "Κείμενο συγκατάθεσης",
        description:
          "Εμφανίζεται δίπλα στο πλαίσιο συγκατάθεσης, πριν τον σύνδεσμο «Πολιτική Απορρήτου». Αν η φόρμα δεν έχει υποχρεωτικό πλαίσιο συγκατάθεσης, εμφανίζεται ως σημείωση πάνω από το κουμπί αποστολής.",
      },
      {
        name: "disabledNotice",
        kind: "text",
        localized: true,
        multiline: true,
        label: "Μήνυμα κλειστής φόρμας",
        description:
          "Εμφανίζεται στη θέση της φόρμας όσο η αποστολή φορμών δεν έχει ενεργοποιηθεί, μαζί με το τηλέφωνο και το email του ιατρείου. Αν μείνει κενό, εμφανίζεται ένα γενικό μήνυμα.",
      },
      {
        name: "formId",
        kind: "form-id",
        label: "Ποια φόρμα",
        description:
          "Το αναγνωριστικό από τη λίστα «Φόρμες». Αν μείνει κενό, χρησιμοποιείται η φόρμα «contact». Αν δεν υπάρχει φόρμα με αυτό το αναγνωριστικό, η ενότητα δεν εμφανίζεται.",
      },
    ],
    defaults: {
      title: { el: "Στείλτε μας μήνυμα", en: "Send us a message" },
      consentText: {
        el: "Συναινώ να χρησιμοποιηθούν τα στοιχεία μου μόνο για να απαντηθεί το μήνυμά μου.",
        en: "I consent to my details being used only to answer my message.",
      },
      formId: "contact",
    },
  },
  newsletter: {
    type: "newsletter",
    variant: {
      name: "style",
      label: "Εμφάνιση φόρμας",
      description: "Διαλέξτε πώς εμφανίζεται η εγγραφή.",
      more:
        "Απλό: ο τίτλος και η φόρμα εγγραφής πάνω στο φόντο της σελίδας. Κάρτα: ο τίτλος και η φόρμα μέσα σε ένα πλαίσιο με απαλό φόντο, ώστε η εγγραφή να ξεχωρίζει από τα γύρω κείμενα.",
      options: variantOptions(NEWSLETTER_STYLE_OPTIONS, NEWSLETTER_STYLES),
      default: resolveNewsletterStyle(undefined),
    },
    fields: [
      title("Ο τίτλος πάνω από τη φόρμα εγγραφής. Αν μείνει κενός, δεν εμφανίζεται."),
      {
        // The prop this section read before it was named `title`; `resolveSections` still reads it for a language
        // whose `title` is empty. Drawn only for a section that stores it, so its text can be seen and moved to «Τίτλος».
        name: "heading",
        kind: "text",
        localized: true,
        showIf: { stored: true },
        label: "Παλιός τίτλος",
        description:
          "Ο τίτλος όπως τον αποθήκευε μια παλαιότερη έκδοση. Ισχύει σε κάθε γλώσσα όσο το πεδίο «Τίτλος» εκείνης της γλώσσας είναι κενό· μόλις γράψετε εκεί, ισχύει το «Τίτλος». Γράψτε τον τίτλο στο πεδίο «Τίτλος».",
      },
      {
        name: "consentText",
        kind: "text",
        localized: true,
        label: "Κείμενο συγκατάθεσης",
        description:
          "Η πρόταση κάτω από το πεδίο του email, πριν από τον σύνδεσμο «Πολιτική Απορρήτου», ο οποίος εμφανίζεται πάντα. Αν μείνει κενό, εμφανίζεται μια προεπιλεγμένη πρόταση.",
      },
      {
        name: "successMessage",
        kind: "text",
        localized: true,
        // Shown in a message after a successful sign-up, never in the page itself: nothing to click in the canvas.
        inline: false,
        label: "Μήνυμα επιτυχίας",
        description:
          "Το μήνυμα που βλέπει ο επισκέπτης μόλις ολοκληρωθεί η εγγραφή του. Αν μείνει κενό, εμφανίζεται ένα γενικό μήνυμα επιτυχίας.",
      },
    ],
    defaults: {
      title: { el: "Εγγραφή στο ενημερωτικό δελτίο", en: "Subscribe to our newsletter" },
    },
  },
  legal: {
    type: "legal",
    fields: [
      title("Ο τίτλος της σελίδας, π.χ. «Πολιτική Απορρήτου»."),
      {
        name: "lastUpdated",
        kind: "text",
        localized: true,
        label: "Τελευταία ενημέρωση",
        description:
          "Ολόκληρη η γραμμή κάτω από τον τίτλο, π.χ. «Τελευταία ενημέρωση: Ιούλιος 2026». Αν μείνει κενή, δεν εμφανίζεται.",
      },
      {
        name: "sections",
        kind: "list",
        itemLabel: "παράγραφος",
        newItem: { h: { el: "", en: "" }, p: { el: "", en: "" } },
        label: "Παράγραφοι",
        description: "Οι παράγραφοι του κειμένου, κάθε μία με τίτλο και κείμενο, με τη σειρά που εμφανίζονται.",
        fields: [
          {
            name: "h",
            kind: "text",
            localized: true,
            label: "Τίτλος παραγράφου",
            description: "Ο τίτλος αυτής της παραγράφου, π.χ. «Ποια δεδομένα συλλέγουμε».",
          },
          {
            name: "p",
            kind: "text",
            localized: true,
            multiline: true,
            rich: true,
            label: "Κείμενο παραγράφου",
            description: "Το κείμενο αυτής της παραγράφου. Χωρίς μορφοποίηση εμφανίζεται ως μία συνεχής παράγραφος.",
          },
        ],
      },
    ],
    defaults: {
      title: { el: "Γράψτε εδώ τον τίτλο του κειμένου", en: "Write the title of the text here" },
      sections: [
        {
          h: { el: "Τίτλος παραγράφου", en: "Paragraph heading" },
          p: { el: "Γράψτε εδώ το κείμενο της παραγράφου.", en: "Write the text of the paragraph here." },
        },
      ],
    },
  },
  // Reads no props, so it has nothing to draw: the section settings show the note instead (DESIGN §3.4). The
  // picker offers it only once Cal.com is set up, since nothing else renders it. `DataSource` has no value for
  // the booking integration (it has no owner form); "contact" is the group the note sends the owner to.
  "cal-booking": {
    type: "cal-booking",
    fields: [],
    defaults: {},
    data: {
      note: "Η ενότητα δεν έχει δικές της ρυθμίσεις: δείχνει το ημερολόγιο κρατήσεων Cal.com, που συνδέεται κατά την εγκατάσταση του ιστότοπου. Χωρίς αυτή τη σύνδεση η ενότητα δεν εμφανίζεται· το τηλέφωνο και το ωράριο για κρατήσεις βρίσκονται στις «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο».",
      source: "contact",
    },
    pickerRequires: "calcom",
  },
};
