// ui-text-keep-file: the field labels, help and examples are the quickstart file's own words (Greek and English pairs shown in the file), not editor interface text
/**
 * The field catalogue of the quickstart file (RS-QUICKSTART-FILE, plan §3): the one list of every detail the file can
 * carry, with its words in both languages, its type, and where the detail lands in a site. Every codec, the reader,
 * the writer and the server flows work from it; to add a field, add it here (then bind, export and a test).
 *
 * Keys: `doctor.name`; a repeated item is numbered from 1 (`services.2.name`), a pattern writes `*` for the number
 * (`services.*.name`). A repeat inside a repeat has two stars (`services.*.faq.*.question`).
 */
import { ANNOUNCEMENT_TONES } from "@/lib/announcement";
import { DOCTOR_HERO_LAYOUTS } from "@/lib/doctor-hero";
import { IMAGE_FRAMES } from "@/lib/image-frame";
import { MOBILE_MENUS } from "@/lib/mobile-layout";
import { MOTION_LEVELS } from "@/lib/motion";
import { ABOUT_DOCTOR_LAYOUTS } from "@/lib/people-layouts";
import { SECTION_BAND_PATTERNS } from "@/lib/section-look";
import { SERVICES_LAYOUTS } from "@/lib/services-layout";
import { CONTACT_DETAILS_LAYOUTS } from "@/lib/text-variants";
import { THEME_KITS } from "@/lib/theme-kits";
import { SHAPE_BUTTONS, SHAPE_CORNERS, SHAPE_MENU_BARS } from "@/lib/theme-shape";
import { SEED_MAX, SEED_MIN } from "@/lib/variation";
import { OTHER_SPECIALTY, SPECIALTY_CHOICES } from "./specialties";
import { ENTER_EXTRA_CHOICES, NO_LOOK, QUICKSTART_CHOICE_ALIASES, QUICKSTART_FOCUS_CHOICES, WEEKDAYS, type QuickstartDesignKey } from "./client-preset";
import { ACCOUNT_KINDS } from "./client-accounts";
import {
  GROUP_IDS,
  TEMPLATE_VERSION,
  type Bilingual,
  type CatalogueField,
  type CatalogueGroup,
  type CatalogueRepeat,
  type ChoiceOption,
  type FieldTarget,
  type FieldType,
  type FillRule,
  type GroupId,
  type QuickstartCatalogue,
  type QuickstartDocument,
} from "./quickstart-types";

type Pair = readonly [string, string];

const SCHEMA_FILE = "src/lib/schema.ts";
const PRESET_FILE = "src/app/(control-plane)/restoria/lib/client-preset.ts";
const RECORD_FILE = "src/app/(control-plane)/restoria/lib/client-rules.ts";
const META_FILE = "src/app/(control-plane)/restoria/lib/sites.ts";

const content = (path: string): FieldTarget => ({ kind: "content", path, file: SCHEMA_FILE });
const preset = (path: string): FieldTarget => ({ kind: "preset", path, file: PRESET_FILE });
const record = (path: string): FieldTarget => ({ kind: "record", path, file: RECORD_FILE });
const meta = (path: string): FieldTarget => ({ kind: "meta", path, file: META_FILE });
const section = (sectionType: string, prop: string, file: string): FieldTarget => ({ kind: "section", sectionType, prop, file: `src/lib/field-specs/${file}` });

const pair = ([el, en]: Pair): Bilingual => ({ el, en });

type FieldOptions = {
  help?: Pair;
  example?: Pair;
  /** Required: `true`, or `"otherSpecialty"`. */
  required?: boolean | "otherSpecialty";
  translatable?: boolean;
  maxLength?: number;
  choices?: readonly ChoiceOption[];
  min?: number;
  max?: number;
  feeds?: readonly string[];
  targets: readonly FieldTarget[];
  fill?: FillRule;
  ownerOnly?: boolean;
};

/** One catalogue field; the group is the first part of the key. */
function field(key: string, label: Pair, type: FieldType, options: FieldOptions): CatalogueField {
  const group = key.split(".")[0] as GroupId;
  const { help, example, required, translatable, ...rest } = options;
  return {
    key,
    group,
    label: pair(label),
    ...(help ? { help: pair(help) } : {}),
    ...(example ? { example: pair(example) } : {}),
    type,
    translatable: translatable === true,
    required: required ?? false,
    fill: "omit-when-empty",
    ...rest,
  };
}

const YES_NO_HELP: Pair = ["Ναι ή Όχι.", "Yes or No."];

/** A choice option from a value and its two words. */
function option(value: string, el: string, en: string, aliases?: readonly string[]): ChoiceOption {
  return aliases ? { value, label: { el, en }, aliases } : { value, label: { el, en } };
}

// ---- the choice lists, generated from the engine's own constants ----

const SPECIALTY_OPTIONS: readonly ChoiceOption[] = [
  ...SPECIALTY_CHOICES.map((specialty) => option(specialty.id, specialty.el, specialty.en, specialty.elFemale ? [specialty.elFemale] : undefined)),
  option(OTHER_SPECIALTY, "Άλλη (γράψτε την παρακάτω)", "Other (write it below)", ["Άλλη", "Other"]),
];

/** English names of the colour kits; a kit this table lacks shows its id. */
const KIT_ENGLISH: Readonly<Record<string, string>> = {
  gold: "Gold and cream",
  sea: "Sea blue",
  sage: "Sage green",
  graphite: "Graphite",
  navy: "Midnight blue",
  olive: "Olive",
  teal: "Petrol",
  skyblue: "Sky blue",
  cobalt: "Cobalt",
  steel: "Steel blue",
  indigo: "Indigo",
  denim: "Denim",
  turquoise: "Turquoise",
  aqua: "Aquamarine",
  lagoon: "Lagoon",
  peacock: "Peacock",
  emerald: "Emerald",
  forest: "Forest green",
  mint: "Mint",
  moss: "Moss",
  eucalyptus: "Eucalyptus",
  sand: "Sand",
  honey: "Honey",
  copper: "Copper",
  chocolate: "Chocolate",
  slate: "Slate",
  mono: "Black and white",
  stone: "Stone",
  ivory: "Ivory",
  butter: "Butter",
  pistachio: "Pistachio",
  babyblue: "Baby blue",
  "hc-blue": "High contrast, blue",
  "hc-green": "High contrast, green",
  "classic-blue": "Classic blue",
  latte: "Latte",
  harbour: "Harbor blue",
  caramel: "Caramel and cream",
  fern: "Fern",
  "spring-leaf": "Spring leaf",
  "dusty-blue": "Dusty blue and cream",
  cocoa: "Cocoa",
  "royal-blue": "Royal blue",
  celadon: "Celadon",
  fjord: "Fjord",
  seaweed: "Seaweed",
  coastal: "Coastal blue",
  seafoam: "Seafoam",
  "ink-blue": "Ink blue",
  "deep-sea": "Deep sea",
  juniper: "Juniper",
  amber: "Amber",
  wheat: "Wheat",
  "twilight-blue": "Twilight blue",
  reed: "Reed",
  "sea-glass": "Sea glass",
  jade: "Jade",
  toffee: "Toffee",
  "mist-blue": "Mist blue",
  "dusk-blue": "Dusk blue",
  meadow: "Meadow",
  "teal-sand": "Turquoise and sand",
  lapis: "Lapis blue",
  cornflower: "Cornflower blue",
  mocha: "Mocha",
  grass: "Grass green",
  "apricot-meadow": "Apricot and meadow",
  kingfisher: "Kingfisher",
  "smoky-teal": "Smoky turquoise",
  "bottle-green": "Bottle green",
  "linen-teal": "Turquoise and linen",
  khaki: "Khaki",
  "deep-lake": "Deep lake",
  "deep-teal": "Deep turquoise",
  citrus: "Citrus",
  sandstone: "Sandstone",
  "lime-sorbet": "Lime sorbet",
  ochre: "Ochre",
  azure: "Bright azure",
};

/** Earlier English names of colour kits, still accepted so a file filled in with one still reads. */
const KIT_FORMER_ENGLISH: Readonly<Record<string, readonly string[]>> = {
  harbour: ["Harbour blue"],
  "teal-sand": ["Teal and sand"],
  "smoky-teal": ["Smoky teal"],
  "linen-teal": ["Teal and linen"],
  "deep-teal": ["Deep teal"],
};

