import type { Vertical } from "./schema";
import { ui } from "./ui-text";

/**
 * The Greek-labeled menu of section types an editor's "add section" picker
 * offers (plan 15 task 8). Deliberately standalone, with zero import of
 * `src/components/sections/index.tsx`'s render `registry` — that file pulls
 * in every section's actual React component (next-intl hooks, site-specific
 * markup) as a side effect of import, which `/admin` (outside `[locale]`,
 * no `NextIntlClientProvider`) must never bundle or execute just to list
 * type names. `section-types.test.ts` is what actually keeps this array's
 * `type`s in sync with the registry's real keys — importing the registry
 * ONLY from a `node:test` file that never renders anything is safe; a
 * component-level bundle never sees this pairing.
 *
 * Each entry also declares which `content.vertical`s it serves (`verticals`),
 * so the picker can hide the types that would throw on the document at build
 * time — `sectionTypesFor()` is that filter.
 */

/** The `content.vertical` values a section type can render for — the engine's
 * `SUPPORTED_VERTICALS` (`src/lib/schema.ts`; a type-only import, so no zod reaches the bundle). */
export type SectionVertical = Vertical;

/**
 * The insert picker's tabs, in order (plan 34, DESIGN §4.5). `blocks` lists the site's shared blocks rather
 * than section types, so no `SECTION_TYPES` entry uses it. The labels use no vertical's own wording
 * («κρατήσεις», not the clinic «ραντεβού»), so a later vertical can share them. «Από την αρχή» comes last
 * (UXF-32): the two types a section is built from by hand, «Σύνθεση» and «Ελεύθερη διάταξη», are expert tools, so
 * the everyday sections come first, in the order an Owner reaches for them: text, photos, services, contact, then the
 * looks that frame a page (main image, introduction, trust).
 */
export const SECTION_CATEGORIES = [
  { id: "text", label: "Κείμενο & πληροφορίες" },
  { id: "media", label: "Εικόνες & χάρτης" },
  { id: "services", label: "Υπηρεσίες" },
  { id: "contact", label: "Επικοινωνία & κρατήσεις" },
  { id: "hero", label: "Κεντρική εικόνα" },
  { id: "presentation", label: "Παρουσίαση" },
  { id: "trust", label: "Εμπιστοσύνη" },
  { id: "blocks", label: "Κοινές ενότητες" },
  { id: "scratch", label: "Από την αρχή" },
] as const satisfies readonly { id: string; label: string }[];

/** What every shared block's card says under its name in the section catalogue (plan 62 Phase 5). */
export const BLOCK_DESCRIPTION = "Ενότητα που μοιράζεστε σε πολλές σελίδες.";

export type SectionCategory = (typeof SECTION_CATEGORIES)[number]["id"];

/** The categories a section type can belong to (every tab but the shared-blocks one). */
type SectionTypeCategory = Exclude<SectionCategory, "blocks">;

export interface SectionTypeInfo {
  type: string;
  label: string;
  /**
   * Which verticals this type renders for. Derived from the readers its
   * registry entry calls (`src/components/sections/index.tsx`): `getPractice()`
   * refuses a document of another vertical at build time, so the picker must
   * never offer a type whose reader refuses the document. Required, so a new
   * entry without it fails `tsc`.
   */
  verticals: SectionVertical[] | "all";
  /** Which tab of the insert picker lists it (plan 34, DESIGN §4.5). Required, like `verticals`. */
  category: SectionTypeCategory;
  /**
   * One plain sentence under the label in the section catalogue (plan 62 Phase 5): what the section shows. A type
   * every vertical can use says nothing of a doctor. Greek; shown through `ui()`. Required, like `category`.
   */
  description: string;
  /**
   * True keeps the type out of the add-section picker while it still renders and validates where a document
   * already has it — for a type whose editor is not finished yet, so no half feature is offered.
   */
  hiddenInPicker?: boolean;
}

