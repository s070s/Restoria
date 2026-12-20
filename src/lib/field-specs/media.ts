import type { ChoiceOption, FieldSpec, SpecMap, VariantOption } from "../field-spec";
import {
  MAP_HEIGHTS,
  PRESENCE_STYLES,
  REVIEWS_LAYOUTS,
  resolveMapHeight,
  resolvePresenceStyle,
  resolveReviewLinkStyle,
  resolveReviewsLayout,
  type MapHeight,
  type PresenceStyle,
  type ReviewsLayout,
} from "../media-layouts";
import { GALLERY_ASPECTS, GALLERY_CAROUSEL_LAYOUTS, GALLERY_LAYOUTS, resolveGalleryAspect, resolveGalleryLayout, type GalleryAspect, type GalleryLayout } from "../photo-gallery";
import { platformVerticals, PRESENCE_PLATFORMS, type PresencePlatform } from "../presence-platforms";
import { headingFields, sizeFields, toneFields, variantOptions } from "./builders";

/**
 * Field specs of the media group (plan 34, DESIGN §3.4/§7): photo-gallery, reviews-strip, presence-links, map-embed.
 * One map per group so parallel packages never edit the same file.
 */

/** The cell shapes, in `GALLERY_ASPECTS` order (a keyword added there without a name here fails `tsc`). */
const GALLERY_ASPECT_LABELS: Record<GalleryAspect, string> = {
  square: "Τετράγωνο",
  landscape: "Οριζόντιο (4:3)",
  portrait: "Κάθετο (3:4)",
};

/** The gallery layouts (plan 34, D3), in `GALLERY_LAYOUTS` order, each with its picture in the chooser. */
const GALLERY_LAYOUT_OPTIONS: Record<GalleryLayout, Omit<VariantOption, "value">> = {
  grid: {
    label: "Πλέγμα",
    schematic: [
      [6, 10, 40, 6, "line"],
      [6, 24, 20, 30, "image"],
      [29, 24, 20, 30, "image"],
      [52, 24, 20, 30, "image"],
      [75, 24, 20, 30, "image"],
      [6, 58, 20, 30, "image"],
      [29, 58, 20, 30, "image"],
      [52, 58, 20, 30, "image"],
      [75, 58, 20, 30, "image"],
    ],
  },
  masonry: {
    label: "Στήλες",
    schematic: [
      [6, 10, 40, 6, "line"],
      [6, 24, 28, 40, "image"],
      [6, 68, 28, 22, "image"],
      [37, 24, 28, 24, "image"],
      [37, 52, 28, 38, "image"],
      [68, 24, 26, 34, "image"],
      [68, 62, 26, 28, "image"],
    ],
  },
  carousel: {
    label: "Κυλιόμενη προβολή",
    schematic: [
      [6, 10, 40, 6, "line"],
      [0, 30, 14, 40, "image"],
      [20, 24, 60, 52, "image"],
      [86, 30, 14, 40, "image"],
      [40, 84, 20, 6, "line"],
    ],
  },
  stage: {
    label: "Μικρογραφίες",
    schematic: [
      [6, 10, 40, 6, "line"],
      [14, 22, 72, 46, "image"],
      [14, 74, 12, 14, "image"],
      [29, 74, 12, 14, "image"],
      [44, 74, 12, 14, "image"],
      [59, 74, 12, 14, "image"],
      [74, 74, 12, 14, "image"],
    ],
  },
  slideshow: {
    label: "Προβολή διαφανειών",
    schematic: [
      [6, 8, 40, 6, "line"],
      [0, 22, 12, 34, "image"],
      [18, 18, 64, 42, "image"],
      [88, 22, 12, 34, "image"],
      [18, 66, 14, 12, "image"],
      [35, 64, 14, 12, "image"],
      [52, 66, 14, 12, "image"],
      [69, 66, 14, 12, "image"],
      [18, 82, 14, 12, "image"],
      [35, 82, 14, 12, "image"],
      [52, 82, 14, 12, "image"],
      [69, 82, 14, 12, "image"],
    ],
  },
  mosaic: {
    label: "Ψηφιδωτό τεσσάρων φωτογραφιών",
    schematic: [
      [4, 14, 60, 72, "image"],
      [68, 14, 28, 22, "image"],
      [68, 39, 28, 22, "image"],
      [68, 64, 28, 22, "image"],
    ],
  },
};