const STYLE_OPTIONS: readonly ChoiceOption[] = THEME_KITS.map((kit) => option(kit.id, kit.name, KIT_ENGLISH[kit.id] ?? kit.id, KIT_FORMER_ENGLISH[kit.id]));
const FONT_OPTIONS: readonly ChoiceOption[] = THEME_KITS.map((kit) => {
  const name = `${kit.heading.family} / ${kit.body.family}`;
  return option(kit.id, name, name);
});

/** Greek and English names of the layout keywords; a keyword this table lacks shows itself. */
const LAYOUT_WORDS: Readonly<Record<string, Pair>> = {
  split: ["Χωρισμένη", "Split"],
  centered: ["Κεντραρισμένη", "Centered"],
  "full-bleed": ["Πλήρες πλάτος", "Full width"],
  "text-only": ["Μόνο κείμενο", "Text only"],
  "color-photo": ["Χρώμα και φωτογραφία", "Color and photo"],
  "photo-low": ["Φωτογραφία, κείμενο κάτω αριστερά", "Photo, text low left"],
  "photo-tiles": ["Φωτογραφίες με τίτλο", "Photos with title"],
  "photo-left": ["Φωτογραφία αριστερά", "Photo on the left"],
  "photo-right": ["Φωτογραφία δεξιά", "Photo on the right"],
  stacked: ["Φωτογραφία πάνω", "Photo on top"],
  "icon-cards": ["Κάρτες με εικονίδια", "Icon cards"],
  "photo-cards": ["Κάρτες με φωτογραφία", "Photo cards"],
  "compact-list": ["Συμπαγής λίστα", "Compact list"],
  accordion: ["Αναδιπλούμενη λίστα", "Accordion"],
  cards: ["Κάρτες", "Cards"],
  "split-with-map": ["Χωρισμένη με χάρτη", "Split with a map"],
  opening: ["Άνοιγμα με φωτογραφία", "Opening with a photo"],
  drawer: ["Συρτάρι", "Drawer"],
  bar: ["Μπάρα", "Bar"],
  tabs: ["Καρτέλες", "Tabs"],
  top: ["Πάνω", "Top"],
};

function layoutOptions(values: readonly string[]): readonly ChoiceOption[] {
  return values.map((value) => {
    const [el, en] = LAYOUT_WORDS[value] ?? [value, value];
    return option(value, el, en);
  });
}

/** Greek and English names of the roundness and motion keywords (DRK1112); a keyword this table lacks shows itself. */
const SHAPE_WORDS: Readonly<Record<string, Pair>> = {
  square: ["Τετράγωνες", "Square"],
  standard: ["Κανονικές", "Normal"],
  soft: ["Απαλές", "Soft"],
  round: ["Στρογγυλές", "Round"],
  pill: ["Στρογγυλά άκρα", "Pill shape"],
  rounded: ["Απαλές γωνίες", "Soft corners"],
  bar: ["Σε όλο το πλάτος", "Full width"],
  floating: ["Αιωρούμενη", "Floating"],
  off: ["Καμία", "None"],
  calm: ["Ήρεμη", "Calm"],
  lively: ["Ζωντανή", "Lively"],
};

function shapeOptions(values: readonly string[]): readonly ChoiceOption[] {
  return values.map((value) => {
    const [el, en] = SHAPE_WORDS[value] ?? [value, value];
    return option(value, el, en);
  });
}

/** The words of the photo frame and section look choices: the editor's own Greek (`field-kit.tsx`, `section-look-editor.tsx`) and its English. */
const LOOK_WORDS: Readonly<Record<string, Pair>> = {
  framed: ["Με πλαίσιο", "Framed"],
  free: ["Ελεύθερη (χωρίς πλαίσιο)", "Free (no frame)"],
  plain: ["Χωρίς φόντο", "No background"],
  [NO_LOOK]: ["Χωρίς", "None"],
  alternate: ["Εναλλαγή χρωμάτων", "Alternating colors"],
  flow: ["Ροή (απαλή διαβάθμιση)", "Flow (gentle gradient)"],
  fade: ["Ξεθώριασμα", "Fade"],
};

/** Earlier English names of look choices, still accepted so a file filled in with one still reads. */
const LOOK_FORMER_ENGLISH: Readonly<Record<string, readonly string[]>> = {
  alternate: ["Alternating colours"],
};

function lookOptions(key: QuickstartDesignKey, values: readonly string[]): readonly ChoiceOption[] {
  const aliases = Object.entries(QUICKSTART_CHOICE_ALIASES[key] ?? {});
  return values.map((value) => {
    const [el, en] = LOOK_WORDS[value] ?? [value, value];
    const own = [...aliases.filter(([, target]) => target === value).map(([alias]) => alias), ...(LOOK_FORMER_ENGLISH[value] ?? [])];
    return option(value, el, en, own.length > 0 ? own : undefined);
  });
}

/** The extra entrance times: «Κανένας» for 0, else the quick-start's own «+350 ms». */
const ENTER_EXTRA_OPTIONS: readonly ChoiceOption[] = ENTER_EXTRA_CHOICES.map((milliseconds) =>
  milliseconds === 0 ? option("0", "Κανένας", "None") : option(String(milliseconds), `+${milliseconds} ms`, `+${milliseconds} ms`),
);

/** The strength of the blur behind the home page's top section (DRK1112, `practice.heroBlur`). */
const HERO_BLUR_OPTIONS: readonly ChoiceOption[] = [
  option("none", "Καθόλου", "None"),
  option("soft", "Απαλό", "Soft"),
  option("strong", "Έντονο", "Strong"),
];

const TONE_OPTIONS: readonly ChoiceOption[] = ANNOUNCEMENT_TONES.map((tone) =>
  tone === "info" ? option(tone, "Ενημέρωση", "Information") : option(tone, "Προειδοποίηση", "Warning"),
);

const LANGUAGE_OPTIONS: readonly ChoiceOption[] = [
  option("el-en", "Ελληνικά και Αγγλικά", "Greek and English", ["el,en", "el+en"]),
  option("el", "Μόνο Ελληνικά", "Greek only"),
];

const WEEKDAY_WORDS: Readonly<Record<(typeof WEEKDAYS)[number], Pair>> = {
  monday: ["Δευτέρα", "Monday"],
  tuesday: ["Τρίτη", "Tuesday"],
  wednesday: ["Τετάρτη", "Wednesday"],
  thursday: ["Πέμπτη", "Thursday"],
  friday: ["Παρασκευή", "Friday"],
  saturday: ["Σάββατο", "Saturday"],
  sunday: ["Κυριακή", "Sunday"],
};

const ACCOUNT_WORDS: Readonly<Record<(typeof ACCOUNT_KINDS)[number], Pair>> = {
  cloudflare: ["Cloudflare", "Cloudflare"],
  google: ["Google", "Google"],
  brevo: ["Brevo", "Brevo"],
  registrar: ["Καταχωρητής τομέα", "Domain registrar"],
};

const SEO_PAGES: readonly (readonly [string, Pair])[] = [
  ["home", ["Αρχική", "Home"]],
  ["about", ["Σχετικά", "About"]],
  ["services", ["Υπηρεσίες", "Services"]],
  ["gallery", ["Φωτογραφίες", "Photos"]],
  ["media", ["Πολυμέσα", "Media"]],
  ["contact", ["Επικοινωνία", "Contact"]],
];

// ---- the fields ----

const SPECIALTY_ID_TARGETS = [preset("doctor.specialty"), content("practice.specialty"), content("practice.medicalSpecialty"), record("specialtyId")];

