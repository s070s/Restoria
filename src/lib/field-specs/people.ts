import {
  DOCTOR_HERO_LAYOUTS,
  DOCTOR_HERO_POSITIONS,
  DOCTOR_HERO_FOCUS_X,
  HERO_BACKGROUND_BLUR_PROP,
  HERO_BACKGROUND_SOURCE_PROP,
  HERO_VEIL_DEFAULT,
  HERO_VEIL_MAX,
  HERO_VEIL_MIN,
  DOCTOR_HERO_PORTRAIT_SIZES,
  DOCTOR_HERO_BACKDROP_TEXT,
  HERO_COLOR_FILLS,
  HERO_COLOR_LAYOUT,
  HERO_PHOTO_LAYOUT,
  HERO_PROMISES_MAX,
  heroEditorFields,
  resolveHeroColorFill,
  resolveHeroPhotoCard,
  resolveHeroPhotoCorners,
  resolveHeroBackdropText,
  resolveHeroFocusX,
  resolveHeroPortraitSize,
  resolveHeroLayout,
  resolveHeroPosition,
  type DoctorHeroBackdropText,
  type DoctorHeroFocusX,
  type DoctorHeroPortraitSize,
  type DoctorHeroLayout,
  type DoctorHeroPosition,
  type HeroEditorProp,
} from "../doctor-hero";
import { HERO_VIDEO_PROP } from "../hero-video";
import type { FieldSpec, SpecMap, VariantOption } from "../field-spec";
import {
  ABOUT_DOCTOR_LAYOUTS,
  INTRO_VIDEO_LAYOUTS,
  resolveAboutLayout,
  resolveIntroVideoLayout,
  type AboutDoctorLayout,
  type IntroVideoLayout,
} from "../people-layouts";
import {
  resolveServicesLayout,
  resolveServicesPhoneLayout,
  SERVICES_LAYOUTS,
  SERVICES_PHONE_LAYOUT_PROP,
  SERVICES_PHONE_LAYOUTS,
  type ServicesLayout,
  type ServicesPhoneLayout,
} from "../services-layout";
import { emptyText, grainField, headingFields, image, richParagraph,sizeFields, text, toneFields, variantOptions } from "./builders";

/**
 * Field specs of the people group (plan 34, DESIGN §3.4/§7): doctor-hero, about-doctor, services, intro-video.
 * One map per group so parallel packages never edit the same file.
 */

/** The layout choice's options, in `DOCTOR_HERO_LAYOUTS` order (a keyword added there without an entry here fails `tsc`). */
const HERO_LAYOUT_OPTIONS: Record<DoctorHeroLayout, Omit<VariantOption, "value">> = {
  split: {
    label: "Με πορτρέτο",
    schematic: [
      [6, 22, 40, 6, "line"],
      [6, 32, 46, 12, "text"],
      [6, 50, 36, 6, "line"],
      [6, 62, 24, 10, "block"],
      [58, 12, 36, 76, "image"],
    ],
  },
  centered: {
    label: "Κεντραρισμένο",
    schematic: [
      [0, 0, 100, 100, "image"],
      [40, 14, 20, 16, "block"],
      [22, 38, 56, 12, "text"],
      [30, 56, 40, 6, "line"],
      [36, 70, 28, 10, "block"],
    ],
  },
  "full-bleed": {
    label: "Πλήρης φωτογραφία",
    schematic: [
      [0, 0, 100, 100, "image"],
      [6, 52, 40, 6, "line"],
      [6, 62, 50, 12, "text"],
      [6, 78, 24, 10, "block"],
    ],
  },
  "text-only": {
    label: "Μόνο κείμενο",
    schematic: [
      [30, 20, 40, 6, "line"],
      [18, 32, 64, 14, "text"],
      [28, 52, 44, 6, "line"],
      [36, 66, 28, 10, "block"],
    ],
  },
  [HERO_COLOR_LAYOUT]: {
    label: "Χρώμα και φωτογραφία",
    schematic: [
      [0, 0, 100, 100, "block"],
      [6, 26, 44, 14, "text"],
      [6, 46, 36, 6, "line"],
      [6, 60, 26, 10, "block"],
      [58, 18, 36, 82, "image"],
    ],
  },
  [HERO_PHOTO_LAYOUT]: {
    label: "Φωτογραφία, κείμενο κάτω αριστερά",
    schematic: [
      [0, 0, 100, 100, "image"],
      [6, 62, 48, 12, "text"],
      [6, 78, 34, 5, "line"],
      [6, 86, 22, 8, "block"],
    ],
  },
};

/** The portrait fields are shown for every about-doctor layout that draws a photo (not «Μόνο κείμενο»). */
const ABOUT_PORTRAIT_LAYOUTS = { variants: ABOUT_DOCTOR_LAYOUTS.filter((layout) => layout !== "text-only") };

/** The about-doctor layouts, in `ABOUT_DOCTOR_LAYOUTS` order. */
const ABOUT_LAYOUT_OPTIONS: Record<AboutDoctorLayout, Omit<VariantOption, "value">> = {
  "photo-left": {
    label: "Φωτογραφία αριστερά",
    schematic: [
      [4, 16, 44, 68, "image"],
      [54, 24, 30, 6, "line"],
      [54, 36, 40, 12, "text"],
      [54, 54, 40, 22, "text"],
    ],
  },
  "photo-right": {
    label: "Φωτογραφία δεξιά",
    schematic: [
      [6, 24, 30, 6, "line"],
      [6, 36, 40, 12, "text"],
      [6, 54, 40, 22, "text"],
      [52, 16, 44, 68, "image"],
    ],
  },
  stacked: {
    label: "Φωτογραφία πάνω",
    schematic: [
      [14, 6, 72, 44, "image"],
      [36, 56, 28, 6, "line"],
      [22, 66, 56, 10, "text"],
      [22, 80, 56, 14, "text"],
    ],
  },
  "text-only": {
    label: "Μόνο κείμενο",
    schematic: [
      [36, 16, 28, 6, "line"],
      [22, 28, 56, 10, "text"],
      [22, 44, 56, 22, "text"],
      [36, 74, 28, 10, "block"],
    ],
  },
  story: {
    label: "Προσωπική ιστορία",
    schematic: [
      [8, 18, 34, 60, "image"],
      [10, 80, 30, 6, "line"],
      [50, 18, 30, 6, "line"],
      [50, 28, 42, 14, "text"],
      [50, 48, 30, 6, "line"],
      [50, 58, 42, 14, "text"],
    ],
  },
};

