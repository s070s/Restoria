import type { ChoiceOption, FieldBase, FieldSpec, SchematicBox, SpecMap } from "../field-spec";
import { LIST_SOURCES, type ListSource } from "../parts/bindings";
import { PARTS_LIMITS } from "../parts/limits";
import { LIST_DISPLAY_CHOICES, LIST_DISPLAY_HINT } from "./parts-lists";
import type { PartKind } from "../parts/tokens";

/**
 * The field spec of the parts group (plan 42 phase 2): «Σύνθεση». One map per group (plan 34 §7.1), so the
 * builder's packages never edit another group's file.
 */
export const PARTS_SPECS: SpecMap = {
  // «Σύνθεση» (plan 42 phase 2): its props are one part tree, edited part by part in the side panel's tree editor
  // (`PART_SPECS` below), so the section has no fields of its own. A new one starts as a title, a text and the
  // booking button.
  parts: {
    type: "parts",
    fields: [],
    defaults: {
      partsVersion: 1,
      root: {
        id: "root",
        kind: "box",
        style: { width: "wide", padding: "l", gap: "m", align: "start" },
        children: [
          { id: "title", kind: "text", props: { role: "title", text: { el: "Γράψτε εδώ τον τίτλο", en: "Write the title here" } } },
          { id: "text", kind: "rich", props: { text: { el: "Γράψτε εδώ ένα σύντομο κείμενο για τον επισκέπτη.", en: "Write a short text for the visitor here." } } },
          { id: "book", kind: "button", props: { label: { el: "Κλείστε ραντεβού", en: "Book an appointment" }, target: { type: "action", action: "book" } } },
        ],
      },
    },
  },
};

// ---- the parts' own fields (the tree editor's «Περιεχόμενο» and «Στυλ») -----------------------------------------

/**
 * A content field of a part. Most are drawn by the spec editor's field loop; `widget` names the few the tree editor
 * draws itself — where a button leads («target»), an icon of the parts' short list («icon»), a saved component
 * («component»). `bindable`: inside a list (or from the site's facts) the value may be taken from the data (§2.6).
 */
export type PartContentField = FieldSpec & { widget?: "target" | "icon" | "component"; bindable?: boolean };

/**
 * A style field of a part: a few chips. `home`: where its desktop value is stored (most in `style`, the layout
 * values in `props`). `devices` (D2): which devices may keep a value of their own — every device, the desktop and
 * the phone (the size), only the phone (reverse order); without it the one value holds on every device.
 * `numeric`: the chips' values are stored as numbers (columns). `contrast`: the colour role the theme's contrast
 * check gates (§2.5). `onlyFor`: shown only while the part's layout or display is that one.
 */
export type PartStyleField = Extract<FieldSpec, { kind: "choice" } | { kind: "toggle" }> & {
  home: "style" | "props";
  devices?: "all" | "desktop-phone" | "phone-only";
  numeric?: boolean;
  contrast?: "background" | "text-color";
  onlyFor?: "grid";
  /** A small picture per option value, where one says more than the word. */
  schematics?: Readonly<Record<string, readonly SchematicBox[]>>;
};

/**
 * The animation field of a part (RS-ANIM-05): not a chip but one button, «Κίνηση…», that opens the animation panel (`animation-panel.tsx`), which
 * edits the part's `style.animation` (four groups: entrance, hover and keyboard, attention and click, scroll-linked). It replaces the two
 * chip fields «Εφέ ποντικιού» and «Εφέ εμφάνισης» (`style.hover`, `style.reveal`), whose old values the panel opens as their mapped values.
 * Every visible kind takes it (design 4.1); a spacer draws nothing and a `use` draws its component's parts, which carry their own.
 */
type PartAnimationField = FieldBase & { kind: "animation"; home: "style" };

interface PartSpec {
  kind: PartKind;
  /** The part's name in the editor (≤ 2 words). */
  label: string;
  content: readonly PartContentField[];
  style: readonly PartStyleField[];
  /** The part's «Κίνηση…» field, for the kinds that take an animation. */
  animation?: PartAnimationField;
}

