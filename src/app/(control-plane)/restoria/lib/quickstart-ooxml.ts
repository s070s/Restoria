/**
 * What the office codecs share (plan §4.1, §4.2, §4.3): opening a zip package with the macro and external-link
 * checks, relationship parsing, the layout flattened into spreadsheet-shaped sheets, and the grid reader that turns
 * the rows of any table (Word, ODT, Excel, ODS, xls) into `RawEntry`s: key cell first, then (only when the key is
 * missing) the label, with a `label_match` warning.
 *
 * Entry rules the codecs follow (stream B contract with A's `assembleDocument`):
 * - a data row gives one entry for the Greek column (`locale: "el"`) and one for the English column
 *   (`locale: "en"`), always, even when empty ("present and empty" = emptied). A field that has only one value
 *   (not translatable) is read from the Greek column, so A must accept `locale: "el"` for it and ignore an empty
 *   `locale: "en"` entry of such a field;
 * - header rows (`_kind`, …) give one entry with `locale: null`;
 * - a row without a usable key but with a label and a value gives an entry with `key: ""` and `label` set, plus
 *   a `label_match` warning; A resolves the label (and refuses when it is ambiguous, as for a repeated item);
 * - Stream A must run `checkPhoto` on every `RawPhoto`: the JPEGs taken from a PDF (`DCTDecode`) and the embedded
 *   pictures of Word and Excel come back with only their magic bytes checked, not their pixels or size;
 * - `RawPhoto.name` is text from the file: it is never a path, and A names the stored photo with `clientPhotoName`;
 * - `openZip`'s output cap (`maxInflatedBytes`) is per call: a zip found inside a zip needs the caller's own budget.
 */
import { ui } from "@/lib/ui-text";
import { photoExtension, photoMime } from "./quickstart-images";
import { openZip } from "./quickstart-zip";
import { checkDeadline, escapeXml, parseXmlSafe, refusal, rootElement, warning } from "./quickstart-xml-safe";
import {
  HEADER_KEYS,
  QUICKSTART_LIMITS,
  type LayoutRow,
  type LayoutValue,
  type QuickstartFormat,
  type QuickstartLayout,
  type QuickstartLocation,
  type QuickstartPhoto,
  type QuickstartProblem,
  type RawEntry,
  type RawPhoto,
  type SafeZip,
  type SiteLocale,
  type XmlNode,
} from "./quickstart-types";

export type ElementNode = Extract<XmlNode, { kind: "element" }>;

export const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
export const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
export const CONTENT_TYPES_NS = "http://schemas.openxmlformats.org/package/2006/content-types";

/** A `.rels` part; `type` is the last segment of an officeDocument relationship type (`image`, `styles`, …). */
export function relationshipsXml(items: readonly { id: string; type: string; target: string }[]): string {
  const body = items.map((item) => `<Relationship Id="${item.id}" Type="${REL_NS}/${item.type}" Target="${escapeXml(item.target)}"/>`).join("");
  return `${XML_DECLARATION}<Relationships xmlns="${PACKAGE_REL_NS}">${body}</Relationships>`;
}
const KEY_LIKE = /^_?[A-Za-z][A-Za-z0-9]*(\.[A-Za-z0-9]+)*$/;
const COLUMN_ID_AT_END = /\[([a-z]+)\]\s*$/;
const MACRO_PART = /(^|\/)vbaProject\.bin$/i;
const MACRO_CONTENT_TYPE = /macroEnabled|vbaProject/i;
const HYPERLINK_RELATIONSHIP = /\/hyperlink$/;

// ---------------------------------------------------------------------------------------------------------
// Packages

export type Relationship = { id: string; type: string; target: string; external: boolean };

export type OpenedPackage = {
  zip: SafeZip;
  /** Warnings found while opening (external links). */
  problems: QuickstartProblem[];
  readText(name: string): string;
  readXml(name: string): ElementNode;
  /** The content type an `Override` gives a part, or `""`. */
  contentTypeOf(part: string): string;
  /** The relationships of a part (`word/document.xml` → `word/_rels/document.xml.rels`); empty when it has none. */
  relationshipsOf(part: string): Map<string, Relationship>;
};

/** The part a relationship `target` names, relative to the folder of `part`. */
function resolveTarget(part: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = part.split("/").slice(0, -1);
  for (const segment of target.split("/")) {
    if (segment === "..") parts.pop();
    else if (segment !== "." && segment !== "") parts.push(segment);
  }
  return parts.join("/");
}

