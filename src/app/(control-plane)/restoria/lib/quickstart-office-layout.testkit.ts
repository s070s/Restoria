// ui-text-keep-file: invented test content, not interface text.
/**
 * Test support for the office codecs (stream B): a hand-built `QuickstartLayout` that exercises what a codec must
 * carry (Greek, multi-line values, characters XML escapes, choices, repeat items, photos, a value with only one
 * language), and the `RawEntry`s a reader must give back for it. Invented doctor only.
 */
import sharp from "sharp";
import { QUICKSTART_KIND, TEMPLATE_VERSION, type LayoutRow, type LayoutSection, type QuickstartLayout, type QuickstartPhoto } from "./quickstart-types";

export const SPECIALTIES = ["Δερματολόγος", "Καρδιολόγος", "Ορθοπεδικός", "Άλλη ειδικότητα"];
export const BIO_TEXT = "Πρώτη γραμμή με <σύμβολα> & «εισαγωγικά» \"x\" 'y'\nΔεύτερη γραμμή\n\nΤέταρτη γραμμή μετά από κενή";
export const LOOKALIKE_TEXT = "κώδικας _x0041_ και =1+2";

export async function samplePhotos(): Promise<{ jpeg: QuickstartPhoto; png: QuickstartPhoto; webp: QuickstartPhoto }> {
  const make = (color: { r: number; g: number; b: number }): ReturnType<typeof sharp> =>
    sharp({ create: { width: 48, height: 32, channels: 3, background: color } });
  const jpegBytes = await make({ r: 200, g: 60, b: 30 }).jpeg().toBuffer();
  const pngBytes = await sharp({ create: { width: 24, height: 24, channels: 4, background: { r: 10, g: 120, b: 220, alpha: 0.5 } } }).png().toBuffer();
  const webpBytes = await make({ r: 20, g: 160, b: 90 }).webp().toBuffer();
  return {
    jpeg: { name: "portrait.jpg", bytes: new Uint8Array(jpegBytes), mime: "image/jpeg" },
    png: { name: "logo.png", bytes: new Uint8Array(pngBytes), mime: "image/png" },
    webp: { name: "gallery1.webp", bytes: new Uint8Array(webpBytes), mime: "image/webp" },
  };
}

function row(key: string, label: string, values: LayoutRow["values"], extra: Partial<LayoutRow> = {}): LayoutRow {
  return { key, label, required: false, help: `Βοήθεια για «${label}»`, example: `Παράδειγμα ${key}`, type: "text", values, ...extra };
}

function section(id: string, title: string, rows: LayoutRow[], level: 1 | 2 = 1): LayoutSection {
  return { level, id, title, rows };
}