const DOCTOR_FIELDS: CatalogueField[] = [
  field("doctor.name", ["Ονοματεπώνυμο ιατρού", "Doctor's full name"], "text", {
    required: true, translatable: true, maxLength: 120,
    help: ["Όπως θα εμφανίζεται στον ιστότοπο.", "As it should appear on the site."],
    example: ["Δρ. Ελένη Παπαδοπούλου", "Dr. Eleni Papadopoulou"],
    targets: [preset("doctor.name"), content("practice.doctorName"), content("identity.name"), record("name")],
  }),
  field("doctor.specialty", ["Ειδικότητα", "Specialty"], "choice", {
    required: true, choices: SPECIALTY_OPTIONS, targets: SPECIALTY_ID_TARGETS,
    help: ["Επιλέξτε από τη λίστα· αν δεν υπάρχει, διαλέξτε «Άλλη».", "Pick from the list; if it is missing, choose \"Other\"."],
    example: ["Καρδιολόγος", "Cardiologist"],
  }),
  field("doctor.specialtyOther", ["Άλλη ειδικότητα", "Other specialty"], "text", {
    required: "otherSpecialty", translatable: true, maxLength: 120,
    help: ["Μόνο αν διαλέξατε «Άλλη».", "Only if you chose \"Other\"."],
    targets: [preset("doctor.specialty"), content("practice.specialty")],
  }),
  field("doctor.title", ["Τίτλος ιατρού", "Doctor's title"], "text", {
    translatable: true, maxLength: 160,
    help: ["Π.χ. θέση ή τίτλος που εμφανίζεται κάτω από το όνομα.", "For example a post or title shown under the name."],
    example: ["Διευθύντρια Δερματολογικής Κλινικής", "Head of the Dermatology Clinic"],
    targets: [section("doctor-hero", "trustLine", "people.ts")],
  }),
  field("doctor.registrationNo", ["Αριθμός μητρώου", "Registration number"], "text", {
    // The site holds it in both languages («Α.Π. 1234» / «Reg. No. 1234»).
    translatable: true, maxLength: 60, targets: [preset("doctor.registrationNo"), content("practice.registrationNo")],
  }),
  field("doctor.association", ["Ιατρικός σύλλογος", "Medical association"], "text", {
    translatable: true, maxLength: 120, example: ["Ιατρικός Σύλλογος Αθηνών", "Medical Association of Athens"],
    targets: [preset("doctor.association"), content("practice.association")],
  }),
  field("doctor.bio", ["Βιογραφικό σημείωμα", "Biography"], "longtext", {
    translatable: true, maxLength: 6000, feeds: ["about"],
    help: ["Λίγες παράγραφοι για εσάς. Εμφανίζεται στη σελίδα «Σχετικά».", "A few paragraphs about you. Shown on the About page."],
    targets: [preset("doctor.bio"), section("about-doctor", "body", "people.ts")],
  }),
  field("doctor.portrait", ["Πορτρέτο", "Portrait"], "photo", {
    help: ["Το όνομα του αρχείου φωτογραφίας (JPEG ή PNG).", "The file name of the photo (JPEG or PNG)."],
    example: ["foto-iatrou.jpg", "foto-iatrou.jpg"],
    targets: [preset("photos.portrait"), section("doctor-hero", "portrait", "people.ts")],
  }),
  field("doctor.languages", ["Γλώσσες που μιλάτε", "Languages you speak"], "list", {
    help: ["Μία γλώσσα ανά γραμμή.", "One language per line."], example: ["Ελληνικά\nΑγγλικά", "Greek\nEnglish"],
    targets: [preset("doctor.languages"), content("practice.languages")],
  }),
];

const PRACTICE_FIELDS: CatalogueField[] = [
  field("practice.name", ["Όνομα ιατρείου", "Office name"], "text", {
    translatable: true, maxLength: 120, example: ["Καρδιολογικό Ιατρείο Παπαδοπούλου", "Papadopoulou Cardiology Office"],
    targets: [preset("practice.name"), content("identity.name")],
  }),
  field("practice.brandLine", ["Σλόγκαν", "Slogan"], "text", {
    translatable: true, maxLength: 160, targets: [preset("practice.brandLine"), content("identity.brandLine")],
  }),
  field("practice.wordmark", ["Λέξη λογοτύπου", "Wordmark"], "text", {
    translatable: true, maxLength: 60, help: ["Το σύντομο κείμενο που εμφανίζεται ως λογότυπο όταν δεν υπάρχει εικόνα.", "The short text shown as the logo when there is no image."],
    targets: [content("identity.wordmark")],
  }),
  field("practice.blurb", ["Σύντομη περιγραφή στο υποσέλιδο", "Short description in the footer"], "longtext", {
    translatable: true, maxLength: 400, targets: [content("site.footer.blurb")],
  }),
  field("practice.logo", ["Λογότυπο", "Logo"], "photo", {
    help: ["Το όνομα του αρχείου εικόνας (JPEG ή PNG).", "The file name of the image (JPEG or PNG)."], targets: [preset("photos.logo"), content("identity.logo")],
  }),
  field("practice.heroPhoto", ["Φωτογραφία εξωφύλλου", "Cover photo"], "photo", {
    help: ["Η μεγάλη φωτογραφία της αρχικής σελίδας (π.χ. το ιατρείο).", "The large photo of the home page (for example the office)."],
    targets: [section("doctor-hero", "background", "people.ts")],
  }),
  // The blur is part of the photo's own field (`background`, with `backgroundSource` and `backgroundBlur` beside it): the
  // import writes the strength, and the server then makes the blurred copy (`settleHeroBlur`).
  field("practice.heroBlur", ["Θόλωμα φωτογραφίας εξωφύλλου", "Cover photo blur"], "choice", {
    choices: HERO_BLUR_OPTIONS,
    help: ["Πόσο θολή είναι η φωτογραφία πίσω από την αρχική σελίδα. Αν μείνει κενό, δεν αλλάζει.", "How blurred the photo behind the home page is. Left empty, it does not change."],
    targets: [section("doctor-hero", "background", "people.ts")],
  }),
  field("practice.serviceNote", ["Σημείωση κάτω από τις υπηρεσίες", "Note under the services"], "longtext", {
    translatable: true, maxLength: 600, targets: [content("site.serviceNote")],
  }),
];

const CONTACT_FIELDS: CatalogueField[] = [
  field("contact.phone", ["Τηλέφωνο", "Phone"], "phone", { example: ["210 555 0100", "210 555 0100"], targets: [preset("contact.phone"), content("contact.phone"), record("phone")] }),
  field("contact.mobile", ["Κινητό", "Mobile"], "phone", { example: ["690 555 0100", "690 555 0100"], targets: [preset("contact.mobile"), content("contact.mobile")] }),
  field("contact.whatsapp", ["WhatsApp στο κινητό", "WhatsApp on the mobile"], "yesno", { help: YES_NO_HELP, targets: [content("contact.mobileApps.whatsapp")] }),
  field("contact.viber", ["Viber στο κινητό", "Viber on the mobile"], "yesno", { help: YES_NO_HELP, targets: [content("contact.mobileApps.viber")] }),
  field("contact.email", ["Email επικοινωνίας", "Contact email"], "email", { example: ["info@iatreio-paradeigma.gr", "info@iatreio-paradeigma.gr"], targets: [preset("contact.email"), content("contact.email"), record("email")] }),
  field("contact.street", ["Οδός και αριθμός", "Street and number"], "text", { translatable: true, maxLength: 120, example: ["Ερμού 25", "25 Ermou St"], targets: [preset("contact.address.street"), content("contact.address.street"), content("contact.address.streetEn")] }),
  field("contact.zip", ["Ταχυδρομικός κώδικας", "Postcode"], "text", { maxLength: 10, example: ["105 63", "105 63"], targets: [preset("contact.address.zip"), content("contact.address.zip")] }),
  field("contact.area", ["Περιοχή", "Area"], "text", { translatable: true, maxLength: 80, targets: [preset("contact.address.area"), content("contact.address.area"), content("contact.address.areaEn")] }),
  field("contact.city", ["Πόλη", "City"], "text", { translatable: true, maxLength: 80, example: ["Αθήνα", "Athens"], targets: [preset("contact.address.city"), content("contact.address.city"), content("contact.address.cityEn"), record("city")] }),
  field("contact.lat", ["Γεωγραφικό πλάτος", "Latitude"], "number", { min: -90, max: 90, help: ["Μαζί με το γεωγραφικό μήκος, ή κανένα από τα δύο.", "Together with the longitude, or neither."], targets: [preset("contact.coords.lat"), content("contact.coords.lat")] }),
  field("contact.lng", ["Γεωγραφικό μήκος", "Longitude"], "number", { min: -180, max: 180, targets: [preset("contact.coords.lng"), content("contact.coords.lng")] }),
];