/** The reviews strip's layouts (plan 34, D3). `auto` is named for what a visitor sees with featured reviews. */
const REVIEWS_LAYOUT_OPTIONS: Record<ReviewsLayout, Omit<VariantOption, "value">> = {
  auto: {
    label: "Κυλιόμενες κριτικές",
    schematic: [
      [30, 10, 40, 6, "line"],
      [40, 22, 20, 10, "text"],
      [0, 40, 14, 36, "block"],
      [18, 40, 30, 36, "block"],
      [52, 40, 30, 36, "block"],
      [86, 40, 14, 36, "block"],
      [42, 84, 16, 6, "line"],
    ],
  },
  grid: {
    label: "Κάρτες κριτικών",
    schematic: [
      [30, 10, 40, 6, "line"],
      [40, 22, 20, 10, "text"],
      [6, 40, 27, 40, "block"],
      [37, 40, 27, 40, "block"],
      [68, 40, 26, 40, "block"],
    ],
  },
  aggregate: {
    label: "Μόνο βαθμολογία",
    schematic: [
      [30, 14, 40, 6, "line"],
      [34, 32, 32, 18, "text"],
      [30, 56, 40, 6, "line"],
      [26, 76, 22, 6, "line"],
      [52, 76, 22, 6, "line"],
    ],
  },
  single: {
    label: "Μία κριτική τη φορά",
    schematic: [
      [14, 22, 72, 52, "block"],
      [40, 30, 20, 5, "line"],
      [22, 42, 56, 6, "text"],
      [30, 52, 40, 6, "text"],
      [42, 80, 4, 4, "block"],
      [48, 80, 4, 4, "block"],
      [54, 80, 4, 4, "block"],
    ],
  },
  headline: {
    label: "Βαθμολογία ως τίτλος",
    schematic: [
      [16, 10, 68, 12, "text"],
      [36, 26, 28, 5, "line"],
      [4, 40, 22, 40, "block"],
      [28, 40, 22, 40, "block"],
      [52, 40, 22, 40, "block"],
      [76, 40, 22, 40, "block"],
    ],
  },
  list: {
    label: "Λίστα κριτικών",
    schematic: [
      [30, 10, 40, 6, "line"],
      [20, 24, 60, 14, "block"],
      [20, 42, 60, 14, "block"],
      [20, 60, 60, 14, "block"],
      [38, 82, 24, 8, "text"],
    ],
  },
};

/** The presence links' styles (plan 34, D3). */
const PRESENCE_STYLE_OPTIONS: Record<PresenceStyle, Omit<VariantOption, "value">> = {
  text: {
    label: "Απλοί σύνδεσμοι",
    schematic: [
      [36, 24, 28, 6, "line"],
      [10, 50, 22, 8, "text"],
      [39, 50, 22, 8, "text"],
      [68, 50, 22, 8, "text"],
    ],
  },
  pills: {
    label: "Κουμπιά",
    schematic: [
      [36, 24, 28, 6, "line"],
      [6, 44, 26, 20, "block"],
      [37, 44, 26, 20, "block"],
      [68, 44, 26, 20, "block"],
    ],
  },
  icons: {
    label: "Με εικονίδια",
    schematic: [
      [36, 24, 28, 6, "line"],
      [8, 48, 8, 12, "image"],
      [18, 50, 14, 8, "text"],
      [39, 48, 8, 12, "image"],
      [49, 50, 14, 8, "text"],
      [70, 48, 8, 12, "image"],
      [80, 50, 14, 8, "text"],
    ],
  },
};

/** The map's heights (plan 34, D3), in `MAP_HEIGHTS` order. */
const MAP_HEIGHT_LABELS: Record<MapHeight, string> = {
  md: "Μεσαίο",
  sm: "Μικρό",
  lg: "Μεγάλο",
};

