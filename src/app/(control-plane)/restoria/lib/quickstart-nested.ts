/**
 * The json codec and the tree both json and yaml share (RS-QUICKSTART-FILE, plan §4.1):
 * `{_instructions, kind, templateVersion, locales, labels, values: {"doctor.name": {el, en}, "contact.phone": "…"}, design: {style, …}, _help}`.
 * A text field with two languages is `{el, en}`; the rest are strings. `_instructions` (first) and `_help` (the label
 * and help of each key) are for the person editing and are not read; the design choices come last. A hand-made file may nest `values` by the key's parts (`{"doctor": {"name": …}}`).
 */
import { isScalar, LineCounter, parseDocument, visit, type Document } from "yaml";
import type { UiLanguage } from "@/lib/ui-text";
import { jsonBreakOffset, lineAt } from "./quickstart-json-syntax";
import { decodeText } from "./quickstart-text-decode";
import { placedRows, rowText } from "./quickstart-layout";
import { currentLanguage, failedRead, foreignJsonProblem, makeProblem, refusal, say } from "./quickstart-model";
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

export type Tree = Record<string, unknown>;

const DESIGN_PREFIX = "design.";

/** The tree a layout is written as. */
export function treeOf(layout: QuickstartLayout): Tree {
  const values: Tree = {};
  const design: Tree = {};
  const help: Tree = {};
  for (const { row } of placedRows(layout)) {
    const isDesign = row.key.startsWith(DESIGN_PREFIX);
    const translated = row.values.some((value) => value.locale !== null);
    const value = translated ? { el: rowText(row, "el"), en: rowText(row, "en") } : rowText(row, "el");
    if (isDesign) design[row.key.slice(DESIGN_PREFIX.length)] = value;
    else values[row.key] = value;
    const note = [row.label + (row.required ? " *" : ""), row.help, row.example ? `${layout.columns.example.replace(/\s*\[\w+\]\s*$/, "")}: ${row.example}` : ""].filter(Boolean).join(" — ");
    help[row.key] = note;
  }
  // The instructions come first and the design choices last (the person reads from the top); `_instructions` and `_help` are never read back.
  return {
    _instructions: [...layout.instructions],
    kind: layout.header.kind,
    templateVersion: layout.header.templateVersion,
    locales: [...layout.header.locales],
    labels: layout.header.labels,
    values,
    design,
    _help: help,
  };
}

const HEADER_FIELDS: readonly (readonly [string, string])[] = [["kind", "_kind"], ["templateVersion", "_templateVersion"], ["locales", "_locales"], ["labels", "_labels"]];

function textOfScalar(value: unknown): string | null {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return String(value);
  // A date written without quotes (TOML, YAML timestamps): its own text, `2026-03-15`.
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return null;
}

class TooDeep extends Error {}

function isPair(value: Tree): boolean {
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((key) => key === "el" || key === "en");
}

function walk(value: unknown, path: string, depth: number, push: (key: string, locale: SiteLocale | null, text: string) => void): void {
  if (depth > QUICKSTART_LIMITS.maxXmlDepth) throw new TooDeep();
  const scalar = textOfScalar(value);
  if (scalar !== null) {
    if (path !== "") push(path, null, scalar);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, path === "" ? String(index + 1) : `${path}.${index + 1}`, depth + 1, push));
    return;
  }
  const record = value as Tree;
  if (isPair(record) && path !== "") {
    for (const locale of ["el", "en"] as const) if (locale in record) push(path, locale, textOfScalar(record[locale]) ?? "");
    return;
  }
  for (const [name, child] of Object.entries(record)) walk(child, path === "" ? name : `${path}.${name}`, depth + 1, push);
}

class TooMany extends Error {}
class TooSlow extends Error {}

/** How often a long read looks at the clock. */
export const DEADLINE_CHECK_EVERY = 500;

/**
 * The raw entries of a parsed tree, or the problem that stops the read: more than `maxRows` entries (a hostile file),
 * or the `deadline` (checked every 500 entries) gone by.
 */