const HOURS_FIELDS: CatalogueField[] = [
  ...WEEKDAYS.map((day) =>
    field(`hours.${day}`, WEEKDAY_WORDS[day], "time-ranges", {
      help: ["Π.χ. 09:00-14:00, 17:00-20:00 ή «Κλειστό».", "For example 09:00-14:00, 17:00-20:00 or \"Closed\"."],
      example: day === "monday" ? ["08:30-13:30, 17:30-20:30", "08:30-13:30, 17:30-20:30"] : undefined,
      targets: [preset(`hours.${day}`), content("contact.hours")],
    }),
  ),
];

const SERVICE_FIELDS: CatalogueField[] = [
  field("services.*.name", ["Όνομα υπηρεσίας", "Service name"], "text", { required: true, translatable: true, maxLength: 120, feeds: ["services"], targets: [preset("services.name"), content("practice.services.name")] }),
  field("services.*.description", ["Σύντομη περιγραφή", "Short description"], "text", { translatable: true, maxLength: 300, targets: [preset("services.description"), content("practice.services.description")] }),
  field("services.*.body", ["Αναλυτικό κείμενο", "Full text"], "longtext", { translatable: true, maxLength: 6000, targets: [content("practice.services.body")] }),
  field("services.*.duration", ["Διάρκεια", "Duration"], "text", { maxLength: 60, example: ["20 λεπτά", "20 minutes"], targets: [preset("services.duration"), content("practice.services.duration")] }),
  field("services.*.group", ["Ομάδα", "Group"], "text", { translatable: true, maxLength: 80, help: ["Το όνομα μιας ομάδας υπηρεσιών στο μενού.", "The name of a service group in the menu."], targets: [content("practice.services.group")] }),
  field("services.*.photo", ["Φωτογραφία", "Photo"], "photo", { targets: [content("practice.services.image")] }),
  field("services.*.imageAlt", ["Περιγραφή φωτογραφίας", "Photo description"], "text", { translatable: true, maxLength: 200, targets: [content("practice.services.imageAlt")] }),
  field("services.*.slug", ["Διεύθυνση σελίδας", "Page address"], "text", { maxLength: 80, help: ["Λατινικά γράμματα και παύλες· αν μείνει κενό, φτιάχνεται από το όνομα.", "Latin letters and hyphens; left empty, it is made from the name."], targets: [preset("services.slug"), content("practice.services.slug")] }),
  field("services.*.seoTitle", ["Τίτλος στο Google", "Google title"], "text", { translatable: true, maxLength: 120, targets: [content("practice.services.seo.title")] }),
  field("services.*.seoDescription", ["Περιγραφή στο Google", "Google description"], "text", { translatable: true, maxLength: 300, targets: [content("practice.services.seo.description")] }),
  field("services.*.reviewedAt", ["Ημερομηνία ελέγχου", "Date reviewed"], "date", { help: ["Μορφή 2026-03-15.", "Format 2026-03-15."], targets: [content("practice.services.reviewedAt")] }),
  field("services.*.related", ["Σχετικές υπηρεσίες", "Related services"], "list", { help: ["Μία διεύθυνση σελίδας ανά γραμμή.", "One page address per line."], targets: [content("practice.services.related")] }),
  field("services.*.faq.*.question", ["Ερώτηση", "Question"], "text", { translatable: true, maxLength: 300, targets: [content("practice.services.faq.q")] }),
  field("services.*.faq.*.answer", ["Απάντηση", "Answer"], "longtext", { translatable: true, maxLength: 3000, targets: [content("practice.services.faq.a")] }),
  field("services.*.sections.*.heading", ["Τίτλος ενότητας", "Section heading"], "text", { translatable: true, maxLength: 160, targets: [content("practice.services.sections.heading")] }),
  field("services.*.sections.*.body", ["Κείμενο ενότητας", "Section text"], "longtext", { translatable: true, maxLength: 6000, targets: [content("practice.services.sections.text")] }),
];

/** The CV lists of the About group: years, title and place of each entry. */
const CV_LISTS: readonly (readonly [string, Pair, Pair])[] = [
  ["education", ["Σπουδές", "Education"], ["Σπουδές", "Education entry"]],
  ["experience", ["Επαγγελματική εμπειρία", "Experience"], ["Θέση", "Position"]],
  ["collaborations", ["Συνεργασίες", "Collaborations"], ["Συνεργασία", "Collaboration"]],
  ["memberships", ["Μέλος σε", "Memberships"], ["Συμμετοχή", "Membership"]],
  ["publications", ["Δημοσιεύσεις", "Publications"], ["Δημοσίευση", "Publication"]],
];

/** Earlier English labels of fields, still matched when a file that lost its keys carries one (read by `quickstart-model.ts`). */
export const FIELD_FORMER_ENGLISH: Readonly<Record<string, readonly string[]>> = {
  "legal.vatNumber": ["VAT number"],
  "design.palette": ["Colours"],
  ...Object.fromEntries(CV_LISTS.map(([list]) => [`about.${list}.*.place`, ["Place or organisation"]])),
};

const ABOUT_FIELDS: CatalogueField[] = [
  ...CV_LISTS.flatMap(([list]) => [
    field(`about.${list}.*.years`, ["Έτη", "Years"], "text", { maxLength: 40, example: ["1999-2005", "1999-2005"], targets: [content(`practice.cv.${list}.period`)] }),
    field(`about.${list}.*.title`, ["Τίτλος", "Title"], "text", { translatable: true, maxLength: 200, feeds: ["about"], targets: [content(`practice.cv.${list}.title`)] }),
    field(`about.${list}.*.place`, ["Τόπος ή φορέας", "Place or organization"], "text", { translatable: true, maxLength: 200, targets: [content(`practice.cv.${list}.subtitle`)] }),
  ]),
  field("about.credentials.*.title", ["Τίτλος", "Title"], "text", { translatable: true, maxLength: 200, targets: [content("practice.credentials.title")] }),
  field("about.credentials.*.institution", ["Φορέας", "Institution"], "text", { translatable: true, maxLength: 200, targets: [content("practice.credentials.institution")] }),
  field("about.credentials.*.year", ["Έτος", "Year"], "text", { maxLength: 20, targets: [content("practice.credentials.year")] }),
  field("about.expertise.*", ["Ειδίκευση", "Area of expertise"], "text", { translatable: true, maxLength: 200, targets: [content("practice.expertise")] }),
  field("about.insurance.*", ["Ασφαλιστικός φορέας", "Insurance provider"], "text", { maxLength: 120, help: ["Ένας φορέας ανά γραμμή του φύλλου.", "One provider per line of the form."], targets: [content("practice.insurance")] }),
];

const FAQ_FIELDS: CatalogueField[] = [
  field("faq.*.question", ["Ερώτηση", "Question"], "text", { translatable: true, maxLength: 300, feeds: ["faq"], targets: [section("faq", "items.q", "added.ts")] }),
  field("faq.*.answer", ["Απάντηση", "Answer"], "longtext", { translatable: true, maxLength: 3000, targets: [section("faq", "items.a", "added.ts")] }),
];

const REVIEW_FIELDS: CatalogueField[] = [
  field("reviews.publish", ["Εμφάνιση βαθμολογίας", "Show the rating"], "yesno", { help: YES_NO_HELP, targets: [content("rating.average")] }),
  field("reviews.average", ["Μέση βαθμολογία", "Average rating"], "number", { min: 1, max: 5, example: ["4.5", "4.5"], targets: [content("rating.average")] }),
  field("reviews.count", ["Πλήθος κριτικών", "Number of reviews"], "integer", { min: 0, targets: [content("rating.count")] }),
  field("reviews.asOf", ["Ημερομηνία βαθμολογίας", "Rating date"], "date", { targets: [content("rating.asOf")] }),
  field("reviews.source", ["Σελίδα της βαθμολογίας", "Rating page"], "url", { targets: [content("rating.featuredReviews.sourceUrl")] }),
  field("reviews.items.*.author", ["Όνομα αξιολογητή", "Reviewer name"], "text", { maxLength: 80, targets: [content("rating.featuredReviews.author")] }),
  field("reviews.items.*.text", ["Κείμενο κριτικής", "Review text"], "longtext", { maxLength: 1500, feeds: ["reviews-strip"], targets: [content("rating.featuredReviews.text")] }),
  field("reviews.items.*.stars", ["Αστέρια", "Stars"], "integer", { min: 1, max: 5, targets: [content("rating.featuredReviews.stars")] }),
  // The site shows a review's date as written (12/08/2026, 05/2026): a text, never turned into another form.
  field("reviews.items.*.date", ["Ημερομηνία", "Date"], "text", { maxLength: 20, help: ["Όπως θα φαίνεται, π.χ. 12/08/2026 ή 05/2026.", "As it will show, for example 12/08/2026 or 05/2026."], targets: [content("rating.featuredReviews.originalDate")] }),
];

