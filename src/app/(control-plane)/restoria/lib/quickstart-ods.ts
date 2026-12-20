/**
 * The OpenDocument spreadsheet (.ods) codec (plan §4.1). Same sheets as Excel: «Οδηγίες», one sheet per group, the
 * key column collapsed, every cell a string (`office:value-type="string"`), choices as `content-validations`.
 * Photos are not embedded (they travel in a zip).
 *
 * Read: `number-rows-repeated` and `number-columns-repeated` are arithmetic, never allocation: an empty run of a
 * million rows costs nothing, a repeated row with content is counted against the row cap. Formula cells give their
 * cached value and a `formula_value` warning. Hidden tables are skipped: a table whose `table:style-name` is an
 * automatic table style with `style:table-properties table:display="false"`.
 */
import { ui } from "@/lib/ui-text";
import {
  attr,
  columnLetter,
  kids,
  localName,
  readGrid,
  sheetsOf,
  XML_DECLARATION,
  type ElementNode,
  type GridRow,
  type SheetCellStyle,
} from "./quickstart-ooxml";
import { checkOdfContent, MAXIMUM_DOCUMENT_TEXT, newTextBudget, ODF_NAMESPACES, odfCellText, odfPackage, odfText, ODS_MIME, openOdf, type TextBudget } from "./quickstart-odf";
import { checkDeadline, escapeXml, parseXmlSafe, refusal, rootElement, warning } from "./quickstart-xml-safe";
import {
  QUICKSTART_LIMITS,
  type QuickstartCodec,
  type QuickstartLayout,
  type QuickstartLocation,
  type QuickstartProblem,
  type RawEntry,
  type RawPhoto,
  type ReadContext,
} from "./quickstart-types";

const FORMAT = "ods" as const;
const COLUMN_WIDTHS_CM = [4.6, 5.3, 7.4, 7.4, 0.8, 8.4, 6.4];
const DEADLINE_CHECK_EVERY_ROWS = 256;
const MAXIMUM_ROW_REPEAT = 1_048_576;

const CELL_STYLE: Record<SheetCellStyle, [string, string]> = {
  key: ["CellKey", "#eeeeee"],
  label: ["CellLabel", "#ffffff"],
  value: ["CellValue", "#fff8e1"],
  valueLocked: ["CellLocked", "#eeeeee"],
  help: ["CellHelp", "#ffffff"],
  example: ["CellExample", "#ffffff"],
  head: ["CellHead", "#d9e2f3"],
  title: ["CellTitle", "#ffffff"],
  section: ["CellSection", "#ffffff"],
  note: ["CellNote", "#ffffff"],
  required: ["CellRequired", "#ffffff"],
};

const AUTOMATIC_STYLES = `<office:automatic-styles>${COLUMN_WIDTHS_CM.map(
  (width, index) => `<style:style style:name="Col${index + 1}" style:family="table-column"><style:table-column-properties style:column-width="${width}cm"/></style:style>`,
).join("")}${Object.values(CELL_STYLE)
  .map(([name, color]) => {
    const bold = ["CellLabel", "CellHead", "CellTitle", "CellSection", "CellRequired"].includes(name) ? ' fo:font-weight="bold"' : "";
    const small = ["CellHelp", "CellExample", "CellKey"].includes(name) ? ' fo:font-size="8pt" fo:color="#666666"' : "";
    const big = name === "CellTitle" ? ' fo:font-size="14pt"' : "";
    const border = ["CellTitle", "CellSection", "CellNote"].includes(name) ? "" : ' fo:border="0.5pt solid #bbbbbb"';
    return `<style:style style:name="${name}" style:family="table-cell"><style:table-cell-properties fo:background-color="${color}" fo:wrap-option="wrap" style:vertical-align="top"${border}/><style:text-properties${bold}${small}${big}/></style:style>`;
  })
  .join("")}</office:automatic-styles>`;

