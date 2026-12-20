/**
 * The one-page sheet the Doctor follows to make a new build key (RS-SCALE-08), in Greek and in English: the steps of
 * `DOCTOR_KEY_NEEDED` (`publish/doctor-build-key.ts`, compared with this list by `build-key-sheet.test.ts`) written for
 * the Doctor, who sits at the Owner's screen. The sheet is a printed document for the Doctor, so both languages are
 * always written out (not chosen by the editor's language), one page each. It holds no key value: the key is made by
 * the Doctor on Cloudflare's page and pasted into «Επισκευή δημοσίευσης…», nowhere else.
 *
 * Imported by client components: no server module, no `@/lib/content` (`control-plane-gate.test.ts`).
 */

import { translate, type UiDictionary } from "@/lib/ui-text";

type SheetLanguage = "el" | "en";

export interface BuildKeySheet {
  readonly language: SheetLanguage;
  readonly title: string;
  readonly intro: string;
  readonly steps: readonly string[];
  /** The four permissions, as Cloudflare's page names them (English on both sheets). Listed under the permissions step. */
  readonly permissions: readonly string[];
  readonly warning: string;
}

const TOKENS_ADDRESS = "https://dash.cloudflare.com/profile/api-tokens";

/** Cloudflare's page is in English, so the permissions are the same words on both sheets. */
const PERMISSIONS: readonly string[] = [
  "Account · Account Settings · Read",
  "Account · Workers Scripts · Edit",
  "Account · Workers R2 Storage · Edit",
  "Zone · Workers Routes · Edit",
];

const GREEK_TEXTS = {
  title: "Νέο κλειδί κατασκευής για τον ιστότοπο του ιατρείου σας",
  intro:
    "Το Cloudflare δεν δέχεται πια το κλειδί με το οποίο κατασκευάζεται ο ιστότοπός σας, γι' αυτό οι νέες αλλαγές δεν εμφανίζονται στον δημοσιευμένο ιστότοπο. Ο ιστότοπος συνεχίζει να λειτουργεί κανονικά. Χρειάζονται περίπου 5 λεπτά και τα κάνετε εσείς στον υπολογιστή μας.",
  steps: [
    "Ανοίξτε το dash.cloudflare.com και συνδεθείτε με το email και τον κωδικό του λογαριασμού σας. Τον κωδικό και τον κωδικό 2FA τους γράφετε μόνο εσείς.",
    "Πάνω δεξιά πατήστε το εικονίδιο του προφίλ σας → «My Profile» → αριστερά «API Tokens» (ή ανοίξτε απευθείας {address}).",
    "Πατήστε «Create Token» → «Start from scratch».",
    "Στο όνομα (Token name) γράψτε: restoria-build",
    "Στα «Permissions» προσθέστε αυτές τις τέσσερις άδειες (το κουμπί «Add more» προσθέτει γραμμή):",
    "Στο «Account Resources» διαλέξτε τον λογαριασμό σας. Στο «Zone Resources» διαλέξτε «All zones from an account» και πάλι τον λογαριασμό σας.",
    "Πατήστε «Continue to summary» → «Create Token».",
    "Πατήστε «Copy» δίπλα στο κλειδί. Το κλειδί φαίνεται μόνο μία φορά: μην κλείσετε τη σελίδα πριν το επικολλήσετε.",
    "Επικολλήστε το στη Restoria, στο πεδίο «Κλειδί κατασκευής του ιατρού», και πατήστε «Έλεγχος κλειδιού». Αν δεν γίνει δεκτό, η οθόνη λέει τι λείπει.",
  ],
  warning: "Μην στείλετε το κλειδί με email ή μήνυμα και μην το γράψετε πουθενά. Μόλις επικολληθεί, μπορείτε να κλείσετε τη σελίδα του Cloudflare.",
};

/**
 * Both sheets. The Greek texts above are the source; the English page is the English entry of each (`src/lib/ui-text/en/`,
 * the same dictionary the interface uses, so `npm run lint:editor-labels` demands every one). The caller hands the
 * dictionary over (`ENGLISH`, loaded on demand), because this file is imported by client components.
 */
export function buildKeySheets(english: UiDictionary): Readonly<Record<SheetLanguage, BuildKeySheet>> {
  const values = { address: TOKENS_ADDRESS };
  const sheetIn = (language: SheetLanguage): BuildKeySheet => {
    const text = (greek: string) => translate(greek, language, english, values);
    return {
      language,
      title: text(GREEK_TEXTS.title),
      intro: text(GREEK_TEXTS.intro),
      steps: GREEK_TEXTS.steps.map(text),
      permissions: PERMISSIONS,
      warning: text(GREEK_TEXTS.warning),
    };
  };
  return { el: sheetIn("el"), en: sheetIn("en") };
}

/** The index of the step the four permissions belong under. */
const PERMISSIONS_STEP_INDEX = 4;

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function sheetSection(sheet: BuildKeySheet): string {
  const steps = sheet.steps
    .map((step, index) => {
      const permissions = index === PERMISSIONS_STEP_INDEX ? `<ul>${sheet.permissions.map((permission) => `<li><code>${escapeHtml(permission)}</code></li>`).join("")}</ul>` : "";
      return `<li>${escapeHtml(step)}${permissions}</li>`;
    })
    .join("");
  return `<section class="sheet" lang="${sheet.language}"><h1>${escapeHtml(sheet.title)}</h1><p>${escapeHtml(sheet.intro)}</p><ol>${steps}</ol><p class="warning">${escapeHtml(sheet.warning)}</p></section>`;
}

const PRINT_STYLES =
  "@page{size:A4;margin:16mm}body{font-family:system-ui,Segoe UI,Arial,sans-serif;font-size:12pt;line-height:1.45;color:#000}" +
  ".sheet{break-after:page}.sheet:last-child{break-after:auto}h1{font-size:18pt;margin:0 0 8pt}ol{padding-left:20pt}li{margin-bottom:6pt}" +
  "ul{margin:4pt 0 0;padding-left:16pt}code{font-family:Consolas,monospace;font-weight:600}.warning{border:1.5pt solid #000;padding:8pt;font-weight:600}";

/** The printable page: the Greek sheet, then the English one, each on its own page. Plain HTML with no script. */
export function buildKeySheetHtml(english: UiDictionary): string {
  const sheets = buildKeySheets(english);
  return `<!doctype html><html lang="el"><head><meta charset="utf-8"><title>${escapeHtml(sheets.el.title)}</title><style>${PRINT_STYLES}</style></head><body>${sheetSection(sheets.el)}${sheetSection(sheets.en)}</body></html>`;
}