const STEP_OPTIONS: readonly ChoiceOption[] = [
  { value: "none", label: "Χωρίς" },
  { value: "xs", label: "XS" },
  { value: "s", label: "S" },
  { value: "m", label: "M" },
  { value: "l", label: "L" },
  { value: "xl", label: "XL" },
];

const ALIGN_OPTIONS: readonly ChoiceOption[] = [
  { value: "start", label: "Αρχή" },
  { value: "center", label: "Κέντρο" },
  { value: "end", label: "Τέλος" },
];

const COLUMN_OPTIONS: readonly ChoiceOption[] = ["1", "2", "3", "4", "5", "6"].map((value) => ({ value, label: value }));

/** The box layouts' pictures: the same 0–100 boxes as the sections' variant thumbnails. */
const LAYOUT_SCHEMATICS: Record<string, readonly SchematicBox[]> = {
  "stack-v": [
    [10, 10, 80, 20, "block"],
    [10, 40, 80, 20, "block"],
    [10, 70, 80, 20, "block"],
  ],
  "stack-h": [
    [6, 25, 26, 50, "block"],
    [37, 25, 26, 50, "block"],
    [68, 25, 26, 50, "block"],
  ],
  grid: [
    [10, 12, 36, 34, "block"],
    [54, 12, 36, 34, "block"],
    [10, 54, 36, 34, "block"],
    [54, 54, 36, 34, "block"],
  ],
  free: [
    [8, 10, 50, 30, "block"],
    [40, 48, 52, 22, "block"],
    [14, 76, 30, 14, "block"],
  ],
};

const WIDTH_SCHEMATICS: Record<string, readonly SchematicBox[]> = {
  full: [[4, 30, 92, 40, "block"]],
  wide: [[12, 30, 76, 40, "block"]],
  text: [[24, 30, 52, 40, "block"]],
  narrow: [[32, 30, 36, 40, "block"]],
};

const gap = (description: string): PartStyleField => ({
  name: "gap",
  kind: "choice",
  home: "style",
  devices: "all",
  options: STEP_OPTIONS,
  default: "none",
  label: "Απόσταση",
  description,
});

const padding = (description: string): PartStyleField => ({
  name: "padding",
  kind: "choice",
  home: "style",
  devices: "all",
  options: STEP_OPTIONS,
  default: "none",
  label: "Εσωτερικό κενό",
  description,
});

const columns = (home: "style" | "props"): PartStyleField => ({
  name: "columns",
  kind: "choice",
  home,
  devices: "all",
  numeric: true,
  onlyFor: "grid",
  options: COLUMN_OPTIONS,
  default: "1",
  label: "Στήλες",
  description: "Πόσα στοιχεία μπαίνουν σε κάθε σειρά του πλέγματος.",
});

const align = (description: string): PartStyleField => ({
  name: "align",
  kind: "choice",
  home: "style",
  devices: "all",
  options: ALIGN_OPTIONS,
  default: "start",
  label: "Στοίχιση",
  description,
});

const textColor: PartStyleField = {
  name: "textColor",
  kind: "choice",
  home: "style",
  contrast: "text-color",
  options: [
    { value: "auto", label: "Αυτόματο" },
    { value: "muted", label: "Απαλό" },
    { value: "accent", label: "Έμφαση" },
  ],
  default: "auto",
  label: "Χρώμα",
  description: "Αυτόματο: το χρώμα που ταιριάζει στο φόντο. Προσφέρονται μόνο χρώματα που διαβάζονται καλά στο φωτεινό και στο σκούρο θέμα.",
};

