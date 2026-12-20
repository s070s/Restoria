/**
 * The one door every XML part of the quick-start file goes through (plan §4.3: XXE and entity expansion).
 * `fast-xml-parser` runs here with `processEntities:false`; the five predefined entities and numeric references
 * are decoded by `decodeEntities` below. A `<!DOCTYPE` or `<!ENTITY` anywhere refuses the file before parsing, the
 * nesting depth is capped, and the parsed tree is turned into the contract's `XmlNode`.
 *
 * Also the home of the small helpers every office reader shares: building a problem, the cooperative deadline.
 */
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { ui } from "@/lib/ui-text";
import {
  QUICKSTART_LIMITS,
  QuickstartRefusal,
  type QuickstartFormat,
  type QuickstartLocation,
  type QuickstartProblem,
  type QuickstartProblemCode,
  type XmlNode,
} from "./quickstart-types";

const TEXT_KEY = "#text";
const CDATA_KEY = "__cdata";
const ATTRIBUTES_KEY = ":@";
const ATTRIBUTE_PREFIX = "@_";
const DOCTYPE_PATTERN = /<!\s*(DOCTYPE|ENTITY)/i;
const NAMED_ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const MAXIMUM_CODE_POINT = 0x10ffff;
const ENTITY_PATTERN = /&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]{2,4});/g;
/** Characters XML 1.0 forbids in a text; they are dropped on write. */
const ILLEGAL_XML_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
/** A guess of the longest text one stored shortcut may stand for. */
const SNIPPET_LENGTH = 80;

const PARSER = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: ATTRIBUTE_PREFIX,
  processEntities: false,
  htmlEntities: false,
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
  ignoreDeclaration: true,
  ignorePiTags: true,
  cdataPropName: CDATA_KEY,
  allowBooleanAttributes: false,
  maxNestedTags: QUICKSTART_LIMITS.maxXmlDepth + 1,
});

/** One problem, its message in the editor language (the sentence is also the key of its English entry). */
export function makeProblem(
  code: QuickstartProblemCode,
  severity: QuickstartProblem["severity"],
  message: string,
  location?: QuickstartLocation,
  key?: string,
): QuickstartProblem {
  return { code, severity, message, ...(location ? { location } : {}), ...(key ? { key } : {}) };
}

/** A refusal of one problem. */
export function refusal(code: QuickstartProblemCode, message: string, location?: QuickstartLocation): QuickstartRefusal {
  return new QuickstartRefusal([makeProblem(code, "refusal", message, location)]);
}

/** A warning of one problem. */
export function warning(code: QuickstartProblemCode, message: string, location?: QuickstartLocation): QuickstartProblem {
  return makeProblem(code, "warning", message, location);
}

/** `deadline` is an absolute time (`Date.now()` scale); past it a reader stops with `too_slow`. */
export function checkDeadline(deadline: number, format?: QuickstartFormat): void {
  if (Date.now() <= deadline) return;
  throw refusal("too_slow", ui("Το αρχείο αργεί πολύ να διαβαστεί και σταμάτησε."), format ? { format } : undefined);
}

/** A text of a file cut to a length a message can quote. */
export function snippet(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > SNIPPET_LENGTH ? `${flat.slice(0, SNIPPET_LENGTH)}…` : flat;
}

/** The five predefined entities and the numeric references; an unknown entity stays as it was written. */
export function decodeEntities(text: string): string {
  if (!text.includes("&")) return text;
  return text.replace(ENTITY_PATTERN, (whole, body: string) => {
    if (body[0] !== "#") return NAMED_ENTITIES[body] ?? whole;
    const isHex = body[1] === "x";
    const codePoint = Number.parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10);
    const isValid = codePoint > 0 && codePoint <= MAXIMUM_CODE_POINT && !(codePoint >= 0xd800 && codePoint <= 0xdfff);
    return isValid ? String.fromCodePoint(codePoint) : whole;
  });
}

