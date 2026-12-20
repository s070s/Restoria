import type { CredentialsLayout } from "@/components/sections/credentials";
import type { ChipListVariant } from "@/components/shared/chip-list";
import { CV_GROUPS, type CvGroup } from "../cv-groups";
import { CV_LAYOUTS, resolveCvLayout, type CvLayout } from "../cv-layout";
import type { ChoiceOption, FieldSpec, SpecMap, VariantOption, VariantSpec } from "../field-spec";
import { emptyText, headingFields, image, paragraph, sizeFields, text, toneFields, variantOptions, type Pair } from "./builders";

/**
 * Field specs of the practice group (plan 34, DESIGN §3.4/§7): cv, credentials, expertise, insurance.
 * One map per group so parallel packages never edit the same file.
 *
 * What these four sections show — the CV entries, the qualifications, the expertise chips, the insurers — is
 * `practice`, edited once for the whole site — in «Ρυθμίσεις ιστότοπου → Ιατρείο», and in the section's own settings,
 * which draw the same form under «Ρυθμίσεις ιστότοπου» (`data`, `DataSourceForm`); a section's own props are only
 * the wording around that data: its heading, the group headings, the labels before a number or a list.
 */

/**
 * The heading a freshly inserted section starts with: the neutral wording its renderer falls back to for an
 * empty prop (the messages file's `cv.*`, `credentials.*`, `expertise.*`, `insurance.*`, held equal by
 * `doctor-specs.test.ts`), so the inserted section reads exactly as one stored before it had props.
 */
const HEADINGS = {
  cv: { kicker: { el: "Βιογραφικό", en: "CV" }, title: { el: "Βιογραφικό & καριέρα", en: "CV & career" } },
  credentials: {
    kicker: { el: "Διαπιστεύσεις", en: "Credentials" },
    title: { el: "Σπουδές & εμπειρία", en: "Education & experience" },
  },
  expertise: {
    kicker: { el: "Εξειδίκευση", en: "Expertise" },
    title: { el: "Σχετική εμπειρία", en: "Relevant experience" },
  },
  insurance: {
    kicker: { el: "Ασφάλιση", en: "Insurance" },
    title: { el: "Αποδεκτοί φορείς / ασφάλειες", en: "Accepted insurers / funds" },
  },
} satisfies Record<string, { kicker: Pair; title: Pair }>;

/** One heading of the CV: its label in the form, what it stands over, and the wording a new section starts with. */
interface CvHeading {
  label: string;
  description: string;
  text: Pair;
}

/**
 * The CV's headings, one per `practice.cv` group plus the spoken languages — keyed by `CvGroup`, so a group
 * added to `CV_GROUPS` without a heading here fails `tsc`. The texts are the doctor example's.
 */
const CV_HEADINGS: Record<CvGroup | "languages", CvHeading> = {
  education: {
    label: "Σπουδές",
    description: "Ο τίτλος πάνω από τις σπουδές, π.χ. «Σπουδές».",
    text: { el: "Σπουδές", en: "Education" },
  },
  experience: {
    label: "Εμπειρία",
    description: "Ο τίτλος πάνω από την επαγγελματική εμπειρία.",
    text: { el: "Επαγγελματική εμπειρία", en: "Professional experience" },
  },
  collaborations: {
    label: "Συνεργασίες",
    description: "Ο τίτλος πάνω από τις συνεργασίες με νοσοκομεία και κλινικές.",
    text: { el: "Συνεργασίες με νοσοκομεία και κλινικές", en: "Hospital & clinic collaborations" },
  },
  memberships: {
    label: "Σύλλογοι",
    description: "Ο τίτλος πάνω από τις συμμετοχές σε επιστημονικούς συλλόγους.",
    text: { el: "Μέλος συλλόγων", en: "Society memberships" },
  },
  publications: {
    label: "Δημοσιεύσεις",
    description: "Ο τίτλος πάνω από τις ακαδημαϊκές δημοσιεύσεις.",
    text: { el: "Ακαδημαϊκές δημοσιεύσεις", en: "Academic publications" },
  },
  languages: {
    label: "Γλώσσες",
    description: "Ο τίτλος πάνω από τις ξένες γλώσσες, π.χ. «Ξένες γλώσσες».",
    text: { el: "Ξένες γλώσσες", en: "Foreign languages" },
  },
};

/** The headings in the order the section draws them: the five groups, then the languages. */
const CV_HEADING_KEYS = [...CV_GROUPS, "languages"] as const;