/** The frame of a box or a picture: its line, its corners and its shadow (its effects are the «Κίνηση…» field, `PART_ANIMATION_FIELD`). */
const FRAME_FIELDS: readonly PartStyleField[] = [
  {
    name: "border",
    kind: "choice",
    home: "style",
    options: [
      { value: "none", label: "Χωρίς" },
      { value: "line", label: "Γραμμή" },
    ],
    default: "none",
    label: "Περίγραμμα",
    description: "Μια λεπτή γραμμή γύρω από το στοιχείο.",
  },
  {
    name: "radius",
    kind: "choice",
    home: "style",
    options: [
      { value: "none", label: "Ίσιες" },
      { value: "s", label: "S" },
      { value: "m", label: "M" },
      { value: "l", label: "L" },
      { value: "full", label: "Στρογγυλές" },
    ],
    default: "none",
    label: "Γωνίες",
    description: "Πόσο στρογγυλεμένες είναι οι γωνίες.",
  },
  {
    name: "shadow",
    kind: "choice",
    home: "style",
    options: [
      { value: "none", label: "Χωρίς" },
      { value: "soft", label: "Απαλή" },
    ],
    default: "none",
    label: "Σκιά",
    description: "Μια απαλή σκιά κάτω από το στοιχείο.",
  },
];

const PART_ANIMATION_FIELD: PartAnimationField = {
  name: "animation",
  kind: "animation",
  home: "style",
  label: "Κίνηση",
  description: "Πώς εμφανίζεται το στοιχείο, πώς αντιδρά στο ποντίκι και στο πληκτρολόγιο και ποια κίνηση τραβά το βλέμμα. Ο επισκέπτης που έχει ζητήσει λιγότερη κίνηση δεν τη βλέπει.",
};

const hidden: PartStyleField = {
  name: "hidden",
  kind: "toggle",
  home: "style",
  devices: "all",
  default: false,
  label: "Απόκρυψη",
  description: "Το στοιχείο δεν εμφανίζεται στη συσκευή που δείχνει η προεπισκόπηση (Υπολογιστής, Tablet ή Κινητό).",
};

/** «Απόσταση πάνω» / «Απόσταση κάτω» (plan 62 Phase 5): every part's room above and below it, the spacer's excepted. */
const AROUND_FIELDS: readonly PartStyleField[] = [
  {
    name: "spaceAbove",
    kind: "choice",
    home: "style",
    devices: "all",
    options: STEP_OPTIONS,
    default: "none",
    label: "Απόσταση πάνω",
    description: "Το κενό πάνω από το στοιχείο, ως το προηγούμενο.",
  },
  {
    name: "spaceBelow",
    kind: "choice",
    home: "style",
    devices: "all",
    options: STEP_OPTIONS,
    default: "none",
    label: "Απόσταση κάτω",
    description: "Το κενό κάτω από το στοιχείο, ως το επόμενο.",
  },
];

const LIST_SOURCE_LABELS: Record<ListSource, string> = {
  own: "Δικά της",
  services: "Υπηρεσίες",
  reviews: "Κριτικές",
  credentials: "Τίτλοι",
  cv: "Βιογραφικό",
  insurance: "Ταμεία",
  expertise: "Εξειδίκευση",
  languages: "Γλώσσες",
  hours: "Ωράριο",
  presence: "Πλατφόρμες",
  gallery: "Φωτογραφίες",
};