/** The services phone layouts, in `SERVICES_PHONE_LAYOUTS` order. */
const SERVICES_PHONE_LAYOUT_LABELS: Record<ServicesPhoneLayout, string> = {
  same: "Κάρτες",
  rows: "Γραμμές",
};

/** The services layouts, in `SERVICES_LAYOUTS` order. */
const SERVICES_LAYOUT_OPTIONS: Record<ServicesLayout, Omit<VariantOption, "value">> = {
  "icon-cards": {
    label: "Εικονίδια",
    schematic: [
      [4, 20, 28, 60, "block"],
      [36, 20, 28, 60, "block"],
      [68, 20, 28, 60, "block"],
      [8, 26, 8, 8, "image"],
      [40, 26, 8, 8, "image"],
      [72, 26, 8, 8, "image"],
    ],
  },
  "photo-cards": {
    label: "Φωτογραφίες",
    schematic: [
      [4, 14, 28, 72, "block"],
      [36, 14, 28, 72, "block"],
      [68, 14, 28, 72, "block"],
      [4, 14, 28, 30, "image"],
      [36, 14, 28, 30, "image"],
      [68, 14, 28, 30, "image"],
    ],
  },
  "compact-list": {
    label: "Σύντομη λίστα",
    schematic: [
      [4, 16, 44, 14, "block"],
      [52, 16, 44, 14, "block"],
      [4, 36, 44, 14, "block"],
      [52, 36, 44, 14, "block"],
      [4, 56, 44, 14, "block"],
      [52, 56, 44, 14, "block"],
    ],
  },
  accordion: {
    label: "Αναδιπλούμενη λίστα",
    schematic: [
      [4, 8, 92, 10, "block"],
      [4, 22, 92, 46, "block"],
      [8, 30, 30, 32, "image"],
      [4, 72, 92, 10, "block"],
      [4, 86, 92, 10, "block"],
    ],
  },
  "photo-tiles": {
    label: "Φωτογραφίες με τίτλο",
    schematic: [
      [4, 14, 28, 72, "image"],
      [36, 14, 28, 72, "image"],
      [68, 14, 28, 72, "image"],
      [8, 66, 20, 6, "text"],
      [40, 66, 20, 6, "text"],
      [72, 66, 20, 6, "text"],
    ],
  },
  ticked: {
    label: "Λίστα με σημάδια",
    schematic: [
      [30, 6, 40, 8, "text"],
      [6, 24, 52, 8, "line"],
      [6, 38, 52, 8, "line"],
      [6, 52, 52, 8, "line"],
      [6, 66, 52, 8, "line"],
      [64, 24, 30, 60, "image"],
    ],
  },
  paired: {
    label: "Φωτογραφία και χρώμα",
    schematic: [
      [30, 4, 40, 8, "text"],
      [6, 18, 42, 34, "image"],
      [52, 18, 42, 34, "block"],
      [6, 58, 42, 34, "block"],
      [52, 58, 42, 34, "image"],
    ],
  },
  alternating: {
    label: "Εναλλάξ με φωτογραφία",
    schematic: [
      [30, 4, 40, 8, "text"],
      [6, 18, 44, 34, "image"],
      [56, 26, 38, 6, "line"],
      [56, 36, 38, 10, "text"],
      [50, 58, 44, 34, "image"],
      [6, 66, 38, 6, "line"],
      [6, 76, 38, 10, "text"],
    ],
  },
  mosaic: {
    label: "Μωσαϊκό",
    schematic: [
      [30, 4, 40, 8, "text"],
      [6, 18, 28, 36, "image"],
      [36, 18, 28, 36, "block"],
      [66, 18, 28, 36, "text"],
      [6, 58, 28, 36, "text"],
      [36, 58, 28, 36, "image"],
      [66, 58, 28, 36, "block"],
    ],
  },
};

/** The intro-video layouts, in `INTRO_VIDEO_LAYOUTS` order. */
const INTRO_VIDEO_LAYOUT_OPTIONS: Record<IntroVideoLayout, Omit<VariantOption, "value">> = {
  stacked: {
    label: "Βίντεο κάτω",
    schematic: [
      [30, 6, 40, 6, "line"],
      [22, 16, 56, 10, "text"],
      [14, 34, 72, 58, "image"],
    ],
  },
  split: {
    label: "Δίπλα-δίπλα",
    schematic: [
      [4, 30, 30, 6, "line"],
      [4, 40, 40, 10, "text"],
      [4, 56, 40, 16, "text"],
      [50, 22, 46, 56, "image"],
    ],
  },
};

const HERO_POSITION_LABELS: Record<DoctorHeroPosition, string> = {
  top: "Πάνω",
  center: "Στο κέντρο",
  bottom: "Κάτω",
};

const HERO_PORTRAIT_SIZE_LABELS: Record<DoctorHeroPortraitSize, string> = {
  normal: "Κανονικό",
  large: "Μεγάλο",
};

const HERO_FOCUS_X_LABELS: Record<DoctorHeroFocusX, string> = {
  left: "Αριστερά",
  center: "Στο κέντρο",
  right: "Δεξιά",
};

const HERO_BACKDROP_TEXT_LABELS: Record<DoctorHeroBackdropText, string> = {
  all: "Πίσω από όλο το κείμενο",
  clear: "Σβήνει πριν το κείμενο",
};

/** The layouts whose form shows `name` — read from `heroEditorFields`, the one list the renderer is held to. */
function heroLayoutsShowing(name: HeroEditorProp): { variants: readonly DoctorHeroLayout[] } | undefined {
  const layouts = DOCTOR_HERO_LAYOUTS.filter((layout) => heroEditorFields(layout).includes(name));
  return layouts.length === DOCTOR_HERO_LAYOUTS.length ? undefined : { variants: layouts };
}

/**
 * Every doctor-hero field, in one order that keeps each layout's `heroEditorFields` order: the text and the
 * portrait of the split hero, the background controls of the centred one, then the booking buttons. All of
 * them sit in «Περιεχόμενο» (no «Εμφάνιση» group), so the form shows `["layout", ...heroEditorFields(layout)]`.
 */
