/**
 * Rich text for the long texts (plan 42 phase 1): bold, italic, links, bullet and numbered lists and one
 * sub-heading level, stored in the same `Localized` strings as a tiny, safe Markdown subset:
 *
 *   **bold**   *italic*   [text](https://… | /path | #anchor | mailto:… | tel:…)
 *   a paragraph whose every line starts with «• » or «- »  → a bullet list
 *   a paragraph whose every line starts with «1. »         → a numbered list
 *   a paragraph that is one line starting with «### »      → a sub-heading
 *   a paragraph whose first line starts with «!> »         → a note («Πληροφορία»)
 *   a blank line                                           → the next paragraph
 *
 * Only these exact shapes are read, so an old plain text renders byte for byte as before (a paragraph with no
 * formatting comes back as its own string, untouched). A backslash keeps a mark literal: `\*`, `\[`, `\]`, `\\`
 * inside a text, and `\` in front of a line's list or heading mark. A link must pass `safeHref`; one that does
 * not (a `javascript:` link) keeps its text and loses the link.
 *
 * Pure and React-free: the site's `RichText` component, the editor's rich text field and the tests all use it.
 */
import { safeHref } from "@/lib/safe-urls";

/** A run of text inside a paragraph, list item or sub-heading. */
export type RichInline =
  | { kind: "text"; text: string }
  | { kind: "bold"; children: RichInline[] }
  | { kind: "italic"; children: RichInline[] }
  | { kind: "link"; href: string; children: RichInline[] };

/** One paragraph's worth of rich text: what a blank line separates. */
export type RichBlock =
  | { kind: "paragraph"; inlines: RichInline[] }
  | { kind: "bullets"; items: RichInline[][] }
  | { kind: "numbered"; start: number; items: RichInline[][] }
  | { kind: "subheading"; inlines: RichInline[] }
  | { kind: "note"; inlines: RichInline[] };

type Mark = "bold" | "italic" | "link";

