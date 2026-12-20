/**
 * The OpenDocument text (.odt) codec (plan §4.1, D7). Same tables as Word; every value sits between a bookmark
 * pair `qs:key@locale`. Photos are not embedded (they travel in a zip).
 *
 * Read: the bookmark first, then the key cell, then the label (`label_match` warning). Tracked changes are not read.
 */
import {
  DEADLINE_CHECK_EVERY_TABLE_ROWS,
  kids,
  localName,
  readGrid,
  sheetsOf,
  tooManyRowsRefusal,
  XML_DECLARATION,
  type ElementNode,
  type GridRow,
  type Sheet,
  type SheetCell,
} from "./quickstart-ooxml";
import { bookmarkKeys, checkOdfContent, inlineText, MAXIMUM_DOCUMENT_TEXT, newTextBudget, ODF_NAMESPACES, odfCellText, odfPackage, odfText, ODT_MIME, openOdf, type TextBudget } from "./quickstart-odf";
import { checkDeadline, escapeXml, parseXmlSafe, rootElement } from "./quickstart-xml-safe";
import {
  QUICKSTART_LIMITS,
  type QuickstartCodec,
  type QuickstartLayout,
  type QuickstartProblem,
  type RawEntry,
  type RawPhoto,
  type ReadContext,
} from "./quickstart-types";

const FORMAT = "odt" as const;
const COLUMN_WIDTHS_CM = [3.0, 4.2, 5.6, 5.6, 0.8, 4.6, 3.4];
const HEADER_WIDTHS_CM = [3.0, 4.2, 5.6];

const AUTOMATIC_STYLES = `<office:automatic-styles>${[...COLUMN_WIDTHS_CM.entries()]
  .map(([index, width]) => `<style:style style:name="Col${index + 1}" style:family="table-column"><style:table-column-properties style:column-width="${width}cm"/></style:style>`)
  .join("")}<style:style style:name="Tbl" style:family="table"><style:table-properties table:align="left"/></style:style>${[
  ["CellPlain", "#ffffff"],
  ["CellKey", "#eeeeee"],
  ["CellValue", "#fff8e1"],
  ["CellLocked", "#eeeeee"],
  ["CellHead", "#d9e2f3"],
]
  .map(([name, color]) => `<style:style style:name="${name}" style:family="table-cell"><style:table-cell-properties fo:background-color="${color}" fo:padding="0.1cm" fo:border="0.5pt solid #bbbbbb"/></style:style>`)
  .join("")}<style:style style:name="PTitle" style:family="paragraph"><style:text-properties fo:font-size="20pt" fo:font-weight="bold"/></style:style><style:style style:name="PBold" style:family="paragraph"><style:text-properties fo:font-weight="bold"/></style:style><style:style style:name="PSmall" style:family="paragraph"><style:text-properties fo:font-size="8pt" fo:color="#666666"/></style:style><style:style style:name="PSmallItalic" style:family="paragraph"><style:text-properties fo:font-size="8pt" fo:color="#666666" fo:font-style="italic"/></style:style><style:style style:name="PH1" style:family="paragraph"><style:text-properties fo:font-size="16pt" fo:font-weight="bold" fo:color="#1f3864"/></style:style><style:style style:name="PH2" style:family="paragraph"><style:text-properties fo:font-size="13pt" fo:font-weight="bold" fo:color="#2f5496"/></style:style></office:automatic-styles>`;

function paragraph(text: string, style?: string): string {
  return `<text:p${style ? ` text:style-name="${style}"` : ""}>${odfText(text)}</text:p>`;
}

function plainCell(text: string, style: string, paragraphStyle: string): string {
  return `<table:table-cell table:style-name="${style}" office:value-type="string">${paragraph(text, paragraphStyle)}</table:table-cell>`;
}

function valueCell(cell: SheetCell, bookmark: string): string {
  const style = cell.style === "valueLocked" ? "CellLocked" : "CellValue";
  const name = escapeXml(bookmark);
  const inner = `<text:bookmark-start text:name="${name}"/>${odfText(cell.text)}<text:bookmark-end text:name="${name}"/>`;
  return `<table:table-cell table:style-name="${style}" office:value-type="string"><text:p>${inner}</text:p></table:table-cell>`;
}

function tableXml(sheet: Sheet, index: number): string {
  const isHeaderTable = sheet.rows.some((row) => row.kind === "data" && row.cells.length === 3);
  const widths = isHeaderTable ? HEADER_WIDTHS_CM : COLUMN_WIDTHS_CM;
  const columns = widths.map((_, position) => `<table:table-column table:style-name="Col${position + 1}"/>`).join("");
  const rows: string[] = [];
  for (const row of sheet.rows) {
    if (row.kind === "header") {
      const cells = row.cells.slice(0, widths.length).map((cell) => plainCell(cell.text, "CellHead", "PBold")).join("");
      rows.push(`<table:table-header-rows><table:table-row>${cells}</table:table-row></table:table-header-rows>`);
      continue;
    }
    if (row.kind !== "data" || row.key === undefined) continue;
    const key = row.key;
    const cells = row.cells.map((cell, position) => {
      if (cell.style === "key") return plainCell(cell.text, "CellKey", "PSmall");
      if (cell.style === "label" || cell.style === "required") return plainCell(cell.text, "CellPlain", "PBold");
      if (cell.style === "help") return plainCell(cell.text, "CellPlain", "PSmall");
      if (cell.style === "example") return plainCell(cell.text, "CellPlain", "PSmallItalic");
      const bookmark = row.cells.length === 3 ? `qs:${key}` : `qs:${key}@${position === 2 ? "el" : "en"}`;
      return valueCell(cell, bookmark);
    });
    rows.push(`<table:table-row>${cells.join("")}</table:table-row>`);
  }
  return `<table:table table:name="T${index}" table:style-name="Tbl">${columns}${rows.join("")}</table:table>`;
}

