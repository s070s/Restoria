/**
 * The csv and tsv codecs (RS-QUICKSTART-FILE, plan §4.1): a header row of columns «Κλειδί», «Πεδίο», «Τιμή (EL)»,
 * «Τιμή (EN)», «Υποχρεωτικό», «Οδηγία», «Παράδειγμα» (each ending in its machine id in square brackets), then one row
 * per field. csv is written with `;` (Greek Excel's list separator) and a UTF-8 byte-order mark, read with the
 * delimiter sniffed (`;`, `,` or a tab); tsv escapes tabs, line breaks and `\` as `\t`, `\n`, `\\`. Both guard the
 * spreadsheet formula risk (plan §4.3): a value that starts like a formula is written with a leading `'`, and exactly
 * one such `'` is taken off when read.
 */
import { decodeText } from "./quickstart-text-decode";
import { placedRows, rowText } from "./quickstart-layout";
import { currentLanguage, failedRead, refusal, say } from "./quickstart-model";
import {
  QUICKSTART_LIMITS,
  type QuickstartCodec,
  type QuickstartFormat,
  type QuickstartLayout,
  type QuickstartProblem,
  type RawEntry,
  type RawRead,
  type SiteLocale,
} from "./quickstart-types";

const FORMULA_START = new Set(["=", "+", "-", "@", "\t", "\r"]);