const HERO_FIELDS: readonly (FieldSpec & { name: HeroEditorProp })[] = [
  {
    name: "kicker",
    kind: "text",
    localized: true,
    label: "Υπέρτιτλος",
    description:
      "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από το όνομα. Δεν εμφανίζεται στην κεντραρισμένη διάταξη· αν μείνει κενή, δεν εμφανίζεται.",
  },
  {
    name: "doctorName",
    kind: "text",
    localized: true,
    label: "Όνομα ιατρού",
    description:
      "Το όνομα του ιατρού, ο κύριος τίτλος της σελίδας. Αν μείνει κενό, εμφανίζεται το όνομα από τα στοιχεία του ιατρείου.",
  },
  {
    name: "specialty",
    kind: "text",
    localized: true,
    label: "Ειδικότητα",
    description:
      "Η ειδικότητα κάτω από το όνομα. Αν μείνει κενή, εμφανίζεται η ειδικότητα από τα στοιχεία του ιατρείου.",
  },
  {
    name: "trustLine",
    kind: "text",
    localized: true,
    label: "Σύντομη πρόταση",
    description: "Μία πρόταση κάτω από την ειδικότητα, π.χ. για την εμπειρία του ιατρού.",
  },
  {
    // RS-UI-S25: no default and no `newItem` text, so a new hero stores nothing until the Owner types a point.
    name: "promises",
    kind: "list",
    label: "Σημεία με τικ",
    description:
      "Προαιρετικά, έως πέντε σύντομες φράσεις με ένα τικ μπροστά, κάτω από το όνομα και την ειδικότητα και πάνω από τα κουμπιά, π.χ. «Ραντεβού την ίδια εβδομάδα». Αν μείνει κενό, δεν εμφανίζεται τίποτα.",
    itemLabel: "σημείο",
    max: HERO_PROMISES_MAX,
    fields: [text("text", "Φράση", "Μία γραμμή, χωρίς τελεία στο τέλος.")],
    newItem: { text: emptyText() },
  },
  {
    name: "colorFill",
    kind: "choice",
    group: "style",
    options: [
      { value: "strong", label: "Έντονο χρώμα" },
      { value: "tint", label: "Απαλό χρώμα" },
    ],
    default: resolveHeroColorFill(undefined),
    label: "Χρώμα φόντου",
    description:
      "Το χρώμα της πρώτης οθόνης, από τα χρώματα του ιστότοπου. Έντονο χρώμα: σκούρος τόνος του χρώματος του ιστότοπου με λευκά γράμματα. Απαλό χρώμα: ένα ελαφρύ χρώμα με τα γράμματα της σελίδας. Τα γράμματα μένουν πάντα ευανάγνωστα.",
  },
  // «Υφή» (RS-UI-GRAIN) over that color, strong or soft: like every hero field it takes its `showIf` from the layouts below,
  // in place of the background rule `grainField` writes, and names this screen's two colors in its help text.
  {
    ...grainField("surface"),
    name: "grain",
    description:
      "Μια απαλή υφή υφάσματος πάνω στο χρώμα της ενότητας, αντί για επίπεδο χρώμα. Ισχύει για «Έντονο χρώμα» και «Απαλό χρώμα». Στην εκτύπωση φαίνεται το επίπεδο χρώμα.",
  },
  {
    name: "portrait",
    kind: "media",
    frame: "photo",
    video: { field: HERO_VIDEO_PROP },
    label: "Πορτρέτο",
    description:
      "Η φωτογραφία του ιατρού, δεξιά από τα κείμενα, από τα «Πολυμέσα». Εμφανίζεται στις διατάξεις «Με πορτρέτο» και «Χρώμα και φωτογραφία». Στη «Χρώμα και φωτογραφία», μια φωτογραφία που έχει πλαίσιο «Ελεύθερη» (αποκομμένη, με διάφανο φόντο) στέκεται στο κάτω άκρο· κάθε άλλη φωτογραφία μπαίνει σε πλαίσιο με στρογγυλεμένες ή τετράγωνες γωνίες (το πεδίο «Γωνίες πλαισίου»). Στη διάταξη «Χρώμα και φωτογραφία» μπορεί να πάρει και ένα σύντομο βίντεο· μέσα στο πλαίσιο το βίντεο κόβεται από το πλαίσιο, χωρίς σβήσιμο στις άκρες· η φωτογραφία μένει υποχρεωτική.",
  },
  {
    name: "photoCorners",
    kind: "choice",
    group: "style",
    options: [
      { value: "rounded", label: "Στρογγυλεμένες" },
      { value: "square", label: "Τετράγωνες" },
    ],
    default: resolveHeroPhotoCorners(undefined),
    label: "Γωνίες πλαισίου",
    description:
      "Οι γωνίες του πλαισίου της φωτογραφίας και του βίντεο στη «Χρώμα και φωτογραφία». Δεν ισχύει όταν η φωτογραφία είναι «Ελεύθερη» (αποκομμένη).",
  },
  {
    name: "portraitAlt",
    kind: "text",
    localized: true,
    label: "Περιγραφή πορτρέτου",
    description:
      "Σύντομη περιγραφή της φωτογραφίας για όσους δεν τη βλέπουν, π.χ. το όνομα του ιατρού. Αν μείνει κενή, η φωτογραφία θεωρείται διακοσμητική.",
  },
  {
    name: "portraitSize",
    kind: "choice",
    options: DOCTOR_HERO_PORTRAIT_SIZES.map((value) => ({ value, label: HERO_PORTRAIT_SIZE_LABELS[value] })),
    default: resolveHeroPortraitSize(undefined),
    label: "Μέγεθος πορτρέτου",
    description:
      "Στον υπολογιστή, η φωτογραφία του ιατρού γίνεται μεγαλύτερη δίπλα στα κείμενα. Για καθαρό αποτέλεσμα η φωτογραφία πρέπει να έχει πλάτος τουλάχιστον 880 px. Στο κινητό δεν αλλάζει τίποτα.",
  },
  {
    name: "portraitAnimation",
    kind: "animation",
    label: "Κίνηση πορτρέτου",
    description:
      "Μόνο το πορτρέτο του ιατρού (το πλαίσιο μαζί με τη φωτογραφία) μπαίνει με κίνηση, π.χ. ανεβαίνει από κάτω. Τα κείμενα και τα κουμπιά δεν αλλάζουν. Ισχύει μόνο στη διάταξη «Με πορτρέτο».",
  },
  {
    name: "background",
    kind: "media",
    blur: { sourceField: HERO_BACKGROUND_SOURCE_PROP, levelField: HERO_BACKGROUND_BLUR_PROP },
    label: "Φωτογραφία φόντου",
    description:
      "Η φωτογραφία πίσω από το όνομα (jpg ή png), από τα «Πολυμέσα». Εμφανίζεται στις διατάξεις «Με πορτρέτο», «Κεντραρισμένο», «Πλήρης φωτογραφία» και «Φωτογραφία, κείμενο κάτω αριστερά».",
  },
  {
    name: "backgroundVeil",
    kind: "number",
    min: HERO_VEIL_MIN,
    max: HERO_VEIL_MAX,
    default: HERO_VEIL_DEFAULT,
    label: "Σκίαση φόντου (%)",
    description:
      "50–95. Μεγαλύτερη τιμή = πιο ξεθωριασμένη φωτογραφία και πιο ευανάγνωστο κείμενο. Αν το πεδίο μείνει κενό, ισχύει η προεπιλογή 70.",
  },
  {
    name: "backgroundPosition",
    kind: "choice",
    options: DOCTOR_HERO_POSITIONS.map((value) => ({ value, label: HERO_POSITION_LABELS[value] })),
    default: resolveHeroPosition(undefined),
    label: "Θέση φωτογραφίας",
    description: "Ποιο μέρος της φωτογραφίας μένει ορατό όταν κόβεται για να χωρέσει: το πάνω, το μεσαίο ή το κάτω.",
  },
  {
    name: "backgroundFocusX",
    kind: "choice",
    options: DOCTOR_HERO_FOCUS_X.map((value) => ({ value, label: HERO_FOCUS_X_LABELS[value] })),
    default: resolveHeroFocusX(undefined),
    label: "Οριζόντια θέση φωτογραφίας",
    description:
      "Ποιο μέρος της φωτογραφίας μένει ορατό όταν κόβεται στα πλάγια, κυρίως στο κινητό: το αριστερό, το μεσαίο ή το δεξιό. Μαζί με τη «Θέση φωτογραφίας» ορίζει το σημείο της φωτογραφίας που μένει πάντα στο κάδρο.",
  },
  {
    name: "backdropBehindText",
    kind: "choice",
    options: DOCTOR_HERO_BACKDROP_TEXT.map((value) => ({ value, label: HERO_BACKDROP_TEXT_LABELS[value] })),
    default: resolveHeroBackdropText(undefined),
    label: "Θολό φόντο",
    description:
      "Πού φαίνεται η θολή φωτογραφία φόντου στη διάταξη «Με πορτρέτο». «Πίσω από όλο το κείμενο»: όπως ήταν. «Σβήνει πριν το κείμενο»: στο κινητό και στο tablet μένει πίσω από το όνομα, την ειδικότητα, το πορτρέτο και το κουμπί και σβήνει απαλά πριν τη σύντομη πρόταση· στον υπολογιστή μένει γύρω από το πορτρέτο και σβήνει προς τα κείμενα. Έτσι το κείμενο διαβάζεται πάνω στο καθαρό χρώμα της σελίδας.",
  },
  {
    name: "photoCard",
    kind: "choice",
    group: "style",
    options: [
      { value: "none", label: "Καμία" },
      { value: "rating", label: "Βαθμολογία Google" },
      { value: "hours", label: "Σημερινό ωράριο" },
    ],
    default: resolveHeroPhotoCard(undefined),
    label: "Κάρτα στη φωτογραφία",
    description:
      "Μια μικρή κάρτα πάνω στη φωτογραφία: η βαθμολογία Google του ιατρείου με τα αστέρια και τον αριθμό των κριτικών, ή το σημερινό ωράριο. Τα στοιχεία έρχονται από τις «Ρυθμίσεις ιστότοπου» (Βαθμολογία, Επικοινωνία & ωράριο)· αν λείπουν, η κάρτα δεν εμφανίζεται. Στο κινητό μπαίνει κάτω από τη φωτογραφία.",
  },
  {
    name: "bookOnlineLabel",
    kind: "text",
    localized: true,
    label: "Κουμπί online κράτησης",
    description:
      "Το κείμενο του κουμπιού που οδηγεί στη φόρμα κράτησης της σελίδας (Cal.com), π.χ. «Κλείστε ραντεβού online». Εμφανίζεται μόνο όταν η κράτηση Cal.com είναι ενεργή και κάποια σελίδα έχει την ενότητα «Κράτηση ραντεβού»· το κουμπί οδηγεί σε εκείνη τη σελίδα. Αν μείνει κενό, το κουμπί δεν εμφανίζεται.",
  },
  {
    name: "bookDoctorAnytimeLabel",
    kind: "text",
    localized: true,
    label: "Κουμπί DoctorAnytime",
    description:
      "Το κείμενο του κουμπιού προς το προφίλ στο DoctorAnytime όταν είναι το μοναδικό κουμπί κράτησης, π.χ. «Κλείστε ραντεβού». Εμφανίζεται μόνο όταν υπάρχει σύνδεσμος DoctorAnytime· αν μείνει κενό, το κουμπί δεν εμφανίζεται.",
  },
  {
    name: "bookDoctorAnytimeSecondaryLabel",
    kind: "text",
    localized: true,
    label: "Δεύτερο κουμπί DoctorAnytime",
    description:
      "Το κείμενο του κουμπιού DoctorAnytime όταν δίπλα του υπάρχει και το κουμπί online κράτησης, π.χ. «…στο DoctorAnytime». Αν μείνει κενό, το κουμπί δεν εμφανίζεται.",
  },
  {
    // Plan 36 WP4 (audit I11): an optional Call button beside the booking ones; no default, so a site opts in.
    name: "callLabel",
    kind: "text",
    localized: true,
    label: "Κουμπί κλήσης",
    description:
      "Το κείμενο ενός κουμπιού που καλεί το τηλέφωνο του ιατρείου, π.χ. «Καλέστε μας». Εμφανίζεται μόνο όταν υπάρχει τηλέφωνο στις «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο»· αν μείνει κενό, το κουμπί δεν εμφανίζεται.",
  },
  {
    // Plan 36 follow-ups: off keeps the centred hero's pre-WP4 look (buttons on phones only); new sections start on.
    name: "desktopButtons",
    kind: "toggle",
    default: false,
    label: "Κουμπιά σε υπολογιστή",
    description:
      "Όταν είναι ενεργό, τα κουμπιά ραντεβού και τηλεφώνου φαίνονται κάτω από το όνομα και σε υπολογιστή και σε tablet. Ανενεργό: μόνο στο κινητό, γιατί στις μεγάλες οθόνες το κουμπί ραντεβού είναι ήδη στην κορυφή της σελίδας.",
  },
];