/** The 13 parts' fields (DESIGN-PHASES-2-5 §2.2–§2.3): their labels are `sections.parts.<kind>.<name>`. */
export const PART_SPECS: Readonly<Record<PartKind, PartSpec>> = {
  box: {
    kind: "box",
    label: "Κουτί",
    content: [
      {
        name: "link",
        kind: "text",
        localized: false,
        widget: "target",
        bindable: true,
        label: "Σύνδεσμος",
        description: "Αν οριστεί, όλο το κουτί ανοίγει αυτόν τον προορισμό (ένα κλικ, ένα πλήκτρο Tab).",
      },
    ],
    style: [
      {
        name: "layout",
        kind: "choice",
        home: "props",
        devices: "all",
        options: [
          { value: "stack-v", label: "Στήλη" },
          { value: "stack-h", label: "Σειρά" },
          { value: "grid", label: "Πλέγμα" },
          { value: "free", label: "Ελεύθερο πλέγμα" },
        ],
        schematics: LAYOUT_SCHEMATICS,
        default: "stack-v",
        label: "Διάταξη",
        description: "Πώς μπαίνουν τα στοιχεία του κουτιού: το ένα κάτω από το άλλο, δίπλα δίπλα, σε πλέγμα ή σε ελεύθερες θέσεις.",
      },
      columns("props"),
      gap("Το κενό ανάμεσα στα στοιχεία του κουτιού."),
      padding("Το κενό ανάμεσα στο περίγραμμα του κουτιού και στα στοιχεία του."),
      {
        name: "width",
        kind: "choice",
        home: "style",
        devices: "all",
        options: [
          { value: "full", label: "Όλο" },
          { value: "wide", label: "Φαρδύ" },
          { value: "text", label: "Κειμένου" },
          { value: "narrow", label: "Στενό" },
        ],
        schematics: WIDTH_SCHEMATICS,
        default: "full",
        label: "Πλάτος",
        description: "Πόσο φαρδύ είναι το κουτί: όλο το πλάτος, όσο οι ενότητες, όσο ένα κείμενο ή στενό.",
      },
      align("Πού στέκονται τα στοιχεία του κουτιού: στην αρχή, στο κέντρο ή στο τέλος."),
      {
        name: "justify",
        kind: "choice",
        home: "style",
        devices: "all",
        options: [...ALIGN_OPTIONS, { value: "between", label: "Απλωμένα" }],
        default: "start",
        label: "Κατανομή",
        description: "Σε σειρά: πού μαζεύονται τα στοιχεία, ή αν απλώνονται σε όλο το πλάτος.",
      },
      {
        name: "size",
        kind: "choice",
        home: "style",
        devices: "desktop-phone",
        options: [
          { value: "small", label: "Μικρό" },
          { value: "normal", label: "Κανονικό" },
          { value: "large", label: "Μεγάλο" },
        ],
        default: "normal",
        label: "Μέγεθος",
        description: "Πόσο μεγάλα δείχνουν τα κείμενα, τα εικονίδια και τα κενά μέσα στο κουτί. Το κινητό μπορεί να έχει δικό του.",
      },
      {
        name: "background",
        kind: "choice",
        home: "style",
        contrast: "background",
        options: [
          { value: "none", label: "Χωρίς" },
          { value: "page", label: "Σελίδα" },
          { value: "surface", label: "Επιφάνεια" },
          { value: "subtle", label: "Απαλό" },
          { value: "accent", label: "Έμφαση" },
          { value: "tint", label: "Απαλό χρώμα" },
          { value: "fade", label: "Ήπια διαβάθμιση" },
          { value: "glow", label: "Χρωματική διαβάθμιση" },
        ],
        default: "none",
        label: "Φόντο",
        description:
          "Ένα χρώμα του θέματος, ή μια διαβάθμιση από τα χρώματα του ιστότοπου. Το κείμενο παίρνει μόνο του το χρώμα που διαβάζεται πάνω του.",
      },
      ...FRAME_FIELDS,
      ...AROUND_FIELDS,
      {
        name: "reverse",
        kind: "toggle",
        home: "style",
        devices: "phone-only",
        default: false,
        label: "Αντίστροφα",
        description: "Στο κινητό τα δύο στοιχεία του κουτιού αλλάζουν θέση. Μόνο για κουτί με δύο στοιχεία.",
      },
      hidden,
    ],
    animation: PART_ANIMATION_FIELD,
  },
  text: {
    kind: "text",
    label: "Κείμενο",
    content: [
      { name: "text", kind: "text", localized: true, bindable: true, label: "Κείμενο", description: "Το κείμενο, στα ελληνικά και στα αγγλικά." },
      {
        name: "role",
        kind: "choice",
        options: [
          { value: "title", label: "Τίτλος" },
          { value: "subtitle", label: "Υπότιτλος" },
          { value: "kicker", label: "Ετικέτα" },
          { value: "paragraph", label: "Παράγραφος" },
          { value: "small", label: "Μικρό" },
        ],
        default: "paragraph",
        label: "Είδος κειμένου",
        description: "Τι είναι το κείμενο. Ο τίτλος και ο υπότιτλος γίνονται επικεφαλίδες στο σωστό επίπεδο μόνοι τους.",
      },
    ],
    style: [
      align("Πού στοιχίζεται το κείμενο."),
      {
        name: "textSize",
        kind: "choice",
        home: "style",
        devices: "all",
        options: [
          { value: "s", label: "S" },
          { value: "m", label: "M" },
          { value: "l", label: "L" },
          { value: "xl", label: "XL" },
        ],
        default: "m",
        label: "Μέγεθος γραμμάτων",
        description: "Το μέγεθος των γραμμάτων, μέσα στα όρια του ρόλου του κειμένου.",
      },
      textColor,
      ...AROUND_FIELDS,
      hidden,
    ],
    animation: PART_ANIMATION_FIELD,
  },
  rich: {
    kind: "rich",
    label: "Πλούσιο κείμενο",
    content: [
      {
        name: "text",
        kind: "text",
        localized: true,
        multiline: true,
        rich: true,
        bindable: true,
        label: "Κείμενο",
        description: "Κείμενο με έντονα, πλάγια, συνδέσμους και λίστες, στα ελληνικά και στα αγγλικά.",
      },
    ],
    style: [align("Πού στοιχίζεται το κείμενο."), textColor, ...AROUND_FIELDS, hidden],
    animation: PART_ANIMATION_FIELD,
  },
  image: {
    kind: "image",
    label: "Εικόνα",
    content: [
      { name: "src", kind: "media", bindable: true, frame: "photo", label: "Εικόνα", description: "Η φωτογραφία, από τα «Πολυμέσα»." },
      {
        name: "alt",
        kind: "text",
        localized: true,
        bindable: true,
        label: "Περιγραφή",
        description: "Τι δείχνει η φωτογραφία, για όσους δεν τη βλέπουν. Χρειάζεται και στις δύο γλώσσες, εκτός αν η εικόνα είναι διακοσμητική.",
      },
      {
        name: "decorative",
        kind: "toggle",
        default: false,
        label: "Διακοσμητική",
        description: "Η εικόνα δεν λέει κάτι δικό της, οπότε δεν χρειάζεται περιγραφή. Αν δείχνει κάτι, γράψτε την περιγραφή και απενεργοποιήστε αυτόν τον διακόπτη.",
      },
      {
        name: "aspect",
        kind: "choice",
        options: [
          { value: "auto", label: "Αυτόματη" },
          { value: "1:1", label: "1:1" },
          { value: "4:3", label: "4:3" },
          { value: "16:9", label: "16:9" },
          { value: "3:4", label: "3:4" },
        ],
        default: "auto",
        label: "Σχήμα",
        description: "Το σχήμα της εικόνας. Αυτόματη: όπως είναι η φωτογραφία.",
      },
      {
        name: "fit",
        kind: "choice",
        options: [
          { value: "cover", label: "Γέμισμα" },
          { value: "contain", label: "Ολόκληρη" },
        ],
        default: "cover",
        label: "Προσαρμογή",
        description: "Γέμισμα: η φωτογραφία γεμίζει το σχήμα και κόβεται λίγο. Ολόκληρη: φαίνεται όλη.",
      },
    ],
    style: [...FRAME_FIELDS, ...AROUND_FIELDS, hidden],
    animation: PART_ANIMATION_FIELD,
  },
  button: {
    kind: "button",
    label: "Κουμπί",
    content: [
      { name: "label", kind: "text", localized: true, bindable: true, label: "Κείμενο", description: "Τι γράφει το κουμπί, στα ελληνικά και στα αγγλικά." },
      { name: "target", kind: "text", localized: false, widget: "target", bindable: true, label: "Προορισμός", description: "Πού οδηγεί το κουμπί." },
      {
        name: "look",
        kind: "choice",
        options: [
          { value: "primary", label: "Κύριο" },
          { value: "outline", label: "Περίγραμμα" },
          { value: "quiet", label: "Ήσυχο" },
          { value: "link", label: "Σύνδεσμος" },
        ],
        default: "primary",
        label: "Όψη",
        description: "Κύριο: γεμάτο χρώμα. Περίγραμμα: μόνο γραμμή. Ήσυχο: χωρίς πλαίσιο. Σύνδεσμος: υπογραμμισμένο κείμενο.",
      },
      { name: "icon", kind: "text", localized: false, widget: "icon", label: "Εικονίδιο", description: "Ένα μικρό εικονίδιο πριν από το κείμενο (προαιρετικό)." },
    ],
    style: [padding("Το κενό γύρω από το κείμενο του κουμπιού."), ...AROUND_FIELDS, hidden],
    animation: PART_ANIMATION_FIELD,
  },
  icon: {
    kind: "icon",
    label: "Εικονίδιο",
    content: [
      { name: "icon", kind: "text", localized: false, widget: "icon", bindable: true, label: "Εικονίδιο", description: "Ποιο εικονίδιο εμφανίζεται." },
      {
        name: "label",
        kind: "text",
        localized: true,
        label: "Όνομα",
        description: "Μόνο όταν το εικονίδιο λέει κάτι δικό του: το όνομα που ακούει όποιος χρησιμοποιεί αναγνώστη οθόνης.",
      },
    ],
    style: [textColor, ...AROUND_FIELDS, hidden],
    animation: PART_ANIMATION_FIELD,
  },
  list: {
    kind: "list",
    label: "Λίστα",
    content: [
      {
        name: "source",
        kind: "choice",
        options: LIST_SOURCES.map((value) => ({ value, label: LIST_SOURCE_LABELS[value] })),
        default: "own",
        label: "Πηγή",
        description: "Από πού έρχονται τα στοιχεία της λίστας: δικά της, ή τα στοιχεία του ιστότοπου (υπηρεσίες, κριτικές…).",
      },
      {
        name: "items",
        kind: "list",
        itemLabel: "στοιχείο",
        max: PARTS_LIMITS.maxListItems,
        newItem: { title: { el: "", en: "" } },
        label: "Στοιχεία",
        description: "Τα στοιχεία μιας λίστας με πηγή «Δικά της».",
        fields: [
          { name: "title", kind: "text", localized: true, label: "Τίτλος", description: "Ο τίτλος του στοιχείου." },
          { name: "text", kind: "text", localized: true, multiline: true, label: "Κείμενο", description: "Ένα σύντομο κείμενο για το στοιχείο." },
          { name: "image", kind: "media", label: "Εικόνα", description: "Μια φωτογραφία για το στοιχείο (προαιρετική)." },
          { name: "alt", kind: "text", localized: true, label: "Περιγραφή", description: "Τι δείχνει η φωτογραφία του στοιχείου." },
          { name: "href", kind: "text", localized: false, pageLink: true, label: "Σύνδεσμος", description: "Πού οδηγεί το στοιχείο (προαιρετικό)." },
        ],
      },
      {
        name: "limit",
        kind: "number",
        min: 1,
        max: PARTS_LIMITS.maxListItems,
        default: PARTS_LIMITS.maxListItems,
        label: "Μέγιστο πλήθος",
        description: "Πόσα στοιχεία δείχνει η λίστα το πολύ.",
      },
      {
        name: "display",
        kind: "choice",
        options: LIST_DISPLAY_CHOICES,
        default: "grid",
        label: "Εμφάνιση",
        description: LIST_DISPLAY_HINT,
      },
      {
        name: "label",
        kind: "text",
        localized: true,
        bindable: true,
        label: "Όνομα λίστας",
        description: "Σε καρουζέλ ή καρτέλες: το όνομα που ακούει όποιος χρησιμοποιεί αναγνώστη οθόνης (προαιρετικό).",
      },
      { name: "empty", kind: "text", localized: true, bindable: true, label: "Κενή λίστα", description: "Τι γράφει η λίστα όταν δεν έχει κανένα στοιχείο (προαιρετικό)." },
    ],
    style: [columns("props"), gap("Το κενό ανάμεσα στα στοιχεία της λίστας."), ...AROUND_FIELDS, hidden],
    animation: PART_ANIMATION_FIELD,
  },
  video: {
    kind: "video",
    label: "Βίντεο",
    content: [
      {
        name: "url",
        kind: "text",
        localized: false,
        input: "url",
        bindable: true,
        label: "Διεύθυνση",
        description: "Η διεύθυνση του βίντεο στο YouTube ή στο Vimeo, ή ένα αρχείο από τα «Πολυμέσα». Ο επισκέπτης το ανοίγει αφού συμφωνήσει.",
      },
      { name: "poster", kind: "media", label: "Εξώφυλλο", description: "Η εικόνα που φαίνεται πριν παίξει το βίντεο (προαιρετική)." },
      { name: "captions", kind: "text", localized: false, label: "Υπότιτλοι", description: "Το αρχείο υποτίτλων .vtt από τα «Πολυμέσα», για όσους δεν ακούν." },
    ],
    style: [...AROUND_FIELDS, hidden],
    animation: PART_ANIMATION_FIELD,
  },
  map: {
    kind: "map",
    label: "Χάρτης",
    content: [
      {
        name: "embedUrl",
        kind: "text",
        localized: false,
        input: "url",
        label: "Χάρτης Google",
        description: "Κενό: ο χάρτης της διεύθυνσης του ιστότοπου. Αλλιώς η διεύθυνση ενσωμάτωσης από τους Χάρτες Google.",
      },
    ],
    style: [...AROUND_FIELDS, hidden],
    animation: PART_ANIMATION_FIELD,
  },
  form: {
    kind: "form",
    label: "Φόρμα",
    content: [
      { name: "formId", kind: "form-id", label: "Φόρμα", description: "Ποια από τις φόρμες του ιστότοπου εμφανίζεται." },
      {
        name: "consentText",
        kind: "text",
        localized: true,
        multiline: true,
        bindable: true,
        label: "Συγκατάθεση",
        description: "Το κείμενο συγκατάθεσης κάτω από τη φόρμα (προαιρετικό).",
      },
    ],
    style: [...AROUND_FIELDS, hidden],
    animation: PART_ANIMATION_FIELD,
  },
  divider: { kind: "divider", label: "Γραμμή", content: [], style: [...AROUND_FIELDS, hidden], animation: PART_ANIMATION_FIELD },
  spacer: {
    kind: "spacer",
    label: "Κενό",
    content: [],
    style: [
      {
        name: "height",
        kind: "choice",
        home: "props",
        devices: "all",
        options: STEP_OPTIONS.filter((option) => option.value !== "none"),
        default: "m",
        label: "Ύψος",
        description: "Πόσο κενό αφήνει.",
      },
      hidden,
    ],
  },
  use: {
    kind: "use",
    label: "Στοιχείο",
    content: [
      { name: "component", kind: "text", localized: false, widget: "component", label: "Στοιχείο", description: "Ποιο αποθηκευμένο στοιχείο του ιστότοπου εμφανίζεται εδώ." },
    ],
    style: [...AROUND_FIELDS, hidden],
  },
};

/**
 * The parts' field labels as `sectionPropLabels` keeps them for the `parts` type: `<kind>.<name>` (and a list's
 * sub-fields `<kind>.<name>.<sub>`), so the field widgets find them at `sections.parts.<kind>.<name>`.
 */
export function partFieldLabels(): Record<string, { label: string; description: string }> {
  const labels: Record<string, { label: string; description: string }> = {};
  const collect = (fields: readonly FieldSpec[], prefix: string) => {
    for (const field of fields) {
      const path = prefix + field.name;
      if (field.label !== undefined) labels[path] = { label: field.label, description: field.description ?? "" };
      if (field.kind === "list" || field.kind === "object") collect(field.fields, `${path}.`);
    }
  };
  for (const spec of Object.values(PART_SPECS)) {
    collect([...spec.content, ...spec.style], `${spec.kind}.`);
    if (spec.animation?.label !== undefined) labels[`${spec.kind}.${spec.animation.name}`] = { label: spec.animation.label, description: spec.animation.description ?? "" };
  }
  return labels;
}
