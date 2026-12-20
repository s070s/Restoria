/**
 * Test support of stream C (RS-QUICKSTART-FILE): small invented documents and an injectable engine, so the bind, smart, update
 * and server tests run without the real readers and writers of streams A and B. An invented doctor only.
 */
import type { QuickstartEngine } from "./quickstart-server";
import type { DesignChoices, QuickstartBundle, QuickstartDocument, QuickstartPhoto, ReadOutcome, SiteLocale } from "./quickstart-types";
import { QUICKSTART_KIND, TEMPLATE_VERSION } from "./quickstart-types";

/** A 1×1 PNG and a 1×1 JPEG: real signatures, the smallest bodies. */
export const PNG_BYTES = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));
export const JPEG_BYTES = Uint8Array.from(
  Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64"),
);

export type Entry = string | readonly [el: string, en: string];

/** A document from `key → text` or `key → [el, en]`. */
export function makeDocument(entries: Readonly<Record<string, Entry>>, design: DesignChoices = {}, locales: readonly SiteLocale[] = ["el", "en"]): QuickstartDocument {
  const values = new Map<string, string | { el: string; en: string }>();
  for (const [key, entry] of Object.entries(entries)) values.set(key, typeof entry === "string" ? entry : { el: entry[0], en: entry[1] });
  return { header: { kind: QUICKSTART_KIND, templateVersion: TEMPLATE_VERSION, locales, labels: "el", design }, values };
}

export function photo(name: string, kind: "png" | "jpg"): QuickstartPhoto {
  return { name, bytes: kind === "png" ? PNG_BYTES : JPEG_BYTES, mime: kind === "png" ? "image/png" : "image/jpeg" };
}

/** The smallest document the feature accepts: the doctor's name and specialty. */
export function minimalDocument(): QuickstartBundle {
  return { document: makeDocument({ "doctor.name": ["Δρ. Μαρία Βλαχοπούλου", "Dr. Maria Vlachopoulou"], "doctor.specialty": "Dermatology" }, {}, ["el"]), photos: new Map() };
}

