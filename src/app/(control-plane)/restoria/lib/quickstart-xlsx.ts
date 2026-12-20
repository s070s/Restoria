/**
 * The Excel (.xlsx) codec (plan §4.1). Own OOXML writer and reader, no spreadsheet library.
 *
 * Write: a sheet «Οδηγίες» with the instructions and the header rows, one sheet per group; column A is the hidden
 * key column; every cell is text (`t="inlineStr"` with the `@` format) so phone numbers, postcodes and VAT numbers
 * never become numbers; choices are drop-down lists read from a hidden sheet; a JPEG/PNG photo is a picture
 * anchored on the photo row (the English-column cell; the Greek-column cell holds the file name).
 *
 * Read: shared strings, inline strings, formula cells (cached value + `formula_value` warning), numbers (dates
 * through the cell's number format, with a warning), the key cell, then the label. Hidden sheets are skipped.
 */
import sharp from "sharp";
import { ui } from "@/lib/ui-text";
import {
  attachPictures,
  attr,
  columnIndex,
  columnLetter,
  CONTENT_TYPES_NS,
  DEADLINE_CHECK_EVERY_PICTURES,
  descendant,
  ENGLISH_COLUMN,
  kid,
  kids,
  openPackage,
  readGrid,
  relationshipsXml,
  requireMainPart,
  REL_NS,
  sheetsOf,
  XML_DECLARATION,
  type ElementNode,
  type FoundPicture,
  type GridRow,
  type OpenedPackage,
  type Sheet,
  type SheetCellStyle,
} from "./quickstart-ooxml";
import { writeZip } from "./quickstart-zip";
import { checkDeadline, escapeXml, refusal, textOf, warning } from "./quickstart-xml-safe";
import {
  QUICKSTART_LIMITS,
  type QuickstartCodec,
  type QuickstartLayout,
  type QuickstartLocation,
  type QuickstartProblem,
  type RawEntry,
  type RawPhoto,
  type ReadContext,
  type ZipFileInput,
} from "./quickstart-types";

const FORMAT = "xlsx" as const;
const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing";
const DRAWINGML_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";
const CHOICES_SHEET = "_choices";
const PHOTO_BOX_PIXELS = 120;
const PHOTO_ROW_POINTS = 96;
const PIXELS_TO_EMU = 9525;
const COLUMN_WIDTHS = [26, 30, 42, 42, 4, 48, 36];
const ESCAPE_CODE = /_x([0-9A-Fa-f]{4})_/g;
const DEADLINE_CHECK_EVERY_ROWS = 256;

/** Cell styles: index = position in `cellXfs` of `STYLES_XML`. */
const STYLE_INDEX: Record<SheetCellStyle, number> = {
  key: 1, label: 2, value: 3, valueLocked: 4, help: 5, example: 6, head: 7, title: 8, section: 9, note: 10, required: 11,
};

const STYLES_XML = `${XML_DECLARATION}<styleSheet xmlns="${MAIN_NS}">
<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><sz val="9"/><color rgb="FF666666"/><name val="Calibri"/></font><font><i/><sz val="9"/><color rgb="FF666666"/><name val="Calibri"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E2F3"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF8E1"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEEEEE"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBBBBBB"/></left><right style="thin"><color rgb="FFBBBBBB"/></right><top style="thin"><color rgb="FFBBBBBB"/></top><bottom style="thin"><color rgb="FFBBBBBB"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="12">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="49" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="49" fontId="2" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="49" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1" applyProtection="1"><alignment vertical="top" wrapText="1"/><protection locked="0"/></xf>
<xf numFmtId="49" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="49" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="49" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="49" fontId="2" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
<xf numFmtId="49" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="49" fontId="2" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/** Excel reads `_x0041_` in a string as a character code; a text that already has one is protected on write. */
function protectEscapes(text: string): string {
  return text.replace(ESCAPE_CODE, "_x005F_x$1_");
}

function unprotectEscapes(text: string): string {
  return text.replace(ESCAPE_CODE, (_whole, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

function cellXml(reference: string, style: SheetCellStyle, text: string): string {
  const styleIndex = STYLE_INDEX[style];
  if (text === "") return `<c r="${reference}" s="${styleIndex}"/>`;
  return `<c r="${reference}" s="${styleIndex}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(protectEscapes(text))}</t></is></c>`;
}

type ChoiceColumns = { references: Map<string, string>; columns: string[][] };

