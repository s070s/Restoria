import { ctaBandPreset } from "./presets/cta-band";
import { expertisePreset } from "./presets/expertise";
import { insurancePreset } from "./presets/insurance";
import { legalPreset } from "./presets/legal";
import { newsletterPreset } from "./presets/newsletter";
import { presenceLinksPreset } from "./presets/presence-links";
import { prosePreset } from "./presets/prose";
import { stepsPreset } from "./presets/steps";
import type { Part } from "./schema";

/*
 * «Νέο στοιχείο» (plan 42 phase 4, DESIGN §4.2 «Start»): what a new component starts from — an empty box, or
 * «Από πρότυπο», a copy of a preset tree (phase 3) filled with sample words, which the user then changes and saves.
 * The presets that draw the site's own records (CV, credentials, logos) and the families not drawn from a preset yet
 * are listed as coming. Pure and zod-free.
 */

/** A language of the sample words. */
type Language = "el" | "en";

/** The props and style a starter gives one box of a preset tree, by part id. */
type BoxLook = Partial<Pick<Extract<Part, { kind: "box" }>, "props" | "style" | "phone">>;

/**
 * A preset tree draws its look from recipes (classes by part id), which a stored tree does not keep. The boxes named
 * here get the same look from their own «Εμφάνιση» settings instead; every other part stays as it is.
 */
function withBoxLooks(part: Part, looks: Readonly<Record<string, BoxLook>>): Part {
  if (part.kind !== "box") return part;
  const look = looks[part.id] ?? {};
  const children = part.children?.map((child) => withBoxLooks(child, looks));
  return { ...part, ...look, ...(children ? { children } : {}) };
}

/**
 * «Λωρίδα κλήσης» as the band draws it: its colour, the words centred at reading width, the buttons side by side, and
 * on a phone one under the other (a row of two does not fit there, as the band's `CTA_BAND_ACTIONS_CLASS` knows).
 */
const CTA_BAND_LOOKS: Readonly<Record<string, BoxLook>> = {
  cta: { style: { background: "surface", padding: "l" } },
  "cta-inner": { style: { width: "text", align: "center", gap: "s" } },
  "cta-actions": { props: { layout: "stack-h" }, phone: { layout: "stack-v" }, style: { justify: "center", gap: "s" } },
};

