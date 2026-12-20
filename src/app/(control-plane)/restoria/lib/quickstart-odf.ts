/**
 * What the two OpenDocument codecs (ODT, ODS) share (plan §4.1): the package (`mimetype` stored first, manifest,
 * styles), opening one with the macro refusals (`Basic/`, `Scripts/`, script event listeners) and the external-image
 * warning, the text of a cell or paragraph, and the writer of a paragraph's text with its spaces, tabs and breaks.
 */
import { ui } from "@/lib/ui-text";
import {
  attr,
  descendants,
  kids,
  localName,
  openPackage,
  XML_DECLARATION,
  type ElementNode,
  type OpenedPackage,
} from "./quickstart-ooxml";
import { writeZip } from "./quickstart-zip";
import { escapeXml, refusal, warning } from "./quickstart-xml-safe";
import { QUICKSTART_LIMITS, type QuickstartFormat, type ZipFileInput } from "./quickstart-types";

export const ODT_MIME = "application/vnd.oasis.opendocument.text";
export const ODS_MIME = "application/vnd.oasis.opendocument.spreadsheet";
const ODF_VERSION = "1.3";

/** The namespaces both documents declare. */
export const ODF_NAMESPACES =
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2"';

/** The ODF package: `mimetype` first and stored (the standard demands it), then manifest, styles and content. */
export function odfPackage(mime: string, contentXml: string, landscape = false): Uint8Array {
  const encoder = new TextEncoder();
  const page = landscape
    ? '<office:automatic-styles><style:page-layout style:name="pm1"><style:page-layout-properties fo:page-width="29.7cm" fo:page-height="21cm" fo:margin-top="1cm" fo:margin-bottom="1cm" fo:margin-left="1cm" fo:margin-right="1cm" style:print-orientation="landscape"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm1"/></office:master-styles>'
    : "";
  const manifest = `${XML_DECLARATION}<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="${ODF_VERSION}"><manifest:file-entry manifest:full-path="/" manifest:version="${ODF_VERSION}" manifest:media-type="${mime}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
  const styles = `${XML_DECLARATION}<office:document-styles ${ODF_NAMESPACES} office:version="${ODF_VERSION}"><office:styles/>${page}</office:document-styles>`;
  const files: ZipFileInput[] = [
    { name: "mimetype", data: encoder.encode(mime), store: true },
    { name: "META-INF/manifest.xml", data: encoder.encode(manifest) },
    { name: "styles.xml", data: encoder.encode(styles) },
    { name: "content.xml", data: encoder.encode(contentXml) },
  ];
  return writeZip(files);
}

/** Text for the inside of a `text:p`: spaces, tabs and line breaks the way ODF keeps them. */
export function odfText(text: string): string {
  const lines = text.split("\n");
  return lines.map(odfLine).join("<text:line-break/>");
}

function odfLine(line: string): string {
  let out = "";
  let spaces = 0;
  const flushSpaces = (): void => {
    if (spaces === 0) return;
    // The first space of a run after a character is a plain one; every other space needs `text:s`.
    out += spaces === 1 && out !== "" && !out.endsWith("/>") ? " " : `<text:s text:c="${spaces}"/>`;
    spaces = 0;
  };
  for (const character of line) {
    if (character === " ") {
      spaces += 1;
      continue;
    }
    flushSpaces();
    out += character === "\t" ? "<text:tab/>" : escapeXml(character);
  }
  flushSpaces();
  return out;
}

/** An ODF package opened and checked: right `mimetype`, no macros, no script listeners. */
export function openOdf(bytes: Uint8Array, format: QuickstartFormat, mime: string, deadline: number): OpenedPackage {
  const opened = openPackage(bytes, format, deadline);
  const declared = opened.zip.has("mimetype") ? new TextDecoder().decode(opened.zip.read("mimetype")).trim() : "";
  if (declared !== mime || !opened.zip.has("content.xml")) {
    throw refusal("wrong_format", ui("Το αρχείο δεν είναι έγγραφο της μορφής {format}.", { format: format.toUpperCase() }), { format });
  }
  return opened;
}

/** Refuses script event listeners and warns about external images; call it on the parsed `content.xml`. */
export function checkOdfContent(opened: OpenedPackage, content: ElementNode, format: QuickstartFormat): void {
  if (descendants(content, "event-listener").length > 0 || descendants(content, "script").length > 0) {
    throw refusal("macro", ui("Το αρχείο περιέχει μακροεντολές και δεν ανοίγει."), { format });
  }
  const external = descendants(content, "image").some((image) => /^[a-z][a-z0-9+.-]*:\/\//i.test(attr(image, "href") ?? ""));
  if (external) {
    opened.problems.push(warning("external_link", ui("Το αρχείο δείχνει σε εξωτερική διεύθυνση· δεν ανοίχτηκε."), { format }));
  }
}

const SKIPPED_IN_TEXT = new Set(["tracked-changes", "soft-page-break", "note", "annotation", "bookmark-start", "bookmark-end", "bookmark", "change", "change-start", "change-end"]);

/**
 * One character more than a value may hold: text is never collected beyond it, so the model sees `too_long` for a
 * cell of 700 000 `<text:s text:c="1000"/>` instead of the reader running out of string length.
 */
const MAXIMUM_COLLECTED_TEXT = QUICKSTART_LIMITS.maxValueLength + 1;

/**
 * The characters all the text of one document may add up to. The per-cell cut alone lets a few thousand 23-byte
 * `<text:s text:c="1000"/>` elements grow into gigabytes of strings.
 */
export const MAXIMUM_DOCUMENT_TEXT = 8 * 1024 * 1024;

/** What is left of the document's text budget; one object is shared by a whole read (its format names the refusal's place). */
export type TextBudget = { remaining: number; format?: QuickstartFormat };

export function newTextBudget(limit = MAXIMUM_DOCUMENT_TEXT, format?: QuickstartFormat): TextBudget {
  return { remaining: limit, format };
}

/** Takes `count` characters from the budget before they are built; past it the file is refused. */
function spend(budget: TextBudget | undefined, count: number): void {
  if (!budget) return;
  budget.remaining -= count;
  if (budget.remaining < 0) {
    throw refusal("too_large", ui("Το αρχείο περιέχει υπερβολικά πολύ κείμενο και δεν διαβάζεται."), budget.format ? { format: budget.format } : undefined);
  }
}

/**
 * The text inside a paragraph-level node: spaces, tabs, breaks; paragraphs (and headings) separated by a line feed.
 * It stops at `limit` characters; `budget` (the whole document's) is charged for every character built.
 */
export function inlineText(node: ElementNode, limit = MAXIMUM_COLLECTED_TEXT, budget?: TextBudget): string {
  let text = "";
  for (const child of node.children) {
    if (text.length >= limit) break;
    if (child.kind === "text") {
      spend(budget, child.text.length);
      text += child.text;
      continue;
    }
    const name = localName(child.name);
    if (name === "s") {
      const spaces = Math.min(Number(attr(child, "c") ?? 1) || 1, 1000, limit - text.length);
      spend(budget, spaces);
      text += " ".repeat(spaces);
    } else if (name === "tab" || name === "line-break") {
      spend(budget, 1);
      text += name === "tab" ? "\t" : "\n";
    } else if (!SKIPPED_IN_TEXT.has(name)) text += inlineText(child, limit - text.length, budget);
  }
  return text.length > limit ? text.slice(0, limit) : text;
}

/** The text of a table cell: its paragraphs and headings joined by a line feed (at most one character over the value length). */
export function odfCellText(cell: ElementNode, budget?: TextBudget): string {
  const paragraphs: string[] = [];
  collectParagraphs(cell, paragraphs, { remaining: MAXIMUM_COLLECTED_TEXT }, budget);
  return paragraphs.join("\n").slice(0, MAXIMUM_COLLECTED_TEXT);
}

function collectParagraphs(node: ElementNode, into: string[], cellBudget: { remaining: number }, documentBudget?: TextBudget): void {
  for (const child of kids(node)) {
    if (cellBudget.remaining <= 0) return;
    const name = localName(child.name);
    if (name === "p" || name === "h") {
      const paragraph = inlineText(child, cellBudget.remaining, documentBudget);
      into.push(paragraph);
      cellBudget.remaining -= paragraph.length + 1; // the line feed that joins it
    } else if (!SKIPPED_IN_TEXT.has(name)) collectParagraphs(child, into, cellBudget, documentBudget);
  }
}

/** A key a bookmark names: `qs:services.1.name@el` → `services.1.name`; `null` for any other bookmark. */
export function bookmarkKeys(cell: ElementNode): string[] {
  const keys: string[] = [];
  for (const mark of [...descendants(cell, "bookmark-start"), ...descendants(cell, "bookmark")]) {
    const name = attr(mark, "name") ?? "";
    if (name.startsWith("qs:")) keys.push(name.slice(3).split("@")[0]);
  }
  return keys;
}