/**
 * The «Κρυφές ομάδες» checklist (`hiddenGroups`): one box per group, then the spoken languages, in the order the
 * section draws them. The group boxes carry the headings' labels; the languages box says «Ξένες γλώσσες», the
 * heading the CV shows over them.
 */
const CV_HIDDEN_OPTIONS: readonly ChoiceOption[] = CV_HEADING_KEYS.map((key) => ({
  value: key,
  label: key === "languages" ? "Ξένες γλώσσες" : CV_HEADINGS[key].label,
}));

/** The cv's layouts (plan 34, DESIGN §5.2), in `CV_LAYOUTS` order. */
const CV_LAYOUT_OPTIONS: Record<CvLayout, Omit<VariantOption, "value">> = {
  timeline: {
    label: "Χρονολόγιο",
    schematic: [
      [20, 10, 60, 8, "text"],
      [20, 26, 2, 64, "line"],
      [26, 28, 40, 6, "line"],
      [26, 40, 50, 6, "line"],
      [26, 52, 44, 6, "line"],
      [26, 64, 48, 6, "line"],
    ],
  },
  "two-column": {
    label: "Δύο στήλες",
    schematic: [
      [20, 10, 60, 8, "text"],
      [8, 28, 2, 60, "line"],
      [14, 30, 30, 6, "line"],
      [14, 44, 30, 6, "line"],
      [54, 28, 2, 60, "line"],
      [60, 30, 30, 6, "line"],
      [60, 44, 30, 6, "line"],
    ],
  },
  compact: {
    label: "Σύντομη λίστα",
    schematic: [
      [20, 10, 60, 8, "text"],
      [14, 28, 72, 4, "line"],
      [14, 36, 72, 4, "line"],
      [14, 44, 72, 4, "line"],
      [14, 52, 72, 4, "line"],
      [14, 60, 72, 4, "line"],
      [14, 68, 72, 4, "line"],
    ],
  },
};

/** The credentials' layouts (plan 34, DESIGN §5.2); `timeline` is the renderer's default (`practice-variants.test.ts`). */
const CREDENTIALS_LAYOUT_OPTIONS: Record<CredentialsLayout, Omit<VariantOption, "value">> = {
  timeline: CV_LAYOUT_OPTIONS.timeline,
  cards: {
    label: "Κάρτες",
    schematic: [
      [20, 10, 60, 8, "text"],
      [8, 28, 40, 26, "block"],
      [52, 28, 40, 26, "block"],
      [8, 60, 40, 26, "block"],
      [52, 60, 40, 26, "block"],
    ],
  },
};

/** How the expertise and insurance lists are drawn (`ChipList`); `chips` is the renderers' default. */
const CHIP_STYLE_OPTIONS: Record<ChipListVariant, Omit<VariantOption, "value">> = {
  chips: {
    label: "Ετικέτες",
    schematic: [
      [20, 14, 60, 8, "text"],
      [12, 40, 22, 10, "block"],
      [38, 40, 24, 10, "block"],
      [66, 40, 22, 10, "block"],
      [24, 58, 24, 10, "block"],
      [52, 58, 24, 10, "block"],
    ],
  },
  checklist: {
    label: "Λίστα ελέγχου",
    schematic: [
      [20, 14, 60, 8, "text"],
      [12, 40, 4, 4, "block"],
      [20, 40, 26, 4, "line"],
      [54, 40, 4, 4, "block"],
      [62, 40, 26, 4, "line"],
      [12, 56, 4, 4, "block"],
      [20, 56, 26, 4, "line"],
      [54, 56, 4, 4, "block"],
      [62, 56, 26, 4, "line"],
    ],
  },
};

/**
 * The `style` choice of the expertise and insurance sections; `description` is the short line naming the list, `more` the rest
 * behind «Περισσότερα». `extra` = a look only this section has (RS-UI-S03 strip, RS-UI-S13 portrait), after the two shared ones.
 */
export function chipStyleVariant(description: string, more: string, extra: readonly VariantOption[] = []): VariantSpec {
  return {
    name: "style",
    label: "Εμφάνιση λίστας",
    description,
    more,
    options: [...variantOptions(CHIP_STYLE_OPTIONS), ...extra],
    default: "chips",
  };
}