const MEDIA_FIELDS: CatalogueField[] = [
  field("media.videos.*.title", ["Τίτλος βίντεο", "Video title"], "text", { translatable: true, maxLength: 160, feeds: ["media"], targets: [section("video-list", "videos.title", "media-lists.ts")] }),
  field("media.videos.*.url", ["Σύνδεσμος βίντεο", "Video link"], "url", { help: ["YouTube ή Vimeo, με https.", "YouTube or Vimeo, with https."], targets: [section("video-list", "videos.url", "media-lists.ts")] }),
  field("media.podcast.*.title", ["Τίτλος επεισοδίου", "Episode title"], "text", { translatable: true, maxLength: 160, feeds: ["media"], targets: [section("episode-list", "episodes.title", "media-lists.ts")] }),
  field("media.podcast.*.url", ["Σύνδεσμος επεισοδίου", "Episode link"], "url", { targets: [section("episode-list", "episodes.href", "media-lists.ts")] }),
  field("media.podcast.*.date", ["Ημερομηνία επεισοδίου", "Episode date"], "date", { targets: [section("episode-list", "episodes.date", "media-lists.ts")] }),
  field("media.audiobook.title", ["Τίτλος ηχητικού βιβλίου", "Audiobook title"], "text", { translatable: true, maxLength: 160, feeds: ["media"], targets: [section("audiobook", "title", "media-lists.ts")] }),
  field("media.audiobook.url", ["Σύνδεσμος ηχητικού βιβλίου", "Audiobook link"], "url", { targets: [section("audiobook", "links.href", "media-lists.ts")] }),
  field("media.audiobook.cover", ["Εξώφυλλο ηχητικού βιβλίου", "Audiobook cover"], "photo", { targets: [section("audiobook", "cover", "media-lists.ts")] }),
  // Audio players (DRK1112): the name of the platform or recording and its page, each one a link of the audiobook
  // section after the audiobook's own link (quickstart-smart `audiobookLinks`, quickstart-update `readAudiobookLinks`);
  // a file with any of them switches the section's «Αναπαραγωγή στη σελίδα» on, so each plays on the media page.
  field("media.audio.*.title", ["Τίτλος ήχου", "Audio title"], "text", { maxLength: 160, feeds: ["media"], targets: [section("audiobook", "links.label", "media-lists.ts")] }),
  field("media.audio.*.url", ["Σύνδεσμος ήχου", "Audio link"], "url", {
    help: ["Spotify, Apple Podcasts ή SoundCloud, με https.", "Spotify, Apple Podcasts or SoundCloud, with https."],
    targets: [section("audiobook", "links.href", "media-lists.ts")],
  }),
];

const GALLERY_FIELDS: CatalogueField[] = [
  field("gallery.*.photo", ["Φωτογραφία", "Photo"], "photo", { required: true, feeds: ["gallery"], help: ["Το όνομα του αρχείου (JPEG ή PNG, ή μέσα στο zip).", "The file name (JPEG or PNG, or inside the zip)."], targets: [section("photo-gallery", "photos.photo", "media.ts")] }),
  field("gallery.*.caption", ["Λεζάντα", "Caption"], "text", { translatable: true, maxLength: 200, targets: [section("photo-gallery", "photos.caption", "media.ts")] }),
  field("gallery.*.alt", ["Περιγραφή για άτομα με περιορισμένη όραση", "Description for people with low vision"], "text", { translatable: true, maxLength: 200, targets: [section("photo-gallery", "photos.alt", "media.ts")] }),
];

const SOCIAL_LINKS: readonly (readonly [string, Pair])[] = [
  ["facebook", ["Facebook", "Facebook"]],
  ["instagram", ["Instagram", "Instagram"]],
  ["linkedin", ["LinkedIn", "LinkedIn"]],
  ["youtube", ["YouTube", "YouTube"]],
  ["tiktok", ["TikTok", "TikTok"]],
  ["x", ["X (Twitter)", "X (Twitter)"]],
  ["threads", ["Threads", "Threads"]],
  ["pinterest", ["Pinterest", "Pinterest"]],
];
const PRESENCE_LINKS: readonly (readonly [string, Pair])[] = [
  ["doctoranytime", ["DoctorAnytime", "DoctorAnytime"]],
  ["google", ["Καρτέλα Google", "Google listing"]],
  ["googleMaps", ["Google Maps", "Google Maps"]],
  ["xrysosOdigos", ["Χρυσός Οδηγός", "Golden Pages"]],
  ["vrisko", ["Vrisko", "Vrisko"]],
];

const LINK_FIELDS: CatalogueField[] = [
  ...SOCIAL_LINKS.map(([id, label]) => field(`links.${id}`, label, "url", { targets: [preset(`links.${id}`), content(`contact.socials.${id}`)] })),
  ...PRESENCE_LINKS.map(([id, label]) => field(`links.${id}`, label, "url", { targets: [preset(`links.${id}`), content(`presence.${id}`)] })),
];

const BOOKING_FIELDS: CatalogueField[] = [
  field("booking.calcomUser", ["Όνομα χρήστη Cal.com", "Cal.com username"], "text", { maxLength: 60, targets: [content("integrations.calcom.username")] }),
  field("booking.calcomEvent", ["Τύπος ραντεβού Cal.com", "Cal.com event type"], "text", { maxLength: 60, targets: [content("integrations.calcom.eventType")] }),
  field("booking.ctaLabel", ["Κείμενο κουμπιού ραντεβού", "Booking button text"], "text", { translatable: true, maxLength: 40, example: ["Κλείστε ραντεβού τώρα", "Book now"], targets: [content("site.header.cta.label")] }),
];

const NEWSLETTER_FIELDS: CatalogueField[] = [
  field("newsletter.enabled", ["Ενεργό ενημερωτικό δελτίο", "Newsletter on"], "yesno", { help: YES_NO_HELP, targets: [content("site.footer.newsletter.enabled")] }),
  field("newsletter.title", ["Τίτλος ενημερωτικού δελτίου", "Newsletter title"], "text", { translatable: true, maxLength: 120, targets: [content("site.footer.newsletter.title")] }),
  field("newsletter.body", ["Κείμενο ενημερωτικού δελτίου", "Newsletter text"], "longtext", { translatable: true, maxLength: 400, targets: [content("site.footer.newsletter.body")] }),
  field("newsletter.consent", ["Κείμενο συγκατάθεσης", "Consent text"], "longtext", { translatable: true, maxLength: 400, targets: [content("site.footer.newsletter.consentText")] }),
  field("newsletter.brevoListId", ["Αριθμός λίστας Brevo", "Brevo list number"], "integer", { min: 1, targets: [content("integrations.brevo.listId")] }),
];

const FORMS_FIELDS: CatalogueField[] = [
  field("forms.email", ["Email παραλαβής μηνυμάτων", "Email that receives the messages"], "email", {
    help: ["Εδώ θα φτάνουν τα μηνύματα της φόρμας επικοινωνίας.", "The contact form's messages are sent here."],
    // The site's own «Παραλήπτης φόρμας»; the kept file's `quickstart.formsEmail` is still read for sites saved before it existed.
    targets: [preset("quickstart.formsEmail"), content("integrations.formDelivery.recipient")],
  }),
];