/** A line that starts a bullet: «• » or «- » (plan 41's mark, kept). */
const BULLET_LINE = /^\s*[•-]\s+/;
/** A line that starts a numbered item: up to three digits, a full stop and a space («1. »). */
const NUMBERED_LINE = /^\s*(\d{1,3})\.\s+/;
/** The one sub-heading level: «### » and a text. */
const SUBHEADING_LINE = /^\s*###\s+(?=\S)/;
/** A note («Πληροφορία»): «!> » and a text at the start of its paragraph. */
const NOTE_LINE = /^\s*!>\s+(?=\S)/;
/** A backslash in front of a line's list, heading or note mark: the line stays text (the backslash is dropped). */
const ESCAPED_MARK_LINE = /^(\s*)\\(?=[•-]\s|\d{1,3}\.\s|###\s|!>\s)/;
/** The characters a backslash keeps literal inside a text. */
const ESCAPABLE = new Set(["\\", "*", "[", "]"]);
/** A letter or digit: an italic mark touching one («τιμή*», «2*3») is not a mark. */
const WORD_CHARACTER = /[\p{L}\p{N}]/u;
/** What a link target must look like to be read as a link at all: a scheme, a site path or an anchor. */
const LINK_TARGET_SHAPE = /^(?:[a-z][a-z0-9+.-]*:|\/|#)/i;
/** The blank line between two paragraphs (the `prose` section's split since plan 24). */
const PARAGRAPH_BREAK = /\n\s*\n/;

const NO_MARKS: ReadonlySet<Mark> = new Set();

/** A blank line is a paragraph break; each paragraph is trimmed; `null`/blank -> `[]`. */
export const splitParagraphs = (text: string | null | undefined): string[] =>
  (text ?? "")
    .split(PARAGRAPH_BREAK)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);

function isSpace(character: string | undefined): boolean {
  return character === undefined || /\s/.test(character);
}

function isWordCharacter(character: string | undefined): boolean {
  return character !== undefined && WORD_CHARACTER.test(character);
}

/** Where the `**` closing a bold that opened before `from` is, or -1 (never past the line's end). */
function boldCloser(text: string, from: number): number {
  for (let index = from + 1; index < text.length; index += 1) {
    const character = text[index];
    if (character === "\n") return -1;
    if (character === "\\") {
      index += 1;
      continue;
    }
    // The last `**` of a `***` run closes: `***x***` is bold around italic.
    if (text.startsWith("**", index) && text[index + 2] !== "*" && !isSpace(text[index - 1])) return index;
  }
  return -1;
}

/** Where the `*` closing an italic that opened before `from` is, or -1. A `**` inside is a bold, skipped. */
function italicCloser(text: string, from: number): number {
  for (let index = from + 1; index < text.length; index += 1) {
    const character = text[index];
    if (character === "\n") return -1;
    if (character === "\\") {
      index += 1;
      continue;
    }
    if (character !== "*") continue;
    if (text[index + 1] === "*") {
      index += 1;
      continue;
    }
    if (!isSpace(text[index - 1]) && !isWordCharacter(text[index + 1])) return index;
  }
  return -1;
}

/** Where the `]` closing a link text that opened at `from` is, or -1 (no nested `[`, no line break). */
function labelCloser(text: string, from: number): number {
  for (let index = from + 1; index < text.length; index += 1) {
    const character = text[index];
    if (character === "\n" || character === "[") return -1;
    if (character === "\\") {
      index += 1;
      continue;
    }
    if (character === "]") return index;
  }
  return -1;
}

interface Span {
  nodes: RichInline[];
  end: number;
}

function withMark(open: ReadonlySet<Mark>, mark: Mark): ReadonlySet<Mark> {
  return new Set([...open, mark]);
}

function boldAt(text: string, index: number, open: ReadonlySet<Mark>): Span | null {
  if (open.has("bold") || !text.startsWith("**", index) || isSpace(text[index + 2])) return null;
  const closer = boldCloser(text, index + 2);
  if (closer < 0) return null;
  const children = parseInline(text.slice(index + 2, closer), withMark(open, "bold"));
  return { nodes: [{ kind: "bold", children }], end: closer + 2 };
}

function italicAt(text: string, index: number, open: ReadonlySet<Mark>): Span | null {
  if (open.has("italic") || text[index] !== "*" || text[index + 1] === "*") return null;
  if (isSpace(text[index + 1]) || isWordCharacter(text[index - 1])) return null;
  const closer = italicCloser(text, index + 1);
  if (closer < 0) return null;
  const children = parseInline(text.slice(index + 1, closer), withMark(open, "italic"));
  return { nodes: [{ kind: "italic", children }], end: closer + 1 };
}

function linkAt(text: string, index: number, open: ReadonlySet<Mark>): Span | null {
  if (open.has("link") || text[index] !== "[") return null;
  const labelEnd = labelCloser(text, index);
  if (labelEnd < 0 || text[labelEnd + 1] !== "(") return null;
  const targetEnd = text.indexOf(")", labelEnd + 2);
  if (targetEnd < 0) return null;
  const label = text.slice(index + 1, labelEnd);
  const target = text.slice(labelEnd + 2, targetEnd);
  if (label.trim() === "" || /[\s(]/.test(target) || !LINK_TARGET_SHAPE.test(target)) return null;
  const children = parseInline(label, withMark(open, "link"));
  const href = safeHref(target);
  // An unsafe target (`javascript:`…) is dropped: the words stay, the link goes.
  const nodes: RichInline[] = href === undefined ? children : [{ kind: "link", href, children }];
  return { nodes, end: targetEnd + 1 };
}

/**
 * The runs of one paragraph's text. `open` holds the marks already around it: a mark never nests inside itself,
 * so the deepest text is three marks in (a link, a bold and an italic around each other).
 */
export function parseInline(text: string, open: ReadonlySet<Mark> = NO_MARKS): RichInline[] {
  const nodes: RichInline[] = [];
  let buffer = "";
  let index = 0;
  while (index < text.length) {
    const span = boldAt(text, index, open) ?? italicAt(text, index, open) ?? linkAt(text, index, open);
    if (span) {
      if (buffer) nodes.push({ kind: "text", text: buffer });
      buffer = "";
      nodes.push(...span.nodes);
      index = span.end;
      continue;
    }
    const character = text[index];
    const next = text[index + 1];
    if (character === "\\" && next !== undefined && ESCAPABLE.has(next)) {
      buffer += next;
      index += 2;
      continue;
    }
    buffer += character;
    index += 1;
  }
  if (buffer) nodes.push({ kind: "text", text: buffer });
  return nodes;
}

/** The lines of a paragraph that hold something (a list's blank line between items is no item). */
function filledLines(paragraph: string): string[] {
  return paragraph.split("\n").filter((line) => line.trim() !== "");
}

function listItems(lines: readonly string[], mark: RegExp): RichInline[][] {
  return lines.map((line) => parseInline(line.replace(mark, "").trim()));
}

/** The paragraph's text with each line's escaped list or heading mark made literal. */
function unescapedLines(paragraph: string): string {
  return paragraph
    .split("\n")
    .map((line) => line.replace(ESCAPED_MARK_LINE, "$1"))
    .join("\n");
}

/**
 * One paragraph (no blank line inside) as a block. A list is a paragraph whose every line is an item, a
 * sub-heading a paragraph of one `### ` line; anything else is a paragraph — and one with no mark at all is its
 * own string, untouched, so an old text renders exactly as before.
 */
export function parseRichParagraph(paragraph: string): RichBlock {
  const lines = filledLines(paragraph);
  if (lines.length > 0 && lines.every((line) => BULLET_LINE.test(line))) {
    return { kind: "bullets", items: listItems(lines, BULLET_LINE) };
  }
  const firstNumber = NUMBERED_LINE.exec(lines[0] ?? "");
  if (firstNumber && lines.every((line) => NUMBERED_LINE.test(line))) {
    return { kind: "numbered", start: Number(firstNumber[1]), items: listItems(lines, NUMBERED_LINE) };
  }
  if (lines.length === 1 && SUBHEADING_LINE.test(lines[0])) {
    return { kind: "subheading", inlines: parseInline(lines[0].replace(SUBHEADING_LINE, "").trim()) };
  }
  // A note is one paragraph: its other lines are line breaks inside it.
  if (NOTE_LINE.test(lines[0] ?? "")) {
    return { kind: "note", inlines: parseInline(unescapedLines(paragraph).replace(NOTE_LINE, "")) };
  }
  return { kind: "paragraph", inlines: parseInline(unescapedLines(paragraph)) };
}

/** A whole long text as blocks, one per paragraph. */
export function parseRichText(text: string | null | undefined): RichBlock[] {
  return splitParagraphs(text).map(parseRichParagraph);
}

/** The block's text when it is a paragraph with no formatting at all, else null. */
export function plainParagraphText(block: RichBlock): string | null {
  if (block.kind !== "paragraph") return null;
  if (block.inlines.length === 0) return "";
  const [only] = block.inlines;
  return block.inlines.length === 1 && only.kind === "text" ? only.text : null;
}

/** Whether a paragraph renders as plain text exactly as stored (no mark, no escape). */
function isPlainParagraph(paragraph: string): boolean {
  return plainParagraphText(parseRichParagraph(paragraph)) === paragraph;
}

/**
 * The paragraphs of a text that places drew as ONE `<p>` before rich text (a legal clause, a freeform text): a
 * text with no formatting stays that one paragraph, exactly as stored (an empty one too: it was an empty `<p>`);
 * a formatted one splits at blank lines like every other long text.
 */
export function paragraphsKeepingPlain(text: string): string[] {
  const paragraphs = splitParagraphs(text);
  return paragraphs.every(isPlainParagraph) ? [text] : paragraphs;
}

// --- plain text (meta descriptions) ------------------------------------------------------------------------

function inlinePlainText(inlines: readonly RichInline[]): string {
  return inlines.map((inline) => (inline.kind === "text" ? inline.text : inlinePlainText(inline.children))).join("");
}

/** A paragraph's words without its marks («**Α** [β](/x)» -> «Α β»): what a search snippet should read. */
export function richPlainText(paragraph: string): string {
  const block = parseRichParagraph(paragraph);
  if (block.kind === "bullets" || block.kind === "numbered") return block.items.map(inlinePlainText).join(" ");
  return inlinePlainText(block.inlines);
}

// --- writing the stored text back (the editor) -----------------------------------------------------------

/** The Markdown marks each kind of run is wrapped in. */
const WRAPPERS: Readonly<Record<"bold" | "italic", string>> = { bold: "**", italic: "*" };

function escapeText(text: string): string {
  return text.replace(/[\\*[\]]/g, (character) => `\\${character}`);
}

/** A link target as the text stores it: no space or bracket that would end it early (each as its `%XX`). */
function storedHref(href: string): string {
  return href.replace(/[\s()]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
}

/**
 * `inner` wrapped in `open`/`close`, line by line (a mark never spans a line break), with the spaces at a
 * line's ends moved outside the marks (`** x **` would not read back as bold).
 */
function wrapLines(inner: string, open: string, close: string): string {
  return inner
    .split("\n")
    .map((line) => {
      const match = /^(\s*)([^]*?)(\s*)$/.exec(line);
      if (!match || match[2] === "") return line;
      return `${match[1]}${open}${match[2]}${close}${match[3]}`;
    })
    .join("\n");
}

function serializeInline(inline: RichInline, escape: boolean): string {
  if (inline.kind === "text") return escape ? escapeText(inline.text) : inline.text;
  const inner = serializeInlines(inline.children, escape);
  if (inline.kind === "link") return wrapLines(inner, "[", `](${storedHref(inline.href)})`);
  return wrapLines(inner, WRAPPERS[inline.kind], WRAPPERS[inline.kind]);
}

function serializeInlines(inlines: readonly RichInline[], escape: boolean): string {
  const pieces = inlines.map((inline) => serializeInline(inline, escape));
  // An italic touching a letter («α*β*γ») would not read back, and its stars would show: it is written plain.
  return pieces
    .map((piece, index) => {
      const inline = inlines[index];
      if (inline.kind !== "italic") return piece;
      const before = pieces[index - 1]?.slice(-1);
      const after = pieces[index + 1]?.[0];
      return isWordCharacter(before) || isWordCharacter(after) ? serializeInlines(inline.children, escape) : piece;
    })
    .join("");
}

/** Plain-text equality of two run lists, for the read-back check below. */
function sameInlines(left: readonly RichInline[], right: readonly RichInline[]): boolean {
  return JSON.stringify(mergedInlines(left)) === JSON.stringify(mergedInlines(right));
}

/** Neighbouring texts joined, empty ones dropped, so two ways of writing the same runs compare equal. */
function mergedInlines(inlines: readonly RichInline[]): RichInline[] {
  const merged: RichInline[] = [];
  for (const inline of inlines) {
    if (inline.kind !== "text") {
      merged.push({ ...inline, children: mergedInlines(inline.children) });
      continue;
    }
    if (inline.text === "") continue;
    const last = merged[merged.length - 1];
    if (last?.kind === "text") merged[merged.length - 1] = { kind: "text", text: last.text + inline.text };
    else merged.push(inline);
  }
  return merged;
}

/**
 * A run list as one line or paragraph of stored text. Written without escapes when that reads back the same
 * (an untouched old text stays byte for byte), else with every `*`, `[`, `]` and `\` escaped.
 */
function storedInlines(inlines: readonly RichInline[], singleLine: boolean): string {
  const flattened = singleLine ? inlines.map((inline) => withoutLineBreaks(inline)) : inlines;
  const plain = serializeInlines(flattened, false);
  if (sameInlines(parseInline(plain), flattened)) return plain;
  return serializeInlines(flattened, true);
}

/** A list item or a sub-heading is one line: a line break inside becomes a space. */
function withoutLineBreaks(inline: RichInline): RichInline {
  if (inline.kind === "text") return { kind: "text", text: inline.text.replace(/\s*\n\s*/g, " ") };
  return { ...inline, children: inline.children.map(withoutLineBreaks) };
}

/** A paragraph's stored text; a first line that would read back as a list, a heading or a note gets a `\` first. */
function storedParagraph(inlines: readonly RichInline[]): string {
  const text = storedInlines(inlines, false);
  if (parseRichParagraph(text).kind === "paragraph") return text;
  return text.replace(/^(\s*)/, "$1\\");
}

function storedBlock(block: RichBlock): string {
  switch (block.kind) {
    case "paragraph":
      return storedParagraph(block.inlines);
    case "subheading":
      return `### ${storedInlines(block.inlines, true)}`;
    case "note":
      return `!> ${storedInlines(block.inlines, false)}`;
    case "bullets":
      return block.items.map((item) => `• ${storedInlines(item, true)}`).join("\n");
    case "numbered":
      return block.items.map((item, index) => `${block.start + index}. ${storedInlines(item, true)}`).join("\n");
  }
}

/** Whether a block holds any text (an empty paragraph or list is not stored). */
function hasText(block: RichBlock): boolean {
  if (block.kind === "bullets" || block.kind === "numbered") return block.items.some((item) => inlinePlainText(item).trim() !== "");
  return inlinePlainText(block.inlines).trim() !== "";
}

/** Blocks back to the stored text: paragraphs joined by one blank line, empty blocks and list items left out. */
export function serializeRichText(blocks: readonly RichBlock[]): string {
  return blocks
    .map((block) =>
      block.kind === "bullets" || block.kind === "numbered"
        ? { ...block, items: block.items.filter((item) => inlinePlainText(item).trim() !== "") }
        : block,
    )
    .filter(hasText)
    .map(storedBlock)
    .join("\n\n");
}

// --- what the operator types as a link address (the editor) -------------------------------------------------

const EMAIL_ADDRESS = /^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/;
const PHONE_NUMBER = /^\+?[\d\s().-]{6,}$/;
const BARE_DOMAIN = /^[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+(?:[/?#]\S*)?$/u;

/**
 * The link an operator meant by what they typed: an address with its scheme or a site path as is, an e-mail
 * address as `mailto:`, a phone number as `tel:`, a bare domain («www.example.gr») as `https://`. `undefined`
 * when the result is still not a safe link (`safeHref`).
 */
export function linkFromTyped(typed: string): string | undefined {
  const value = typed.trim();
  if (value === "") return undefined;
  if (EMAIL_ADDRESS.test(value)) return safeHref(`mailto:${value}`);
  if (PHONE_NUMBER.test(value)) return safeHref(`tel:${value.replace(/[^\d+]/g, "")}`);
  if (BARE_DOMAIN.test(value)) return safeHref(`https://${value}`);
  return LINK_TARGET_SHAPE.test(value) ? safeHref(value) : undefined;
}
