import { CONCERNS_DEFAULT_ICON, CONCERNS_MAX } from "../concerns";
import { FAQ_LAYOUTS, resolveFaqLayout, type FaqLayout } from "../faq";
import type { SpecMap, VariantOption } from "../field-spec";
import { LOGO_STRIP_LAYOUTS, resolveLogoStripLayout, type LogoStripLayout } from "../logo-strip";
import { CTA_BAND_LAYOUTS, resolveCtaBandLayout, type CtaBandLayout } from "../cta-band";
import { NUMBERS_LAYOUTS, NUMBERS_MAX, resolveNumbersLayout, type NumbersLayout } from "../numbers";
import { PART_ICON_NAMES } from "../part-icon-names";
import { PART_ICONS } from "../parts/tokens";
import { resolveStepsLayout, STEPS_LAYOUTS, type StepsLayout } from "../steps";
import { emptyText, headingFields, image, paragraph, richParagraph, sizeFields, text, title, toneFields, variantOptions } from "./builders";

/**
 * Field specs of the added group (plan 34, DESIGN §3.4/§5.3/§7): faq, steps, cta-band, logo-strip, `concerns` (RS-UI-S01) and `numbers` (RS-UI-S04).
 * One map per group so parallel packages never edit the same file. The insert defaults are obvious placeholders
 * («Γράψτε εδώ…»): the content is the owner's, never invented questions, steps or memberships.
 */

// --- faq -------------------------------------------------------------------------------------------

const FAQ_LAYOUT_OPTIONS: Record<FaqLayout, Omit<VariantOption, "value">> = {
  single: {
    label: "Μία στήλη",
    schematic: [
      [30, 8, 40, 8, "text"],
      [15, 26, 70, 8, "line"],
      [15, 40, 70, 8, "line"],
      [15, 54, 70, 8, "line"],
      [15, 68, 70, 8, "line"],
      [15, 82, 70, 8, "line"],
    ],
  },
  grouped: {
    label: "Ομάδες",
    schematic: [
      [30, 6, 40, 8, "text"],
      [15, 22, 30, 6, "block"],
      [15, 32, 70, 7, "line"],
      [15, 43, 70, 7, "line"],
      [15, 58, 30, 6, "block"],
      [15, 68, 70, 7, "line"],
      [15, 79, 70, 7, "line"],
    ],
  },
  "two-column": {
    label: "Δύο στήλες",
    schematic: [
      [30, 8, 40, 8, "text"],
      [6, 28, 41, 8, "line"],
      [53, 28, 41, 8, "line"],
      [6, 44, 41, 8, "line"],
      [53, 44, 41, 8, "line"],
      [6, 60, 41, 8, "line"],
      [53, 60, 41, 8, "line"],
    ],
  },
  open: {
    label: "Όλες ανοιχτές",
    schematic: [
      [10, 12, 50, 6, "text"],
      [10, 22, 80, 4, "line"],
      [10, 28, 70, 4, "line"],
      [10, 42, 46, 6, "text"],
      [10, 52, 80, 4, "line"],
      [10, 58, 64, 4, "line"],
      [10, 72, 52, 6, "text"],
      [10, 82, 78, 4, "line"],
    ],
  },
  tinted: {
    label: "Χρωματιστές γραμμές",
    schematic: [
      [30, 6, 40, 8, "text"],
      [10, 22, 80, 12, "block"],
      [10, 38, 80, 12, "block"],
      [10, 54, 80, 12, "block"],
      [10, 70, 80, 12, "block"],
    ],
  },
};

// --- steps -----------------------------------------------------------------------------------------