/** «Αρ. Μητρώου Ιατρικού Συλλόγου» — the label both sections start with (no colon: the markup adds it). */
const REGISTRATION_LABEL: Pair = { el: "Αρ. Μητρώου Ιατρικού Συλλόγου", en: "Medical Association Registration No." };

/** The fields only the expertise portrait look draws (the other looks keep the values but do not offer them). */
const PORTRAIT_ONLY = { variants: ["portrait"] };

export const PRACTICE_SPECS: SpecMap = {
  cv: {
    type: "cv",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πώς εμφανίζεται το βιογραφικό.",
      more:
        "Χρονολόγιο: κάθε ομάδα του βιογραφικού κάτω από την προηγούμενη, με μια κάθετη γραμμή. Δύο στήλες: οι ίδιες ομάδες δίπλα δίπλα σε tablet και υπολογιστή· στο κινητό μένει μία στήλη. Σύντομη λίστα: μία γραμμή για κάθε εγγραφή, για μεγάλα βιογραφικά.",
      options: variantOptions(CV_LAYOUT_OPTIONS, CV_LAYOUTS),
      default: resolveCvLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
        "Ο μεγάλος τίτλος του βιογραφικού. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Βιογραφικό & καριέρα».",
      ),
      {
        name: "headings",
        kind: "object",
        label: "Τίτλοι ομάδων",
        description:
          "Οι τίτλοι πάνω από κάθε ομάδα του βιογραφικού. Ένας τίτλος που μένει κενός δεν εμφανίζεται· η ομάδα εμφανίζεται κανονικά χωρίς αυτόν.",
        fields: CV_HEADING_KEYS.map(
          (key): FieldSpec => ({
            name: key,
            kind: "text",
            localized: true,
            label: CV_HEADINGS[key].label,
            description: CV_HEADINGS[key].description,
          }),
        ),
      },
      {
        name: "hiddenGroups",
        kind: "choice-list",
        options: CV_HIDDEN_OPTIONS,
        label: "Κρυφές ομάδες",
        description:
          "Σημειώστε τα μέρη του βιογραφικού που δεν θέλετε να εμφανίζονται σε αυτή την ενότητα. Τα στοιχεία τους δεν διαγράφονται και δεν χάνονται: ξεσημειώστε ένα μέρος και εμφανίζεται ξανά. Αν δεν σημειωθεί κανένα, το βιογραφικό εμφανίζεται ολόκληρο.",
      },
      {
        name: "registrationNoLabel",
        kind: "text",
        localized: true,
        label: "Ετικέτα μητρώου",
        description:
          "Το κείμενο πριν τον αριθμό μητρώου, στο τέλος του βιογραφικού, π.χ. «Αρ. Μητρώου Ιατρικού Συλλόγου» (χωρίς άνω-κάτω τελεία). Αν μείνει κενό, ο αριθμός δεν εμφανίζεται εδώ. Ο ίδιος ο αριθμός ορίζεται στα στοιχεία του ιατρείου. Αν η ίδια σελίδα έχει και την ενότητα «Τίτλοι / Πιστοποιήσεις», που δείχνει επίσης τον αριθμό, αφήστε το κενό για να μην εμφανίζεται δύο φορές.",
      },
      {
        name: "collapse",
        kind: "toggle",
        group: "style",
        default: false,
        label: "Σύμπτυξη ομάδων",
        // The 6 is `CV_COLLAPSE_AFTER` (`cv-layout.ts`); `doctor-specs.test.ts` holds the two together.
        description: "Όταν είναι ενεργό, κάθε ομάδα δείχνει τις πρώτες 6 εγγραφές της· οι υπόλοιπες εμφανίζονται όταν ο επισκέπτης πατήσει «Εμφάνιση όλων».",
      },
      ...sizeFields(),
    ],
    defaults: {
      kicker: HEADINGS.cv.kicker,
      title: HEADINGS.cv.title,
      headings: Object.fromEntries(CV_HEADING_KEYS.map((key) => [key, CV_HEADINGS[key].text])),
      registrationNoLabel: REGISTRATION_LABEL,
    },
    data: {
      note: "Οι εγγραφές του βιογραφικού, οι γλώσσες και ο αριθμός μητρώου είναι κοινά για όλο τον ιστότοπο. Τις εγγραφές τις αλλάζετε στη φόρμα πιο κάτω· τις γλώσσες και τον αριθμό μητρώου από «Ρυθμίσεις ιστότοπου → Ιατρείο».",
      source: "cv",
    },
  },
  credentials: {
    type: "credentials",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πώς εμφανίζονται οι τίτλοι σπουδών.",
      more:
        "Χρονολόγιο: οι τίτλοι σπουδών ο ένας κάτω από τον άλλο, με μια κάθετη γραμμή. Κάρτες: κάθε τίτλος σε δικό του πλαίσιο, δύο σε κάθε σειρά από το tablet και πάνω.",
      options: variantOptions(CREDENTIALS_LAYOUT_OPTIONS),
      default: "timeline",
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Διαπιστεύσεις».",
        "Ο μεγάλος τίτλος πάνω από τους τίτλους σπουδών. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Σπουδές & εμπειρία».",
      ),
      {
        name: "registrationNoLabel",
        kind: "text",
        localized: true,
        label: "Ετικέτα μητρώου",
        description:
          "Η ετικέτα πριν από τον αριθμό μητρώου, π.χ. «Αρ. Μητρώου Ιατρικού Συλλόγου». Αν μείνει κενή, εμφανίζεται μόνο ο αριθμός. Ο ίδιος ο αριθμός προέρχεται από τα στοιχεία του ιατρείου.",
      },
      {
        name: "languagesLabel",
        kind: "text",
        localized: true,
        label: "Ετικέτα γλωσσών",
        description:
          "Η ετικέτα πριν από τις γλώσσες, π.χ. «Γλώσσες». Αν μείνει κενή, εμφανίζονται μόνο οι γλώσσες. Οι ίδιες οι γλώσσες προέρχονται από τα στοιχεία του ιατρείου.",
      },
      ...toneFields("surface"),
      ...sizeFields(),
    ],
    defaults: {
      kicker: HEADINGS.credentials.kicker,
      title: HEADINGS.credentials.title,
      registrationNoLabel: REGISTRATION_LABEL,
      languagesLabel: { el: "Γλώσσες", en: "Languages" },
    },
    data: {
      note: "Οι τίτλοι και οι πιστοποιήσεις, ο αριθμός μητρώου και οι γλώσσες είναι κοινά για όλο τον ιστότοπο. Τους τίτλους και τις πιστοποιήσεις τα αλλάζετε στη φόρμα πιο κάτω· τον αριθμό μητρώου και τις γλώσσες από «Ρυθμίσεις ιστότοπου → Ιατρείο».",
      source: "credentials",
    },
  },
  expertise: {
    type: "expertise",
    variant: chipStyleVariant(
      "Διαλέξτε πώς εμφανίζονται οι τομείς εξειδίκευσης.",
      "Ως ετικέτες στο κέντρο ή ως λίστα σε μία ή δύο στήλες, με ένα σημάδι ελέγχου μπροστά από τον κάθε τομέα. Ή οι τομείς ως ετικέτες δίπλα στο πορτρέτο του ιατρού, με το όνομα και την ειδικότητα από κάτω· κάθε ετικέτα με το ίδιο όνομα με μια σελίδα υπηρεσίας ανοίγει αυτή τη σελίδα. Στο κινητό το πορτρέτο εμφανίζεται πρώτο.",
      [{ value: "portrait", label: "Θέματα δίπλα στο πορτρέτο", schematic: [[60, 14, 34, 60, "image"], [62, 78, 24, 5, "line"], [6, 18, 44, 8, "text"], [6, 32, 40, 4, "line"], [6, 46, 16, 8, "block"], [24, 46, 18, 8, "block"], [6, 58, 20, 8, "block"]] }],
    ),
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Εξειδίκευση».",
        "Ο μεγάλος τίτλος πάνω από τους τομείς εξειδίκευσης. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Σχετική εμπειρία».",
      ),
      // «Θέματα δίπλα στο πορτρέτο» only (RS-UI-S13).
      { ...paragraph("intro", "Κείμενο", "Ένα σύντομο κείμενο κάτω από τον τίτλο."), showIf: PORTRAIT_ONLY },
      { ...image("portrait", "Πορτρέτο", "Η φωτογραφία του ιατρού δίπλα στους τομείς. Το όνομα και η ειδικότητα έρχονται από «Ρυθμίσεις ιστότοπου → Ιατρείο»."), showIf: PORTRAIT_ONLY },
      { ...text("portraitAlt", "Περιγραφή πορτρέτου", "Σύντομη περιγραφή της φωτογραφίας για όσους δεν τη βλέπουν, π.χ. το όνομα του ιατρού. Αν μείνει κενή, η φωτογραφία θεωρείται διακοσμητική."), showIf: PORTRAIT_ONLY },
      ...sizeFields(),
    ],
    defaults: { kicker: HEADINGS.expertise.kicker, title: HEADINGS.expertise.title },
    data: {
      note: "Οι τομείς εξειδίκευσης είναι κοινοί για όλο τον ιστότοπο. Προσθέστε ή αλλάξτε τους στη φόρμα πιο κάτω ή από «Ρυθμίσεις ιστότοπου → Ιατρείο».",
      source: "expertise",
    },
  },
  insurance: {
    type: "insurance",
    variant: chipStyleVariant(
      "Διαλέξτε πώς εμφανίζονται τα ασφαλιστικά ταμεία.",
      "Ως ετικέτες στο κέντρο ή ως λίστα σε μία ή δύο στήλες, με ένα σημάδι ελέγχου μπροστά από το κάθε ταμείο. Ή ως μία λεπτή λωρίδα: ο τίτλος, τα ονόματα των ταμείων σε μία σειρά (στο κινητό κυλούν οριζόντια) και ένα κουμπί.",
      [{ value: "strip", label: "Λωρίδα με ονόματα", schematic: [[4, 36, 92, 28, "block"], [8, 46, 20, 8, "text"], [32, 48, 40, 4, "line"], [76, 44, 16, 12, "block"]] }],
    ),
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Ασφάλιση».",
        "Ο μεγάλος τίτλος πάνω από τα ασφαλιστικά ταμεία. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Αποδεκτοί φορείς / ασφάλειες».",
      ),
      {
        name: "fees",
        kind: "list",
        label: "Τιμοκατάλογος",
        description:
          "Προαιρετικά, οι τιμές των υπηρεσιών, σε πίνακα κάτω από τα ασφαλιστικά ταμεία. Μια γραμμή χωρίς όνομα υπηρεσίας δεν εμφανίζεται. Αν το ιατρείο δεν δέχεται ασφάλειες, η ενότητα δείχνει μόνο τον πίνακα, με τίτλο τον «Τίτλο τιμοκαταλόγου» αντί για τον τίτλο των ασφαλειών.",
        itemLabel: "υπηρεσία",
        fields: [
          text("service", "Υπηρεσία", "Το όνομα της υπηρεσίας, π.χ. «Πρώτη επίσκεψη»."),
          text("price", "Τιμή", "Η τιμή όπως θα εμφανίζεται, π.χ. «50 €» ή «από 80 €»."),
        ],
        newItem: { service: emptyText(), price: emptyText() },
      },
      text(
        "feesTitle",
        "Τίτλος τιμοκαταλόγου",
        "Ο τίτλος πάνω από τον πίνακα τιμών. Αν μείνει κενός, εμφανίζεται ο προεπιλεγμένος «Τιμοκατάλογος».",
      ),
      text(
        "feesNote",
        "Σημείωση τιμών",
        "Μια σύντομη σημείωση κάτω από τον πίνακα, π.χ. «Οι τιμές περιλαμβάνουν ΦΠΑ.». Αν μείνει κενή, δεν εμφανίζεται.",
      ),
      // The strip's one button (RS-UI-S03).
      {
        name: "linkLabel",
        kind: "text",
        localized: true,
        label: "Κείμενο κουμπιού",
        description: "Το κείμενο του κουμπιού στη λωρίδα, π.χ. «Κλείστε ραντεβού». Εμφανίζεται μόνο μαζί με τη «Διεύθυνση κουμπιού».",
        showIf: { variants: ["strip"] },
      },
      {
        name: "linkHref",
        kind: "text",
        localized: false,
        pageLink: true,
        label: "Διεύθυνση κουμπιού",
        description: "Πού οδηγεί το κουμπί, π.χ. η σελίδα επικοινωνίας ή ραντεβού του ιατρείου. Αν μείνει «— καμία —», το κουμπί δεν εμφανίζεται.",
        showIf: { variants: ["strip"] },
      },
      ...sizeFields(),
    ],
    defaults: { kicker: HEADINGS.insurance.kicker, title: HEADINGS.insurance.title },
    data: {
      note: "Τα ασφαλιστικά ταμεία είναι κοινά για όλο τον ιστότοπο. Προσθέστε ή αλλάξτε τα στη φόρμα πιο κάτω ή από «Ρυθμίσεις ιστότοπου → Ιατρείο».",
      source: "insurance",
    },
  },
};