function write(layout: QuickstartLayout): Promise<Uint8Array> {
  const sheets = sheetsOf(layout);
  const body: string[] = [paragraph(layout.title, "PTitle")];
  for (const line of layout.instructions) body.push(paragraph(line));
  let tableNumber = 1;
  const [instructionsSheet, ...groupSheets] = sheets;
  body.push(tableXml(instructionsSheet, tableNumber++), paragraph(""));
  for (const [groupIndex, sheet] of groupSheets.entries()) {
    const group = layout.groups[groupIndex];
    body.push(`<text:h text:outline-level="1"><text:span>${odfText(group.title)}</text:span></text:h>`);
    if (group.intro) body.push(paragraph(group.intro));
    const header = sheet.rows.find((row) => row.kind === "header");
    let current: Sheet = { name: sheet.name, rows: header ? [header] : [] };
    const flush = (): void => {
      if (current.rows.some((row) => row.kind === "data")) body.push(tableXml(current, tableNumber++), paragraph(""));
    };
    for (const row of sheet.rows) {
      if (row.kind === "title" || row.kind === "header") continue;
      if (row.kind === "section" || row.kind === "note") {
        flush();
        body.push(row.kind === "section" ? `<text:h text:outline-level="2">${odfText(row.cells[1]?.text ?? "")}</text:h>` : paragraph(row.cells[1]?.text ?? ""));
        current = { name: sheet.name, rows: header ? [header] : [] };
        continue;
      }
      current.rows.push(row);
    }
    flush();
  }
  const content = `${XML_DECLARATION}<office:document-content ${ODF_NAMESPACES} office:version="1.3">${AUTOMATIC_STYLES}<office:body><office:text>${body.join("")}</office:text></office:body></office:document-content>`;
  return Promise.resolve(odfPackage(ODT_MIME, content, true));
}

// ---------------------------------------------------------------------------------------------------------
// Reading

function rowsOfTable(table: ElementNode): ElementNode[] {
  const rows: ElementNode[] = [];
  for (const child of kids(table)) {
    const name = localName(child.name);
    if (name === "table-row") rows.push(child);
    else if (name === "table-header-rows" || name === "table-row-group" || name === "table-rows") rows.push(...rowsOfTable(child));
  }
  return rows;
}

function readTable(table: ElementNode, deadline: number, textBudget: TextBudget): GridRow[] {
  const rows: GridRow[] = [];
  let rowNumber = 0;
  for (const row of rowsOfTable(table)) {
    rowNumber += 1;
    if (rowNumber > QUICKSTART_LIMITS.maxRows) throw tooManyRowsRefusal(FORMAT, rowNumber);
    if (rowNumber % DEADLINE_CHECK_EVERY_TABLE_ROWS === 0) checkDeadline(deadline, FORMAT);
    const cells = kids(row).filter((cell) => ["table-cell", "covered-table-cell"].includes(localName(cell.name))).slice(0, QUICKSTART_LIMITS.maxColumns);
    const texts = cells.map((cell) => odfCellText(cell, textBudget));
    // Rule of D7: the bookmark names the row before the key cell does.
    const marked = cells.flatMap(bookmarkKeys);
    if (marked.length > 0 && texts.length > 0) texts[0] = marked[0];
    rows.push({ row: rowNumber, cells: texts });
  }
  return rows;
}

async function read(bytes: Uint8Array, context: ReadContext): Promise<{ entries: RawEntry[]; photos: RawPhoto[]; problems: QuickstartProblem[] }> {
  const opened = openOdf(bytes, FORMAT, ODT_MIME, context.deadline);
  const content = rootElement(parseXmlSafe(opened.readText("content.xml"), { format: FORMAT, deadline: context.deadline }), FORMAT);
  checkOdfContent(opened, content, FORMAT);
  const problems = opened.problems;
  const entries: RawEntry[] = [];
  const textBudget = newTextBudget(MAXIMUM_DOCUMENT_TEXT, "odt");
  let heading: string | undefined;

  const walk = (node: ElementNode): void => {
    for (const child of kids(node)) {
      checkDeadline(context.deadline, FORMAT);
      const name = localName(child.name);
      if (name === "h") {
        heading = inlineText(child, undefined, textBudget).trim() || heading;
      } else if (name === "table") {
        const grid = readGrid(readTable(child, context.deadline, textBudget), FORMAT, undefined, problems, context.deadline);
        for (const entry of grid.entries) entry.location = { ...entry.location, ...(heading ? { heading } : {}) };
        entries.push(...grid.entries);
      } else if (name === "section" || name === "text" || name === "body") {
        walk(child);
      }
    }
  };
  const body = kids(content, "body")[0];
  walk(kids(body, "text")[0] ?? content);
  return { entries, photos: [], problems };
}

export const ODT_CODEC: QuickstartCodec = { format: FORMAT, write, read };
