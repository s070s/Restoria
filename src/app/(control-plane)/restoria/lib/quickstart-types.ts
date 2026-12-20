// Shared contract of the quickstart file (RS-QUICKSTART-FILE). Types and constants only: no imports of
// Node built-ins or libraries, so screens may import it.
import type { UiLanguage } from "@/lib/ui-text";

export const QUICKSTART_KIND = "restoria-quickstart";
export const TEMPLATE_VERSION = 1;

export const QUICKSTART_FORMATS = [
  "docx", "odt", "xlsx", "ods", "xls", "pdf", "csv", "tsv", "txt", "md", "json", "yaml", "toml", "xml",
] as const;
export type QuickstartFormat = (typeof QUICKSTART_FORMATS)[number];
export const TEXT_FORMATS = ["csv", "tsv", "txt", "md", "json", "yaml", "toml", "xml"] as const;
export const OFFICE_FORMATS = ["docx", "odt", "xlsx", "ods", "xls", "pdf"] as const;
export type OfficeFormat = (typeof OFFICE_FORMATS)[number];
export const EMBEDDING_FORMATS: readonly QuickstartFormat[] = ["docx", "xlsx", "pdf"];

export const FORMAT_EXTENSIONS: Record<QuickstartFormat, readonly string[]> = {
  docx: [".docx"], odt: [".odt"], xlsx: [".xlsx"], ods: [".ods"], xls: [".xls"], pdf: [".pdf"],
  csv: [".csv"], tsv: [".tsv"], txt: [".txt"], md: [".md"], json: [".json"], yaml: [".yaml", ".yml"],
  toml: [".toml"], xml: [".xml"],
};
export const FORMAT_MIME: Record<QuickstartFormat, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  odt: "application/vnd.oasis.opendocument.text",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  xls: "application/vnd.ms-excel", pdf: "application/pdf",
  csv: "text/csv; charset=utf-8", tsv: "text/tab-separated-values; charset=utf-8",
  txt: "text/plain; charset=utf-8", md: "text/markdown; charset=utf-8",
  json: "application/json; charset=utf-8", yaml: "application/yaml; charset=utf-8",
  toml: "application/toml; charset=utf-8", xml: "application/xml; charset=utf-8",
};
export const ZIP_MIME = "application/zip";
export const MACRO_EXTENSIONS = [".docm", ".dotm", ".xlsm", ".xltm", ".xlsb", ".xlam", ".pptm"] as const;

const MIB = 1024 * 1024;
/** The blank template's file-name stem (UXF2-B12-C, B2-31): what the file is for, ASCII for any mail program; the date follows. */
export const TEMPLATE_FILE_STEM = "stoixeia-iatreiou";

export const QUICKSTART_LIMITS = {
  maxFileBytes: 25 * MIB, maxTextBytes: 4 * MIB, maxZipBytes: 40 * MIB, maxBodyBytes: 60 * MIB,
  maxPhotos: 50, maxPhotoBytes: 25 * MIB, maxZipEntries: 1000, maxInflatedBytes: 256 * MIB,
  maxEntryBytes: 32 * MIB, maxInflateRatio: 200, maxRows: 10_000, maxColumns: 32, maxXmlDepth: 64,
  maxPdfPages: 400, maxPdfFields: 10_000, maxImagePixels: 40_000_000, maxValueLength: 30_000,
  readDeadlineMs: 20_000,
} as const;

// ---- catalogue ----
export type Bilingual = { el: string; en: string };
export const GROUP_IDS = [
  "doctor", "practice", "contact", "hours", "services", "about", "faq", "reviews", "media", "gallery", "links",
  "booking", "newsletter", "forms", "seo", "legal", "announcement", "site", "handover", "design",
] as const;
export type GroupId = (typeof GROUP_IDS)[number];
export type FieldType =
  | "text" | "longtext" | "email" | "phone" | "url" | "choice" | "yesno" | "number" | "integer" | "date"
  | "time-ranges" | "photo" | "list";
export type ChoiceOption = { value: string; label: Bilingual; aliases?: readonly string[] };
export type FieldTarget =
  | { kind: "content"; path: string; file: string }            // e.g. "doctor.services[].body", "src/lib/schema.ts:1120"
  | { kind: "section"; sectionType: string; prop: string; file: string }
  | { kind: "preset"; path: string; file: string }             // ClientPreset path
  | { kind: "record"; path: string; file: string }             // ClientFields path
  | { kind: "meta"; path: string; file: string };              // SiteMeta path