/** Each ready preset: its tree with sample words in one language (null when the preset draws nothing). */
const SAMPLE_TREES: Readonly<Record<string, (language: Language) => Part | null>> = {
  "cta-band": (language) => {
    const greek = language === "el";
    const tree = ctaBandPreset({
      title: greek ? "Κλείστε το ραντεβού σας" : "Book your appointment",
      text: greek ? "Είμαστε εδώ για εσάς. Καλέστε ή κλείστε online." : "We are here for you. Call or book online.",
      tone: "surface",
      actions: { book: { href: "#", external: false, label: null }, call: { href: "#", external: false } },
      messages: greek ? { title: "Κλείστε ραντεβού", book: "Κλείστε ραντεβού", call: "Καλέστε" } : { title: "Book an appointment", book: "Book now", call: "Call" },
    })?.tree;
    return tree ? withBoxLooks(tree, CTA_BAND_LOOKS) : null;
  },
  prose: (language) =>
    prosePreset({
      heading: language === "el" ? "Λίγα λόγια" : "A few words",
      body: language === "el" ? "Γράψτε εδώ το κείμενό σας.\n\nΜια δεύτερη παράγραφος." : "Write your text here.\n\nA second paragraph.",
      width: "narrow",
    }).tree,
  legal: (language) =>
    legalPreset({
      title: language === "el" ? "Όροι χρήσης" : "Terms of use",
      lastUpdated: "",
      sections: [{ h: language === "el" ? "Πρώτος όρος" : "First term", p: language === "el" ? "Το κείμενο του όρου." : "The term's text." }],
    }).tree,
  steps: (language) => {
    const greek = language === "el";
    const step = (el: string, en: string) => ({ title: greek ? el : en, text: greek ? "Μια σύντομη περιγραφή." : "A short description." });
    return (
      stepsPreset({
        steps: [step("Επικοινωνία", "Contact"), step("Ραντεβού", "Appointment"), step("Επίσκεψη", "Visit")],
        bring: [],
        layout: "horizontal",
        tone: "plain",
        size: null,
        as: "h2",
        messages: greek ? { kicker: "Πώς λειτουργεί", title: "Τα βήματα", bringTitle: "Τι να φέρετε" } : { kicker: "How it works", title: "The steps", bringTitle: "What to bring" },
      })?.tree ?? null
    );
  },
  expertise: (language) => {
    const greek = language === "el";
    return (
      expertisePreset({
        names: greek ? ["Πρώτο", "Δεύτερο", "Τρίτο"] : ["First", "Second", "Third"],
        style: "chips",
        size: null,
        messages: greek ? { kicker: "Εξειδίκευση", title: "Τομείς" } : { kicker: "Expertise", title: "Fields" },
      })?.tree ?? null
    );
  },
  insurance: (language) => {
    const greek = language === "el";
    return (
      insurancePreset({
        names: greek ? ["Πρώτο ταμείο", "Δεύτερο ταμείο"] : ["First fund", "Second fund"],
        style: "chips",
        size: null,
        fees: [{ service: greek ? "Επίσκεψη" : "Visit", price: "50 €" }],
        messages: greek
          ? { kicker: "Ασφάλιση", title: "Ταμεία", feesTitle: "Τιμές", service: "Υπηρεσία", price: "Τιμή" }
          : { kicker: "Insurance", title: "Funds", feesTitle: "Fees", service: "Service", price: "Price" },
      })?.tree ?? null
    );
  },
  newsletter: (language) =>
    newsletterPreset({
      title: language === "el" ? "Ενημερωτικό δελτίο" : "Newsletter",
      level: "h2",
      style: "card",
    }).tree,
  "presence-links": (language) =>
    presenceLinksPreset({
      links: [{ key: "website", url: "https://www.example.com", label: language === "el" ? "Ιστότοπος" : "Website" }],
      title: language === "el" ? "Βρείτε μας σε" : "Find us on",
      rhythm: "classic",
      style: "pills",
    })?.tree ?? null,
};

/** The section types whose preset a component may start from, in the picker's order. */
export const READY_PRESETS: readonly string[] = Object.keys(SAMPLE_TREES);

/** The empty box a new component starts from: a column with room around it, holding `children`. */
export function emptyStarter(children: Part[] = []): Part {
  return { id: "root", kind: "box", props: { layout: "stack-v" }, style: { width: "wide", padding: "l", gap: "m" }, children };
}

/**
 * Two trees of the same preset, one per language, as one stored tree: wherever the Greek and the English differ, a
 * `{el, en}` pair (a stored tree keeps both languages); everything else — ids, kinds, roles, links — as it is.
 */
function joinLanguages(greek: unknown, english: unknown): unknown {
  if (typeof greek === "string") return typeof english === "string" && english !== greek ? { el: greek, en: english } : greek;
  if (Array.isArray(greek)) return greek.map((item, index) => joinLanguages(item, Array.isArray(english) ? english[index] : undefined));
  if (typeof greek !== "object" || greek === null) return greek;
  const other = (typeof english === "object" && english !== null ? english : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(greek).map(([key, value]) => [key, joinLanguages(value, other[key])]));
}

/**
 * The tree a preset starts a component with, or null for one that is not ready yet. It sits in the empty starter's box,
 * so it keeps a section's width and the room at its sides (Owner 2026-11-30: «Λωρίδα κλήσης» drew to the page edges).
 */
export function presetStarter(type: string): Part | null {
  const sample = SAMPLE_TREES[type];
  const greek = sample?.("el");
  const english = sample?.("en");
  if (!greek || !english) return null;
  return emptyStarter([joinLanguages(greek, english) as Part]);
}
