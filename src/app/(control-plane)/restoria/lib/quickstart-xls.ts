/**
 * The Excel 97 (.xls, BIFF8) codec (plan §4.1, D6). SheetJS CE 0.20.3 is used here and nowhere else.
 *
 * What BIFF8 through SheetJS CE cannot do, measured (`quickstart-xls.test.ts`): no hidden column survives a
 * read-back, so the key column stays visible under its header «Κλειδί — μην το αλλάξετε»; no drop-down lists and no
 * pictures, so the allowed values are written after the help text and checked on import, and photos travel in a zip.
 *
 * Write: the same sheets as the other spreadsheet formats, every cell a string (`t:"s"`). Read: the OLE signature is
 * checked, a workbook with VBA (`bookVBA`) is refused, formulas are never evaluated (the cached value is used, with
 * a `formula_value` warning), numbers read as the cell's own text, and dates behind a date format become ISO dates.
 */
import * as XLSX from "xlsx";
import { ui } from "@/lib/ui-text";
import { columnLetter, COLUMN_COUNT, readGrid, sheetsOf, wordFor, type GridRow, type Sheet, type SheetCell } from "./quickstart-ooxml";
import { isoDateOfSerial } from "./quickstart-xlsx";
import { checkDeadline, refusal, warning } from "./quickstart-xml-safe";
import {
  QUICKSTART_LIMITS,
  type QuickstartCodec,
  type QuickstartLayout,
  type QuickstartLocation,
  type QuickstartProblem,
  type QuickstartRefusal,
  type RawEntry,
  type RawPhoto,
  type ReadContext,
} from "./quickstart-types";

const FORMAT = "xls" as const;
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const EXTRA_ROWS_READ = 10;
const COLUMN_WIDTHS = [26, 30, 42, 42, 4, 48, 36];
const ALLOWED_VALUES = { el: "Επιτρεπτές τιμές", en: "Allowed values" };
/**
 * The longest text one .xls cell takes here, measured on SheetJS CE 0.20.3: without the shared string table
 * (`bookSST`) every text is cut at 255 characters; with it a text of about 4 110 characters is the most before its
 * writer hangs (a string record that needs a CONTINUE record). A value past it is refused, a help text is shortened.
 */
export const XLS_MAX_CELL_TEXT = 4000;

function isValueCell(cell: SheetCell): boolean {
  return cell.style === "value" || cell.style === "valueLocked";
}

/** The first value too long for a cell, as the label of its row; help and example texts are shortened instead. */
function tooLongValue(sheets: readonly Sheet[]): string | null {
  for (const sheet of sheets) {
    for (const row of sheet.rows) {
      if (row.cells.some((cell) => isValueCell(cell) && cell.text.length > XLS_MAX_CELL_TEXT)) return row.cells[1]?.text || row.cells[0]?.text || "";
    }
  }
  return null;
}

/** The text of a help cell with the allowed values of its row added; any other cell keeps its own text. */
function textWithChoices(cell: SheetCell, rowCells: readonly SheetCell[], language: "el" | "en"): string {
  if (cell.style !== "help") return cell.text;
  const unique = [...new Set(rowCells.flatMap((candidate) => candidate.choices ?? []))];
  if (unique.length === 0) return cell.text;
  return `${cell.text}${cell.text ? "\n" : ""}${wordFor(language, ALLOWED_VALUES)}: ${unique.join(" | ")}`;
}

function sheetOf(sheet: Sheet, language: "el" | "en"): XLSX.WorkSheet {
  const worksheet: XLSX.WorkSheet = { "!data": [] } as unknown as XLSX.WorkSheet;
  const data: XLSX.CellObject[][] = [];
  for (const row of sheet.rows) {
    const cells: XLSX.CellObject[] = [];
    for (const [index, cell] of row.cells.entries()) {
      if (index >= COLUMN_COUNT) break;
      let text = textWithChoices(cell, row.cells, language);
      if (!isValueCell(cell) && text.length > XLS_MAX_CELL_TEXT) text = `${text.slice(0, XLS_MAX_CELL_TEXT - 1)}…`;
      if (text !== "") cells[index] = { t: "s", v: text };
    }
    data.push(cells);
  }
  worksheet["!data"] = data;
  worksheet["!ref"] = `A1:${columnLetter(COLUMN_COUNT - 1)}${Math.max(data.length, 1)}`;
  worksheet["!cols"] = COLUMN_WIDTHS.map((width) => ({ wch: width }));
  return worksheet;
}