export type FillRule = "omit-when-empty" | "always" | "update-only-record" | "create-only" | "ignored-on-update";
export type CatalogueField = {
  key: string;                       // "services.*.name"; "*" = item number
  group: GroupId;
  label: Bilingual;
  help?: Bilingual;
  example?: Bilingual;
  type: FieldType;
  translatable: boolean;
  required: boolean | "otherSpecialty";
  maxLength?: number;
  choices?: readonly ChoiceOption[];
  min?: number;
  max?: number;
  feeds?: readonly string[];         // section types / pages this value makes appear (smart table)
  targets: readonly FieldTarget[];
  fill: FillRule;
  ownerOnly?: boolean;               // handover/site: never shown in the doctor's guide
};
export type CatalogueRepeat = { key: string; label: Bilingual; itemLabel: Bilingual; max: number; fields: readonly string[] };
export type CatalogueGroup = {
  id: GroupId; label: Bilingual; intro?: Bilingual; optional?: Bilingual;
  fields: readonly string[]; repeats: readonly CatalogueRepeat[];
};
export type QuickstartCatalogue = { version: number; groups: readonly CatalogueGroup[]; fields: ReadonlyMap<string, CatalogueField> };

// ---- document ----
export type SiteLocale = "el" | "en";
export type FieldValue = string | { el: string; en: string };   // canonical: trimmed, "\n" line ends
export type DesignChoices = Partial<Record<
  "style" | "palette" | "fonts" | "home" | "about" | "services" | "contact" | "phoneMenu" | "corners" | "buttons" | "menuBar" | "motion" | "photoFrame" | "sectionBackground" | "sectionFocus" | "enterExtra", string>> & { seed?: number };
export type QuickstartHeader = {
  kind: typeof QUICKSTART_KIND;
  templateVersion: number;
  locales: readonly SiteLocale[];
  labels: UiLanguage;
  design: DesignChoices;
};
// values by instance key ("services.2.name"). Present with "" = emptied; absent = not in the file.
export type QuickstartDocument = { header: QuickstartHeader; values: Map<string, FieldValue> };
export type QuickstartPhoto = { name: string; bytes: Uint8Array; mime: "image/jpeg" | "image/png" | "image/webp" };
export type QuickstartBundle = { document: QuickstartDocument; photos: Map<string, QuickstartPhoto> };

// ---- problems ----
export type QuickstartLocation = {
  format: QuickstartFormat; sheet?: string; row?: number; column?: string; heading?: string;
  page?: number; line?: number; path?: string;
};
const QUICKSTART_PROBLEM_CODES = [
  "too_large", "wrong_format", "unknown_format", "binary_text", "encoding_guessed", "bad_syntax", "xml_doctype",
  "too_deep", "too_many_rows", "too_many_entries", "zip_bomb", "unsafe_name", "unsupported_zip", "macro",
  "encrypted", "flattened", "external_link", "formula_value", "too_slow", "no_header", "wrong_kind",
  "newer_template", "client_file_json", "intake_json", "unknown_key", "duplicate_key", "required_missing",
  "invalid_choice", "invalid_value", "too_long", "example_left", "secret_like", "photo_missing", "photo_unused",
  "photo_unreadable", "photo_too_large", "too_many_photos", "label_match", "site_exists", "stale", "read_only",
  "nothing_to_change", "design_conflict", "empty_file", "no_template_values",
] as const;
export type QuickstartProblemCode = (typeof QUICKSTART_PROBLEM_CODES)[number];
export type QuickstartProblem = {
  code: QuickstartProblemCode;
  severity: "refusal" | "warning";
  key?: string;
  message: string;          // already in the editor language (ui())
  label?: string;           // field label in the editor language
  location?: QuickstartLocation;
  where?: string;           // location as a sentence: «Φύλλο «Υπηρεσίες», γραμμή 4»
};
export class QuickstartRefusal extends Error {
  readonly problems: readonly QuickstartProblem[];
  constructor(problems: readonly QuickstartProblem[]) {
    super(problems[0]?.message ?? "quickstart refused");
    this.name = "QuickstartRefusal";
    this.problems = problems;
  }
}

// ---- raw read (codec output; no catalogue knowledge) ----
export type RawEntry = { key: string; locale: SiteLocale | null; text: string; location: QuickstartLocation; label?: string };
export type RawPhoto = { name: string; bytes: Uint8Array; forKey?: string; location: QuickstartLocation };
export type RawRead = { entries: RawEntry[]; photos: RawPhoto[]; problems: QuickstartProblem[] };
export const HEADER_KEYS = ["_kind", "_templateVersion", "_locales", "_labels", "_design"] as const;