export const SECTION_TYPES: SectionTypeInfo[] = [
  { type: "reviews-strip", label: "Λωρίδα κριτικών", verticals: "all", category: "trust", description: "Βαθμολογία και επιλεγμένες κριτικές επισκεπτών." },
  { type: "presence-links", label: "Σύνδεσμοι πλατφορμών", verticals: "all", category: "contact", description: "Κουμπιά προς τις σελίδες του ιατρείου σε καταλόγους και χάρτες (DoctorAnytime, Google, Χρυσός Οδηγός, Vrisko), από τις «Ρυθμίσεις ιστότοπου» → «Διαδίκτυο»." },
  { type: "cal-booking", label: "Κράτηση ραντεβού", verticals: "all", category: "contact", description: "Ημερολόγιο για ραντεβού online." },
  { type: "prose", label: "Ελεύθερο κείμενο", verticals: "all", category: "text", description: "Τίτλος και παράγραφοι, όπως σε ένα άρθρο." },
  { type: "newsletter", label: "Εγγραφή newsletter", verticals: "all", category: "contact", description: "Ο επισκέπτης γράφει το e-mail του για ενημερώσεις." },
  { type: "doctor-hero", label: "Κεντρική εικόνα", verticals: ["doctor"], category: "hero", description: "Όνομα, ειδικότητα και κουμπί ραντεβού, με φωτογραφία ή χωρίς." },
  { type: "intro-video", label: "Βίντεο εισαγωγής", verticals: ["doctor"], category: "presentation", description: "Ένα σύντομο βίντεο γνωριμίας." },
  { type: "services", label: "Υπηρεσίες", verticals: ["doctor"], category: "services", description: "Κάρτες με τις υπηρεσίες του ιατρείου." },
  { type: "concerns", label: "Τι σας απασχολεί", verticals: ["doctor"], category: "services", description: "Συμπτώματα και ανησυχίες με απλά λόγια, το καθένα με σύνδεσμο στη σελίδα της υπηρεσίας του." },
  { type: "credentials", label: "Τίτλοι / Πιστοποιήσεις", verticals: ["doctor"], category: "trust", description: "Πτυχία, μέλος συλλόγων, πιστοποιήσεις." },
  { type: "insurance", label: "Ασφαλιστικά ταμεία", verticals: ["doctor"], category: "text", description: "Με ποια ταμεία συνεργάζεται το ιατρείο." },
  { type: "map-embed", label: "Ενσωματωμένος χάρτης", verticals: "all", category: "media", description: "Χάρτης με τη διεύθυνση του ιστότοπου." },
  { type: "cv", label: "Βιογραφικό", verticals: ["doctor"], category: "presentation", description: "Σπουδές και εμπειρία σε χρονολογική σειρά." },
  { type: "expertise", label: "Τομείς εξειδίκευσης", verticals: ["doctor"], category: "services", description: "Τα θέματα που ο ιατρός γνωρίζει καλύτερα." },
  { type: "about-doctor", label: "Παρουσίαση ιατρού", verticals: ["doctor"], category: "presentation", description: "Ποιος είναι ο ιατρός, με φωτογραφία και λίγα λόγια." },
  { type: "contact-details", label: "Στοιχεία επικοινωνίας", verticals: "all", category: "contact", description: "Τηλέφωνα, διεύθυνση και ωράριο." },
  { type: "contact-form", label: "Φόρμα επικοινωνίας", verticals: "all", category: "contact", description: "Ο επισκέπτης στέλνει μήνυμα από τον ιστότοπο." },
  { type: "legal", label: "Νομικό κείμενο", verticals: "all", category: "text", description: "Όροι, απόρρητο και άλλα νομικά κείμενα." },
  { type: "photo-gallery", label: "Συλλογή φωτογραφιών", verticals: "all", category: "media", description: "Φωτογραφίες του χώρου σε πλέγμα ή κυλιόμενη προβολή." },
  // Plan 42 phase 2: a tree of building parts («Δομικά στοιχεία»), for every vertical.
  { type: "parts", label: "Σύνθεση", verticals: "all", category: "scratch", description: "Φτιάξτε μια ενότητα από κουτιά, κείμενα, εικόνες και κουμπιά. Προσαρμόζεται μόνη της σε κάθε οθόνη." },
  { type: "freeform", label: "Ελεύθερη διάταξη", verticals: "all", category: "scratch", description: "Βάλτε στοιχεία όπου θέλετε σε έναν καμβά, με δική τους θέση για υπολογιστή, tablet και κινητό." },
  // Plan 34 (DESIGN §5.3): generic sections for every vertical, with no vertical's own wording.
  { type: "faq", label: "Συχνές ερωτήσεις", verticals: "all", category: "text", description: "Ερωτήσεις που ανοίγουν με κλικ." },
  { type: "steps", label: "Βήματα επίσκεψης", verticals: "all", category: "presentation", description: "Τι γίνεται πριν, κατά και μετά την επίσκεψη." },
  { type: "cta-band", label: "Λωρίδα κλήσης", verticals: "all", category: "contact", description: "Μια έντονη λωρίδα με κουμπί κλήσης ή ραντεβού." },
  { type: "logo-strip", label: "Λογότυπα συνεργασιών", verticals: "all", category: "trust", description: "Συνεργάτες σε μια σειρά λογότυπων." },
  { type: "numbers", label: "Αριθμοί", verticals: "all", category: "trust", description: "Τρεις ή τέσσερις μεγάλοι αριθμοί με μια σύντομη λεζάντα ο καθένας, π.χ. χρόνια εμπειρίας." },
  // Plan 71: the media page's three sections.
  { type: "video-list", label: "Βίντεο YouTube", verticals: "all", category: "media", description: "Κάρτες με βίντεο YouTube που φορτώνουν μόνο με κλικ." },
  { type: "episode-list", label: "Επεισόδια podcast", verticals: "all", category: "media", description: "Τα επεισόδια ενός podcast με συνδέσμους προς τις πλατφόρμες." },
  { type: "audiobook", label: "Ηχητικό βιβλίο", verticals: "all", category: "media", description: "Εξώφυλλο, κείμενο και σύνδεσμοι για ένα ηχητικό βιβλίο." },
  // DRK1112: the profiles of the site and any other links, as cards.
  { type: "social-links", label: "Κοινωνικά δίκτυα", verticals: "all", category: "media", description: "Κάρτες με τα προφίλ του ιατρείου στα κοινωνικά δίκτυα, από τις «Ρυθμίσεις ιστότοπου» → «Διαδίκτυο», και όποιον άλλο σύνδεσμο προσθέσετε εδώ." },
];