function write(layout: QuickstartLayout): Promise<Uint8Array> {
  const sheets = sheetsOf(layout);
  const tooLong = tooLongValue(sheets);
  if (tooLong !== null) {
    return Promise.reject(refusal("too_long", ui("Το «{label}» έχει πάνω από {maximum} χαρακτήρες και δεν χωράει σε αρχείο .xls· διαλέξτε .xlsx ή .ods.", { label: tooLong, maximum: XLS_MAX_CELL_TEXT }), { format: FORMAT }));
  }
  const workbook = XLSX.utils.book_new();
  for (const sheet of sheets) XLSX.utils.book_append_sheet(workbook, sheetOf(sheet, layout.header.labels), sheet.name);
  // The shared string table keeps texts longer than 255 characters whole.
  const bytes = XLSX.write(workbook, { bookType: "biff8", type: "buffer", bookSST: true }) as Buffer;
  return Promise.resolve(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
}

function isOle(bytes: Uint8Array): boolean {
  return OLE_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

/** One cell as text. Exported for the test: SheetJS CE writes no BIFF8 formula, so a real formula file cannot be made. */
export function cellText(cell: XLSX.CellObject, state: { dateSeen: boolean; formulaSeen: boolean }, problems: QuickstartProblem[], location: QuickstartLocation): string {
  if (cell.f !== undefined && !state.formulaSeen) {
    state.formulaSeen = true;
    problems.push(warning("formula_value", ui("Το κελί περιέχει τύπο· χρησιμοποιήθηκε η τελευταία τιμή που υπολογίστηκε."), location));
  }
  if (cell.t === "e" || cell.v === undefined || cell.v === null) return "";
  if (cell.t === "b") return cell.v ? "true" : "false";
  if (cell.t === "n" && typeof cell.v === "number") {
    const isDate = typeof cell.z === "string" && Boolean(XLSX.SSF.is_date(cell.z));
    const iso = isDate ? isoDateOfSerial(cell.v) : null;
    if (iso) {
      if (!state.dateSeen) {
        state.dateSeen = true;
        problems.push(warning("invalid_value", ui("Ένα κελί ημερομηνίας μετατράπηκε σε ημερομηνία (ΕΕΕΕ-ΜΜ-ΗΗ)."), location));
      }
      return iso;
    }
    return cell.w ?? String(cell.v);
  }
  return String(cell.v);
}

function tooManyRows(sheet: string, row: number): QuickstartRefusal {
  return refusal("too_many_rows", ui("Το αρχείο έχει περισσότερες από {limit} γραμμές.", { limit: QUICKSTART_LIMITS.maxRows }), { format: FORMAT, sheet, row });
}

/** The non-empty cell texts of one sheet row by column (a sparse array); cells past the column limit are left out. */
function textsOfRow(cells: XLSX.CellObject[], rowIndex: number, sheet: string, state: { dateSeen: boolean; formulaSeen: boolean }, problems: QuickstartProblem[]): string[] {
  const texts: string[] = [];
  for (const [columnIndex, cell] of cells.entries()) {
    if (!cell || columnIndex >= QUICKSTART_LIMITS.maxColumns) continue;
    const text = cellText(cell, state, problems, { format: FORMAT, sheet, row: rowIndex + 1, column: columnLetter(columnIndex) });
    if (text !== "") texts[columnIndex] = text;
  }
  return texts;
}

async function read(bytes: Uint8Array, context: ReadContext): Promise<{ entries: RawEntry[]; photos: RawPhoto[]; problems: QuickstartProblem[] }> {
  if (!isOle(bytes)) throw refusal("wrong_format", ui("Το αρχείο δεν είναι έγγραφο της μορφής {format}.", { format: "XLS" }), { format: FORMAT });
  checkDeadline(context.deadline, FORMAT);
  let workbook: XLSX.WorkBook;
  try {
    // `cellFormula` only marks formula cells so they can be warned about; nothing is ever evaluated.
    workbook = XLSX.read(bytes, {
      type: "buffer",
      cellFormula: true,
      cellNF: true,
      cellHTML: false,
      bookVBA: true,
      dense: true,
      sheetRows: QUICKSTART_LIMITS.maxRows + EXTRA_ROWS_READ,
    });
  } catch {
    throw refusal("bad_syntax", ui("Το αρχείο xls είναι κατεστραμμένο ή δεν διαβάζεται."), { format: FORMAT });
  }
  if (workbook.vbaraw) throw refusal("macro", ui("Το αρχείο περιέχει μακροεντολές και δεν ανοίγει."), { format: FORMAT });
  const problems: QuickstartProblem[] = [];
  const entries: RawEntry[] = [];
  for (const [index, name] of workbook.SheetNames.entries()) {
    checkDeadline(context.deadline, FORMAT);
    if ((workbook.Workbook?.Sheets?.[index]?.Hidden ?? 0) !== 0) continue;
    // SheetJS cuts a sheet at `sheetRows` and keeps the full extent in `!fullref`: a cut must never be silent.
    const fullReference = workbook.Sheets[name]["!fullref"];
    if (fullReference !== undefined) throw tooManyRows(name, XLSX.utils.decode_range(fullReference).e.r + 1);
    const data = (workbook.Sheets[name] as unknown as { "!data"?: XLSX.CellObject[][] })["!data"] ?? [];
    const state = { dateSeen: false, formulaSeen: false };
    const rows: GridRow[] = [];
    for (const [rowIndex, cells] of data.entries()) {
      if (!cells) continue;
      const texts = textsOfRow(cells, rowIndex, name, state, problems);
      if (!texts.some((text) => text !== undefined)) continue;
      if (rowIndex + 1 > QUICKSTART_LIMITS.maxRows) throw tooManyRows(name, rowIndex + 1);
      rows.push({ row: rowIndex + 1, cells: Array.from(texts, (text) => text ?? "") });
    }
    entries.push(...readGrid(rows, FORMAT, name, problems, context.deadline).entries);
  }
  return { entries, photos: [], problems };
}

export const XLS_CODEC: QuickstartCodec = { format: FORMAT, write, read };