function refuseMacro(format: QuickstartFormat): never {
  throw refusal("macro", ui("Το αρχείο περιέχει μακροεντολές και δεν ανοίγει."), { format });
}

/**
 * Opens an OOXML or ODF package: zip checks, then the macro refusals (`vbaProject.bin`, macro-enabled content
 * types, ODF `Basic/` and `Scripts/`). Every `.rels` part is scanned once: an external relationship that is not a
 * hyperlink is ignored (never fetched) with an `external_link` warning.
 */
export function openPackage(bytes: Uint8Array, format: QuickstartFormat, deadline: number): OpenedPackage {
  const zip = openZip(bytes, deadline);
  const problems: QuickstartProblem[] = [];
  for (const entry of zip.entries) {
    if (MACRO_PART.test(entry.name) || /^(Basic|Scripts)\//.test(entry.name)) refuseMacro(format);
  }
  const context = { format, deadline };
  const readText = (name: string): string => new TextDecoder("utf-8").decode(zip.read(name));
  const readXml = (name: string): ElementNode => rootElement(parseXmlSafe(readText(name), context), format);

  const overrides = new Map<string, string>();
  if (zip.has("[Content_Types].xml")) {
    const types = readXml("[Content_Types].xml");
    for (const node of kids(types)) {
      const contentType = attr(node, "ContentType") ?? "";
      const partName = attr(node, "PartName");
      if (MACRO_CONTENT_TYPE.test(contentType)) refuseMacro(format);
      if (localName(node.name) === "Override" && partName) overrides.set(partName.replace(/^\//, ""), contentType);
    }
  }
  // Every relationships part is scanned once: an external target that is not a hyperlink (an attached template, a
  // linked picture, an OLE link) is warned about, wherever it sits, so a part nobody reads does not hide one.
  for (const entry of zip.entries) {
    if (!entry.name.endsWith(".rels")) continue;
    checkDeadline(deadline, format);
    const external = kids(readXml(entry.name)).some((node) => attr(node, "TargetMode") === "External" && !HYPERLINK_RELATIONSHIP.test(attr(node, "Type") ?? ""));
    if (external) problems.push(warning("external_link", ui("Το αρχείο δείχνει σε εξωτερική διεύθυνση· δεν ανοίχτηκε."), { format, path: entry.name }));
  }
  const relationshipsOf = (part: string): Map<string, Relationship> => {
    const slash = part.lastIndexOf("/");
    const relsName = `${part.slice(0, slash + 1)}_rels/${part.slice(slash + 1)}.rels`;
    const found = new Map<string, Relationship>();
    if (!zip.has(relsName)) return found;
    for (const node of kids(readXml(relsName))) {
      const id = attr(node, "Id");
      const type = attr(node, "Type") ?? "";
      const target = attr(node, "Target") ?? "";
      if (!id) continue;
      const external = attr(node, "TargetMode") === "External";
      found.set(id, { id, type, target: external ? target : resolveTarget(part, target), external });
    }
    return found;
  };
  return { zip, problems, readText, readXml, relationshipsOf, contentTypeOf: (part) => overrides.get(part) ?? "" };
}

/** Refuses with `wrong_format` unless `part` exists and its content type contains `fragment`. */
export function requireMainPart(opened: OpenedPackage, format: QuickstartFormat, part: string, fragment: string): void {
  if (opened.zip.has(part) && opened.contentTypeOf(part).includes(fragment)) return;
  throw refusal("wrong_format", ui("Το αρχείο δεν είναι έγγραφο της μορφής {format}.", { format: format.toUpperCase() }), { format });
}

// Element and attribute names are matched by their local name (`w:p` = `p`): producers choose their own prefixes.

/** The name without its namespace prefix. */
export function localName(name: string): string {
  const colon = name.indexOf(":");
  return colon < 0 ? name : name.slice(colon + 1);
}

/** The element children, all of them or only those with this local name. */
export function kids(node: XmlNode | undefined, local?: string): ElementNode[] {
  if (!node || node.kind !== "element") return [];
  const found: ElementNode[] = [];
  for (const child of node.children) if (child.kind === "element" && (local === undefined || localName(child.name) === local)) found.push(child);
  return found;
}

/** The first element child with this local name. */
export function kid(node: XmlNode | undefined, local: string): ElementNode | undefined {
  return kids(node, local)[0];
}

/** All descendant elements with this local name, in document order. */
export function descendants(node: XmlNode, local: string, into: ElementNode[] = []): ElementNode[] {
  if (node.kind !== "element") return into;
  for (const child of node.children) {
    if (child.kind !== "element") continue;
    if (localName(child.name) === local) into.push(child);
    descendants(child, local, into);
  }
  return into;
}

/** The first descendant element with this local name, depth first. */
export function descendant(node: XmlNode, local: string): ElementNode | undefined {
  if (node.kind !== "element") return undefined;
  for (const child of node.children) {
    if (child.kind !== "element") continue;
    if (localName(child.name) === local) return child;
    const found = descendant(child, local);
    if (found) return found;
  }
  return undefined;
}

/** An attribute by its local name (`r:id` = `id`); the first match. */
export function attr(node: ElementNode | undefined, local: string): string | undefined {
  if (!node) return undefined;
  for (const [name, value] of Object.entries(node.attributes)) if (localName(name) === local) return value;
  return undefined;
}

/** Pictures and rows are checked against the clock this often. */
export const DEADLINE_CHECK_EVERY_PICTURES = 64;
export const DEADLINE_CHECK_EVERY_TABLE_ROWS = 256;

/** The refusal of a table with more rows than `maxRows` (Word and ODT count every row, empty or not). */
export function tooManyRowsRefusal(format: QuickstartFormat, row: number): ReturnType<typeof refusal> {
  return refusal("too_many_rows", ui("Το αρχείο έχει περισσότερες από {limit} γραμμές.", { limit: QUICKSTART_LIMITS.maxRows }), { format, row });
}

// ---------------------------------------------------------------------------------------------------------
// The layout as sheets

export type SheetCellStyle = "key" | "label" | "value" | "valueLocked" | "help" | "example" | "head" | "title" | "section" | "note" | "required";
export type SheetCell = { text: string; style: SheetCellStyle; choices?: readonly string[]; multiline?: boolean };
type SheetRow = {
  kind: "title" | "note" | "header" | "section" | "data";
  cells: SheetCell[];
  /** The photo of a photo row (embedded by xlsx). */
  photo?: QuickstartPhoto;
  /** The row's key (data rows), for photo naming. */
  key?: string;
};
export type Sheet = { name: string; rows: SheetRow[] };

/** The column order of every table: key, label, Greek value, English value, required, help, example. */
export const COLUMN_COUNT = 7;
const KEY_COLUMN = 0;
const GREEK_COLUMN = 2;
export const ENGLISH_COLUMN = 3;
const SHEET_NAME_LIMIT = 31;
const FORBIDDEN_SHEET_CHARACTERS = /[[\]:*?/\\]/g;

/** An Excel/ODS-safe sheet name: no `[]:*?/\`, 31 characters at most, not empty, unique among `taken`. */
export function sheetName(wanted: string, taken: ReadonlySet<string>): string {
  const base = wanted.replace(FORBIDDEN_SHEET_CHARACTERS, " ").replace(/^'+|'+$/g, "").trim().slice(0, SHEET_NAME_LIMIT).trim() || "Sheet";
  const takenLower = new Set([...taken].map((name) => name.toLowerCase()));
  let candidate = base;
  for (let counter = 2; takenLower.has(candidate.toLowerCase()); counter++) {
    const suffix = ` (${counter})`;
    candidate = `${base.slice(0, SHEET_NAME_LIMIT - suffix.length)}${suffix}`;
  }
  return candidate;
}

function valueFor(row: LayoutRow, locale: SiteLocale): LayoutValue | undefined {
  return row.values.find((value) => value.locale === locale) ?? (locale === "el" ? row.values.find((value) => value.locale === null) : undefined);
}

function dataCells(row: LayoutRow): SheetCell[] {
  const greek = valueFor(row, "el");
  const english = valueFor(row, "en");
  const valueCell = (value: LayoutValue | undefined, locked: boolean): SheetCell => ({
    text: value?.text ?? "",
    style: locked ? "valueLocked" : "value",
    ...(value?.choices && value.choices.length > 0 ? { choices: value.choices } : {}),
    multiline: value?.multiline ?? false,
  });
  const readOnly = row.readOnly === true;
  return [
    { text: row.key, style: "key" },
    { text: row.label, style: "label" },
    valueCell(greek, readOnly),
    valueCell(english, readOnly || english === undefined),
    { text: row.required ? "*" : "", style: "required" },
    { text: row.help, style: "help" },
    { text: row.example, style: "example" },
  ];
}

/** The header cells of a table: each ends in ` [id]` so a reader finds its columns by id, not by position. */
function headerCells(layout: QuickstartLayout): SheetCell[] {
  const { columns } = layout;
  const texts = [columns.key, columns.label, columns.values.el, columns.values.en, columns.required, columns.help, columns.example];
  return texts.map((text) => ({ text, style: "head" as const }));
}

/** An inline bilingual word for the fixed names the layout has no word for (sheet names, captions). */
export function wordFor(language: "el" | "en", pair: { el: string; en: string }): string {
  return language === "en" ? pair.en : pair.el;
}

/**
 * The layout as sheets: «Οδηγίες» (title, instructions, the header rows) then one sheet per group, with the
 * repeat items as sub-headed blocks. Every sheet starts its table with the header row (column ids).
 */
export function sheetsOf(layout: QuickstartLayout): Sheet[] {
  const taken = new Set<string>();
  const sheets: Sheet[] = [];
  const instructionsName = sheetName(wordFor(layout.header.labels, { el: "Οδηγίες", en: "Instructions" }), taken);
  taken.add(instructionsName);
  const first: SheetRow[] = [{ kind: "title", cells: [{ text: "", style: "key" }, { text: layout.title, style: "title" }] }];
  for (const line of layout.instructions) first.push({ kind: "note", cells: [{ text: "", style: "key" }, { text: line, style: "note" }] });
  first.push({ kind: "header", cells: headerCells(layout) });
  for (const headerRow of layout.headerRows) {
    first.push({
      kind: "data",
      key: headerRow.key,
      cells: [
        { text: headerRow.key, style: "key" },
        { text: headerRow.label, style: "label" },
        { text: headerRow.text, style: "value" },
      ],
    });
  }
  sheets.push({ name: instructionsName, rows: first });

  for (const group of layout.groups) {
    const name = sheetName(group.title, taken);
    taken.add(name);
    const rows: SheetRow[] = [{ kind: "title", cells: [{ text: "", style: "key" }, { text: group.title, style: "title" }] }];
    if (group.intro) rows.push({ kind: "note", cells: [{ text: "", style: "key" }, { text: group.intro, style: "note" }] });
    rows.push({ kind: "header", cells: headerCells(layout) });
    for (const section of group.sections) {
      if (section.title) rows.push({ kind: "section", cells: [{ text: "", style: "key" }, { text: section.title, style: "section" }] });
      if (section.intro) rows.push({ kind: "note", cells: [{ text: "", style: "key" }, { text: section.intro, style: "note" }] });
      for (const row of section.rows) {
        rows.push({ kind: "data", key: row.key, cells: dataCells(row), ...(row.photo ? { photo: row.photo } : {}) });
      }
    }
    sheets.push({ name, rows });
  }
  return sheets;
}

// ---------------------------------------------------------------------------------------------------------
// The grid reader

export type GridRow = { row: number; cells: readonly string[] };
type GridColumns = { key: number; label: number; el: number; en: number };
const DEFAULT_COLUMNS: GridColumns = { key: KEY_COLUMN, label: 1, el: GREEK_COLUMN, en: ENGLISH_COLUMN };

/** `A`, `B`, … `AA` for a zero-based column index. */
export function columnLetter(index: number): string {
  let letters = "";
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters;
  return letters;
}

/** The zero-based column index of a letter name (`A` → 0). */
export function columnIndex(letters: string): number {
  let index = 0;
  for (const letter of letters.toUpperCase()) index = index * 26 + (letter.charCodeAt(0) - 64);
  return index - 1;
}

/** The ids of a header row (`Τιμή (EL) [el]` → `el`), or `null` when the row is not a header row. */
function columnsOfHeader(cells: readonly string[]): GridColumns | null {
  const byId = new Map<string, number>();
  cells.forEach((cell, index) => {
    const id = COLUMN_ID_AT_END.exec(cell)?.[1];
    if (id && !byId.has(id)) byId.set(id, index);
  });
  if (!byId.has("key") || !byId.has("el")) return null;
  return { key: byId.get("key") ?? 0, label: byId.get("label") ?? 1, el: byId.get("el") ?? 2, en: byId.get("en") ?? -1 };
}

type GridRead = { entries: RawEntry[]; rowOfKey: Map<string, number> };

/**
 * Reads the rows of one table or sheet. `rowOfKey` maps a key to the row it was found on (the reader of pictures
 * uses it).
 */
export function readGrid(
  rows: readonly GridRow[],
  format: QuickstartFormat,
  sheet: string | undefined,
  problems: QuickstartProblem[],
  deadline: number,
): GridRead {
  const entries: RawEntry[] = [];
  const rowOfKey = new Map<string, number>();
  let columns = DEFAULT_COLUMNS;
  for (const gridRow of rows) {
    checkDeadline(deadline, format);
    const headerColumns = columnsOfHeader(gridRow.cells);
    if (headerColumns) {
      columns = headerColumns;
      continue;
    }
    const cellAt = (index: number): string => (index >= 0 ? (gridRow.cells[index] ?? "").trim() : "");
    const where = (index: number): QuickstartLocation => ({
      format,
      ...(sheet !== undefined ? { sheet } : {}),
      row: gridRow.row,
      column: columnLetter(index),
    });
    const keyText = cellAt(columns.key);
    const label = cellAt(columns.label);
    const greek = cellAt(columns.el);
    const english = cellAt(columns.en);
    if (KEY_LIKE.test(keyText)) {
      rowOfKey.set(keyText, gridRow.row);
      const isHeaderKey = (HEADER_KEYS as readonly string[]).includes(keyText);
      entries.push({ key: keyText, locale: isHeaderKey ? null : "el", text: greek, location: where(columns.el), ...(label ? { label } : {}) });
      if (!isHeaderKey && columns.en >= 0) {
        entries.push({ key: keyText, locale: "en", text: english, location: where(columns.en), ...(label ? { label } : {}) });
      }
      continue;
    }
    if (label && (greek || english)) {
      const location = where(columns.label);
      problems.push(
        warning("label_match", ui("Η γραμμή «{label}» αναγνωρίστηκε από την ετικέτα της, όχι από το κλειδί.", { label: label.slice(0, 60) }), location),
      );
      entries.push({ key: "", locale: "el", text: greek, location: where(columns.el), label });
      if (columns.en >= 0) entries.push({ key: "", locale: "en", text: english, location: where(columns.en), label });
    }
  }
  return { entries, rowOfKey };
}

/** The name of an embedded photo: the file name its value cell holds, or `key.ext` when the picture came without. */
export function embeddedPhotoName(namedBy: string, key: string, mime: QuickstartPhoto["mime"]): string {
  const trimmed = namedBy.trim();
  if (trimmed) return trimmed;
  return `${key}.${photoExtension(mime)}`;
}

export type FoundPicture = { row: number; bytes: Uint8Array; location: QuickstartLocation };

/**
 * Turns the pictures found on rows into `RawPhoto`s for the keys of those rows. The name is the file name the
 * row's value cell holds, else `key.ext`; an empty value cell is filled with that name so the photo is named by
 * its field. A picture on a row with no key, or one that is not a JPEG/PNG/WebP, is dropped with `photo_unreadable`.
 */
export function attachPictures(read: GridRead, pictures: readonly FoundPicture[], problems: QuickstartProblem[], format: QuickstartFormat, deadline: number): RawPhoto[] {
  const photos: RawPhoto[] = [];
  const keyOfRow = new Map<number, string>();
  for (const [key, row] of read.rowOfKey) keyOfRow.set(row, key);
  // The Greek value entry of each key, found once instead of by a search per picture.
  const greekEntryOfKey = new Map<string, RawEntry>();
  for (const entry of read.entries) if (entry.locale === "el" && !greekEntryOfKey.has(entry.key)) greekEntryOfKey.set(entry.key, entry);
  for (const [index, picture] of pictures.entries()) {
    if (index % DEADLINE_CHECK_EVERY_PICTURES === 0) checkDeadline(deadline, format);
    if (photos.length > QUICKSTART_LIMITS.maxPhotos) break; // one past the cap is enough for the merge to refuse
    const key = keyOfRow.get(picture.row);
    const mime = photoMime(picture.bytes);
    if (!key || !mime) {
      problems.push(warning("photo_unreadable", ui("Μια εικόνα του αρχείου δεν αντιστοιχεί σε πεδίο φωτογραφίας ή δεν διαβάζεται."), picture.location));
      continue;
    }
    const entry = greekEntryOfKey.get(key);
    const name = embeddedPhotoName(entry?.text ?? "", key, mime);
    if (entry && entry.text === "") entry.text = name;
    photos.push({ name, bytes: picture.bytes, forKey: key, location: { ...picture.location, format } });
  }
  return photos;
}