/**
 * The copy of each platform of `presence` (`schema.ts`; a platform added there without copy here fails `tsc`).
 * `label` and `description` are the «Όνομα …» field of that platform's link — the text of the link, which the
 * site fills with the platform's usual name («Google») when it is left empty — written out in full (a text
 * glued from parts when the spec loads cannot have an English entry), and `source` is how the reviews strip's
 * checklist names it.
 */
const PLATFORM_COPY: Record<PresencePlatform, { label: string; description: string; source: string }> = {
  google: {
    label: "Όνομα Google",
    description: "Το κείμενο του συνδέσμου προς τις κριτικές στο Google. Αν μείνει κενό, εμφανίζεται «Google».",
    source: "Google (κριτικές)",
  },
  googleMaps: {
    label: "Όνομα Google Maps",
    description: "Το κείμενο του συνδέσμου προς το Google Maps. Αν μείνει κενό, εμφανίζεται «Google Maps». Σε σελίδα που δείχνει ήδη χάρτη ο σύνδεσμος αυτός δεν εμφανίζεται, γιατί ο χάρτης έχει δικό του σύνδεσμο προς τους Χάρτες Google.",
    source: "Google Maps (χάρτης)",
  },
  doctoranytime: {
    label: "Όνομα DoctorAnytime",
    description: "Το κείμενο του συνδέσμου προς το προφίλ στο DoctorAnytime. Αν μείνει κενό, εμφανίζεται «DoctorAnytime».",
    source: "DoctorAnytime (προφίλ)",
  },
  xrysosOdigos: {
    label: "Όνομα Χρυσού Οδηγού",
    description: "Το κείμενο του συνδέσμου προς τον Χρυσό Οδηγό. Αν μείνει κενό, εμφανίζεται «Χρυσός Οδηγός».",
    source: "Χρυσός Οδηγός",
  },
  vrisko: {
    label: "Όνομα Vrisko",
    description: "Το κείμενο του συνδέσμου προς το Vrisko. Αν μείνει κενό, εμφανίζεται «Vrisko».",
    source: "Vrisko (κατάλογος)",
  },
};

/**
 * The order of the reviews strip's platform links. The checklist writes the chosen keys in this order, and
 * the strip draws one link per key in the order stored: the review platforms first, Google leading.
 */
const REVIEW_SOURCE_ORDER: readonly PresencePlatform[] = ["google", "doctoranytime", "googleMaps", "xrysosOdigos", "vrisko"];

/** A form of another vertical's document leaves a platform out unless something is stored for it (`platformVerticals`, `fieldsForVertical`). */
const REVIEW_SOURCE_OPTIONS: readonly ChoiceOption[] = REVIEW_SOURCE_ORDER.map((key) => ({
  value: key,
  label: PLATFORM_COPY[key].source,
  ...platformVerticals(key),
}));

/**
 * One «Όνομα …» field per platform, in `PRESENCE_PLATFORMS` order (shared ones first, then the clinic's): the
 * text of that platform's link in the presence-links section.
 */
const PLATFORM_LABEL_FIELDS: readonly FieldSpec[] = PRESENCE_PLATFORMS.map((key): FieldSpec => {
  const copy = PLATFORM_COPY[key];
  return {
    name: key,
    kind: "text",
    localized: true,
    label: copy.label,
    description: copy.description,
    ...platformVerticals(key),
  };
});

/** The two section spacings `rhythmProp` knows (`sections/registry/props.ts`); anything else is the first. */
const RHYTHM_OPTIONS: readonly ChoiceOption[] = [
  { value: "classic", label: "Κανονικές" },
  { value: "compact", label: "Μικρότερες" },
];

/** The reviews strip's platform links (`linkStyle`, DRK1112, DRK1113): today's gold capitals, a card per platform, or one card with a button per platform. */
const REVIEW_LINK_STYLE_OPTIONS: readonly ChoiceOption[] = [
  { value: "plain", label: "Απλός σύνδεσμος" },
  { value: "card", label: "Κάρτα" },
  { value: "group", label: "Μία κάρτα με κουμπιά" },
];

/** The fields only the four-photo mosaic draws (the other layouts keep the values but do not offer them). */
const MOSAIC_ONLY = { variants: ["mosaic"] };