const SEO_FIELDS: CatalogueField[] = [
  field("seo.siteName", ["Όνομα στο Google", "Name on Google"], "text", { translatable: true, maxLength: 70, targets: [content("identity.seoSiteName")] }),
  ...SEO_PAGES.flatMap(([page, [pageEl, pageEn]]) => [
    field(`seo.${page}.title`, [`Τίτλος στο Google: ${pageEl}`, `Google title: ${pageEn}`], "text", { translatable: true, maxLength: 120, help: ["Έως 70 χαρακτήρες είναι ιδανικό.", "Up to 70 characters is ideal."], targets: [content("pages.seo.title")] }),
    field(`seo.${page}.description`, [`Περιγραφή στο Google: ${pageEl}`, `Google description: ${pageEn}`], "text", { translatable: true, maxLength: 300, help: ["Έως 160 χαρακτήρες είναι ιδανικό.", "Up to 160 characters is ideal."], targets: [content("pages.seo.description")] }),
  ]),
];

const LEGAL_FIELDS: CatalogueField[] = [
  field("legal.legalName", ["Επωνυμία", "Legal name"], "text", { translatable: true, maxLength: 160, targets: [preset("legal.legalName"), content("identity.legal.legalName")] }),
  field("legal.vatNumber", ["ΑΦΜ", "Tax ID"], "text", { maxLength: 9, help: ["9 ψηφία.", "9 digits."], targets: [preset("legal.vatNumber"), content("identity.legal.vatNumber")] }),
  field("legal.doy", ["ΔΟΥ", "Tax office"], "text", { maxLength: 80, targets: [preset("legal.doy"), content("identity.legal.doy")] }),
  field("legal.gemi", ["Αριθμός ΓΕΜΗ", "GEMI number"], "text", { maxLength: 20, targets: [preset("legal.gemi"), content("identity.legal.gemi")] }),
  field("legal.registeredAddress", ["Έδρα", "Registered address"], "text", { maxLength: 200, targets: [preset("legal.registeredAddress"), content("identity.legal.registeredAddress")] }),
  field("legal.privacyEmail", ["Email για προσωπικά δεδομένα", "Email for personal data"], "email", { targets: [section("legal", "sections.p", "text.ts")] }),
  field("legal.privacyText", ["Πολιτική απορρήτου", "Privacy policy"], "longtext", { translatable: true, maxLength: 30000, targets: [section("legal", "sections.p", "text.ts")] }),
  field("legal.termsText", ["Όροι χρήσης", "Terms of use"], "longtext", { translatable: true, maxLength: 30000, targets: [section("legal", "sections.p", "text.ts")] }),
  field("legal.cookiesText", ["Πολιτική cookies", "Cookie policy"], "longtext", { translatable: true, maxLength: 30000, targets: [section("legal", "sections.p", "text.ts")] }),
  field("legal.updated", ["Ημερομηνία ενημέρωσης νομικών κειμένων", "Date the legal texts were updated"], "date", { targets: [section("legal", "lastUpdated", "text.ts")] }),
];

const ANNOUNCEMENT_FIELDS: CatalogueField[] = [
  field("announcement.message", ["Μήνυμα ανακοίνωσης", "Announcement message"], "text", { translatable: true, maxLength: 300, help: ["Αν μείνει κενό, δεν εμφανίζεται ανακοίνωση.", "Left empty, no announcement is shown."], targets: [content("announcement.message")] }),
  field("announcement.linkLabel", ["Κείμενο συνδέσμου ανακοίνωσης", "Announcement link text"], "text", { translatable: true, maxLength: 60, targets: [content("announcement.link")] }),
  field("announcement.linkUrl", ["Σύνδεσμος ανακοίνωσης", "Announcement link"], "url", { targets: [content("announcement.link")] }),
  field("announcement.tone", ["Τόνος ανακοίνωσης", "Announcement tone"], "choice", { choices: TONE_OPTIONS, targets: [content("announcement.tone")] }),
  field("announcement.until", ["Εμφάνιση έως", "Show until"], "date", { targets: [content("announcement.showUntil")] }),
];

const SITE_FIELDS: CatalogueField[] = [
  field("site.languages", ["Γλώσσες ιστότοπου", "Site languages"], "choice", { choices: LANGUAGE_OPTIONS, fill: "create-only", ownerOnly: true, help: ["Αν μείνει κενό: Ελληνικά και Αγγλικά όταν δίνονται αγγλικά κείμενα, αλλιώς μόνο Ελληνικά.", "Left empty: Greek and English when English texts are given, otherwise Greek only."], targets: [content("identity.englishEnabled")] }),
  field("site.listName", ["Όνομα στη λίστα", "Name in the list"], "text", { fill: "create-only", ownerOnly: true, maxLength: 80, targets: [meta("displayName"), preset("displayName")] }),
  field("site.folder", ["Όνομα φακέλου", "Folder name"], "text", { fill: "create-only", ownerOnly: true, maxLength: 60, help: ["Λατινικά πεζά και παύλες· αν μείνει κενό, φτιάχνεται από το όνομα.", "Lower-case Latin letters and hyphens; left empty, it is made from the name."], targets: [preset("slug")] }),
];

const HANDOVER_FIELDS: CatalogueField[] = [
  ...ACCOUNT_KINDS.flatMap((kind) => [
    field(`handover.accounts.${kind}.login`, [`${ACCOUNT_WORDS[kind][0]}: στοιχεία εισόδου`, `${ACCOUNT_WORDS[kind][1]}: login details`], "text", {
      ownerOnly: true, fill: "update-only-record", maxLength: 120,
      help: ["Το email ή το όνομα χρήστη. Ποτέ κωδικός.", "The email or username. Never a password."],
      targets: [preset(`accounts.${kind}.login`), record(`accounts.${kind}.login`)],
    }),
    field(`handover.accounts.${kind}.recovery`, [`${ACCOUNT_WORDS[kind][0]}: ανάκτηση`, `${ACCOUNT_WORDS[kind][1]}: recovery`], "text", {
      ownerOnly: true, fill: "update-only-record", maxLength: 200,
      help: ["Πού φυλάσσονται οι κωδικοί ανάκτησης. Ποτέ οι ίδιοι οι κωδικοί.", "Where the recovery codes are kept. Never the codes themselves."],
      targets: [preset(`accounts.${kind}.recovery`), record(`accounts.${kind}.recovery`)],
    }),
  ]),
  field("handover.domain", ["Τομέας", "Domain"], "text", {
    ownerOnly: true, fill: "ignored-on-update", maxLength: 253,
    help: ["Η διεύθυνση του ιστότοπου χωρίς http://, π.χ. iatreio.gr.", "The site's address without http://, for example iatreio.gr."],
    targets: [preset("domain"), content("identity.domain")],
  }),
  field("handover.cloudflareAccountId", ["Cloudflare: Account ID", "Cloudflare: Account ID"], "text", {
    ownerOnly: true, fill: "ignored-on-update", maxLength: 32,
    help: ["32 ψηφία και γράμματα a έως f, από τον λογαριασμό Cloudflare του ιατρείου.", "32 digits and letters a to f, from the office's Cloudflare account."],
    targets: [preset("cloudflare.accountId")],
  }),
];

const DESIGN_TARGET = (path: string): FieldTarget => preset(`quickstart.design.${path}`);

/** The help of the three roundness choices: an empty one changes nothing (the style's own look). */
const SHAPE_HELP: Pair = ["Αν μείνει κενό, δεν αλλάζει τίποτα: ο ιστότοπος κρατά την εμφάνιση του στυλ του.", "Left empty, nothing changes: the site keeps the look of its style."];