function choiceReference(choices: ChoiceColumns, list: readonly string[]): string {
  const id = JSON.stringify(list);
  const known = choices.references.get(id);
  if (known) return known;
  const column = columnLetter(choices.columns.length);
  choices.columns.push([...list]);
  const reference = `'${CHOICES_SHEET}'!$${column}$1:$${column}$${list.length}`;
  choices.references.set(id, reference);
  return reference;
}

type PhotoPlacement = { row: number; relationshipId: string; width: number; height: number; description: string };

/** The picture's size in pixels, fitted into a box of `PHOTO_BOX_PIXELS`. */
async function photoSize(bytes: Uint8Array): Promise<{ width: number; height: number }> {
  try {
    const { width = 0, height = 0 } = await sharp(Buffer.from(bytes), { limitInputPixels: QUICKSTART_LIMITS.maxImagePixels }).metadata();
    if (width > 0 && height > 0) {
      const scale = Math.min(PHOTO_BOX_PIXELS / width, PHOTO_BOX_PIXELS / height);
      return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
    }
  } catch {
    // an unreadable picture still gets a box
  }
  return { width: PHOTO_BOX_PIXELS, height: PHOTO_BOX_PIXELS };
}

function drawingXml(placements: readonly PhotoPlacement[]): string {
  const anchors = placements
    .map((placement, index) => {
      const cx = placement.width * PIXELS_TO_EMU;
      const cy = placement.height * PIXELS_TO_EMU;
      return `<xdr:oneCellAnchor><xdr:from><xdr:col>${ENGLISH_COLUMN}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${placement.row - 1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${index + 2}" name="Picture ${index + 1}" descr="${escapeXml(placement.description)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="${placement.relationshipId}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
    })
    .join("");
  return `${XML_DECLARATION}<xdr:wsDr xmlns:xdr="${DRAWING_NS}" xmlns:a="${DRAWINGML_NS}" xmlns:r="${REL_NS}">${anchors}</xdr:wsDr>`;
}

type BuiltSheet = { xml: string; files: ZipFileInput[]; relationships: string | null };

async function buildSheet(sheet: Sheet, index: number, choices: ChoiceColumns): Promise<BuiltSheet> {
  const encoder = new TextEncoder();
  const files: ZipFileInput[] = [];
  const placements: PhotoPlacement[] = [];
  const mediaRelationships: { id: string; type: string; target: string }[] = [];
  const validations: string[] = [];
  const rowsXml: string[] = [];
  for (const [rowIndex, row] of sheet.rows.entries()) {
    const rowNumber = rowIndex + 1;
    const cells = row.cells
      .map((cell, cellIndex) => {
        const reference = `${columnLetter(cellIndex)}${rowNumber}`;
        if (cell.choices && cell.choices.length > 0 && cell.style !== "valueLocked") {
          const formula = escapeXml(choiceReference(choices, cell.choices));
          validations.push(
            `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${reference}"><formula1>${formula}</formula1></dataValidation>`,
          );
        }
        return cellXml(reference, cell.style, cell.text);
      })
      .join("");
    let height = "";
    const photo = row.photo;
    if (photo && (photo.mime === "image/jpeg" || photo.mime === "image/png")) {
      const extension = photo.mime === "image/png" ? "png" : "jpeg";
      const mediaName = `image${index}-${placements.length + 1}.${extension}`;
      files.push({ name: `xl/media/${mediaName}`, data: photo.bytes, store: true });
      const relationshipId = `rId${placements.length + 1}`;
      mediaRelationships.push({ id: relationshipId, type: "image", target: `../media/${mediaName}` });
      const size = await photoSize(photo.bytes);
      placements.push({ row: rowNumber, relationshipId, width: size.width, height: size.height, description: row.key ?? "" });
      height = ` ht="${PHOTO_ROW_POINTS}" customHeight="1"`;
    }
    rowsXml.push(`<row r="${rowNumber}"${height}>${cells}</row>`);
  }
  const columns = COLUMN_WIDTHS.map((width, position) => {
    const hidden = position === 0 ? ' hidden="1"' : "";
    return `<col min="${position + 1}" max="${position + 1}" width="${width}" customWidth="1"${hidden}/>`;
  }).join("");
  const validationXml = validations.length > 0 ? `<dataValidations count="${validations.length}">${validations.join("")}</dataValidations>` : "";
  let drawingReference = "";
  let relationships: string | null = null;
  if (placements.length > 0) {
    files.push({ name: `xl/drawings/drawing${index}.xml`, data: encoder.encode(drawingXml(placements)) });
    files.push({ name: `xl/drawings/_rels/drawing${index}.xml.rels`, data: encoder.encode(relationshipsXml(mediaRelationships)) });
    relationships = relationshipsXml([{ id: "rId1", type: "drawing", target: `../drawings/drawing${index}.xml` }]);
    drawingReference = '<drawing r:id="rId1"/>';
  }
  const selected = index === 1 ? ' tabSelected="1"' : "";
  const xml = `${XML_DECLARATION}<worksheet xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><sheetViews><sheetView workbookViewId="0"${selected}/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${columns}</cols><sheetData>${rowsXml.join("")}</sheetData>${validationXml}<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>${drawingReference}</worksheet>`;
  return { xml, files, relationships };
}