export const MEDIA_SPECS: SpecMap = {
  "photo-gallery": {
    type: "photo-gallery",
    variant: {
      name: "layout",
      label: "Διάταξη",
      description: "Διαλέξτε πώς εμφανίζονται οι φωτογραφίες.",
      more:
        "Πλέγμα: όλες οι φωτογραφίες σε σειρές, στο ίδιο σχήμα. Στήλες: κάθε φωτογραφία στο δικό της σχήμα, χωρίς κόψιμο. Κυλιόμενη προβολή: μία φωτογραφία τη φορά στο κέντρο, με λεπτό περίγραμμα, και ο επισκέπτης περνά στην επόμενη με τα βέλη ή με το δάχτυλο. Μικρογραφίες: μία φαρδιά φωτογραφία και από κάτω μικρές εικόνες για να διαλέξει ο επισκέπτης. Προβολή διαφανειών: μία φαρδιά φωτογραφία που αλλάζει με σύρσιμο, με τα βέλη ή με τη ροδέλα του ποντικιού, και από κάτω όλες οι φωτογραφίες σε μικρό πλέγμα· η τρέχουσα ξεχωρίζει με ένα λεπτό περίγραμμα και ένα πάτημα σε μικρογραφία τη δείχνει. Ψηφιδωτό τεσσάρων φωτογραφιών: οι τέσσερις πρώτες φωτογραφίες, μία μεγάλη και τρεις μικρές, με ένα κουμπί προς τη σελίδα της γκαλερί· χωρίς μεγέθυνση.",
      options: variantOptions(GALLERY_LAYOUT_OPTIONS, GALLERY_LAYOUTS),
      default: resolveGalleryLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
        "Ο μεγάλος τίτλος της συλλογής. Αν μείνει κενός, εμφανίζεται «Συλλογή φωτογραφιών».",
      ),
      {
        name: "intro",
        kind: "text",
        localized: true,
        label: "Πρόλογος",
        description: "Προαιρετικά, μία ή δύο προτάσεις κάτω από τον τίτλο. Αν μείνει κενό, δεν εμφανίζεται.",
      },
      {
        name: "photos",
        kind: "list",
        itemLabel: "φωτογραφία",
        bulkMedia: "photo",
        newItem: { photo: null, alt: { el: "", en: "" }, caption: null },
        label: "Φωτογραφίες",
        description:
          "Οι φωτογραφίες της συλλογής, με τη σειρά που εμφανίζονται. Με το «Πολλές εικόνες…» διαλέγετε πολλές μαζί από τα «Πολυμέσα». Ταιριάζουν αρχεία JPG, PNG, WebP ή GIF με μακριά πλευρά τουλάχιστον 1200 px. Μη δείχνετε πρόσωπα χωρίς τη συγκατάθεσή τους, ούτε οθόνες ή έγγραφα με προσωπικά δεδομένα.",
        fields: [
          {
            name: "photo",
            kind: "media",
            frame: "photo",
            label: "Φωτογραφία",
            description:
              "Το αρχείο της φωτογραφίας· διαλέξτε το από τα «Πολυμέσα». Μια γραμμή χωρίς φωτογραφία δεν εμφανίζεται στη σελίδα.",
          },
          {
            name: "alt",
            kind: "text",
            localized: true,
            label: "Περιγραφή φωτογραφίας",
            description:
              "Μία σύντομη πρόταση που λέει τι δείχνει η φωτογραφία, για όσους δεν τη βλέπουν, π.χ. «Ο χώρος αναμονής με καθίσματα». Δεν εμφανίζεται στη σελίδα· τη διαβάζουν οι αναγνώστες οθόνης.",
          },
          {
            name: "caption",
            kind: "text",
            localized: true,
            label: "Λεζάντα",
            description: "Κείμενο που εμφανίζεται κάτω από τη φωτογραφία. Αν μείνει κενή, δεν εμφανίζεται.",
          },
        ],
      },
      {
        name: "aspect",
        kind: "choice",
        group: "style",
        options: GALLERY_ASPECTS.map((value) => ({ value, label: GALLERY_ASPECT_LABELS[value] })),
        default: resolveGalleryAspect(undefined),
        label: "Σχήμα φωτογραφιών",
        description:
          "Το σχήμα κάθε φωτογραφίας στο πλέγμα ή στην κυλιόμενη προβολή. Το οριζόντιο κόβει λιγότερο τις φωτογραφίες που τραβήχτηκαν με κινητό· το κάθετο ταιριάζει σε όρθιες φωτογραφίες.",
        showIf: { variants: ["grid", "carousel"] },
      },
      {
        name: "lightbox",
        showIf: { variants: GALLERY_LAYOUTS.filter((layout) => layout !== "mosaic") },
        kind: "toggle",
        group: "style",
        default: false,
        label: "Μεγέθυνση",
        description:
          "Όταν είναι ενεργό, ο επισκέπτης πατά μια φωτογραφία και τη βλέπει μεγάλη σε όλη την οθόνη, με βέλη για τις επόμενες. Κλείνει με το Esc ή με το κουμπί «Κλείσιμο».",
      },
      {
        name: "autoplay",
        kind: "toggle",
        group: "style",
        default: false,
        label: "Αυτόματη εναλλαγή",
        description:
          "Όταν είναι ενεργό, οι φωτογραφίες αλλάζουν μόνες τους κάθε λίγα δευτερόλεπτα και μετά την τελευταία ξαναρχίζουν από την πρώτη. Στις Μικρογραφίες και στην Προβολή διαφανειών το πλαίσιο δείχνει μία μόνο φωτογραφία σε όλο του το πλάτος και η μικρογραφία της ξεχωρίζει. Σταματά όσο ο επισκέπτης έχει το ποντίκι ή το δάχτυλο πάνω της, με το κουμπί παύσης και για όσους έχουν ζητήσει λιγότερη κίνηση. Στην προεπισκόπηση ξεκινά σε παύση.",
        showIf: { variants: GALLERY_CAROUSEL_LAYOUTS },
      },
      // «Ψηφιδωτό τεσσάρων φωτογραφιών» only (RS-UI-S19): the button to the gallery page.
      { name: "linkLabel", kind: "text", localized: true, label: "Κείμενο κουμπιού", description: "Π.χ. «Δείτε το ιατρείο». Εμφανίζεται μόνο μαζί με τη «Διεύθυνση κουμπιού».", showIf: MOSAIC_ONLY },
      { name: "linkHref", kind: "text", localized: false, pageLink: true, label: "Διεύθυνση κουμπιού", description: "Η σελίδα με όλες τις φωτογραφίες. Αν μείνει «— καμία —», το κουμπί δεν εμφανίζεται.", showIf: MOSAIC_ONLY },
      ...sizeFields(),
    ],
    defaults: {
      kicker: { el: "Φωτογραφίες", en: "Photos" },
      title: { el: "Συλλογή φωτογραφιών", en: "Photo gallery" },
    },
  },
  "reviews-strip": {
    type: "reviews-strip",
    variant: {
      name: "layout",
      label: "Διάταξη",
      // The ethics warning stays in the always-visible line (V3-9 review): it must not hide behind «Περισσότερα».
      description: "Για ιατρεία προτείνεται η «Μόνο βαθμολογία», λόγω ιατρικής δεοντολογίας· ρωτήστε τον ιατρό πριν δείξετε κριτικές.",
      more:
        "Κυλιόμενες κριτικές: οι επιλεγμένες κριτικές περνούν η μία μετά την άλλη· αν δεν υπάρχουν, εμφανίζονται σε κάρτες. Κάρτες κριτικών: οι κριτικές σε σειρά από κάρτες. Μόνο βαθμολογία: η μέση βαθμολογία και οι σύνδεσμοι προς τις πλατφόρμες, χωρίς κείμενα κριτικών. Οι κανόνες ιατρικής δεοντολογίας περιορίζουν τη δημοσίευση σχολίων ασθενών. Μία κριτική τη φορά: μία κριτική σε μεγάλα γράμματα, με τα αστέρια από πάνω και τα αρχικά από κάτω· οι τελείες δείχνουν την επόμενη, χωρίς να αλλάζει μόνη της. Βαθμολογία ως τίτλος: ο αριθμός των κριτικών και τα αστέρια σε μεγάλα γράμματα, π.χ. «28 κριτικές, 5 αστέρια», πάνω από τέσσερις ή πέντε κριτικές. Εμφανίζεται μόνο αν ο ιστότοπος έχει βαθμολογία. Λίστα κριτικών: οι τρεις πρώτες κριτικές η μία κάτω από την άλλη και ένα κουμπί «Περισσότερες κριτικές» για τις υπόλοιπες· τίποτα δεν κινείται μόνο του.",
      options: variantOptions(REVIEWS_LAYOUT_OPTIONS, REVIEWS_LAYOUTS),
      default: resolveReviewsLayout(undefined),
    },
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, εμφανίζεται «Κριτικές». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος της ενότητας, π.χ. «Τι λένε οι ασθενείς μας». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος, σε μέγεθος τίτλου.",
      ),
      {
        name: "basedOn",
        kind: "text",
        localized: true,
        // A template: what the page shows is this text with the numbers filled in, so it is edited in the form.
        inline: false,
        label: "Γραμμή βαθμολογίας",
        description:
          "Το κείμενο κάτω από τη μέση βαθμολογία. Γράψτε {count} εκεί που θέλετε τον αριθμό των κριτικών και, προαιρετικά, {date} για τον μήνα και το έτος που καταγράφηκε η βαθμολογία, π.χ. «με βάση {count} κριτικές ({date})». Η ημερομηνία εμφανίζεται μόνο όπου γράψετε {date}. Αν μείνει κενό, η γραμμή δεν εμφανίζεται.",
      },
      {
        name: "note",
        kind: "text",
        localized: true,
        // A template like `basedOn`: the page shows it with each platform's count filled in.
        inline: false,
        label: "Σημείωση βαθμολογίας",
        description:
          "Μικρό κείμενο κάτω από τη βαθμολογία, π.χ. «βάσει DoctorAnytime», όταν ο μέσος όρος προέρχεται από μία μόνο πηγή. Γράψτε {doctorAnytime} ή {google} εκεί που θέλετε τον αριθμό κριτικών κάθε πλατφόρμας, π.χ. «{doctorAnytime} στο DoctorAnytime · {google} στο Google»· ένα κομμάτι χωρίς αριθμό ακόμη δεν εμφανίζεται. Αν μείνει κενό, δεν εμφανίζεται.",
      },
      {
        name: "limit",
        kind: "number",
        min: 0,
        max: 30,
        default: 3,
        // Not «Πλήθος κριτικών»: that is the rating's own field (`rating.count`, all the reviews there are), drawn
        // in the same settings by the data form below.
        label: "Πόσες κριτικές",
        description:
          "Πόσες από τις κριτικές εμφανίζονται στην ενότητα, από 0 έως 30. Με 0 εμφανίζεται μόνο η μέση βαθμολογία. Αν το πεδίο μείνει κενό, ισχύει η προεπιλογή 3. Η «Βαθμολογία ως τίτλος» δείχνει τέσσερις από προεπιλογή και το πολύ πέντε. Η «Λίστα κριτικών», χωρίς αριθμό, τις δείχνει όλες.",
        showIf: { variants: ["auto", "grid", "single", "headline", "list"] },
      },
      {
        name: "reviewSources",
        kind: "choice-list",
        options: REVIEW_SOURCE_OPTIONS,
        label: "Πηγές κριτικών",
        // The addresses are the presence links': not in the «Ρυθμίσεις ιστότοπου» of this section, which is the
        // rating's form. So the description names the group of the Ιστότοπος tab that holds them.
        description:
          "Σημειώστε τις πλατφόρμες προς τις οποίες θέλετε έναν σύνδεσμο «όλες οι κριτικές». Σύνδεσμος εμφανίζεται μόνο για όσες έχουν διεύθυνση στις «Ρυθμίσεις ιστότοπου», στην κάρτα «Διαδίκτυο», με τη σειρά αυτής της λίστας. Όταν είναι σημειωμένη έστω και μία, ο σύνδεσμος προς τη σελίδα κριτικών του ιστότοπου δεν εμφανίζεται.",
      },
      {
        name: "allOn",
        kind: "text",
        localized: true,
        // A template too: «{platform}» becomes each platform's name.
        inline: false,
        label: "Κείμενο πλατφορμών",
        description:
          "Το κείμενο κάθε συνδέσμου πλατφόρμας. Γράψτε {platform} εκεί που θέλετε το όνομα της πλατφόρμας, π.χ. «Όλες οι κριτικές στο {platform}». Αν μείνει κενό, ο σύνδεσμος γράφει μόνο το όνομα της πλατφόρμας. Με τη μορφή «Μία κάρτα με κουμπιά» φαίνεται μόνο το όνομα της πλατφόρμας και αυτό το κείμενο το διαβάζουν οι αναγνώστες οθόνης.",
      },
      {
        name: "linksTitle",
        kind: "text",
        localized: true,
        label: "Τίτλος κάρτας κριτικών",
        description:
          "Ο τίτλος πάνω από τα κουμπιά, π.χ. «Όλες οι κριτικές». Εμφανίζεται μόνο με τη μορφή «Μία κάρτα με κουμπιά». Αν μείνει κενό, δεν εμφανίζεται τίτλος.",
      },
      {
        name: "linkStyle",
        kind: "choice",
        group: "style",
        options: REVIEW_LINK_STYLE_OPTIONS,
        default: resolveReviewLinkStyle(undefined),
        label: "Μορφή συνδέσμων πλατφορμών",
        description:
          "Πώς εμφανίζονται οι σύνδεσμοι «όλες οι κριτικές» προς τις πλατφόρμες. Απλός σύνδεσμος: μικρά χρυσά κεφαλαία γράμματα, όπως παλιά. Κάρτα: κάθε πλατφόρμα σε δική της κάρτα με περίγραμμα, έντονο κείμενο, το εικονίδιο της πλατφόρμας και ένα σημάδι εξωτερικού συνδέσμου· στο κινητό οι κάρτες μπαίνουν η μία κάτω από την άλλη. Μία κάρτα με κουμπιά: μία μόνο κάρτα με τον τίτλο της (από το πεδίο «Τίτλος κάρτας κριτικών») και από κάτω ένα στρογγυλό κουμπί για κάθε πλατφόρμα, με το εικονίδιο και το όνομά της· στο στενό κινητό τα κουμπιά περνούν στην επόμενη γραμμή. Οι διευθύνσεις των συνδέσμων δεν αλλάζουν.",
      },
      {
        name: "cta",
        kind: "text",
        localized: true,
        label: "Σύνδεσμος κριτικών",
        description:
          "Το κείμενο του συνδέσμου προς τη σελίδα κριτικών του ιστότοπου, π.χ. «Όλες οι κριτικές». Εμφανίζεται μόνο όταν ο ιστότοπος έχει σελίδα κριτικών και δεν έχει σημειωθεί καμία από τις «Πηγές κριτικών». Αν μείνει κενό, ο σύνδεσμος δεν εμφανίζεται.",
      },
      {
        name: "rhythm",
        kind: "choice",
        group: "style",
        options: RHYTHM_OPTIONS,
        default: "classic",
        label: "Αποστάσεις",
        description: "Πόσο κενό μένει πάνω και κάτω από την ενότητα και ανάμεσα στα μέρη της.",
      },
      ...toneFields("surface"),
      ...sizeFields(),
    ],
    defaults: {
      kicker: { el: "Κριτικές", en: "Reviews" },
      title: { el: "Τι λένε για εμάς", en: "What people say about us" },
      basedOn: { el: "με βάση {count} κριτικές ({date})", en: "based on {count} reviews ({date})" },
      // A new strip draws its platform links as one card with a button per platform; a strip that never stored the choice keeps the plain links.
      linkStyle: "group",
      linksTitle: { el: "Όλες οι κριτικές", en: "All reviews" },
    },
    data: {
      note: "Η μέση βαθμολογία και οι κριτικές είναι κοινές για όλο τον ιστότοπο. Από τον επεξεργαστή αλλάζει μόνο η βαθμολογία· τα κείμενα των κριτικών τα ενημερώνει ο διαχειριστής του ιστότοπου.",
      source: "rating",
    },
  },
  "presence-links": {
    type: "presence-links",
    variant: {
      name: "style",
      label: "Μορφή συνδέσμων",
      description: "Διαλέξτε πώς εμφανίζονται οι σύνδεσμοι.",
      more:
        "Απλοί σύνδεσμοι: τα ονόματα των πλατφορμών σε μία σειρά. Κουμπιά: κάθε σύνδεσμος σε στρογγυλεμένο πλαίσιο. Με εικονίδια: ένα μικρό εικονίδιο πριν από κάθε όνομα. Το όνομα της πλατφόρμας φαίνεται πάντα.",
      options: variantOptions(PRESENCE_STYLE_OPTIONS, PRESENCE_STYLES),
      default: resolvePresenceStyle(undefined),
    },
    fields: [
      {
        name: "title",
        kind: "text",
        localized: true,
        label: "Τίτλος",
        description:
          "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τους συνδέσμους, π.χ. «Βρείτε μας σε». Αν μείνει κενή, εμφανίζεται η προεπιλεγμένη «Βρείτε μας σε».",
      },
      {
        name: "labels",
        kind: "object",
        label: "Ονόματα πλατφορμών",
        description:
          "Το κείμενο κάθε συνδέσμου, ανά πλατφόρμα. Συμπληρώστε μόνο όσες θέλετε να ονομάσετε αλλιώς: μια πλατφόρμα που μένει κενή εμφανίζεται με το συνηθισμένο όνομά της, π.χ. «Google». Όσες δεν έχουν διεύθυνση στα στοιχεία του ιστότοπου δεν εμφανίζονται καθόλου.",
        fields: PLATFORM_LABEL_FIELDS,
      },
      {
        name: "rhythm",
        kind: "choice",
        group: "style",
        options: RHYTHM_OPTIONS,
        default: "classic",
        label: "Αποστάσεις",
        description: "Πόσο κενό μένει πάνω και κάτω από τους συνδέσμους.",
      },
    ],
    defaults: {
      title: { el: "Βρείτε μας σε", en: "Find us on" },
    },
    data: {
      note: "Οι σύνδεσμοι προς τις πλατφόρμες είναι κοινοί για όλο τον ιστότοπο.",
      source: "presence",
    },
  },
  "map-embed": {
    type: "map-embed",
    fields: [
      {
        name: "embedUrl",
        kind: "text",
        localized: false,
        input: "url",
        label: "Διεύθυνση χάρτη",
        description:
          "Η διεύθυνση (το src) που δίνει το Google Maps στο «Κοινοποίηση → Ενσωμάτωση χάρτη». Δεκτές είναι μόνο διευθύνσεις ενσωμάτωσης του Google Maps (https://). Κενό ή άλλη τιμή: εμφανίζεται ο χάρτης από τη διεύθυνση και τον σύνδεσμο Google Maps του ιατρείου.",
      },
      {
        name: "requireConsent",
        kind: "toggle",
        default: false,
        label: "Φόρτωση με κλικ",
        description:
          "Όσο είναι ενεργό, ο χάρτης φορτώνεται μόνο αφού ο επισκέπτης πατήσει «Φόρτωση χάρτη». Ανενεργό (η προεπιλογή), ο χάρτης φορτώνεται μόνος του όταν ο επισκέπτης φτάσει σε αυτόν και η Google λαμβάνει τη διεύθυνση IP του· τότε πρέπει να το αναφέρουν η πολιτική απορρήτου και η πολιτική cookies του ιστότοπου.",
      },
      {
        name: "height",
        kind: "choice",
        group: "style",
        options: MAP_HEIGHTS.map((value) => ({ value, label: MAP_HEIGHT_LABELS[value] })),
        default: resolveMapHeight(undefined),
        label: "Ύψος χάρτη",
        description: "Πόσο ψηλός είναι ο χάρτης στη σελίδα. Το μεσαίο ταιριάζει στις περισσότερες σελίδες.",
      },
    ],
    defaults: {},
    data: {
      note: "Ο χάρτης παίρνει τη διεύθυνση από «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο».",
      source: "contact",
    },
  },
};
