/**
 * Where a JSON text breaks (UXF2-B8-A review): `JSON.parse` names no position for some errors ("Unexpected token"),
 * and the `yaml` parser stops at other places (a key written twice, single quotes, trailing commas), so the broken-file
 * message would name a wrong line. This scan follows the JSON grammar (RFC 8259) exactly and stops at the first
 * character that is not JSON, so the line it gives is the line the Owner has to fix.
 */

const JSON_WHITESPACE = new Set([" ", "\t", "\n", "\r"]);
const JSON_LITERALS = ["true", "false", "null"];
const JSON_NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const JSON_ESCAPE = /\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/y;
/** Characters below a space must be escaped inside a JSON string. */
const FIRST_PLAIN_CHARACTER = " ";
/** Deeper nesting is not scanned (no line is named): far above any real quickstart file, well below the stack's limit. */
const MAX_SCAN_DEPTH = 1_000;

/** Thrown inside the scan: the offset of the first character that is not JSON. */
class JsonBreak {
  constructor(readonly offset: number) {}
}

/** Thrown inside the scan: the nesting passed `MAX_SCAN_DEPTH`. */
class JsonTooDeep {}

function skipWhitespace(text: string, start: number): number {
  let index = start;
  while (index < text.length && JSON_WHITESPACE.has(text[index])) index += 1;
  return index;
}

/** The offset after a sticky `pattern` matched at `start`, or `null`. */
function matchEnd(pattern: RegExp, text: string, start: number): number | null {
  pattern.lastIndex = start;
  return pattern.test(text) ? pattern.lastIndex : null;
}

function literalEnd(text: string, start: number): number | null {
  const literal = JSON_LITERALS.find((candidate) => text.startsWith(candidate, start));
  return literal ? start + literal.length : null;
}

/** The offset after the string that starts at `start`, or `null` when no string starts there. */
function stringEnd(text: string, start: number): number | null {
  if (text[start] !== '"') return null;
  let index = start + 1;
  while (index < text.length) {
    const character = text[index];
    if (character === '"') return index + 1;
    if (character < FIRST_PLAIN_CHARACTER) throw new JsonBreak(index);
    if (character !== "\\") {
      index += 1;
      continue;
    }
    const escapeEnd = matchEnd(JSON_ESCAPE, text, index);
    if (escapeEnd === null) throw new JsonBreak(index);
    index = escapeEnd;
  }
  throw new JsonBreak(text.length);
}

/** The offset after `"key" :` at `start`. */
function memberKeyEnd(text: string, start: number): number {
  const keyEnd = stringEnd(text, start);
  if (keyEnd === null) throw new JsonBreak(start);
  const colon = skipWhitespace(text, keyEnd);
  if (text[colon] !== ":") throw new JsonBreak(colon);
  return colon + 1;
}

/** The offset after the object (`keyed`) or array that opens at `open`. */
function containerEnd(text: string, open: number, close: string, keyed: boolean, depth: number): number {
  let index = skipWhitespace(text, open + 1);
  if (text[index] === close) return index + 1;
  for (;;) {
    const valueStart = keyed ? memberKeyEnd(text, index) : index;
    index = skipWhitespace(text, valueEnd(text, valueStart, depth + 1));
    if (text[index] === close) return index + 1;
    if (text[index] !== ",") throw new JsonBreak(index);
    index = skipWhitespace(text, index + 1);
  }
}

/** The offset after the value that starts at `start` (after any whitespace). */
function valueEnd(text: string, start: number, depth: number): number {
  if (depth > MAX_SCAN_DEPTH) throw new JsonTooDeep();
  const index = skipWhitespace(text, start);
  if (text[index] === "{") return containerEnd(text, index, "}", true, depth);
  if (text[index] === "[") return containerEnd(text, index, "]", false, depth);
  const end = stringEnd(text, index) ?? matchEnd(JSON_NUMBER, text, index) ?? literalEnd(text, index);
  if (end === null) throw new JsonBreak(index);
  return end;
}

/**
 * The offset of the first character where `text` stops being JSON, or `null` when it is JSON or is nested too deeply
 * to scan (then no place is named rather than a wrong one).
 */
export function jsonBreakOffset(text: string): number | null {
  try {
    const end = skipWhitespace(text, valueEnd(text, 0, 0));
    return end < text.length ? end : null;
  } catch (error) {
    if (error instanceof JsonBreak) return error.offset;
    if (error instanceof JsonTooDeep) return null;
    throw error;
  }
}

/** The 1-based line of `offset` in `text`. */
export function lineAt(text: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset && index < text.length; index += 1) {
    if (text[index] === "\n") line += 1;
  }
  return line;
}