export function sampleLayout(photos: { jpeg: QuickstartPhoto; png: QuickstartPhoto; webp: QuickstartPhoto }, labels: "el" | "en" = "el"): QuickstartLayout {
  const greek = labels === "el";
  const both = (el: string, en: string, extra: { choices?: readonly string[]; multiline?: boolean } = {}): LayoutRow["values"] => [
    { locale: "el", text: el, multiline: false, ...extra },
    { locale: "en", text: en, multiline: false, ...extra },
  ];
  const one = (text: string, extra: { choices?: readonly string[]; multiline?: boolean } = {}): LayoutRow["values"] => [
    { locale: null, text, multiline: false, ...extra },
  ];
  return {
    header: { kind: QUICKSTART_KIND, templateVersion: TEMPLATE_VERSION, locales: ["el", "en"], labels: labels, design: {} },
    headerRows: [
      { key: "_kind", label: "kind", text: QUICKSTART_KIND },
      { key: "_templateVersion", label: "version", text: String(TEMPLATE_VERSION) },
      { key: "_locales", label: "locales", text: "el,en" },
      { key: "_labels", label: "labels", text: labels },
      { key: "_design", label: "design", text: "" },
    ],
    title: greek ? "Αρχείο γρήγορης έναρξης" : "Quickstart file",
    instructions: [greek ? "Συμπληρώστε τα κίτρινα κελιά." : "Fill in the yellow cells.", "Δεύτερη οδηγία με <σύμβολα> & άλλα"],
    columns: {
      key: greek ? "Κλειδί — μην το αλλάξετε [key]" : "Key — do not change [key]",
      label: greek ? "Στοιχείο [label]" : "Item [label]",
      values: { el: greek ? "Τιμή (EL) [el]" : "Value (EL) [el]", en: greek ? "Τιμή (EN) [en]" : "Value (EN) [en]" },
      required: "* [required]",
      help: greek ? "Βοήθεια [help]" : "Help [help]",
      example: greek ? "Παράδειγμα [example]" : "Example [example]",
    },
    words: { yes: greek ? "Ναι" : "Yes", no: greek ? "Όχι" : "No", closed: greek ? "Κλειστό" : "Closed", keyHeader: greek ? "Κλειδί" : "Key", item: greek ? "Στοιχείο" : "Item" },
    groups: [
      {
        id: "doctor",
        title: greek ? "Ιατρός" : "Doctor",
        intro: greek ? "Τα βασικά στοιχεία." : "The basics.",
        sections: [
          section("doctor", "", [
            row("doctor.name", greek ? "Ονοματεπώνυμο ιατρού" : "Doctor's full name", both("Δρ. Θεοδώρα Μαυρίδη", "Dr Theodora Mavridi"), { required: true }),
            row("doctor.specialty", greek ? "Ειδικότητα" : "Specialty", one("Δερματολόγος", { choices: SPECIALTIES }), { type: "choice", required: true }),
            row("doctor.bio", greek ? "Βιογραφικό" : "Biography", both(BIO_TEXT, "Line one\nLine two", { multiline: true }), { type: "longtext" }),
            row("doctor.title", "Τίτλος", both("", ""), {}),
            row("doctor.portrait", greek ? "Πορτρέτο" : "Portrait", one(photos.jpeg.name), { type: "photo", photo: photos.jpeg }),
            row("practice.logo", "Λογότυπο", one(photos.png.name), { type: "photo", photo: photos.png }),
            row("gallery.1.photo", "Φωτογραφία 1", one(photos.webp.name), { type: "photo", photo: photos.webp }),
          ]),
        ],
      },
      {
        id: "contact",
        title: greek ? "Επικοινωνία" : "Contact",
        sections: [
          section("contact", "", [
            row("contact.phone", "Τηλέφωνο", one("2310 555 012"), { type: "phone" }),
            row("contact.mobile", "Κινητό", one("+30 6944 555 012"), { type: "phone" }),
            row("contact.zip", "Τ.Κ.", one("054 21"), {}),
            row("contact.whatsapp", "WhatsApp", one(greek ? "Ναι" : "Yes", { choices: greek ? ["Ναι", "Όχι"] : ["Yes", "No"] }), { type: "yesno" }),
            row("contact.note", "Σημείωση", both(LOOKALIKE_TEXT, "=SUM(A1)")),
          ]),
        ],
      },
      {
        id: "services",
        title: greek ? "Υπηρεσίες" : "Services",
        sections: [1, 2, 3].map((number) =>
          section(`services.${number}`, `${greek ? "Υπηρεσία" : "Service"} ${number}`, [
            row(`services.${number}.name`, "Όνομα", both(`Υπηρεσία ${number}`, `Service ${number}`), { required: number === 1 }),
            row(`services.${number}.description`, "Περιγραφή", both(`Περιγραφή ${number}\nμε δεύτερη γραμμή`, ""), { type: "longtext" }),
          ], 2),
        ),
      },
    ],
  };
}

/** The entries a reader must give for `layout` (the grid contract of `quickstart-ooxml.ts`). */
export function expectedEntries(layout: QuickstartLayout): { key: string; locale: "el" | "en" | null; text: string }[] {
  const expected: { key: string; locale: "el" | "en" | null; text: string }[] = [];
  for (const headerRow of layout.headerRows) expected.push({ key: headerRow.key, locale: null, text: headerRow.text });
  for (const group of layout.groups) {
    for (const part of group.sections) {
      for (const item of part.rows) {
        const greek = item.values.find((value) => value.locale === "el") ?? item.values.find((value) => value.locale === null);
        const english = item.values.find((value) => value.locale === "en");
        expected.push({ key: item.key, locale: "el", text: greek?.text ?? "" });
        expected.push({ key: item.key, locale: "en", text: english?.text ?? "" });
      }
    }
  }
  return expected;
}

/** What a reader's entries boil down to, in the shape of `expectedEntries`. */
export function plainEntries(entries: readonly { key: string; locale: "el" | "en" | null; text: string }[]): { key: string; locale: "el" | "en" | null; text: string }[] {
  return entries.map(({ key, locale, text }) => ({ key, locale, text }));
}