const STEPS_LAYOUT_OPTIONS: Record<StepsLayout, Omit<VariantOption, "value">> = {
  horizontal: {
    label: "Στη σειρά",
    schematic: [
      [30, 8, 40, 8, "text"],
      [8, 32, 8, 8, "block"],
      [18, 36, 16, 1, "line"],
      [38, 32, 8, 8, "block"],
      [48, 36, 16, 1, "line"],
      [68, 32, 8, 8, "block"],
      [8, 46, 24, 12, "text"],
      [38, 46, 24, 12, "text"],
      [68, 46, 24, 12, "text"],
    ],
  },
  vertical: {
    label: "Κάθετη χρονογραμμή",
    schematic: [
      [30, 6, 40, 8, "text"],
      [20, 22, 1, 70, "line"],
      [16, 24, 8, 8, "block"],
      [30, 24, 50, 10, "text"],
      [16, 46, 8, 8, "block"],
      [30, 46, 50, 10, "text"],
      [16, 68, 8, 8, "block"],
      [30, 68, 50, 10, "text"],
    ],
  },
  cards: {
    label: "Κάρτες",
    schematic: [
      [30, 8, 40, 8, "text"],
      [6, 28, 27, 40, "block"],
      [37, 28, 27, 40, "block"],
      [68, 28, 27, 40, "block"],
    ],
  },
  numbered: {
    label: "Μεγάλοι αριθμοί",
    schematic: [
      [6, 20, 14, 14, "text"],
      [6, 38, 36, 4, "line"],
      [50, 20, 14, 14, "text"],
      [50, 38, 36, 4, "line"],
      [6, 62, 24, 10, "block"],
      [34, 62, 20, 10, "block"],
    ],
  },
  "photo-cards": {
    label: "Κάρτες με φωτογραφία",
    schematic: [
      [30, 8, 40, 8, "text"],
      [6, 26, 27, 64, "image"],
      [37, 26, 27, 64, "image"],
      [68, 26, 27, 64, "image"],
      [8, 28, 6, 6, "block"],
      [8, 76, 22, 8, "text"],
    ],
  },
};

/** The fields only «Μεγάλοι αριθμοί» draws (the other layouts keep the values but do not offer them). */
const NUMBERED_ONLY = { variants: ["numbered"] };

// --- logo-strip ------------------------------------------------------------------------------------

const LOGO_STRIP_LAYOUT_OPTIONS: Record<LogoStripLayout, Omit<VariantOption, "value">> = {
  "logo-row": {
    label: "Σειρά λογοτύπων",
    schematic: [
      [30, 14, 40, 10, "text"],
      [6, 46, 18, 16, "image"],
      [29, 46, 18, 16, "image"],
      [53, 46, 18, 16, "image"],
      [76, 46, 18, 16, "image"],
    ],
  },
  list: {
    label: "Λίστα ονομάτων",
    schematic: [
      [30, 10, 40, 10, "text"],
      [12, 34, 8, 8, "image"],
      [24, 36, 22, 4, "line"],
      [54, 34, 8, 8, "image"],
      [66, 36, 22, 4, "line"],
      [12, 56, 8, 8, "image"],
      [24, 58, 22, 4, "line"],
      [54, 56, 8, 8, "image"],
      [66, 58, 22, 4, "line"],
    ],
  },
};

// --- cta-band --------------------------------------------------------------------------------------

const CTA_BAND_LAYOUT_OPTIONS: Record<CtaBandLayout, Omit<VariantOption, "value">> = {
  band: {
    label: "Λωρίδα",
    schematic: [
      [25, 26, 50, 10, "text"],
      [20, 42, 60, 8, "line"],
      [30, 60, 18, 10, "block"],
      [52, 60, 18, 10, "block"],
    ],
  },
  photo: {
    label: "Φωτογραφία με φράση",
    schematic: [
      [4, 10, 92, 80, "image"],
      [10, 50, 60, 12, "text"],
      [10, 68, 20, 10, "block"],
    ],
  },
};

// --- numbers ---------------------------------------------------------------------------------------

const NUMBERS_LAYOUT_OPTIONS: Record<NumbersLayout, Omit<VariantOption, "value">> = {
  band: {
    label: "Λωρίδα αριθμών",
    schematic: [
      [6, 30, 18, 16, "text"],
      [30, 30, 18, 16, "text"],
      [54, 30, 18, 16, "text"],
      [78, 30, 18, 16, "text"],
      [6, 54, 18, 5, "line"],
      [30, 54, 18, 5, "line"],
      [54, 54, 18, 5, "line"],
      [78, 54, 18, 5, "line"],
    ],
  },
  flip: {
    label: "Κάρτες με πηγή",
    schematic: [
      [30, 8, 40, 8, "text"],
      [6, 30, 20, 40, "block"],
      [29, 30, 20, 40, "block"],
      [52, 30, 20, 40, "block"],
      [75, 30, 20, 40, "block"],
    ],
  },
};