export function entriesFromTree(parsed: unknown, format: QuickstartFormat, locationLine?: (key: string) => number | undefined, deadline = Number.POSITIVE_INFINITY): { entries: RawEntry[]; problem: QuickstartProblem | null } {
  const language = currentLanguage();
  const bad = (message: string) => ({ entries: [], problem: refusal(language, "bad_syntax", message, { location: { format } }) });
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return bad(say(language, "Το αρχείο δεν έχει την αναμενόμενη δομή."));
  const root = parsed as Tree;
  const foreign = foreignJsonProblem(root, language, { format });
  if (foreign) return { entries: [], problem: foreign };
  const entries: RawEntry[] = [];
  const pushWith = (prefix: string) => (key: string, locale: SiteLocale | null, text: string) => {
    if (entries.length >= QUICKSTART_LIMITS.maxRows) throw new TooMany();
    if (entries.length % DEADLINE_CHECK_EVERY === DEADLINE_CHECK_EVERY - 1 && Date.now() > deadline) throw new TooSlow();
    const full = prefix === "" ? key : `${prefix}.${key}`;
    const line = locationLine?.(full);
    entries.push({ key: full, locale, text, location: { format, path: `${prefix === "" ? "values" : prefix}.${key}`, ...(line ? { line } : {}) } });
  };
  for (const [field, headerKey] of HEADER_FIELDS) {
    if (!(field in root)) continue;
    const value = root[field];
    const text = Array.isArray(value) ? value.map((item) => String(item)).join(",") : (textOfScalar(value) ?? "");
    entries.push({ key: headerKey, locale: null, text, location: { format, path: field } });
  }
  try {
    if (root.design !== undefined && root.design !== null) walk(root.design, "", 0, pushWith("design"));
    const known = new Set([...HEADER_FIELDS.map(([field]) => field), "design", "values", "_help", "_instructions"]);
    if (root.values !== undefined) walk(root.values, "", 0, pushWith(""));
    else walk(Object.fromEntries(Object.entries(root).filter(([name]) => !known.has(name))), "", 0, pushWith(""));
  } catch (error) {
    if (error instanceof TooMany) return { entries: [], problem: refusal(language, "too_many_rows", say(language, "Το αρχείο έχει πάνω από {rows} γραμμές ή {columns} στήλες.", { rows: QUICKSTART_LIMITS.maxRows, columns: QUICKSTART_LIMITS.maxColumns }), { location: { format } }) };
    if (error instanceof TooSlow) return { entries: [], problem: refusal(language, "too_slow", say(language, "Το αρχείο άργησε πολύ να διαβαστεί."), { location: { format } }) };
    if (!(error instanceof TooDeep)) throw error;
    return { entries: [], problem: refusal(language, "too_deep", say(language, "Το αρχείο έχει πολύ βαθιά δομή."), { location: { format } }) };
  }
  return { entries, problem: null };
}

/**
 * The place of the first key written twice in one mapping of a parsed document (`{}` when it has no line), or `null`.
 * One pass with a set per mapping: the library's own `uniqueKeys` check compares each key with every earlier one, so a
 * hostile file of some 40 000 keys would hold the server for half a minute (measured).
 */
export function firstDuplicateKey(document: Document, lines: LineCounter): { line?: number } | null {
  const found: { place: { line?: number } | null } = { place: null };
  visit(document, {
    Map(_key, map) {
      const seen = new Set<unknown>();
      for (const pair of map.items) {
        if (!isScalar(pair.key)) continue;
        if (seen.has(String(pair.key.value))) {
          const range = pair.key.range;
          found.place = range ? { line: lines.linePos(range[0]).line } : {};
          return visit.BREAK;
        }
        seen.add(String(pair.key.value));
      }
      return undefined;
    },
  });
  return found.place;
}

/**
 * The refusal for a key written twice in one JSON object, or `null`. `JSON.parse` keeps the last one silently, so the
 * text is read again by the `yaml` package (JSON schema), which gives each key its line. Only call it for text
 * `JSON.parse` has accepted: any other error of the second read is not this question.
 */
function duplicateKeyProblem(text: string, language: UiLanguage): QuickstartProblem | null {
  const lines = new LineCounter();
  let place: { line?: number } | null;
  try {
    place = firstDuplicateKey(parseDocument(text, { schema: "json", uniqueKeys: false, lineCounter: lines }), lines);
  } catch {
    return null;
  }
  if (!place) return null;
  return refusal(language, "duplicate_key", say(language, "Υπάρχει δύο φορές το ίδιο κλειδί στο αρχείο."), { location: { format: "json", ...(place.line ? { line: place.line } : {}) } });
}

/** The line where a text `JSON.parse` refused stops being JSON (1-based), or `null` when the scan names no place. */
function jsonErrorLine(text: string): number | null {
  const offset = jsonBreakOffset(text);
  return offset === null ? null : lineAt(text, offset);
}

export const jsonCodec: QuickstartCodec = {
  format: "json",
  async write(layout) {
    return new TextEncoder().encode(`${JSON.stringify(treeOf(layout), null, 2)}\n`);
  },
  async read(bytes, context): Promise<RawRead> {
    const decoded = decodeText(bytes, "json", currentLanguage());
    if (decoded.refused) return failedRead(decoded.problems);
    let parsed: unknown;
    try {
      parsed = JSON.parse(decoded.text);
    } catch {
      const line = jsonErrorLine(decoded.text);
      const location = { format: "json" as const, ...(line ? { line } : {}) };
      const problem = makeProblem(currentLanguage(), "bad_syntax", "refusal", say(currentLanguage(), "Το αρχείο JSON δεν είναι έγκυρο."), { location });
      return failedRead([...decoded.problems, problem]);
    }
    const duplicate = duplicateKeyProblem(decoded.text, currentLanguage());
    if (duplicate) return failedRead([...decoded.problems, duplicate]);
    const { entries, problem } = entriesFromTree(parsed, "json", undefined, context.deadline);
    return problem ? failedRead([...decoded.problems, problem]) : { entries, photos: [], problems: decoded.problems };
  },
};