/**
 * The heading a freshly inserted section starts with: the neutral wording of the messages file's `services.*` /
 * `introVideo.*`. The kicker is also what the renderer falls back to for an empty one; the title is not (an
 * empty title lets the kicker be the heading), so `doctor-specs.test.ts` holds only the kicker to the fallback.
 */
const SERVICES_HEADING = {
  kicker: { el: "Υπηρεσίες", en: "Services" },
  title: { el: "Τι προσφέρουμε", en: "What we offer" },
};
const INTRO_VIDEO_HEADING = {
  kicker: { el: "Γνωρίστε τον ιατρό", en: "Meet the doctor" },
  title: { el: "Μια εισαγωγή", en: "An introduction" },
};

/** A new rendition or poster row starts as the 720p file (1280 px wide): a row needs a width to be used at all. */
const VIDEO_WIDTH_DEFAULT = 1280;
/** The widest (or, for a portrait video, tallest) frame a size field accepts: 8K. */
const VIDEO_SIZE_MAX = 7680;
/** «Πόσες εμφανίζονται» (plan 36): the number a homepage list suggests, and the most the field takes. */
const SERVICES_LIMIT_SUGGESTED = 6;
const SERVICES_LIMIT_MAX = 50;
/** The languages a caption file can be in: the site's two. */
const CAPTION_LOCALES = [
  { value: "el", label: "Ελληνικά" },
  { value: "en", label: "Αγγλικά" },
];