const DESIGN_FIELDS: CatalogueField[] = [
  field("design.style", ["Στυλ", "Style"], "choice", { choices: STYLE_OPTIONS, fill: "ignored-on-update", ownerOnly: true, targets: [DESIGN_TARGET("style")] }),
  field("design.palette", ["Χρώματα", "Colors"], "choice", { choices: STYLE_OPTIONS, fill: "ignored-on-update", ownerOnly: true, targets: [DESIGN_TARGET("palette")] }),
  field("design.fonts", ["Γραμματοσειρές", "Fonts"], "choice", { choices: FONT_OPTIONS, fill: "ignored-on-update", ownerOnly: true, targets: [DESIGN_TARGET("fonts")] }),
  field("design.home", ["Αρχική σελίδα", "Home page"], "choice", { choices: layoutOptions(DOCTOR_HERO_LAYOUTS), fill: "ignored-on-update", ownerOnly: true, targets: [DESIGN_TARGET("home")] }),
  field("design.about", ["Σελίδα «Σχετικά»", "About page"], "choice", { choices: layoutOptions(ABOUT_DOCTOR_LAYOUTS), fill: "ignored-on-update", ownerOnly: true, targets: [DESIGN_TARGET("about")] }),
  field("design.services", ["Σελίδα υπηρεσιών", "Services page"], "choice", { choices: layoutOptions(SERVICES_LAYOUTS), fill: "ignored-on-update", ownerOnly: true, targets: [DESIGN_TARGET("services")] }),
  field("design.contact", ["Σελίδα επικοινωνίας", "Contact page"], "choice", { choices: layoutOptions(CONTACT_DETAILS_LAYOUTS), fill: "ignored-on-update", ownerOnly: true, targets: [DESIGN_TARGET("contact")] }),
  field("design.phoneMenu", ["Μενού στο κινητό", "Phone menu"], "choice", { choices: layoutOptions(MOBILE_MENUS), fill: "ignored-on-update", ownerOnly: true, targets: [DESIGN_TARGET("phoneMenu")] }),
  field("design.corners", ["Γωνίες", "Corners"], "choice", { choices: shapeOptions(SHAPE_CORNERS), fill: "ignored-on-update", ownerOnly: true, help: SHAPE_HELP, targets: [DESIGN_TARGET("corners")] }),
  field("design.buttons", ["Κουμπιά", "Buttons"], "choice", { choices: shapeOptions(SHAPE_BUTTONS), fill: "ignored-on-update", ownerOnly: true, help: SHAPE_HELP, targets: [DESIGN_TARGET("buttons")] }),
  field("design.menuBar", ["Μπάρα μενού", "Menu bar"], "choice", { choices: shapeOptions(SHAPE_MENU_BARS), fill: "ignored-on-update", ownerOnly: true, help: SHAPE_HELP, targets: [DESIGN_TARGET("menuBar")] }),
  field("design.motion", ["Κίνηση", "Motion"], "choice", {
    choices: shapeOptions(MOTION_LEVELS), fill: "ignored-on-update", ownerOnly: true,
    help: ["Αν μείνει κενό, είναι «Ήρεμη».", "Left empty, it is Calm."], targets: [DESIGN_TARGET("motion")],
  }),
  field("design.photoFrame", ["Πλαίσιο φωτογραφίας ιατρού", "Doctor's photo frame"], "choice", {
    choices: lookOptions("photoFrame", IMAGE_FRAMES), fill: "ignored-on-update", ownerOnly: true,
    help: [
      "Για το πορτρέτο της αρχικής σελίδας και της σελίδας «Σχετικά». Αν μείνει κενό, είναι «Με πλαίσιο».",
      "For the portrait of the home page and the About page. Left empty, it is Framed.",
    ],
    targets: [DESIGN_TARGET("photoFrame")],
  }),
  field("design.sectionBackground", ["Φόντο ενοτήτων", "Section backgrounds"], "choice", {
    choices: lookOptions("sectionBackground", [NO_LOOK, ...SECTION_BAND_PATTERNS]), fill: "ignored-on-update", ownerOnly: true,
    help: ["Αν μείνει κενό, είναι «Εναλλαγή χρωμάτων».", "Left empty, it is Alternating colors."], targets: [DESIGN_TARGET("sectionBackground")],
  }),
  field("design.sectionFocus", ["Εστίαση στην κύλιση", "Focus while scrolling"], "choice", {
    choices: lookOptions("sectionFocus", [NO_LOOK, ...QUICKSTART_FOCUS_CHOICES]), fill: "ignored-on-update", ownerOnly: true,
    help: ["Αν μείνει κενό, είναι «Ξεθώριασμα».", "Left empty, it is Fade."], targets: [DESIGN_TARGET("sectionFocus")],
  }),
  field("design.enterExtra", ["Επιπλέον χρόνος εισόδου", "Extra entrance time"], "choice", {
    choices: ENTER_EXTRA_OPTIONS, fill: "ignored-on-update", ownerOnly: true,
    help: ["Πιο αργή είσοδος των στοιχείων, σε χιλιοστά του δευτερολέπτου. Αν μείνει κενό, είναι «+350 ms».", "A slower entrance of the elements, in milliseconds. Left empty, it is +350 ms."], targets: [DESIGN_TARGET("enterExtra")],
  }),
  field("design.seed", ["Παραλλαγή εμφάνισης", "Look variant"], "integer", { min: SEED_MIN, max: SEED_MAX, fill: "ignored-on-update", ownerOnly: true, help: [`Αριθμός ${SEED_MIN}-${SEED_MAX}: ο ίδιος αριθμός δίνει πάντα την ίδια εμφάνιση.`, `A number ${SEED_MIN}-${SEED_MAX}: the same number always gives the same look.`], targets: [DESIGN_TARGET("seed")] }),
];

const ALL_FIELDS: readonly CatalogueField[] = [
  ...DOCTOR_FIELDS, ...PRACTICE_FIELDS, ...CONTACT_FIELDS, ...HOURS_FIELDS, ...SERVICE_FIELDS, ...ABOUT_FIELDS, ...FAQ_FIELDS,
  ...REVIEW_FIELDS, ...MEDIA_FIELDS, ...GALLERY_FIELDS, ...LINK_FIELDS, ...BOOKING_FIELDS, ...NEWSLETTER_FIELDS, ...FORMS_FIELDS,
  ...SEO_FIELDS, ...LEGAL_FIELDS, ...ANNOUNCEMENT_FIELDS, ...SITE_FIELDS, ...HANDOVER_FIELDS, ...DESIGN_FIELDS,
];

// ---- the groups ----

function repeat(key: string, label: Pair, itemLabel: Pair, max: number, fieldKeys: readonly string[]): CatalogueRepeat {
  return { key, label: pair(label), itemLabel: pair(itemLabel), max, fields: fieldKeys };
}

/** The pattern keys of the repeat `prefix` itself: they start with `prefix.*` and carry no star of a nested repeat. */
function patternsOf(prefix: string): string[] {
  const own = (key: string) => key.startsWith(`${prefix}.*`) && key.slice(prefix.length + 2).split(".").every((part) => part !== "*");
  return ALL_FIELDS.map((entry) => entry.key).filter(own);
}

const GROUP_WORDS: Readonly<Record<GroupId, { label: Pair; intro?: Pair; optional?: Pair }>> = {
  doctor: { label: ["Ιατρός", "Doctor"], intro: ["Τα στοιχεία σας. Μόνο το όνομα και η ειδικότητα είναι υποχρεωτικά.", "Your details. Only the name and the specialty are required."] },
  practice: { label: ["Ιατρείο", "Office"] },
  // The web form asks for the phone and the address; the blank file says why they matter (UXF3-C14-O, C1-14).
  contact: { label: ["Επικοινωνία", "Contact"], intro: ["Το τηλέφωνο και η διεύθυνση του ιατρείου χρειάζονται για να δημοσιευτεί ο ιστότοπος.", "The office's phone and address are needed before the site can be published."] },
  hours: { label: ["Ωράριο", "Opening hours"], intro: ["Γράψτε τις ώρες ανά ημέρα· αφήστε κενό όπου δεν θέλετε να φαίνεται ωράριο.", "Write the hours for each day; leave a day empty if you do not want hours shown."] },
  services: { label: ["Υπηρεσίες", "Services"], intro: ["Μία ενότητα ανά υπηρεσία. Όσες μείνουν κενές αγνοούνται.", "One block per service. Blocks left empty are ignored."] },
  about: { label: ["Σπουδές και εμπειρία", "Education and experience"] },
  faq: { label: ["Συχνές ερωτήσεις", "FAQ"] },
  reviews: { label: ["Κριτικές", "Reviews"] },
  media: { label: ["Πολυμέσα", "Media"] },
  gallery: { label: ["Φωτογραφίες", "Photos"], intro: ["Έως 50 φωτογραφίες συνολικά. Δώστε το όνομα κάθε αρχείου.", "Up to 50 photos in total. Give the name of each file."] },
  links: { label: ["Σύνδεσμοι", "Links"] },
  booking: { label: ["Ραντεβού", "Booking"] },
  newsletter: { label: ["Ενημερωτικό δελτίο", "Newsletter"] },
  forms: { label: ["Φόρμα επικοινωνίας", "Contact form"] },
  seo: { label: ["Αναζήτηση Google", "Google search"] },
  legal: { label: ["Νομικά στοιχεία", "Legal details"] },
  announcement: { label: ["Ανακοίνωση", "Announcement"], intro: ["Μια σύντομη ανακοίνωση πάνω από τον ιστότοπο.", "A short notice above the site."] },
  site: { label: ["Ιστότοπος", "Site"], intro: ["Μόνο για νέο ιστότοπο· αγνοείται στις ενημερώσεις.", "For a new site only; ignored in updates."] },
  handover: { label: ["Παράδοση", "Handover"], intro: ["Ποτέ κωδικοί πρόσβασης σε αυτό το αρχείο.", "Never passwords in this file."] },
  design: {
    label: ["Επιλογές εμφάνισης", "Look choices"],
    optional: [
      "Προαιρετικά — όσα μείνουν κενά επιλέγονται τυχαία (εκτός από γωνίες, κουμπιά, μπάρα μενού, κίνηση, πλαίσιο φωτογραφίας, φόντο ενοτήτων, εστίαση και χρόνο εισόδου)",
      "Optional — whatever is left empty is chosen at random (except corners, buttons, menu bar, motion, photo frame, section backgrounds, focus and entrance time)",
    ],
  },
};