function quoted(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function write(layout: QuickstartLayout): Promise<Uint8Array> {
  const sheets = sheetsOf(layout);
  const validations = new Map<string, string>();
  const nameOf = (choices: readonly string[]): string => {
    const id = JSON.stringify(choices);
    let name = validations.get(id);
    if (!name) {
      name = `val${validations.size + 1}`;
      validations.set(id, name);
    }
    return name;
  };
  const tables = sheets.map((sheet) => {
    const columns = COLUMN_WIDTHS_CM.map((_, index) => `<table:table-column table:style-name="Col${index + 1}"${index === 0 ? ' table:visibility="collapse"' : ""}/>`).join("");
    const rows = sheet.rows.map((row) => {
      const cells = row.cells.map((cell) => {
        const [style] = CELL_STYLE[cell.style];
        const validation = cell.choices && cell.choices.length > 0 && cell.style !== "valueLocked" ? ` table:content-validation-name="${nameOf(cell.choices)}"` : "";
        if (cell.text === "") return `<table:table-cell table:style-name="${style}"${validation}/>`;
        return `<table:table-cell table:style-name="${style}"${validation} office:value-type="string"><text:p>${odfText(cell.text)}</text:p></table:table-cell>`;
      });
      return `<table:table-row>${cells.join("")}</table:table-row>`;
    });
    return `<table:table table:name="${escapeXml(sheet.name)}">${columns}${rows.join("")}</table:table>`;
  });
  const validationXml =
    validations.size > 0
      ? `<table:content-validations>${[...validations.entries()]
          .map(([id, name]) => {
            const list = (JSON.parse(id) as string[]).map(quoted).join(";");
            return `<table:content-validation table:name="${name}" table:condition="${escapeXml(`of:cell-content-is-in-list(${list})`)}" table:allow-empty-cell="true" table:display-list="unsorted"><table:error-message table:display="true" table:message-type="stop"/></table:content-validation>`;
          })
          .join("")}</table:content-validations>`
      : "";
  const content = `${XML_DECLARATION}<office:document-content ${ODF_NAMESPACES} office:version="1.3">${AUTOMATIC_STYLES}<office:body><office:spreadsheet>${validationXml}${tables.join("")}</office:spreadsheet></office:body></office:document-content>`;
  return Promise.resolve(odfPackage(ODS_MIME, content));
}

// ---------------------------------------------------------------------------------------------------------
// Reading

function repeatOf(node: ElementNode, name: string): number {
  const value = Number(attr(node, name) ?? 1);
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}

/** The text of one cell by its value type; `null` when the cell is empty. */
function cellValue(cell: ElementNode, textBudget: TextBudget): string {
  const type = attr(cell, "value-type");
  if (type === "float" || type === "percentage" || type === "currency") return attr(cell, "value") ?? odfCellText(cell, textBudget);
  if (type === "boolean") return attr(cell, "boolean-value") === "true" ? "true" : "false";
  if (type === "date") return (attr(cell, "date-value") ?? "").replace(/T00:00:00(\.0+)?$/, "");
  if (type === "time") return attr(cell, "time-value") ?? odfCellText(cell, textBudget);
  return attr(cell, "string-value") ?? odfCellText(cell, textBudget);
}

function tooMany(what: "rows" | "columns", sheet: string, row?: number): Error {
  const message =
    what === "rows"
      ? ui("Το αρχείο έχει περισσότερες από {limit} γραμμές.", { limit: QUICKSTART_LIMITS.maxRows })
      : ui("Το αρχείο έχει περισσότερες από {limit} στήλες.", { limit: QUICKSTART_LIMITS.maxColumns });
  return refusal("too_many_rows", message, { format: FORMAT, sheet, ...(row !== undefined ? { row } : {}) });
}

function rowsOfTable(table: ElementNode): ElementNode[] {
  const rows: ElementNode[] = [];
  for (const child of kids(table)) {
    const name = localName(child.name);
    if (name === "table-row") rows.push(child);
    else if (name === "table-header-rows" || name === "table-row-group" || name === "table-rows") rows.push(...rowsOfTable(child));
  }
  return rows;
}

/** The cell texts of one row by column (a sparse array); `formula.seen` makes the formula warning come once per sheet. */
function cellsOfRow(row: ElementNode, sheet: string, first: number, problems: QuickstartProblem[], textBudget: TextBudget, formula: { seen: boolean }): string[] {
  const cells: string[] = [];
  let columnIndex = 0;
  for (const cell of kids(row)) {
    const name = localName(cell.name);
    if (name !== "table-cell" && name !== "covered-table-cell") continue;
    const columnRepeat = Math.min(repeatOf(cell, "number-columns-repeated"), MAXIMUM_ROW_REPEAT);
    const text = name === "table-cell" ? cellValue(cell, textBudget).trim() : "";
    if (text !== "") {
      if (columnIndex + columnRepeat > QUICKSTART_LIMITS.maxColumns) throw tooMany("columns", sheet, first);
      for (let offset = 0; offset < columnRepeat; offset++) cells[columnIndex + offset] = text;
      if (attr(cell, "formula") !== undefined && !formula.seen) {
        formula.seen = true;
        const location: QuickstartLocation = { format: FORMAT, sheet, row: first, column: columnLetter(columnIndex) };
        problems.push(warning("formula_value", ui("Το κελί περιέχει τύπο· χρησιμοποιήθηκε η τελευταία τιμή που υπολογίστηκε."), location));
      }
    }
    columnIndex += columnRepeat;
  }
  return cells;
}

function readTable(table: ElementNode, sheet: string, problems: QuickstartProblem[], deadline: number, textBudget: TextBudget): GridRow[] {
  const rows: GridRow[] = [];
  let rowIndex = 0;
  const formula = { seen: false };
  let visited = 0;
  for (const row of rowsOfTable(table)) {
    if (++visited % DEADLINE_CHECK_EVERY_ROWS === 0) checkDeadline(deadline, FORMAT);
    const rowRepeat = Math.min(repeatOf(row, "number-rows-repeated"), MAXIMUM_ROW_REPEAT);
    const first = rowIndex + 1;
    const cells = cellsOfRow(row, sheet, first, problems, textBudget, formula);
    const hasContent = cells.some((text) => text !== undefined);
    if (hasContent) {
      if (first + rowRepeat - 1 > QUICKSTART_LIMITS.maxRows) throw tooMany("rows", sheet, first);
      const filled = Array.from(cells, (text) => text ?? "");
      for (let offset = 0; offset < rowRepeat; offset++) rows.push({ row: first + offset, cells: filled });
    }
    rowIndex += rowRepeat;
  }
  return rows;
}

/** Names of the automatic table styles that hide a sheet. */
function hiddenTableStyles(content: ElementNode): Set<string> {
  const hidden = new Set<string>();
  for (const style of kids(kids(content, "automatic-styles")[0], "style")) {
    if (attr(style, "family") !== "table") continue;
    if (kids(style, "table-properties").some((properties) => attr(properties, "display") === "false")) hidden.add(attr(style, "name") ?? "");
  }
  return hidden;
}

async function read(bytes: Uint8Array, context: ReadContext): Promise<{ entries: RawEntry[]; photos: RawPhoto[]; problems: QuickstartProblem[] }> {
  const opened = openOdf(bytes, FORMAT, ODS_MIME, context.deadline);
  const content = rootElement(parseXmlSafe(opened.readText("content.xml"), { format: FORMAT, deadline: context.deadline }), FORMAT);
  checkOdfContent(opened, content, FORMAT);
  const problems = opened.problems;
  const entries: RawEntry[] = [];
  const spreadsheet = kids(kids(content, "body")[0], "spreadsheet")[0];
  const hiddenStyles = hiddenTableStyles(content);
  const textBudget = newTextBudget(MAXIMUM_DOCUMENT_TEXT, "ods");
  for (const table of kids(spreadsheet, "table")) {
    checkDeadline(context.deadline, FORMAT);
    const styleName = attr(table, "style-name");
    if (styleName !== undefined && hiddenStyles.has(styleName)) continue;
    const name = attr(table, "name") ?? "";
    entries.push(...readGrid(readTable(table, name, problems, context.deadline, textBudget), FORMAT, name, problems, context.deadline).entries);
  }
  return { entries, photos: [], problems };
}

export const ODS_CODEC: QuickstartCodec = { format: FORMAT, write, read };