/**
 * The registry's section types as a set — what `isSectionBuiltPage()` and
 * `routablePages()` (`src/lib/page-rules.ts`) test a page's sections against.
 * Built from the (React-free) list above, never from the render registry, so
 * a route, the preview and a build script all share one source and none of
 * them pulls a section component in just to ask "is this a known type?".
 * `section-types.test.ts` keeps the list — and so this set — equal to the
 * registry's real keys.
 */
export const SECTION_TYPE_SET: ReadonlySet<string> = new Set(SECTION_TYPES.map((t) => t.type));

/** The section types the add-section picker offers a document of `vertical`.
 * `SECTION_TYPES` stays the full list (the registry-parity test and the
 * preview's label lookup read it whole); only the picker filters, also
 * leaving out a type marked `hiddenInPicker`. */
export function sectionTypesFor(vertical: SectionVertical): SectionTypeInfo[] {
  return SECTION_TYPES.filter((t) => !t.hiddenInPicker && (t.verticals === "all" || t.verticals.includes(vertical)));
}

/** A section type's Greek label from `SECTION_TYPES`, or the raw type for one
 * the list does not know — a hand-edited or newer document must still get a
 * row in the editor, never a crash. */
export function sectionTypeLabel(type: string): string {
  const known = SECTION_TYPES.find((t) => t.type === type);
  return known ? ui(known.label) : type;
}

/** What the page editor calls one `pages[].sections[]` entry: a typed section
 * by its Greek type label, a `$ref` placement by the shared block it points at
 * and whether it follows that block («συγχρονισμένη») or is a detached copy.
 * Takes the two entry shapes structurally, so this module stays free of the
 * zod schema. */
export function sectionLabel(section: { type: string } | { $ref: string; mode: "synced" | "copy" }, blockName?: string): string {
  if (!("$ref" in section)) return sectionTypeLabel(section.type);
  // A saved component is called by its Greek name; any other block by its id.
  const name = blockName ?? section.$ref;
  return section.mode === "copy"
    ? ui("Κοινή ενότητα «{name}» (ανεξάρτητο αντίγραφο)", { name })
    : ui("Κοινή ενότητα «{name}» (συγχρονισμένη)", { name });
}
