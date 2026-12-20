/**
 * The txt and md codecs (RS-QUICKSTART-FILE, plan §4.1): files a person can write by hand. Every field is a line that
 * ends in its key in square brackets; the value follows it.
 *
 * txt: `[Group]` headings, `# help` comments, `Label * [key]:` then the value on indented lines (a translated field has
 * `@el:` and `@en:` blocks); a value may also sit after the colon on the same line.
 *
 * md: `## Group`, `### Item`, `#### Label * [key]`, the help as `>` quotes, the value as the paragraphs after it and the
 * English after a line `_(EN)_`. A value line that would read as markup (`#`, `>`, `\`, `_(`) is written with a leading `\`.
 */
import { DEADLINE_CHECK_EVERY } from "./quickstart-nested";
import { decodeText } from "./quickstart-text-decode";
import { currentLanguage, failedRead, refusal, say } from "./quickstart-model";
import { QUICKSTART_LIMITS, type LayoutRow, type QuickstartCodec, type QuickstartFormat, type QuickstartLayout, type QuickstartProblem, type RawEntry, type RawRead, type SiteLocale } from "./quickstart-types";

const KEY_AT_END = /\[(_?[A-Za-z][A-Za-z0-9_.]*(?:@(?:el|en))?)\]\s*$/;
const KEY_THEN_COLON = /^[^\s#[].*?\[(_?[A-Za-z][A-Za-z0-9_.]*(?:@(?:el|en))?)\]\s*:[ \t]?(.*)$/;
const TXT_INDENT = "    ";

const plainName = (columnLabel: string): string => columnLabel.replace(/\s*\[\w+\]\s*$/, "");

const requiredMark = (row: LayoutRow): string => (row.required ? " *" : "");

function helpLines(row: LayoutRow, layout: QuickstartLayout): string[] {
  const lines = row.help ? [row.help] : [];
  if (row.example) lines.push(`${plainName(layout.columns.example)}: ${row.example.replace(/\n/g, " ")}`);
  return lines;
}

/** A pending field while a file is read: its first line, key and the text per locale. */
type Pending = { key: string; line: number; heading?: string; parts: { locale: SiteLocale | null; lines: string[] }[] };

function pendingEntries(format: QuickstartFormat, pending: Pending | null): RawEntry[] {
  if (!pending) return [];
  const location = { format, line: pending.line, ...(pending.heading ? { heading: pending.heading } : {}) };
  return pending.parts.map((part) => ({ key: pending.key, locale: part.locale, text: part.lines.join("\n"), location }));
}

/** The key of `[key@en]` and its locale. */
function splitKey(raw: string): { key: string; locale: SiteLocale | null } {
  const [key, locale] = raw.split("@");
  return { key, locale: locale === "el" || locale === "en" ? locale : null };
}

// ---- txt ----

/** The lines of one row: a blank line, its help, its heading line and each value's text. */
function txtRowLines(row: LayoutRow, layout: QuickstartLayout): string[] {
  const lines: string[] = ["", ...helpLines(row, layout).map((line) => `# ${line}`), `${row.label}${requiredMark(row)} [${row.key}]:`];
  for (const value of row.values) {
    if (value.locale) lines.push(`  @${value.locale}:`);
    if (value.text !== "") lines.push(...value.text.split("\n").map((line) => `${TXT_INDENT}${line}`));
  }
  return lines;
}

function writeTxt(layout: QuickstartLayout): string {
  const lines: string[] = [`# ${layout.title}`, "#", ...layout.instructions.map((line) => `# ${line}`), ""];
  for (const header of layout.headerRows) lines.push(`${header.label} [${header.key}]: ${header.text}`);
  for (const group of layout.groups) {
    lines.push("", `[${group.title}]`);
    if (group.intro) lines.push(`# ${group.intro}`);
    for (const section of group.sections) {
      if (section.level === 2) lines.push("", `[${group.title} · ${section.title}]`);
      for (const row of section.rows) lines.push(...txtRowLines(row, layout));
    }
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** The refusal that stops a read of lines: too many entries (a hostile file), or the deadline gone by (looked at every 500 lines). */
function readLimitProblem(format: QuickstartFormat, entryCount: number, lineIndex: number, deadline: number): QuickstartProblem | null {
  const language = currentLanguage();
  if (entryCount > QUICKSTART_LIMITS.maxRows) {
    return refusal(language, "too_many_rows", say(language, "Το αρχείο έχει πάνω από {rows} γραμμές ή {columns} στήλες.", { rows: QUICKSTART_LIMITS.maxRows, columns: QUICKSTART_LIMITS.maxColumns }), { location: { format, line: lineIndex + 1 } });
  }
  if (lineIndex % DEADLINE_CHECK_EVERY === DEADLINE_CHECK_EVERY - 1 && Date.now() > deadline) {
    return refusal(language, "too_slow", say(language, "Το αρχείο άργησε πολύ να διαβαστεί."), { location: { format, line: lineIndex + 1 } });
  }
  return null;
}

function readTxt(text: string, deadline: number): RawRead {
  const entries: RawEntry[] = [];
  let heading: string | undefined;
  let pending: Pending | null = null;
  const flush = () => {
    for (const entry of pendingEntries("txt", pending)) entries.push(entry);
    pending = null;
  };
  const lines = text.split(/\r\n|\r|\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const stop = readLimitProblem("txt", entries.length, index, deadline);
    if (stop) return failedRead([stop]);
    const line = lines[index];
    if (line.startsWith("#")) continue;
    const headingMatch = /^\[([^\]]*)\]\s*$/.exec(line);
    if (headingMatch) {
      flush();
      heading = headingMatch[1];
      continue;
    }
    const rowMatch = KEY_THEN_COLON.exec(line);
    if (rowMatch) {
      flush();
      const { key, locale } = splitKey(rowMatch[1]);
      pending = { key, line: index + 1, ...(heading ? { heading } : {}), parts: [{ locale, lines: rowMatch[2] === "" ? [] : [rowMatch[2]] }] };
      continue;
    }
    if (!pending) continue;
    const marker = /^\s{0,3}@(el|en):[ \t]?(.*)$/.exec(line);
    if (marker) {
      const locale = marker[1] as SiteLocale;
      const current: Pending = pending;
      // The first marker replaces the unmarked part when nothing was written before it.
      if (current.parts.length === 1 && current.parts[0].locale === null && current.parts[0].lines.length === 0) current.parts = [];
      current.parts.push({ locale, lines: marker[2] === "" ? [] : [marker[2]] });
      continue;
    }
    const current: Pending = pending;
    const part = current.parts[current.parts.length - 1];
    part.lines.push(line.startsWith(TXT_INDENT) ? line.slice(TXT_INDENT.length) : line.replace(/^\t/, ""));
  }
  flush();
  const tooMany = readLimitProblem("txt", entries.length, lines.length, deadline);
  return tooMany ? failedRead([tooMany]) : { entries, photos: [], problems: [] };
}

// ---- md ----

const EN_MARKER = "_(EN)_";

function escapeMarkdown(line: string): string {
  return /^(#|>|\\|_\()/.test(line) ? `\\${line}` : line;
}

function unescapeMarkdown(line: string): string {
  return /^\\[#>\\_]/.test(line) ? line.slice(1) : line;
}

function writeMd(layout: QuickstartLayout): string {
  const lines: string[] = [`# ${layout.title}`, "", ...layout.instructions.map((line) => `> ${line}`), ""];
  const rowLines = (row: LayoutRow, label: string, key: string) => {
    lines.push(`#### ${label}${requiredMark(row)} [${key}]`, "");
    for (const help of row.help || row.example ? helpLines(row, layout) : []) lines.push(`> ${help}`);
    if (row.help || row.example) lines.push("");
    row.values.forEach((value, index) => {
      if (index > 0 && value.locale === "en") lines.push(EN_MARKER, "");
      if (value.text !== "") lines.push(...value.text.split("\n").map(escapeMarkdown), "");
    });
  };
  for (const header of layout.headerRows) lines.push(`#### ${header.label} [${header.key}]`, "", header.text, "");
  for (const group of layout.groups) {
    lines.push(`## ${group.title}`, "");
    if (group.intro) lines.push(`> ${group.intro}`, "");
    for (const section of group.sections) {
      if (section.level === 2) lines.push(`### ${section.title}`, "");
      for (const row of section.rows) rowLines(row, row.label, row.key);
    }
  }
  return `${lines.join("\n")}\n`;
}

function readMd(text: string, deadline: number): RawRead {
  const entries: RawEntry[] = [];
  let heading: string | undefined;
  let pending: Pending | null = null;
  const flush = () => {
    for (const entry of pendingEntries("md", pending)) entries.push(entry);
    pending = null;
  };
  const lines = text.split(/\r\n|\r|\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const stop = readLimitProblem("md", entries.length, index, deadline);
    if (stop) return failedRead([stop]);
    const line = lines[index];
    const headingMatch = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (headingMatch) {
      flush();
      const keyMatch = KEY_AT_END.exec(headingMatch[1]);
      if (!keyMatch) {
        heading = headingMatch[1];
        continue;
      }
      const { key, locale } = splitKey(keyMatch[1]);
      pending = { key, line: index + 1, ...(heading ? { heading } : {}), parts: [{ locale, lines: [] }] };
      continue;
    }
    if (!pending || line.startsWith(">")) continue;
    const current: Pending = pending;
    if (line.trim() === EN_MARKER) {
      if (current.parts[0].locale === null) current.parts[0].locale = "el";
      current.parts.push({ locale: "en", lines: [] });
      continue;
    }
    current.parts[current.parts.length - 1].lines.push(unescapeMarkdown(line));
  }
  flush();
  const tooMany = readLimitProblem("md", entries.length, lines.length, deadline);
  return tooMany ? failedRead([tooMany]) : { entries, photos: [], problems: [] };
}

function plainCodec(format: "txt" | "md"): QuickstartCodec {
  return {
    format,
    async write(layout) {
      return new TextEncoder().encode(format === "txt" ? writeTxt(layout) : writeMd(layout));
    },
    async read(bytes, context): Promise<RawRead> {
      const decoded = decodeText(bytes, format, currentLanguage());
      if (decoded.refused) return failedRead(decoded.problems);
      const read = format === "txt" ? readTxt(decoded.text, context.deadline) : readMd(decoded.text, context.deadline);
      return { ...read, problems: [...decoded.problems, ...read.problems] };
    },
  };
}

export const txtCodec = plainCodec("txt");
export const mdCodec = plainCodec("md");