/** The video types a file can be (the first, empty one lets the file name decide: .mp4, .m4v and .webm are known). */
const VIDEO_TYPE_OPTIONS = [
  { value: "", label: "Αυτόματα" },
  { value: "video/mp4", label: "Βίντεο MP4" },
  { value: "video/webm", label: "Βίντεο WebM" },
  { value: "video/quicktime", label: "Βίντεο MOV" },
];

export const PEOPLE_SPECS: SpecMap = {
  "doctor-hero": {
    type: "doctor-hero",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πού μπαίνουν τα κείμενα και η φωτογραφία.",
      more:
        "Το λογότυπο είναι πάντα το λογότυπο της Ταυτότητας του ιστότοπου, όχι ρύθμιση αυτής της ενότητας· ο υπέρτιτλος και το πορτρέτο δεν εμφανίζονται στην κεντραρισμένη διάταξη.",
      options: variantOptions(HERO_LAYOUT_OPTIONS, DOCTOR_HERO_LAYOUTS),
      default: resolveHeroLayout(undefined),
    },
    fields: HERO_FIELDS.map((field) => {
      const showIf = heroLayoutsShowing(field.name);
      return showIf ? { ...field, showIf } : field;
    }),
    // The name and the specialty stay empty: the hero then shows the ones in «Ρυθμίσεις ιστότοπου → Ιατρείο».
    defaults: {
      trustLine: {
        el: "Γράψτε εδώ μια σύντομη πρόταση για το ιατρείο.",
        en: "Write one short sentence about the office here.",
      },
      bookOnlineLabel: { el: "Κλείστε ραντεβού online", en: "Book online" },
      bookDoctorAnytimeLabel: { el: "Κλείστε ραντεβού", en: "Book an appointment" },
      bookDoctorAnytimeSecondaryLabel: { el: "…στο DoctorAnytime", en: "…on DoctorAnytime" },
      // A new hero shows its buttons at every width; an existing one without the key keeps the phone-only row.
      desktopButtons: true,
    },
  },
  "about-doctor": {
    type: "about-doctor",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πού μπαίνει η φωτογραφία σε σχέση με το κείμενο.",
      more:
        "Η φωτογραφία του ιατρού αριστερά, δεξιά ή πάνω από το κείμενο, πλατιά· ή μόνο το κείμενο, χωρίς φωτογραφία· ή «Προσωπική ιστορία»: η φωτογραφία σε κορνίζα, λίγο γερτή, με λεζάντα, δίπλα σε σύντομα κείμενα με μικρούς τίτλους (γράψτε τους στο κείμενο με «### »). Στο κινητό η φωτογραφία και το κείμενο μπαίνουν πάντα το ένα κάτω από το άλλο.",
      options: variantOptions(ABOUT_LAYOUT_OPTIONS, ABOUT_DOCTOR_LAYOUTS),
      default: resolveAboutLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
        "Ο μεγάλος τίτλος της παρουσίασης του ιατρού. Αν μείνει κενός, δεν εμφανίζεται.",
      ),
      {
        name: "body",
        kind: "text",
        localized: true,
        multiline: true,
        rich: true,
        label: "Κείμενο",
        description: "Το κείμενο για τον ιατρό: η πορεία του, η προσέγγισή του. Αν μείνει κενό, δεν εμφανίζεται.",
      },
      {
        name: "portrait",
        kind: "media",
        frame: "photo",
        label: "Πορτρέτο",
        showIf: ABOUT_PORTRAIT_LAYOUTS,
        description:
          "Η φωτογραφία του ιατρού, από τα «Πολυμέσα». Όταν πρέπει να κοπεί, μένει ορατό το πάνω μέρος της.",
      },
      {
        name: "portraitAlt",
        kind: "text",
        localized: true,
        label: "Περιγραφή πορτρέτου",
        showIf: ABOUT_PORTRAIT_LAYOUTS,
        description:
          "Σύντομη περιγραφή της φωτογραφίας για όσους δεν τη βλέπουν, π.χ. το όνομα του ιατρού. Αν μείνει κενή, η φωτογραφία θεωρείται διακοσμητική.",
      },
      {
        name: "portraitCaption",
        kind: "text",
        localized: true,
        label: "Λεζάντα φωτογραφίας",
        showIf: { variants: ["story"] },
        description: "Μια σύντομη λεζάντα κάτω από τη φωτογραφία, π.χ. «Στο ιατρείο, 2024». Αν μείνει κενή, δεν εμφανίζεται.",
      },
      {
        name: "linkLabel",
        kind: "text",
        localized: true,
        label: "Κείμενο κουμπιού",
        description:
          "Το κείμενο ενός κουμπιού κάτω από το κείμενο, π.χ. «Πλήρες βιογραφικό». Εμφανίζεται μόνο μαζί με τη «Διεύθυνση κουμπιού»· αν μείνει κενό, το κουμπί δεν εμφανίζεται.",
      },
      {
        name: "linkHref",
        kind: "text",
        localized: false,
        pageLink: true,
        label: "Διεύθυνση κουμπιού",
        description:
          "Πού οδηγεί το κουμπί: διαλέξτε μια σελίδα του ιστότοπου ή «Εξωτερικός σύνδεσμος» για μια διεύθυνση που γράφετε εσείς. Αν μείνει «— καμία —», το κουμπί δεν εμφανίζεται.",
      },
      ...toneFields("surface"),
    ],
    defaults: {
      kicker: { el: "Ο ιατρός", en: "The doctor" },
      title: { el: "Γράψτε εδώ τον τίτλο της παρουσίασης", en: "Write the title of the introduction here" },
      body: {
        el: "Γράψτε εδώ λίγα λόγια για τον ιατρό: την πορεία του και την προσέγγισή του στους ασθενείς.",
        en: "Write a few words about the doctor here: their career and how they work with patients.",
      },
    },
  },
  // The cards are `practice.services[]`, edited once for the whole site; the section's own props are the
  // heading over them and the pictogram the cards without an icon share.
  services: {
    type: "services",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πώς εμφανίζονται οι υπηρεσίες.",
      more:
        "Εικονίδια: κάθε υπηρεσία σε κάρτα με το εικονίδιό της. Φωτογραφίες: πάνω από κάθε κάρτα η φωτογραφία της υπηρεσίας, ή το εικονίδιό της όταν δεν έχει φωτογραφία. Σύντομη λίστα: μία γραμμή με το όνομα για κάθε υπηρεσία, σε δύο στήλες. Αναδιπλούμενη λίστα: μία γραμμή για κάθε υπηρεσία με το όνομα και τη σύντομη περιγραφή της· με ένα κλικ ανοίγει και δείχνει τη φωτογραφία της, το κείμενο της σελίδας της και τον σύνδεσμο «Περισσότερα» (ανοιχτή μένει μία κάθε φορά). Φωτογραφίες με τίτλο: μεγάλες φωτογραφίες, τρεις σε κάθε σειρά στον υπολογιστή, με τον τίτλο πάνω στη φωτογραφία· μια υπηρεσία χωρίς φωτογραφία δείχνει ένα απαλό χρωματιστό πλαίσιο. Λίστα με σημάδια: κάθε υπηρεσία σε μία γραμμή με ένα σημάδι και το όνομά της· με ένα πάτημα ανοίγει και δείχνει τη σύντομη περιγραφή της. Σε υπολογιστή μία φωτογραφία μπαίνει δίπλα στη λίστα. Όταν κάποια υπηρεσία έχει «Ομάδα», οι υπηρεσίες χωρίζονται κάτω από τον τίτλο της ομάδας τους. Φωτογραφία και χρώμα: κάθε υπηρεσία σε δύο ίσες κάρτες, τη φωτογραφία της και μια κάρτα σε απαλό χρώμα με το όνομα πάνω και το κείμενο κάτω· η φωτογραφία αλλάζει πλευρά από ζευγάρι σε ζευγάρι. Στο κινητό οι κάρτες μπαίνουν η μία κάτω από την άλλη. Εναλλάξ με φωτογραφία: κάθε υπηρεσία σε μια γραμμή με μια μεγάλη στρογγυλεμένη φωτογραφία και δίπλα το όνομα και λίγες γραμμές· η φωτογραφία αλλάζει πλευρά από γραμμή σε γραμμή. Στο κινητό η φωτογραφία μπαίνει πρώτη. Μωσαϊκό: οι υπηρεσίες σε ίσα τετράγωνα που εναλλάσσονται με σταθερή σειρά, φωτογραφία, απαλό χρώμα και απλό κείμενο· η σειρά των υπηρεσιών αποφασίζει ποια μπαίνει σε ποιο τετράγωνο. Τρία στη σειρά σε υπολογιστή, δύο σε tablet, ένα στο κινητό.",
      options: variantOptions(SERVICES_LAYOUT_OPTIONS, SERVICES_LAYOUTS),
      default: resolveServicesLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Υπηρεσίες». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος πάνω από τις κάρτες των υπηρεσιών. Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος, σε μέγεθος τίτλου.",
      ),
      {
        name: "defaultIcon",
        kind: "media",
        frame: "icon",
        // The compact list draws no pictogram; the accordion shows it in an opened row without a photo.
        showIf: { variants: ["icon-cards", "photo-cards", "accordion"] },
        label: "Προεπιλεγμένο εικονίδιο",
        description:
          "Το εικονίδιο στην κάρτα κάθε υπηρεσίας που δεν έχει δικό της, από τα «Πολυμέσα». Αν μείνει κενό, αυτές οι κάρτες εμφανίζονται χωρίς εικονίδιο.",
      },
      {
        // Plan 36 (WP0 model, WP4 drawing); no default, so a new section lists every service.
        name: "limit",
        kind: "number",
        min: 1,
        max: SERVICES_LIMIT_MAX,
        default: SERVICES_LIMIT_SUGGESTED,
        // Empty means «all of them», never a 6 that is not stored.
        required: true,
        label: "Πόσες εμφανίζονται",
        description:
          "Πόσες υπηρεσίες δείχνει η ενότητα, οι πρώτες της λίστας, π.χ. 6 στην αρχική σελίδα· από κάτω μπαίνει τότε ο σύνδεσμος «Όλες οι υπηρεσίες», αν ο ιστότοπος έχει σελίδα «Υπηρεσίες». Αν μείνει κενό, εμφανίζονται όλες.",
      },
      // «Λίστα με σημάδια»: one picture beside the list, on a computer only.
      {
        ...image(
          "photo",
          "Φωτογραφία δίπλα στη λίστα",
          "Μία φωτογραφία δίπλα στη λίστα, σε υπολογιστή, από τα «Πολυμέσα». Στο κινητό δεν εμφανίζεται. Αν λείπει, η λίστα πιάνει όλο το πλάτος.",
        ),
        showIf: { variants: ["ticked"] },
      },
      {
        name: "photoAlt",
        kind: "text",
        localized: true,
        label: "Περιγραφή φωτογραφίας",
        description: "Σύντομη περιγραφή της φωτογραφίας για όσους δεν τη βλέπουν. Αν μείνει κενή, η φωτογραφία θεωρείται διακοσμητική.",
        showIf: { variants: ["ticked"] },
      },
      {
        // Owner decision O1: only the card layouts have cards to turn into rows (`hasPhoneRows`).
        name: SERVICES_PHONE_LAYOUT_PROP,
        kind: "choice",
        group: "style",
        subgroup: "layout",
        showIf: { variants: ["icon-cards", "photo-cards"] },
        options: SERVICES_PHONE_LAYOUTS.map((value) => ({ value, label: SERVICES_PHONE_LAYOUT_LABELS[value] })),
        default: resolveServicesPhoneLayout(undefined),
        label: "Στο κινητό",
        description:
          "Πώς δείχνουν οι υπηρεσίες σε οθόνη κινητού. Κάρτες: όπως πάντα, μία κάρτα σε κάθε σειρά (δύο με «Μικρό» στο «Μέγεθος»). Γραμμές: κάθε υπηρεσία σε μία χαμηλή γραμμή, με μικρή φωτογραφία ή το εικονίδιο αριστερά, τον τίτλο και μία γραμμή της περιγραφής· όλη η γραμμή ανοίγει τη σελίδα της υπηρεσίας. Σε tablet και υπολογιστή δεν αλλάζει τίποτα.",
      },
      ...sizeFields(),
    ],
    defaults: { kicker: SERVICES_HEADING.kicker, title: SERVICES_HEADING.title },
    data: {
      note: "Οι υπηρεσίες είναι κοινές για όλο τον ιστότοπο· αλλάζουν με «Επεξεργασία υπηρεσιών…» πιο κάτω ή από «Ρυθμίσεις ιστότοπου → Ιατρείο».",
      source: "services",
    },
  },
  // The video files are the site's own (`public/images/video/`, or the media library for a poster): the
  // section names them by path, one row per rendition, and renders nothing until it has a usable one.
  "intro-video": {
    type: "intro-video",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πού μπαίνει το βίντεο σε σχέση με το κείμενο.",
      more:
        "Βίντεο κάτω: ο τίτλος και το κείμενο στο κέντρο, πάνω από το βίντεο. Δίπλα-δίπλα: σε μεγάλη οθόνη ο τίτλος και το κείμενο αριστερά και το βίντεο δεξιά· στο κινητό το ένα κάτω από το άλλο.",
      options: variantOptions(INTRO_VIDEO_LAYOUT_OPTIONS, INTRO_VIDEO_LAYOUTS),
      default: resolveIntroVideoLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Γνωρίστε τον ιατρό». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος της ενότητας, π.χ. «Μια εισαγωγή». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος, σε μέγεθος τίτλου.",
      ),
      {
        // Absent = false = today's markup (the default kicker shows when the field is empty).
        name: "hideKicker",
        kind: "toggle",
        default: false,
        label: "Χωρίς υπέρτιτλο",
        description:
          "Όταν είναι ενεργό, δεν εμφανίζεται καθόλου υπέρτιτλος, ούτε η προεπιλεγμένη φράση «Γνωρίστε τον ιατρό». Αν και ο τίτλος μείνει κενός, η ενότητα δεν έχει καθόλου επικεφαλίδα.",
      },
      richParagraph(
        "intro",
        "Πρόλογος",
        "Λίγες προτάσεις κάτω από τον τίτλο, π.χ. τι θα δει ο επισκέπτης στο βίντεο. Αφήστε μια κενή γραμμή για νέα παράγραφο. Αν μείνει κενό, δεν εμφανίζεται.",
      ),
      {
        name: "videoTitle",
        kind: "text",
        localized: true,
        // The accessible name of the player, never drawn as text: nothing on the canvas to edit in place.
        inline: false,
        label: "Περιγραφή βίντεο",
        description:
          "Σύντομη περιγραφή του βίντεο για όσους δεν το βλέπουν, π.χ. «Ο ιατρός συστήνεται». Αν μείνει κενή, χρησιμοποιείται το «Εισαγωγικό βίντεο: όνομα ιατρού»· σε έγγραφο χωρίς ιατρό, ο τίτλος της ενότητας.",
      },
      {
        name: "sources",
        kind: "list",
        itemLabel: "αρχείο βίντεο",
        label: "Αρχεία βίντεο",
        description:
          "Τα αρχεία του βίντεο δεν ανεβαίνουν από τον επεξεργαστή: τα τοποθετεί στα αρχεία του ιστότοπου ο διαχειριστής του, που σας δίνει και τη διαδρομή καθενός· μέχρι τότε η ενότητα δεν εμφανίζεται. Εδώ δηλώνετε το ίδιο βίντεο σε ένα ή περισσότερα μεγέθη, με οποιαδήποτε σειρά. Όταν ο επισκέπτης πατήσει αναπαραγωγή, φορτώνεται ΜΟΝΟ ένα από αυτά, ανάλογα με το πλάτος του παίκτη και τη σύνδεσή του. Αν δεν υπάρχει κανένα έγκυρο αρχείο, η ενότητα δεν εμφανίζεται καθόλου.",
        newItem: { src: "", width: VIDEO_WIDTH_DEFAULT },
        rowCheck: "video-file",
        fields: [
          {
            name: "src",
            kind: "text",
            localized: false,
            label: "Διαδρομή βίντεο",
            description:
              "Πού βρίσκεται το αρχείο: μια διαδρομή που ξεκινά με /, π.χ. /images/video/intro-720.mp4 (αρχείο του φακέλου public — μόνο εκεί το βίντεο παίζει σε Safari και iPhone), ή μια διαδρομή των «Πολυμέσων» (content/media/…).",
          },
          {
            name: "type",
            kind: "choice",
            options: VIDEO_TYPE_OPTIONS,
            default: "",
            label: "Τύπος αρχείου",
            description:
              "Τι είδους βίντεο είναι το αρχείο. Το «Αυτόματα» αρκεί όταν το όνομά του τελειώνει σε .mp4, .m4v ή .webm· για αρχείο .mov διαλέξτε MOV.",
          },
          {
            name: "width",
            kind: "number",
            min: 1,
            max: VIDEO_SIZE_MAX,
            default: VIDEO_WIDTH_DEFAULT,
            // The player ignores a file without a width: an empty input, never a 1280 that is not stored.
            required: true,
            label: "Πλάτος αρχείου (pixel)",
            description:
              "Το πλάτος του βίντεο σε pixel, π.χ. 1280 για το αρχείο 720p. Με βάση αυτό επιλέγεται το κατάλληλο αρχείο. Γράψτε πάντα το πραγματικό πλάτος του αρχείου και μην αφήνετε το πεδίο κενό: ένα αρχείο χωρίς πλάτος αγνοείται.",
          },
        ],
      },
      {
        name: "posters",
        kind: "list",
        itemLabel: "εικόνα",
        label: "Εξώφυλλο",
        description:
          "Το ακίνητο κάδρο που φαίνεται πριν πατηθεί η αναπαραγωγή, σε ένα ή περισσότερα πλάτη· ο περιηγητής παίρνει το κατάλληλο. Αν δεν υπάρχει, εμφανίζεται μόνο το κουμπί αναπαραγωγής.",
        newItem: { src: "", width: VIDEO_WIDTH_DEFAULT },
        rowCheck: "video-poster",
        fields: [
          {
            name: "src",
            kind: "text",
            localized: false,
            label: "Διαδρομή εικόνας",
            description:
              "Όπως στα αρχεία βίντεο: μια διαδρομή που ξεκινά με /, π.χ. /images/video/intro-poster.webp, ή μια διαδρομή των «Πολυμέσων» (content/media/…).",
          },
          {
            name: "width",
            kind: "number",
            min: 1,
            max: VIDEO_SIZE_MAX,
            default: VIDEO_WIDTH_DEFAULT,
            required: true,
            label: "Πλάτος εικόνας (pixel)",
            description:
              "Το πλάτος αυτής της εικόνας σε pixel, π.χ. 640. Γράψτε πάντα το πραγματικό πλάτος και μην αφήνετε το πεδίο κενό: μια εικόνα χωρίς πλάτος αγνοείται.",
          },
        ],
      },
      {
        name: "width",
        kind: "number",
        min: 1,
        max: VIDEO_SIZE_MAX,
        default: 1920,
        // The player takes the two only together (`videoAspectRatio`): an empty input, never a 1920 that is not stored.
        required: true,
        label: "Πλάτος βίντεο (pixel)",
        description:
          "Το πλάτος του βίντεο σε pixel, π.χ. 1920. Μαζί με το ύψος ορίζει το σχήμα του παίκτη πριν φορτώσει οτιδήποτε· αν λείπει το ένα από τα δύο, το σχήμα είναι 16:9.",
      },
      {
        name: "height",
        kind: "number",
        min: 1,
        max: VIDEO_SIZE_MAX,
        default: 1080,
        required: true,
        label: "Ύψος βίντεο (pixel)",
        description: "Το ύψος του βίντεο σε pixel, π.χ. 1080. Ισχύει μόνο μαζί με το πλάτος· αν λείπει το ένα από τα δύο, το σχήμα είναι 16:9.",
      },
      // Plan 36: the link button (WP4) and the captions (`<track>`s in the player, follow-ups) are drawn.
      {
        name: "captions",
        kind: "list",
        itemLabel: "αρχείο υποτίτλων",
        label: "Υπότιτλοι",
        description:
          "Οι υπότιτλοι του βίντεο, ένα αρχείο WebVTT (.vtt) για κάθε γλώσσα. Όπως τα αρχεία βίντεο, τα τοποθετεί ο διαχειριστής του ιστότοπου και σας δίνει τη διαδρομή τους. Το κείμενο των υποτίτλων χρειάζεται την έγκριση του ιατρού. Αν δεν υπάρχει κανένα, το βίντεο παίζει χωρίς υπότιτλους.",
        newItem: { locale: "el", src: "" },
        rowCheck: "video-caption",
        uniqueChoice: {
          field: "locale",
          warning: "Υπάρχει ήδη αρχείο υποτίτλων για αυτή τη γλώσσα. Η γραμμή δεν θα χρησιμοποιηθεί· αλλάξτε τη γλώσσα ή αφαιρέστε τη.",
        },
        fields: [
          {
            name: "locale",
            kind: "choice",
            options: CAPTION_LOCALES,
            default: "el",
            label: "Γλώσσα υποτίτλων",
            description: "Η γλώσσα στην οποία είναι γραμμένοι οι υπότιτλοι αυτού του αρχείου.",
          },
          {
            name: "src",
            kind: "text",
            localized: false,
            label: "Διαδρομή υποτίτλων",
            description: "Πού βρίσκεται το αρχείο: μια διαδρομή που ξεκινά με /, π.χ. /images/video/intro.el.vtt.",
          },
        ],
      },
      {
        name: "linkLabel",
        kind: "text",
        localized: true,
        label: "Κείμενο κουμπιού",
        description:
          "Το κείμενο ενός κουμπιού κάτω από το εισαγωγικό κείμενο, π.χ. «Βιογραφικό». Εμφανίζεται μόνο μαζί με τη «Διεύθυνση κουμπιού»· αν μείνει κενό, το κουμπί δεν εμφανίζεται.",
      },
      {
        name: "linkHref",
        kind: "text",
        localized: false,
        // A page picker with «Εξωτερικός σύνδεσμος», like the freeform buttons (plan 40); the stored value is unchanged.
        pageLink: true,
        label: "Διεύθυνση κουμπιού",
        description:
          "Πού οδηγεί το κουμπί: διαλέξτε μια σελίδα του ιστότοπου ή «Εξωτερικός σύνδεσμος» για μια διεύθυνση που γράφετε εσείς. Αν μείνει «— καμία —», το κουμπί δεν εμφανίζεται.",
      },
    ],
    // No file is named: the engine ships no video, and an invented path would be a dead player.
    defaults: { kicker: INTRO_VIDEO_HEADING.kicker, title: INTRO_VIDEO_HEADING.title },
  },
};