/** Text for an XML text node or attribute: the five characters escaped, characters XML forbids dropped. */
export function escapeXml(text: string): string {
  return text
    .replace(ILLEGAL_XML_CHARACTERS, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** All the text inside a node, in document order. */
export function textOf(node: XmlNode): string {
  if (node.kind === "text") return node.text;
  return node.children.map(textOf).join("");
}

type ParsedItem = Record<string, unknown>;

/** Turns the parser's ordered output into `XmlNode`s, refusing a tree deeper than the cap. */
function convertItems(items: readonly ParsedItem[], depth: number, format: QuickstartFormat): XmlNode[] {
  const nodes: XmlNode[] = [];
  for (const item of items) {
    if (TEXT_KEY in item) {
      nodes.push({ kind: "text", text: decodeEntities(String(item[TEXT_KEY])) });
      continue;
    }
    if (CDATA_KEY in item) {
      const parts = item[CDATA_KEY] as ParsedItem[];
      nodes.push({ kind: "text", text: parts.map((part) => String(part[TEXT_KEY] ?? "")).join("") });
      continue;
    }
    const name = Object.keys(item).find((key) => key !== ATTRIBUTES_KEY);
    if (name === undefined) continue;
    if (depth + 1 > QUICKSTART_LIMITS.maxXmlDepth) throw tooDeep(format);
    const rawAttributes = (item[ATTRIBUTES_KEY] ?? {}) as Record<string, string>;
    const attributes: Record<string, string> = {};
    for (const [attributeName, value] of Object.entries(rawAttributes)) {
      attributes[attributeName.slice(ATTRIBUTE_PREFIX.length)] = decodeEntities(String(value));
    }
    nodes.push({ kind: "element", name, attributes, children: convertItems(item[name] as ParsedItem[], depth + 1, format) });
  }
  return nodes;
}

function tooDeep(format: QuickstartFormat): QuickstartRefusal {
  return refusal("too_deep", ui("Το αρχείο έχει πολύ βαθιά εμφωλευμένα στοιχεία και δεν ανοίγει."), { format });
}

/**
 * Parses an XML text into nodes. Refuses `<!DOCTYPE`/`<!ENTITY` (`xml_doctype`), malformed text (`bad_syntax`) and
 * a tree deeper than `QUICKSTART_LIMITS.maxXmlDepth` (`too_deep`).
 */
export function parseXmlSafe(text: string, context: { format: QuickstartFormat; deadline: number }): XmlNode[] {
  checkDeadline(context.deadline, context.format);
  const location = { format: context.format };
  if (DOCTYPE_PATTERN.test(text)) {
    throw refusal("xml_doctype", ui("Το αρχείο δεν διαβάζεται με ασφάλεια. Ανοίξτε το στο Word ή στο Excel, αποθηκεύστε το ξανά ως .docx ή .xlsx και δοκιμάστε ξανά."), location);
  }
  const verdict = XMLValidator.validate(text);
  if (verdict !== true) {
    const where = verdict.err.line ? { ...location, line: verdict.err.line } : location;
    throw refusal("bad_syntax", ui("Το αρχείο δεν είναι σωστό XML: {detail}", { detail: snippet(verdict.err.msg) }), where);
  }
  try {
    return convertItems(PARSER.parse(text) as ParsedItem[], 0, context.format);
  } catch (error) {
    if (error instanceof QuickstartRefusal) throw error;
    const message = error instanceof Error ? error.message : String(error);
    if (/nested/i.test(message)) throw tooDeep(context.format);
    throw refusal("bad_syntax", ui("Το αρχείο δεν είναι σωστό XML: {detail}", { detail: snippet(message) }), location);
  }
}

/** The root element of a parsed document. */
export function rootElement(nodes: readonly XmlNode[], format: QuickstartFormat): Extract<XmlNode, { kind: "element" }> {
  for (const node of nodes) if (node.kind === "element") return node;
  throw refusal("bad_syntax", ui("Το αρχείο δεν είναι σωστό XML: {detail}", { detail: "empty" }), { format });
}