function choicesSheetXml(columns: readonly (readonly string[])[]): string {
  const height = Math.max(...columns.map((column) => column.length));
  const rows: string[] = [];
  for (let rowIndex = 0; rowIndex < height; rowIndex++) {
    const cells = columns.map((column, cellIndex) =>
      column[rowIndex] === undefined ? "" : cellXml(`${columnLetter(cellIndex)}${rowIndex + 1}`, "value", column[rowIndex]),
    );
    rows.push(`<row r="${rowIndex + 1}">${cells.join("")}</row>`);
  }
  return `${XML_DECLARATION}<worksheet xmlns="${MAIN_NS}"><sheetData>${rows.join("")}</sheetData></worksheet>`;
}

const WORKSHEET_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml";

async function write(layout: QuickstartLayout): Promise<Uint8Array> {
  const sheets = sheetsOf(layout);
  const choices: ChoiceColumns = { references: new Map(), columns: [] };
  const encoder = new TextEncoder();
  const files: ZipFileInput[] = [];
  const overrides: string[] = [];
  const workbookRelationships: { id: string; type: string; target: string }[] = [];
  const sheetEntries: string[] = [];
  const mediaExtensions = new Set<string>();

  const addSheet = (number: number, xml: string, name: string, hidden: boolean): void => {
    files.push({ name: `xl/worksheets/sheet${number}.xml`, data: encoder.encode(xml) });
    overrides.push(`<Override PartName="/xl/worksheets/sheet${number}.xml" ContentType="${WORKSHEET_TYPE}"/>`);
    workbookRelationships.push({ id: `rId${number}`, type: "worksheet", target: `worksheets/sheet${number}.xml` });
    sheetEntries.push(`<sheet name="${escapeXml(name)}" sheetId="${number}"${hidden ? ' state="hidden"' : ""} r:id="rId${number}"/>`);
  };

  for (const [offset, sheet] of sheets.entries()) {
    const number = offset + 1;
    const built = await buildSheet(sheet, number, choices);
    addSheet(number, built.xml, sheet.name, false);
    if (built.relationships) files.push({ name: `xl/worksheets/_rels/sheet${number}.xml.rels`, data: encoder.encode(built.relationships) });
    for (const file of built.files) {
      files.push(file);
      if (file.name.startsWith("xl/media/")) mediaExtensions.add(file.name.endsWith(".png") ? "png" : "jpeg");
      if (/^xl\/drawings\/drawing[0-9]+\.xml$/.test(file.name)) {
        overrides.push(`<Override PartName="/${file.name}" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
      }
    }
  }
  if (choices.columns.length > 0) addSheet(sheets.length + 1, choicesSheetXml(choices.columns), CHOICES_SHEET, true);
  workbookRelationships.push({ id: "rIdStyles", type: "styles", target: "styles.xml" });

  const defaults = [...mediaExtensions].map((extension) => `<Default Extension="${extension}" ContentType="image/${extension}"/>`).join("");
  const contentTypes = `${XML_DECLARATION}<Types xmlns="${CONTENT_TYPES_NS}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${defaults}<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${overrides.join("")}</Types>`;
  const workbook = `${XML_DECLARATION}<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheetEntries.join("")}</sheets></workbook>`;
  return writeZip([
    { name: "[Content_Types].xml", data: encoder.encode(contentTypes) },
    { name: "_rels/.rels", data: encoder.encode(relationshipsXml([{ id: "rId1", type: "officeDocument", target: "xl/workbook.xml" }])) },
    { name: "xl/workbook.xml", data: encoder.encode(workbook) },
    { name: "xl/_rels/workbook.xml.rels", data: encoder.encode(relationshipsXml(workbookRelationships)) },
    { name: "xl/styles.xml", data: encoder.encode(STYLES_XML) },
    ...files,
  ]);
}

// ---------------------------------------------------------------------------------------------------------
// Reading

const BUILT_IN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;
const LAST_SERIAL = 2_958_465;

function looksLikeDateFormat(code: string): boolean {
  const stripped = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
  return /[dmyhs]/i.test(stripped) && !/general/i.test(stripped);
}

/** The ISO date of an Excel serial number (1900 date system), or `null` when it is not a plausible date. */
export function isoDateOfSerial(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > LAST_SERIAL) return null;
  return new Date(EXCEL_EPOCH_UTC + Math.floor(serial) * DAY_MS).toISOString().slice(0, 10);
}

function dateStyles(opened: OpenedPackage): Set<number> {
  const indexes = new Set<number>();
  if (!opened.zip.has("xl/styles.xml")) return indexes;
  const styles = opened.readXml("xl/styles.xml");
  const customFormats = new Map<number, string>();
  for (const format of kids(kid(styles, "numFmts"), "numFmt")) {
    customFormats.set(Number(attr(format, "numFmtId")), attr(format, "formatCode") ?? "");
  }
  for (const [index, xf] of kids(kid(styles, "cellXfs"), "xf").entries()) {
    const id = Number(attr(xf, "numFmtId") ?? 0);
    const code = customFormats.get(id);
    if (code !== undefined ? looksLikeDateFormat(code) : BUILT_IN_DATE_FORMATS.has(id)) indexes.add(index);
  }
  return indexes;
}

/** The text of a shared or inline string item: its `t` children and the `t` of its rich runs, not the phonetics. */
function stringItemText(item: ElementNode): string {
  let text = "";
  for (const child of kids(item)) {
    const name = child.name.slice(child.name.indexOf(":") + 1);
    if (name === "t") text += textOf(child);
    else if (name === "r") for (const part of kids(child, "t")) text += textOf(part);
  }
  return unprotectEscapes(text);
}

function sharedStrings(opened: OpenedPackage): string[] {
  if (!opened.zip.has("xl/sharedStrings.xml")) return [];
  return kids(opened.readXml("xl/sharedStrings.xml"), "si").map(stringItemText);
}

type SheetRef = { name: string; part: string };

function visibleSheets(opened: OpenedPackage): SheetRef[] {
  const workbook = opened.readXml("xl/workbook.xml");
  const relationships = opened.relationshipsOf("xl/workbook.xml");
  const refs: SheetRef[] = [];
  for (const sheet of kids(kid(workbook, "sheets"), "sheet")) {
    const state = attr(sheet, "state");
    if (state === "hidden" || state === "veryHidden") continue;
    const relationship = relationships.get(sheet.attributes["r:id"] ?? attr(sheet, "id") ?? "");
    if (!relationship || relationship.external || !opened.zip.has(relationship.target)) continue;
    refs.push({ name: attr(sheet, "name") ?? "", part: relationship.target });
  }
  return refs;
}

/** The zero-based column and the row number of a cell reference such as `C12`. */
function splitReference(reference: string): { column: number; row: number } | null {
  const match = /^([A-Za-z]{1,3})([0-9]{1,7})$/.exec(reference);
  return match ? { column: columnIndex(match[1]), row: Number(match[2]) } : null;
}

type SheetState = {
  strings: string[];
  dateStyleIndexes: Set<number>;
  problems: QuickstartProblem[];
  sheet: string;
  formulaSeen: boolean;
  dateSeen: boolean;
};

function cellText(cell: ElementNode, state: SheetState, location: QuickstartLocation): string {
  const type = attr(cell, "t") ?? "n";
  const valueNode = kid(cell, "v");
  const value = valueNode ? textOf(valueNode) : "";
  if (kid(cell, "f") && !state.formulaSeen) {
    state.formulaSeen = true;
    state.problems.push(warning("formula_value", ui("Το κελί περιέχει τύπο· χρησιμοποιήθηκε η τελευταία τιμή που υπολογίστηκε."), location));
  }
  if (type === "inlineStr") {
    const inline = kid(cell, "is");
    return inline ? stringItemText(inline) : "";
  }
  if (type === "s") return state.strings[Number(value)] ?? "";
  if (type === "str") return unprotectEscapes(value);
  if (type === "b") return value === "1" ? "true" : "false";
  if (type === "e" || value === "") return "";
  if (!state.dateStyleIndexes.has(Number(attr(cell, "s") ?? 0))) return value;
  const iso = isoDateOfSerial(Number(value));
  if (!iso) return value;
  if (!state.dateSeen) {
    state.dateSeen = true;
    state.problems.push(warning("invalid_value", ui("Ένα κελί ημερομηνίας μετατράπηκε σε ημερομηνία (ΕΕΕΕ-ΜΜ-ΗΗ)."), location));
  }
  return iso;
}

function readSheetRows(sheetXml: ElementNode, state: SheetState, deadline: number): GridRow[] {
  const rows: GridRow[] = [];
  let seen = 0;
  for (const row of kids(kid(sheetXml, "sheetData"), "row")) {
    if (++seen % DEADLINE_CHECK_EVERY_ROWS === 0) checkDeadline(deadline, FORMAT);
    const rowNumber = Number(attr(row, "r") ?? seen);
    const cells: string[] = [];
    let nextColumn = 0;
    for (const cell of kids(row, "c")) {
      const reference = splitReference(attr(cell, "r") ?? "");
      const column = reference ? reference.column : nextColumn;
      nextColumn = column + 1;
      if (column >= QUICKSTART_LIMITS.maxColumns) continue;
      const location: QuickstartLocation = { format: FORMAT, sheet: state.sheet, row: rowNumber, column: columnLetter(column) };
      const text = cellText(cell, state, location);
      if (text !== "") cells[column] = text;
    }
    if (!cells.some((text) => text !== undefined)) continue;
    if (rowNumber > QUICKSTART_LIMITS.maxRows) {
      throw refusal("too_many_rows", ui("Το αρχείο έχει περισσότερες από {limit} γραμμές.", { limit: QUICKSTART_LIMITS.maxRows }), {
        format: FORMAT,
        sheet: state.sheet,
        row: rowNumber,
      });
    }
    rows.push({ row: rowNumber, cells: Array.from(cells, (text) => text ?? "") });
  }
  return rows;
}

/** The pictures a sheet's drawing anchors: the row (1-based) and the image bytes. */
function picturesOfSheet(opened: OpenedPackage, sheet: SheetRef, sheetXml: ElementNode, problems: QuickstartProblem[], deadline: number): FoundPicture[] {
  const drawingReference = kid(sheetXml, "drawing");
  if (!drawingReference) return [];
  const drawing = opened.relationshipsOf(sheet.part).get(attr(drawingReference, "id") ?? "");
  if (!drawing || drawing.external || !opened.zip.has(drawing.target)) return [];
  const drawingXml = opened.readXml(drawing.target);
  const relationships = opened.relationshipsOf(drawing.target);
  const found: FoundPicture[] = [];
  for (const [index, anchor] of kids(drawingXml).entries()) {
    if (index % DEADLINE_CHECK_EVERY_PICTURES === 0) checkDeadline(deadline, FORMAT);
    if (found.length > QUICKSTART_LIMITS.maxPhotos) break; // one past the cap is enough for the merge to refuse
    const rowNode = kid(kid(anchor, "from"), "row");
    const blip = descendant(anchor, "blip");
    if (!rowNode || !blip) continue;
    const location: QuickstartLocation = { format: FORMAT, sheet: sheet.name, row: Number(textOf(rowNode)) + 1 };
    const relationship = relationships.get(attr(blip, "embed") ?? "");
    if (!relationship || relationship.external || !opened.zip.has(relationship.target)) {
      problems.push(warning("photo_unreadable", ui("Μια εικόνα του αρχείου δεν αντιστοιχεί σε πεδίο φωτογραφίας ή δεν διαβάζεται."), location));
      continue;
    }
    found.push({ row: location.row ?? 0, bytes: opened.zip.read(relationship.target), location });
  }
  return found;
}

async function read(bytes: Uint8Array, context: ReadContext): Promise<{ entries: RawEntry[]; photos: RawPhoto[]; problems: QuickstartProblem[] }> {
  const opened = openPackage(bytes, FORMAT, context.deadline);
  requireMainPart(opened, FORMAT, "xl/workbook.xml", "spreadsheetml.sheet.main");
  // The package adds its own warnings (external links) to this same list while the parts are read.
  const problems = opened.problems;
  const strings = sharedStrings(opened);
  const dateStyleIndexes = dateStyles(opened);
  const entries: RawEntry[] = [];
  const photos: RawPhoto[] = [];
  for (const sheet of visibleSheets(opened)) {
    checkDeadline(context.deadline, FORMAT);
    const sheetXml = opened.readXml(sheet.part);
    const state: SheetState = { strings, dateStyleIndexes, problems, sheet: sheet.name, formulaSeen: false, dateSeen: false };
    const grid = readGrid(readSheetRows(sheetXml, state, context.deadline), FORMAT, sheet.name, problems, context.deadline);
    entries.push(...grid.entries);
    photos.push(...attachPictures(grid, picturesOfSheet(opened, sheet, sheetXml, problems, context.deadline), problems, FORMAT, context.deadline));
  }
  return { entries, photos, problems };
}

export const XLSX_CODEC: QuickstartCodec = { format: FORMAT, write, read };