/** A document that feeds every smart rule. */
export function fullDocument(): QuickstartBundle {
  const entries: Record<string, Entry> = {
    "doctor.name": ["Δρ. Μαρία Βλαχοπούλου", "Dr. Maria Vlachopoulou"],
    "doctor.specialty": "Dermatology",
    "doctor.title": ["Διευθύντρια Δερματολογικής Κλινικής", "Head of the Dermatology Clinic"],
    "doctor.registrationNo": ["ΙΣΘ 4321", "Reg. No. 4321"],
    "doctor.association": ["Ιατρικός Σύλλογος Θεσσαλονίκης", "Medical Association of Thessaloniki"],
    "doctor.bio": ["Η Δρ. Βλαχοπούλου εξετάζει ασθενείς στη Θεσσαλονίκη.\n\nΕνδιαφέρεται για το δέρμα.", "Dr. Vlachopoulou sees patients in Thessaloniki."],
    "doctor.portrait": "portrait.jpg",
    "doctor.languages": "Ελληνικά\nEnglish",
    "practice.name": ["Δερματολογικό Ιατρείο Βλαχοπούλου", "Vlachopoulou Dermatology"],
    "practice.logo": "logo.png",
    "practice.heroPhoto": "hero.jpg",
    "practice.blurb": ["Φροντίδα για το δέρμα.", "Skin care."],
    "contact.phone": "2310 555 010",
    "contact.mobile": "6944 555 010",
    "contact.whatsapp": "true",
    "contact.viber": "false",
    "contact.email": "info@dermatologia-test.gr",
    "contact.street": ["Εγνατίας 10", "10 Egnatia St"],
    "contact.zip": "546 22",
    "contact.area": ["Κέντρο", "Centre"],
    "contact.city": ["Θεσσαλονίκη", "Thessaloniki"],
    "contact.lat": "40.6401",
    "contact.lng": "22.9444",
    "contact.mapsUrl": "https://maps.google.com/maps?q=Egnatia&output=embed",
    "hours.monday": "09:00-14:00, 17:00-20:00",
    "hours.tuesday": "09:00-14:00",
    "hours.wednesday": "closed",
    "services.1.name": ["Εξέταση σπίλων", "Mole check"],
    "services.1.description": ["Έλεγχος σπίλων.", "Checking moles."],
    "services.1.body": ["Αναλυτικό κείμενο.", "Long text."],
    "services.1.duration": "30",
    "services.1.photo": "mole.png",
    "services.2.name": ["Θεραπεία ακμής", "Acne treatment"],
    "services.2.description": ["Θεραπεία ακμής.", "Treating acne."],
    "about.education.1.years": "1998-2004",
    "about.education.1.title": ["Ιατρική Σχολή", "Medical School"],
    "about.education.1.place": ["ΑΠΘ", "AUTH"],
    "about.credentials.1.title": ["Ειδικότητα Δερματολογίας", "Dermatology board"],
    "about.credentials.1.year": "2010",
    "about.expertise.1": ["Δερματοσκόπηση", "Dermoscopy"],
    "about.insurance.1": "ΕΟΠΥΥ",
    "faq.1.question": ["Χρειάζεται παραπεμπτικό;", "Is a referral needed?"],
    "faq.1.answer": ["Όχι.", "No."],
    "reviews.publish": "true",
    "reviews.average": "4.8",
    "reviews.count": "12",
    "reviews.asOf": "2026-10-01",
    "reviews.source": "https://www.doctoranytime.gr/giatros/test-vlachopoulou",
    "reviews.items.1.author": "Ελένη Κ.",
    "reviews.items.1.text": "Εξαιρετική εξυπηρέτηση.",
    "reviews.items.1.stars": "5",
    "reviews.items.1.date": "01/10/2026",
    "media.videos.1.title": ["Συμβουλές για τον ήλιο", "Sun advice"],
    "media.videos.1.url": "https://www.youtube.com/watch?v=abcdefghijk",
    "media.podcast.1.title": ["Επεισόδιο 1", "Episode 1"],
    "media.podcast.1.url": "https://example.org/podcast/1",
    "media.podcast.1.date": "2026-09",
    "media.audiobook.title": ["Το δέρμα μας", "Our skin"],
    "media.audiobook.url": "https://example.org/audiobook",
    "gallery.1.photo": "gallery-1.png",
    "gallery.1.caption": ["Η είσοδος", "The entrance"],
    "gallery.1.alt": ["Είσοδος του ιατρείου", "Entrance of the office"],
    "links.facebook": "https://www.facebook.com/test.vlachopoulou",
    "links.doctoranytime": "https://www.doctoranytime.gr/giatros/test-vlachopoulou",
    "booking.calcomUser": "test-vlachopoulou",
    "booking.calcomEvent": "30min",
    "booking.ctaLabel": ["Κλείστε ραντεβού", "Book now"],
    "newsletter.enabled": "true",
    "newsletter.title": ["Ενημέρωση", "Newsletter"],
    "newsletter.body": ["Εγγραφείτε.", "Subscribe."],
    "forms.email": "forms@dermatologia-test.gr",
    "seo.siteName": ["Δρ. Βλαχοπούλου – Δερματολόγος", "Dr. Vlachopoulou – Dermatologist"],
    "seo.home.title": ["Δερματολόγος στη Θεσσαλονίκη", "Dermatologist in Thessaloniki"],
    "seo.home.description": ["Ραντεβού με δερματολόγο.", "Book a dermatologist."],
    "legal.legalName": ["Βλαχοπούλου Μαρία", "Maria Vlachopoulou"],
    "legal.vatNumber": "123456789",
    "legal.registeredAddress": "Εγνατίας 10, Θεσσαλονίκη",
    "legal.privacyEmail": "privacy@dermatologia-test.gr",
    "announcement.message": ["Κλειστά τον Αύγουστο.", "Closed in August."],
    "announcement.tone": "info",
    "handover.domain": "dermatologia-test.gr",
    "handover.cloudflareAccountId": "abcdef0123456789abcdef0123456789",
    "handover.accounts.cloudflare.login": "info@dermatologia-test.gr",
    "handover.accounts.cloudflare.recovery": "χαρτί στο ιατρείο",
  };
  const photos = new Map<string, QuickstartPhoto>([
    ["portrait.jpg", photo("portrait.jpg", "jpg")],
    ["logo.png", photo("logo.png", "png")],
    ["hero.jpg", photo("hero.jpg", "jpg")],
    ["mole.png", photo("mole.png", "png")],
    ["gallery-1.png", photo("gallery-1.png", "png")],
  ]);
  return { document: makeDocument(entries, { seed: 1234 }), photos };
}

/** What the fake engine records. */
export interface EngineCalls {
  reads: { purpose: string }[];
  writes: { format: string; labels: string; readOnlyGroups?: readonly string[]; includeDesign?: boolean }[];
}

/** An engine whose reader answers `bundle` (or `refusal`) and whose writer answers a few fixed bytes. */
export function fakeEngine(bundle: QuickstartBundle, options: { problems?: ReadOutcome["problems"] } = {}): { engine: QuickstartEngine; calls: EngineCalls } {
  const calls: EngineCalls = { reads: [], writes: [] };
  const problems = options.problems ?? [];
  const engine: QuickstartEngine = {
    read: async (_upload, readOptions) => {
      calls.reads.push({ purpose: readOptions.purpose });
      return { format: "docx", bundle, problems, refused: problems.some((problem) => problem.severity === "refusal") };
    },
    write: async (written, writeOptions) => {
      calls.writes.push({ format: writeOptions.format, labels: writeOptions.labels, readOnlyGroups: writeOptions.readOnlyGroups, includeDesign: writeOptions.includeDesign });
      return { fileName: `anything.${writeOptions.format}`, mime: "application/octet-stream", bytes: Uint8Array.from([1, 2, 3, written.photos.size]) };
    },
    blank: () => ({ document: makeDocument({}, {}, ["el"]), photos: new Map() }),
  };
  return { engine, calls };
}

/** An upload the fake engine ignores. */
export const ANY_UPLOAD = { file: { name: "file.docx", data: "AAAA" } };