// ---- layout (codec input; fully rendered words) ----
export type LayoutValue = { locale: SiteLocale | null; text: string; choices?: readonly string[]; multiline: boolean };
export type LayoutRow = {
  key: string; label: string; required: boolean; help: string; example: string; type: FieldType;
  values: readonly LayoutValue[]; photo?: QuickstartPhoto; readOnly?: boolean;
};
export type LayoutSection = { level: 1 | 2; id: string; title: string; intro?: string; rows: readonly LayoutRow[] };
export type LayoutGroup = { id: GroupId; title: string; intro?: string; sections: readonly LayoutSection[] };
type LayoutColumns = { key: string; label: string; values: Record<SiteLocale, string>; required: string; help: string; example: string };
export type QuickstartLayout = {
  header: QuickstartHeader;
  headerRows: readonly { key: (typeof HEADER_KEYS)[number]; label: string; text: string }[];
  title: string;
  instructions: readonly string[];
  columns: LayoutColumns;          // header cells, each ending in " [id]"
  words: { yes: string; no: string; closed: string; keyHeader: string; item: string };
  groups: readonly LayoutGroup[];
};

// ---- codecs ----
export type ReadContext = { fileName: string; deadline: number };
export type QuickstartCodec = {
  format: QuickstartFormat;
  write(layout: QuickstartLayout): Promise<Uint8Array>;
  read(bytes: Uint8Array, context: ReadContext): Promise<RawRead>;
};

// ---- zip (B) ----
export type ZipEntry = { name: string; compressedSize: number; size: number; method: 0 | 8; offset: number; utf8: boolean };
export type SafeZip = { entries: readonly ZipEntry[]; read(name: string): Uint8Array; has(name: string): boolean };
export type ZipFileInput = { name: string; data: Uint8Array; store?: boolean };

// ---- xml (A) ----
export type XmlNode =
  | { kind: "element"; name: string; attributes: Record<string, string>; children: XmlNode[] }
  | { kind: "text"; text: string };

// ---- uploads and routes ----
export type UploadedFile = { name: string; data: string };           // base64; name without any path
export type QuickstartUpload = { file: UploadedFile; zip?: UploadedFile; photos?: UploadedFile[] };
export type ReadPurpose = "create" | "update" | "convert";
export type ReadOutcome = {
  format: QuickstartFormat;
  bundle: QuickstartBundle;
  problems: QuickstartProblem[];      // refusals + warnings
  refused: boolean;
};
export type ImportSummary = {
  doctorName: string; specialty: string; locales: SiteLocale[];
  counts: Partial<Record<GroupId, number>>; photosFound: number; photosMissing: number;
  design: DesignChoices;              // empty entries = random
};
export type ImportRequest = { upload: QuickstartUpload; check: boolean; site?: { folder: string; listName: string } };
export type ImportCheck = {
  ok: boolean; problems: QuickstartProblem[]; summary?: ImportSummary;
  proposed: { folder: string; listName: string; folderExists: boolean };
};
export type ImportCreated = { ok: true; slug: string; editorUrl: string; warnings: QuickstartProblem[] };
export type QuickstartRefused = { ok: false; error: "refused" | "stale" | "site_exists" | "read_only"; message: string; problems: QuickstartProblem[] };
export type ConvertRequest = { upload: QuickstartUpload; format: QuickstartFormat; labels: UiLanguage };
// `design`: the «Επιλογές εμφάνισης» tick (spec §3, §9). Only the empty template reads it: false leaves the design
// group out of the file; absent means included. A site's export always carries it (an update ignores it, spec §7).
export type ExportQuery = { format: QuickstartFormat; labels: UiLanguage; design?: boolean };
export type PlaceChange = { page: string; sectionType?: string; label: string };
export type DiffField = { key: string; label: string; locale: SiteLocale | null; before: string; after: string };
export type QuickstartDiff = {
  changed: DiffField[]; added: DiffField[]; emptied: DiffField[];
  removedPlaces: PlaceChange[]; addedPlaces: PlaceChange[];
  ignored: { key: string; label: string; reason: string }[];
  warnings: QuickstartProblem[];
  base: { siteId: string; revision: number };
};
export type UpdateRequest = { upload: QuickstartUpload; mode: "preview" | "apply"; base?: { siteId: string; revision: number }; clear?: string[] };
export type UpdatePreview = { ok: true; diff: QuickstartDiff; empty: boolean };
// `warnings`: only when something the file asked for could not be made (a blurred cover photo); the revision is saved either way.
export type UpdateApplied = { ok: true; revision: number; changedCount: number; warnings?: QuickstartProblem[] };
// An apply whose file changes nothing: no revision is made, so none is named.
export type UpdateNothing = { ok: true; nothingToChange: true; changedCount: 0 };

export const QUICKSTART_ROUTES = {
  template: "/restoria/api/quickstart/template",           // GET ?format=&labels=&design=0|1
  import: "/restoria/api/quickstart/import",               // POST ImportRequest
  convert: "/restoria/api/quickstart/convert",             // POST ConvertRequest → bytes
  site: (slug: string) => `/restoria/api/sites/${encodeURIComponent(slug)}/quickstart`, // GET export, POST update
} as const;