const REPEATS: Partial<Record<GroupId, readonly CatalogueRepeat[]>> = {
  services: [
    repeat("services", ["Υπηρεσίες", "Services"], ["Υπηρεσία", "Service"], 60, patternsOf("services")),
    repeat("services.*.faq", ["Ερωτήσεις υπηρεσίας", "Service questions"], ["Ερώτηση", "Question"], 20, patternsOf("services.*.faq")),
    repeat("services.*.sections", ["Ενότητες υπηρεσίας", "Service sections"], ["Ενότητα", "Section"], 20, patternsOf("services.*.sections")),
  ],
  about: [
    ...CV_LISTS.map(([list, label, itemLabel]) => repeat(`about.${list}`, label, itemLabel, 30, patternsOf(`about.${list}`))),
    repeat("about.credentials", ["Πιστοποιήσεις", "Credentials"], ["Πιστοποίηση", "Credential"], 30, patternsOf("about.credentials")),
    repeat("about.expertise", ["Ειδικεύσεις", "Expertise"], ["Ειδίκευση", "Expertise"], 30, patternsOf("about.expertise")),
    repeat("about.insurance", ["Ασφαλιστικοί φορείς", "Insurance providers"], ["Φορέας", "Provider"], 30, patternsOf("about.insurance")),
  ],
  faq: [repeat("faq", ["Συχνές ερωτήσεις", "FAQ"], ["Ερώτηση", "Question"], 40, patternsOf("faq"))],
  reviews: [repeat("reviews.items", ["Επιλεγμένες κριτικές", "Selected reviews"], ["Κριτική", "Review"], 20, patternsOf("reviews.items"))],
  media: [
    repeat("media.videos", ["Βίντεο", "Videos"], ["Βίντεο", "Video"], 30, patternsOf("media.videos")),
    repeat("media.podcast", ["Podcast", "Podcast"], ["Επεισόδιο", "Episode"], 50, patternsOf("media.podcast")),
    repeat("media.audio", ["Ήχος", "Audio"], ["Ηχητικός σύνδεσμος", "Audio link"], 20, patternsOf("media.audio")),
  ],
  gallery: [repeat("gallery", ["Φωτογραφίες", "Photos"], ["Φωτογραφία", "Photo"], 50, patternsOf("gallery"))],
};

/** Items shown in a blank template for each repeat (a filled document shows its own items, at least these). */
const BLANK_ITEM_COUNTS: Readonly<Record<string, number>> = {
  services: 3, "services.*.faq": 1, "services.*.sections": 1,
  "about.education": 2, "about.experience": 2, "about.collaborations": 1, "about.memberships": 1, "about.publications": 1,
  "about.credentials": 2, "about.expertise": 3, "about.insurance": 3,
  faq: 4, "reviews.items": 2, "media.videos": 2, "media.podcast": 1, "media.audio": 1, gallery: 4,
};

const repeatedKeys = (repeats: readonly CatalogueRepeat[]): Set<string> => new Set(repeats.flatMap((entry) => entry.fields));

const GROUPS: readonly CatalogueGroup[] = GROUP_IDS.map((id) => {
  const repeats = REPEATS[id] ?? [];
  const inRepeats = repeatedKeys(repeats);
  const words = GROUP_WORDS[id];
  return {
    id,
    label: pair(words.label),
    ...(words.intro ? { intro: pair(words.intro) } : {}),
    ...(words.optional ? { optional: pair(words.optional) } : {}),
    fields: ALL_FIELDS.filter((entry) => entry.group === id && !inRepeats.has(entry.key)).map((entry) => entry.key),
    repeats,
  };
});

/** The catalogue: every group, every field by its pattern key. */
export const QUICKSTART_CATALOGUE: QuickstartCatalogue = {
  version: TEMPLATE_VERSION,
  groups: GROUPS,
  fields: new Map(ALL_FIELDS.map((entry) => [entry.key, entry])),
};

// ---- keys ----

/** A key made of dotted words and 1-based item numbers (the file syntax of plan §4.2). */
export const KEY_PATTERN = /^[a-z][a-zA-Z0-9]*(\.([a-z][a-zA-Z0-9]*|[1-9][0-9]{0,2}))*$/;

/** The catalogue pattern an instance key follows (`services.2.name` → `services.*.name`), or `null` when none does. */
export function patternOf(key: string): string | null {
  if (QUICKSTART_CATALOGUE.fields.has(key)) return key;
  const generic = key.split(".").map((part) => (/^[1-9][0-9]{0,2}$/.test(part) ? "*" : part)).join(".");
  return QUICKSTART_CATALOGUE.fields.has(generic) ? generic : null;
}

/** The catalogue field an instance key stands for, or `undefined` (an unknown key). */
export function fieldOf(key: string): CatalogueField | undefined {
  const pattern = patternOf(key);
  return pattern ? QUICKSTART_CATALOGUE.fields.get(pattern) : undefined;
}

/** `pattern` with its stars replaced, in order, by `numbers`. */
export function fillPattern(pattern: string, numbers: readonly number[]): string {
  let at = 0;
  return pattern.replace(/\*/g, () => String(numbers[at++]));
}

/** The item numbers an instance key carries, in order (`services.2.faq.1.answer` → `[2, 1]`). */
export function itemNumbers(key: string): number[] {
  return key.split(".").filter((part) => /^[1-9][0-9]{0,2}$/.test(part)).map(Number);
}

function highestItem(present: readonly string[], base: string): number {
  let highest = 0;
  for (const key of present) {
    if (!key.startsWith(`${base}.`)) continue;
    const next = key.slice(base.length + 1).split(".")[0];
    if (/^[1-9][0-9]{0,2}$/.test(next)) highest = Math.max(highest, Number(next));
  }
  return highest;
}

/** One item of a repeat in the layout: its number path and the instance keys of its own fields. */
export type RepeatSlot = { repeat: CatalogueRepeat; numbers: number[]; keys: string[] };

/**
 * The items of `repeat` to show given the keys present: as many as the highest present item or the blank template's
 * count, whichever is larger, each followed by the items of the repeats nested in it.
 */
export function repeatSlots(group: CatalogueGroup, presentKeys: readonly string[], minimum: boolean): RepeatSlot[] {
  const slots: RepeatSlot[] = [];
  const add = (entry: CatalogueRepeat, numbers: number[]) => {
    const base = fillPattern(entry.key, numbers);
    const count = Math.max(highestItem(presentKeys, base), minimum ? (BLANK_ITEM_COUNTS[entry.key] ?? 1) : 0);
    for (let item = 1; item <= count; item += 1) {
      const path = [...numbers, item];
      slots.push({ repeat: entry, numbers: path, keys: entry.fields.map((pattern) => fillPattern(pattern, path)) });
      for (const nested of group.repeats) {
        if (nested.key.startsWith(`${entry.key}.*.`) && nested.key.split("*").length === entry.key.split("*").length + 1) add(nested, path);
      }
    }
  };
  for (const entry of group.repeats) if (!entry.key.includes("*")) add(entry, []);
  return slots;
}