/** Whether the value, after any leading apostrophes, starts like a formula (so a guarded value and its look-alike are told apart). */
function startsLikeFormula(value: string): boolean {
  return FORMULA_START.has(value.replace(/^'+/, "")[0]);
}

/** `value` safe to open in a spreadsheet: a leading `'` when it starts like a formula (or like an already guarded one). */
export function guardFormula(value: string): string {
  return startsLikeFormula(value) ? `'${value}` : value;
}

/** `value` as written by `guardFormula` back to what it was: exactly one leading `'` in front of a formula start goes. */
export function unguardFormula(value: string): string {
  return value[0] === "'" && startsLikeFormula(value) ? value.slice(1) : value;
}

const COLUMN_IDS = ["key", "label", "el", "en", "required", "help", "example"] as const;
type ColumnId = (typeof COLUMN_IDS)[number];

/** The table of the file: the column header row, the instruction rows, the header rows and the data rows, as written text. */
function tableOf(layout: QuickstartLayout): string[][] {
  const { columns } = layout;
  const rows: string[][] = [[columns.key, columns.label, columns.values.el, columns.values.en, columns.required, columns.help, columns.example]];
  // The instructions are rows with an empty key cell, in the «Πεδίο» column: the reader skips a row with no key.
  for (const line of layout.instructions) rows.push(["", line, "", "", "", "", ""]);
  for (const header of layout.headerRows) rows.push([header.key, header.label, header.text, "", "", "", ""]);
  for (const { row } of placedRows(layout)) {
    rows.push([row.key, row.label, rowText(row, "el"), rowText(row, "en"), row.required ? layout.words.yes : "", row.help, row.example].map((cell, index) => (index === 2 || index === 3 ? guardFormula(cell) : cell)));
  }
  return rows;
}

// ---- csv ----

function quoteCsv(cell: string, delimiter: string): string {
  return /["\r\n]/.test(cell) || cell.includes(delimiter) || cell !== cell.trim() ? `"${cell.replace(/"/g, '""')}"` : cell;
}

/** Splits RFC 4180 text into rows of cells, with the line each row starts on; `onRow` may stop the walk by returning a problem. */
export function parseDelimited(text: string, delimiter: string, quoted: boolean, onRow: (count: number, cells: number) => QuickstartProblem | null): { rows: { cells: string[]; line: number }[]; problem: QuickstartProblem | null } {
  const rows: { cells: string[]; line: number }[] = [];
  let cells: string[] = [];
  let cell = "";
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;
  const endRow = (): QuickstartProblem | null => {
    cells.push(cell);
    rows.push({ cells, line: rowLine });
    const problem = onRow(rows.length, cells.length);
    cells = [];
    cell = "";
    rowLine = line;
    return problem;
  };
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (inQuotes) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
        continue;
      }
      if (character === '"') {
        inQuotes = false;
        continue;
      }
      if (character === "\n") line += 1;
      cell += character;
      continue;
    }
    if (quoted && character === '"' && cell === "") inQuotes = true;
    else if (character === delimiter) {
      cells.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      line += 1;
      const problem = endRow();
      if (problem) return { rows, problem };
    } else cell += character;
  }
  if (cell !== "" || cells.length > 0) {
    const problem = endRow();
    if (problem) return { rows, problem };
  }
  return { rows, problem: null };
}

/** The delimiter of the first line (outside quotes): the one of `;`, `,` and a tab that occurs most; `;` on a tie. */
export function sniffDelimiter(text: string): string {
  const counts = new Map<string, number>([[";", 0], [",", 0], ["\t", 0]]);
  let inQuotes = false;
  for (const character of text) {
    if (character === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (character === "\n" || character === "\r")) break;
    else if (!inQuotes && counts.has(character)) counts.set(character, (counts.get(character) ?? 0) + 1);
  }
  let best = ";";
  for (const [candidate, count] of counts) if (count > (counts.get(best) ?? 0)) best = candidate;
  return best;
}

function unescapeTab(cell: string): string {
  return cell.replace(/\\([\\tn])/g, (_whole, code: string) => (code === "t" ? "\t" : code === "n" ? "\n" : "\\"));
}

function escapeTab(cell: string): string {
  return cell.replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "");
}

const letterOf = (index: number): string => String.fromCharCode(65 + (index % 26));

/** Which column holds what: by the `[id]` the header cells end with, or by position when there is no header row. */
function columnMap(rows: readonly { cells: string[] }[]): { map: Partial<Record<ColumnId, number>>; headerRow: number } {
  for (let rowIndex = 0; rowIndex < Math.min(rows.length, 10); rowIndex += 1) {
    const map: Partial<Record<ColumnId, number>> = {};
    rows[rowIndex].cells.forEach((cell, index) => {
      const id = /\[(\w+)\]\s*$/.exec(cell)?.[1] as ColumnId | undefined;
      if (id && COLUMN_IDS.includes(id) && map[id] === undefined) map[id] = index;
    });
    if (map.key !== undefined && (map.el !== undefined || map.en !== undefined)) return { map, headerRow: rowIndex };
  }
  return { map: { key: 0, label: 1, el: 2, en: 3 }, headerRow: -1 };
}

function makeCodec(format: "csv" | "tsv"): QuickstartCodec {
  const isTsv = format === "tsv";
  return {
    format,
    async write(layout) {
      const delimiter = isTsv ? "\t" : ";";
      const lines = tableOf(layout).map((cells) => cells.map((cell) => (isTsv ? escapeTab(cell) : quoteCsv(cell, delimiter))).join(delimiter));
      return new TextEncoder().encode(`﻿${lines.join("\r\n")}\r\n`);
    },
    async read(bytes, context): Promise<RawRead> {
      const language = currentLanguage();
      const decoded = decodeText(bytes, format as QuickstartFormat, language);
      if (decoded.refused) return failedRead(decoded.problems);
      const delimiter = isTsv ? "\t" : sniffDelimiter(decoded.text);
      const limit = (count: number, cells: number): QuickstartProblem | null => {
        if (count > QUICKSTART_LIMITS.maxRows + 1 || cells > QUICKSTART_LIMITS.maxColumns) {
          return refusal(language, "too_many_rows", say(language, "Το αρχείο έχει πάνω από {rows} γραμμές ή {columns} στήλες.", { rows: QUICKSTART_LIMITS.maxRows, columns: QUICKSTART_LIMITS.maxColumns }), { location: { format, row: count } });
        }
        if (count % 500 === 0 && Date.now() > context.deadline) return refusal(language, "too_slow", say(language, "Το αρχείο άργησε πολύ να διαβαστεί."), { location: { format, row: count } });
        return null;
      };
      const { rows, problem } = parseDelimited(decoded.text, delimiter, !isTsv, limit);
      if (problem) return failedRead([...decoded.problems, problem]);
      const { map, headerRow } = columnMap(rows);
      const entries: RawEntry[] = [];
      rows.forEach(({ cells, line }, rowIndex) => {
        if (rowIndex <= headerRow) return;
        const read = (id: ColumnId): string | undefined => (map[id] === undefined ? undefined : cells[map[id]!]);
        const key = (read("key") ?? "").trim();
        if (key === "") return;
        const label = read("label")?.trim();
        for (const locale of ["el", "en"] as SiteLocale[]) {
          const cell = read(locale);
          if (cell === undefined) continue;
          const text = unguardFormula(isTsv ? unescapeTab(cell) : cell);
          entries.push({ key, locale, text, location: { format, row: line, column: letterOf(map[locale]!) }, ...(label ? { label } : {}) });
        }
      });
      return { entries, photos: [], problems: decoded.problems };
    },
  };
}

export const csvCodec = makeCodec("csv");
export const tsvCodec = makeCodec("tsv");