export const ADDED_SPECS: SpecMap = {
  faq: {
    type: "faq",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πώς εμφανίζονται οι ερωτήσεις.",
      more:
        "Μία στήλη: όλες οι ερωτήσεις η μία κάτω από την άλλη. Ομάδες: οι ερωτήσεις με την ίδια «Ομάδα» μπαίνουν κάτω από έναν κοινό τίτλο. Δύο στήλες: οι ερωτήσεις μοιράζονται σε δύο στήλες στις μεγάλες οθόνες. Όλες ανοιχτές: κάθε ερώτηση με έντονα γράμματα και η απάντησή της ολόκληρη από κάτω, χωρίς άνοιγμα και κλείσιμο. Χρωματιστές γραμμές: κάθε ερώτηση σε μια γραμμή με δικό της απαλό χρώμα, από τα χρώματα του ιστότοπου· με ένα πάτημα ανοίγει και δείχνει την απάντηση και, αν υπάρχει, μια μικρή φωτογραφία.",
      options: variantOptions(FAQ_LAYOUT_OPTIONS, FAQ_LAYOUTS),
      default: resolveFaqLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Ερωτήσεις» και «Συχνές ερωτήσεις». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος της ενότητας, π.χ. «Συχνές ερωτήσεις». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.",
        "Η σύντομη πρόταση κάτω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
      ),
      {
        name: "items",
        kind: "list",
        itemLabel: "ερώτηση",
        newItem: { q: { el: "", en: "" }, a: { el: "", en: "" }, group: null, image: null },
        label: "Ερωτήσεις",
        description:
          "Οι ερωτήσεις με τη σειρά που εμφανίζονται. Ο επισκέπτης πατά μια ερώτηση για να δει την απάντηση. Μια ερώτηση χωρίς κείμενο ή χωρίς απάντηση δεν εμφανίζεται· χωρίς καμία ερώτηση, η ενότητα δεν εμφανίζεται.",
        fields: [
          text("q", "Ερώτηση", "Η ερώτηση όπως θα τη διατύπωνε ένας ασθενής, π.χ. «Χρειάζεται παραπεμπτικό;»."),
          richParagraph("a", "Απάντηση", "Η απάντηση. Μια κενή γραμμή ανάμεσα σε δύο κομμάτια τα χωρίζει σε παραγράφους."),
          { ...image("image", "Μικρή φωτογραφία", "Μια μικρή φωτογραφία κάτω από την απάντηση, από τα «Πολυμέσα». Αν λείπει, εμφανίζεται μόνο η απάντηση."), showIf: { variants: ["tinted"] } },
          {
            ...text(
              "group",
              "Ομάδα",
              "Οι ερωτήσεις με την ίδια ομάδα μπαίνουν κάτω από αυτόν τον τίτλο, π.χ. «Ραντεβού». Αν μείνει κενή, η ερώτηση μπαίνει πρώτη, χωρίς τίτλο. Οι ομάδες εμφανίζονται μόνο στη διάταξη «Ομάδες».",
            ),
            // Only the grouped layout reads it; the other layouts keep the value but do not offer the field.
            showIf: { variants: ["grouped"] },
          },
        ],
      },
      ...toneFields("plain"),
      ...sizeFields(),
    ],
    defaults: {
      kicker: { el: "Ερωτήσεις", en: "Questions" },
      title: { el: "Συχνές ερωτήσεις", en: "Frequently asked questions" },
      items: [
        {
          q: { el: "Γράψτε εδώ την ερώτηση", en: "Write the question here" },
          a: { el: "Γράψτε εδώ την απάντηση.", en: "Write the answer here." },
          group: null,
        },
      ],
    },
  },
  steps: {
    type: "steps",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πώς εμφανίζονται τα βήματα.",
      more:
        "Στη σειρά: τα βήματα δίπλα δίπλα, ενωμένα με μια γραμμή (στο κινητό το ένα κάτω από το άλλο). Κάθετη χρονογραμμή: τα βήματα το ένα κάτω από το άλλο, πάνω σε μια γραμμή. Κάρτες: κάθε βήμα σε δικό του πλαίσιο. Μεγάλοι αριθμοί: κάθε βήμα κάτω από έναν μεγάλο αριθμό (01, 02, …), με δύο κουμπιά από κάτω και μια φωτογραφία στο πλάι σε υπολογιστή. Κάρτες με φωτογραφία: κάθε βήμα σε κάρτα με τη φωτογραφία του, τον αριθμό του πάνω αριστερά και τον τίτλο και την περιγραφή γραμμένα πάνω στη φωτογραφία· ένα βήμα χωρίς φωτογραφία έχει απαλό χρώμα.",
      options: variantOptions(STEPS_LAYOUT_OPTIONS, STEPS_LAYOUTS),
      default: resolveStepsLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Βήμα βήμα» και «Η πρώτη σας επίσκεψη». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος της ενότητας, π.χ. «Η πρώτη σας επίσκεψη». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.",
        "Η σύντομη πρόταση κάτω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
      ),
      {
        name: "items",
        kind: "list",
        itemLabel: "βήμα",
        newItem: { title: { el: "", en: "" }, text: { el: "", en: "" }, image: null },
        label: "Βήματα",
        description:
          "Τα βήματα με τη σειρά τους· ο αριθμός κάθε βήματος μπαίνει αυτόματα. Στη σειρά χωράνε έως τέσσερα βήματα· τα επόμενα πάνε από κάτω.",
        fields: [
          text("title", "Τίτλος βήματος", "Το βήμα σε λίγες λέξεις, π.χ. «Κλείστε ραντεβού»."),
          paragraph("text", "Περιγραφή", "Μία ή δύο προτάσεις για το τι γίνεται σε αυτό το βήμα. Αν μείνει κενή, δεν εμφανίζεται."),
          {
            ...image(
              "image",
              "Φωτογραφία βήματος",
              "Μια φωτογραφία για το βήμα, από τα «Πολυμέσα». Ο τίτλος και η περιγραφή γράφονται πάνω της. Αν λείπει, η κάρτα έχει απαλό χρώμα.",
            ),
            showIf: { variants: ["photo-cards"] },
          },
        ],
      },
      text("bringTitle", "Τίτλος λίστας", "Ο τίτλος πάνω από τη λίστα «Φέρτε μαζί σας». Αν μείνει κενός, εμφανίζεται «Φέρτε μαζί σας»."),
      {
        name: "bring",
        kind: "string-list",
        localized: true,
        itemLabel: "γραμμή",
        label: "Φέρτε μαζί σας",
        description:
          "Ό,τι καλό είναι να έχει μαζί του ο ασθενής, μία γραμμή για το καθένα, π.χ. «Προηγούμενες εξετάσεις». Αν η λίστα μείνει άδεια, δεν εμφανίζεται.",
      },
      // «Μεγάλοι αριθμοί» only: a photo beside the steps and two buttons under them.
      { ...image("photo", "Φωτογραφία", "Μία φωτογραφία δίπλα στα βήματα, μόνο σε υπολογιστή· στο κινητό δεν εμφανίζεται."), showIf: NUMBERED_ONLY },
      { ...text("photoAlt", "Περιγραφή φωτογραφίας", "Σύντομη περιγραφή της φωτογραφίας για όσους δεν τη βλέπουν. Αν μείνει κενή, η φωτογραφία θεωρείται διακοσμητική."), showIf: NUMBERED_ONLY },
      { ...text("primaryLabel", "Κείμενο κύριου κουμπιού", "Το κείμενο του κύριου κουμπιού κάτω από τα βήματα. Το κουμπί εμφανίζεται μόνο όταν υπάρχουν και το κείμενο και η διεύθυνση."), showIf: NUMBERED_ONLY },
      { name: "primaryHref", kind: "text", localized: false, pageLink: true, label: "Διεύθυνση κύριου κουμπιού", description: "Η σελίδα που ανοίγει το κύριο κουμπί. Το κουμπί εμφανίζεται μόνο όταν υπάρχουν και το κείμενο και η διεύθυνση.", showIf: NUMBERED_ONLY },
      { ...text("secondaryLabel", "Κείμενο δεύτερου κουμπιού", "Το κείμενο του δεύτερου κουμπιού, δίπλα στο κύριο. Το κουμπί εμφανίζεται μόνο όταν υπάρχουν και το κείμενο και η διεύθυνση."), showIf: NUMBERED_ONLY },
      { name: "secondaryHref", kind: "text", localized: false, pageLink: true, label: "Διεύθυνση δεύτερου κουμπιού", description: "Η σελίδα που ανοίγει το δεύτερο κουμπί. Το κουμπί εμφανίζεται μόνο όταν υπάρχουν και το κείμενο και η διεύθυνση.", showIf: NUMBERED_ONLY },
      ...toneFields("plain"),
      ...sizeFields(),
    ],
    defaults: {
      kicker: { el: "Βήμα βήμα", en: "Step by step" },
      title: { el: "Η πρώτη σας επίσκεψη", en: "Your first visit" },
      items: [1, 2, 3].map(() => ({
        title: { el: "Γράψτε εδώ τον τίτλο του βήματος", en: "Write the step's title here" },
        text: { el: "Γράψτε εδώ τι γίνεται σε αυτό το βήμα.", en: "Write what happens in this step here." },
      })),
      bringTitle: { el: "Φέρτε μαζί σας", en: "Please bring" },
      bring: [{ el: "Γράψτε εδώ τι να φέρει ο ασθενής", en: "Write here what the patient should bring" }],
    },
  },
  "cta-band": {
    type: "cta-band",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πώς εμφανίζεται η λωρίδα.",
      more:
        "Λωρίδα: ο τίτλος, το κείμενο και τα κουμπιά στο κέντρο, πάνω στο φόντο της ενότητας. Φωτογραφία με φράση: μια μεγάλη φωτογραφία με στρογγυλεμένες γωνίες και πάνω της ο τίτλος με μεγάλα γράμματα και ένα κουμπί· χωρίς φωτογραφία η λωρίδα μένει όπως είναι.",
      options: variantOptions(CTA_BAND_LAYOUT_OPTIONS, CTA_BAND_LAYOUTS),
      default: resolveCtaBandLayout(undefined),
    },
    fields: [
      title("Ο τίτλος της λωρίδας, π.χ. «Κλείστε το ραντεβού σας». Αν μείνει κενός, εμφανίζεται «Επικοινωνήστε μαζί μας»."),
      { ...paragraph("text", "Κείμενο", "Μία σύντομη πρόταση κάτω από τον τίτλο. Αν μείνει κενό, δεν εμφανίζεται."), showIf: { variants: ["band"] } },
      { ...image("photo", "Φωτογραφία", "Η φωτογραφία πίσω από τη φράση, από τα «Πολυμέσα». Ο τίτλος γράφεται πάνω της με λευκά γράμματα. Αν λείπει, η λωρίδα εμφανίζεται όπως πάντα."), showIf: { variants: ["photo"] } },
      text(
        "bookLabel",
        "Κουμπί κράτησης",
        "Το κείμενο του κουμπιού κράτησης. Το κουμπί οδηγεί εκεί που οδηγεί και το κουμπί της κεφαλίδας, αλλιώς στο προφίλ DoctorAnytime· αν δεν υπάρχει κανένα από τα δύο, δεν εμφανίζεται. Αν το κείμενο μείνει κενό, εμφανίζεται το κείμενο του κουμπιού της κεφαλίδας, αλλιώς «Κάντε κράτηση».",
      ),
      text(
        "callLabel",
        "Κουμπί κλήσης",
        "Το κείμενο του κουμπιού κλήσης. Το κουμπί καλεί το τηλέφωνο από «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο»· χωρίς τηλέφωνο δεν εμφανίζεται. Αν το κείμενο μείνει κενό, εμφανίζεται «Καλέστε μας».",
      ),
      ...toneFields("surface"),
    ],
    defaults: {
      title: { el: "Κλείστε το ραντεβού σας", en: "Book your appointment" },
      text: { el: "Γράψτε εδώ μια σύντομη πρόταση για τον επισκέπτη.", en: "Write one short sentence for the visitor here." },
    },
  },
  concerns: {
    type: "concerns",
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος της ενότητας, π.χ. «Τι σας απασχολεί;». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.",
      ),
      paragraph("intro", "Πρόλογος", "Μία ή δύο προτάσεις κάτω από τον τίτλο. Αν μείνει κενό, δεν εμφανίζεται."),
      {
        name: "items",
        kind: "list",
        label: "Ανησυχίες",
        itemLabel: "ανησυχία",
        max: CONCERNS_MAX,
        description:
          "Έως δέκα σύντομες φράσεις με τα λόγια του ασθενούς, π.χ. «Πόνος στο στήθος», η καθεμία με τη σελίδα της υπηρεσίας που τη λύνει. Μια φράση χωρίς σελίδα εμφανίζεται χωρίς σύνδεσμο.",
        fields: [
          text("text", "Φράση", "Το σύμπτωμα ή η ανησυχία με απλά λόγια. Μια γραμμή χωρίς φράση δεν εμφανίζεται."),
          { name: "href", kind: "text", localized: false, pageLink: true, label: "Σελίδα", description: "Η σελίδα που ανοίγει, συνήθως μια σελίδα υπηρεσίας." },
          {
            name: "icon",
            kind: "choice",
            label: "Εικονίδιο",
            description: "Το μικρό σχέδιο μπροστά από τη φράση.",
            options: PART_ICONS.map((icon) => ({ value: icon, label: PART_ICON_NAMES[icon] })),
            default: CONCERNS_DEFAULT_ICON,
          },
        ],
        newItem: { text: emptyText(), href: "", icon: CONCERNS_DEFAULT_ICON },
      },
      // «Στήλη δίπλα»: one photo and a short card, beside the rows on a computer only.
      { ...image("photo", "Φωτογραφία", "Μία φωτογραφία στη στήλη δίπλα στις φράσεις, μόνο σε υπολογιστή."), subgroup: "side" },
      { ...text("photoAlt", "Περιγραφή φωτογραφίας", "Σύντομη περιγραφή της φωτογραφίας για όσους δεν τη βλέπουν. Αν μείνει κενή, η φωτογραφία θεωρείται διακοσμητική."), subgroup: "side" },
      { ...text("cardTitle", "Τίτλος κάρτας", "Ο τίτλος της μικρής κάρτας στη στήλη δίπλα στις φράσεις. Αν μείνει κενός, δεν εμφανίζεται."), subgroup: "side" },
      { ...paragraph("cardText", "Κείμενο κάρτας", "Μία ή δύο προτάσεις στην κάρτα. Αν μείνει κενό, δεν εμφανίζεται."), subgroup: "side" },
      { ...text("cardButtonLabel", "Κείμενο κουμπιού", "Το κείμενο του κουμπιού της κάρτας. Το κουμπί εμφανίζεται μόνο όταν υπάρχει και διεύθυνση."), subgroup: "side" },
      { name: "cardButtonHref", kind: "text", localized: false, pageLink: true, label: "Διεύθυνση κουμπιού", description: "Συνήθως η σελίδα ραντεβού του ιατρείου.", subgroup: "side" },
      ...toneFields("plain"),
    ],
    defaults: {
      title: { el: "Τι σας απασχολεί;", en: "What concerns you?" },
      items: [{ text: { el: "Γράψτε εδώ ένα σύμπτωμα με τα λόγια του ασθενούς", en: "Write a symptom here in the patient's own words" }, href: "", icon: CONCERNS_DEFAULT_ICON }],
    },
  },
  numbers: {
    type: "numbers",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πώς εμφανίζονται οι αριθμοί.",
      more:
        "Λωρίδα αριθμών: οι αριθμοί μεγάλοι στη σειρά, ο καθένας με τη λεζάντα του από κάτω. Κάρτες με πηγή: κάθε αριθμός σε δική του κάρτα· όταν έχει «Πηγή», ο επισκέπτης πατά την κάρτα, αυτή γυρίζει και δείχνει από πού προέρχεται ο αριθμός.",
      options: variantOptions(NUMBERS_LAYOUT_OPTIONS, NUMBERS_LAYOUTS),
      default: resolveNumbersLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος της ενότητας. Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.",
      ),
      {
        name: "items",
        kind: "list",
        label: "Αριθμοί",
        itemLabel: "αριθμός",
        max: NUMBERS_MAX,
        description:
          "Έως τέσσερα στοιχεία, π.χ. «25+» με λεζάντα «χρόνια εμπειρίας». Γράψτε μόνο αληθινά στοιχεία του ιατρείου. Χωρίς κανέναν αριθμό, η ενότητα δεν εμφανίζεται.",
        fields: [
          text("value", "Αριθμός", "Ο αριθμός όπως θα φαίνεται, π.χ. «25+» ή «1.200»."),
          text("caption", "Λεζάντα", "Μία σύντομη γραμμή κάτω από τον αριθμό."),
          {
            ...text(
              "source",
              "Πηγή",
              "Από πού προέρχεται ο αριθμός, σε μία σύντομη γραμμή, π.χ. «Αρχείο ιατρείου, 2025». Εμφανίζεται στην πίσω πλευρά της κάρτας· αν μείνει κενή, η κάρτα δεν γυρίζει.",
            ),
            showIf: { variants: ["flip"] },
          },
        ],
        newItem: { value: emptyText(), caption: emptyText(), source: emptyText() },
      },
      ...toneFields("plain"),
    ],
    // A new section holds no figure: the engine never invents one.
    defaults: {},
  },
  "logo-strip": {
    type: "logo-strip",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πώς εμφανίζονται τα λογότυπα.",
      more:
        "Σειρά λογοτύπων: τα λογότυπα στο κέντρο, ασπρόμαυρα μέχρι να περάσει το ποντίκι από πάνω τους. Λίστα ονομάτων: το όνομα κάθε φορέα με ένα μικρό λογότυπο δίπλα.",
      options: variantOptions(LOGO_STRIP_LAYOUT_OPTIONS, LOGO_STRIP_LAYOUTS),
      default: resolveLogoStripLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Συνεργασίες» και «Φορείς και σύλλογοι». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος της ενότητας, π.χ. «Μέλος των συλλόγων». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.",
      ),
      {
        name: "items",
        kind: "list",
        itemLabel: "φορέας",
        bulkMedia: "logo",
        imageText: {
          field: "name",
          warning: "Το λογότυπο δεν έχει όνομα φορέα. Συμπληρώστε το, γιατί αυτό διαβάζουν οι αναγνώστες οθόνης στη θέση του λογοτύπου.",
        },
        newItem: { logo: null, name: { el: "", en: "" }, url: null },
        label: "Φορείς",
        description:
          "Οι σύλλογοι, τα νοσοκομεία ή οι εταιρείες με τις οποίες συνεργάζεται το ιατρείο, με τη σειρά που εμφανίζονται. Βάλτε μόνο φορείς των οποίων τη συγκατάθεση έχετε για τη χρήση του λογοτύπου. Χωρίς κανέναν φορέα, η ενότητα δεν εμφανίζεται.",
        fields: [
          image("logo", "Λογότυπο", "Το λογότυπο του φορέα, κατά προτίμηση .png με διάφανο φόντο. Αν λείπει, εμφανίζεται μόνο το όνομα."),
          text(
            "name",
            "Όνομα φορέα",
            "Το όνομα του φορέα. Το διαβάζουν οι αναγνώστες οθόνης στη θέση του λογοτύπου, γι' αυτό συμπληρώστε το πάντα.",
          ),
          {
            name: "url",
            kind: "text",
            localized: false,
            input: "url",
            nullable: true,
            label: "Σύνδεσμος",
            description: "Προαιρετικά, η διεύθυνση του ιστότοπου του φορέα, π.χ. https://www.example.gr. Ανοίγει σε νέα καρτέλα.",
          },
        ],
      },
      ...toneFields("plain"),
    ],
    defaults: {
      kicker: { el: "Συνεργασίες", en: "Affiliations" },
      title: { el: "Φορείς και σύλλογοι", en: "Societies and institutions" },
    },
  },
};
